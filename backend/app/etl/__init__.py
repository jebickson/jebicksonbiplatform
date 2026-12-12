import csv
import io
import json
import re
import zipfile
from pathlib import Path
from xml.etree.ElementTree import ParseError

import numpy as np
import pandas as pd
from openpyxl.utils.exceptions import InvalidFileException
from sqlalchemy import insert

from app.core.config import settings
from app.models import Customer, Dataset, Expense, Inventory, Order, Product, Record, Sale

ALIASES = {
    "date": "order_date", "transaction_date": "order_date", "sales": "revenue",
    "sales_amount": "revenue", "customer": "customer_name", "product": "product_name",
    "status": "order_status", "expense": "expenses", "inventory": "stock",
    "stock_on_hand": "stock", "operating_expenses": "expenses",
}
REQUIRED = {"order_date", "revenue"}
TEXT = {
    "customer_id": "unknown", "customer_name": "Unknown customer", "product_id": "unknown",
    "product_name": "Unknown product", "category": "Uncategorized", "region": "Unassigned",
    "order_status": "Unknown", "payment_method": "Unknown",
}
FIELDS = sorted(REQUIRED | TEXT.keys() | {"order_id", "quantity", "cost", "expenses", "profit", "stock", "unit_price", "discount"})


def normalize(value):
    return re.sub(r"[^a-z0-9]+", "_", str(value).strip().lower()).strip("_")


def auto_column(value):
    normalized = normalize(value)
    return ALIASES.get(normalized, normalized)


def extract(data, filename, mapping):
    suffix = Path(filename).suffix.lower()
    if len(data) > settings.max_upload_mb * 1024**2:
        raise ValueError("The file exceeds the configured upload limit.")
    try:
        if suffix == ".csv":
            source = data.decode("utf-8-sig")
            header = next(csv.reader(io.StringIO(source)), [])
            if len(header) != len(set(header)):
                raise ValueError("CSV headers must be unique.")
            raw = pd.read_csv(io.StringIO(source), dtype="string", nrows=settings.max_rows + 1)
        elif suffix == ".xlsx":
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                entries = archive.infolist()
                if len(entries) > 1000 or sum(item.file_size for item in entries) > 80 * 1024**2:
                    raise ValueError("The expanded workbook exceeds the processing limit.")
                if "xl/workbook.xml" not in archive.namelist():
                    raise ValueError("Expected an XLSX workbook.")
            raw = pd.read_excel(io.BytesIO(data), engine="openpyxl", nrows=settings.max_rows + 1)
        elif suffix == ".json":
            decoded = json.loads(data)
            if not isinstance(decoded, list) or not all(isinstance(row, dict) for row in decoded):
                raise ValueError("JSON must contain an array of flat records.")
            if len(decoded) > settings.max_rows:
                raise ValueError("Dataset exceeds the configured row limit.")
            if any(isinstance(value, (dict, list)) for row in decoded for value in row.values()):
                raise ValueError("Nested JSON values are unsupported.")
            raw = pd.DataFrame(decoded)
        else:
            raise ValueError("Choose a CSV, XLSX, or JSON file.")
    except (OSError, UnicodeError, zipfile.BadZipFile, RecursionError, pd.errors.ParserError,
            InvalidFileException, ParseError, KeyError) as exc:
        raise ValueError("Could not parse the file. Check its format and encoding.") from exc
    if raw.empty or len(raw) > settings.max_rows or len(raw.columns) > 100:
        raise ValueError("Use a nonempty dataset within the configured row limit and up to 100 columns.")
    original = [str(column) for column in raw.columns]
    if not set(mapping).issubset(original) or not set(mapping.values()).issubset(FIELDS):
        raise ValueError("Column mapping contains unknown columns or fields.")
    columns = [mapping.get(column, auto_column(column)) for column in original]
    if "" in columns or len(columns) != len(set(columns)) or any(len(column) > 100 for column in columns):
        raise ValueError("Column names must be unique, nonempty and at most 100 characters after mapping.")
    raw.columns = columns
    return raw.replace(r"^\s*$", pd.NA, regex=True), original


def preview(data, filename, mapping):
    raw, original = extract(data, filename, mapping)
    result = {
        "columns": original, "normalized": list(raw.columns), "auto_columns": [auto_column(column) for column in original],
        "fields": FIELDS,
        "missing_required": sorted(REQUIRED - set(raw.columns)), "row_count": len(raw),
        "missing": {str(key): int(value) for key, value in raw.isna().sum().items()},
        "duplicates": int(raw.duplicated().sum()),
        "rows": json.loads(raw.head(8).to_json(orient="records", date_format="iso")),
    }
    if not result["missing_required"]:
        try:
            _, stats, quality = transform(raw)
            result.update(quality=quality, invalid_rows=stats["invalid_rows"], invalid_by_field=stats["invalid_by_field"])
        except ValueError as exc:
            result["validation_error"] = str(exc)
    return result


def transform(raw):
    if missing := REQUIRED - set(raw.columns):
        raise ValueError("Map the required fields: " + ", ".join(sorted(missing)))
    missing = raw.isna().sum()
    missing_cells = int(missing.sum())
    duplicates = int(raw.duplicated().sum())
    clean = raw.drop_duplicates().copy()
    clean["order_date"] = pd.to_datetime(clean["order_date"].astype("string"), format="mixed", errors="coerce", utc=True).dt.date
    valid = clean["order_date"].notna()
    invalid_by_field = {"order_date": int((~valid).sum())}
    for field, default in {"revenue": None, "cost": 0, "expenses": 0, "quantity": 1, "stock": None, "unit_price": None, "discount": None, "profit": None}.items():
        if field not in clean:
            clean[field] = default
            continue
        source = clean[field]
        parsed = pd.to_numeric(source, errors="coerce")
        acceptable = parsed.notna() & np.isfinite(parsed.astype(float)) & (parsed.abs() <= 1e10)
        if field != "profit":
            acceptable &= parsed >= 0
        if field in {"stock", "quantity"}:
            acceptable &= (parsed % 1 == 0) & (parsed <= 2147483647)
        if field == "discount":
            acceptable &= parsed <= 1
        invalid = ~acceptable & (source.notna() | (field == "revenue"))
        invalid_by_field[field] = int(invalid.sum())
        valid &= ~invalid
        clean[field] = parsed.fillna(default) if default is not None else parsed
    clean = clean.loc[valid].copy()
    if clean.empty:
        raise ValueError("No valid records remain. Check dates and numeric field mappings.")
    clean[["revenue", "cost", "expenses"]] = clean[["revenue", "cost", "expenses"]].round(2)
    derived_profit = (clean["revenue"] - clean["cost"] - clean["expenses"]).round(2)
    clean["profit"] = pd.to_numeric(clean["profit"]).fillna(derived_profit).round(2)
    for field, default in TEXT.items():
        if field not in clean:
            clean[field] = clean["customer_name"] if field == "customer_id" and "customer_name" in clean else (
                clean["product_name"] if field == "product_id" and "product_name" in clean else default)
        clean[field] = clean[field].astype("string").str.strip().str.slice(0, 160).fillna(default)
    if "order_id" not in clean:
        clean["order_id"] = pd.NA
    fallback = pd.Series([f"generated-{index+1}" for index in clean.index], index=clean.index)
    clean["order_id"] = clean["order_id"].astype("string").str.strip().str.slice(0, 160).fillna(fallback)
    details = {
        "input_rows": len(raw), "loaded_rows": len(clean), "duplicates": duplicates,
        "invalid_rows": int((~valid).sum()), "invalid_by_field": invalid_by_field,
        "missing": {str(key): int(value) for key, value in missing.items()},
        "columns": list(raw.columns),
    }
    quality = round(100 * len(clean) / len(raw) * (1 - missing_cells / raw.size), 1)
    return clean, details, quality


RECORD_FIELDS = {column.name for column in Record.__table__.columns} - {"id", "dataset_id", "extra"}


def load_dataset(db, owner_id, filename, name, cleaned, stats, quality, synthetic=False):
    dataset = Dataset(owner_id=owner_id, name=name, filename=filename, synthetic=synthetic,
                      row_count=len(cleaned), quality=quality, details=stats)
    db.add(dataset)
    db.flush()
    products, customers, orders, stocks = {}, {}, {}, {}
    for offset in range(0, len(cleaned), 1000):
        chunk = cleaned.iloc[offset:offset + 1000]
        payload = json.loads(chunk.to_json(orient="records", date_format="iso"))
        batch = []
        for item in payload:
            record = {key: item[key] for key in RECORD_FIELDS}
            record["order_date"] = pd.Timestamp(record["order_date"]).date()
            record["dataset_id"] = dataset.id
            record["extra"] = {key: value for key, value in item.items() if key not in RECORD_FIELDS}
            batch.append(record)
            products[record["product_id"]] = {"name": record["product_name"], "category": record["category"]}
            if record["customer_id"] != "unknown":
                customers[record["customer_id"]] = {"name": record["customer_name"]}
            orders.setdefault(record["order_id"], {"date": str(record["order_date"]), "status": record["order_status"]})
            if record["stock"] is not None:
                key = record["product_id"]
                candidate = {"stock": record["stock"], "date": str(record["order_date"])}
                if key not in stocks or candidate["date"] >= stocks[key]["date"]:
                    stocks[key] = candidate
        ids = db.scalars(insert(Record).returning(Record.id, sort_by_parameter_order=True), batch).all()
        db.execute(insert(Sale), [{"dataset_id": dataset.id, "record_id": key, "amount": row["revenue"]} for key, row in zip(ids, batch)])
        db.execute(insert(Expense), [{"dataset_id": dataset.id, "record_id": key, "amount": row["expenses"]} for key, row in zip(ids, batch)])
    for model, items in ((Product, products), (Customer, customers), (Order, orders), (Inventory, stocks)):
        if items:
            db.execute(insert(model), [{"dataset_id": dataset.id, "key": key, "detail": detail} for key, detail in items.items()])
    return dataset
