import json
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from sqlalchemy import or_, select

from app.api.account import Page
from app.core.config import ROOT, settings
from app.etl import extract, load_dataset, preview, transform
from app.models import Dataset, EtlJob, Notification, Record
from app.security import Current, DB, Editor, audit

router = APIRouter(tags=["Datasets and ETL"])
Search = Annotated[str, Query(min_length=2, max_length=120)]


def owned(db, user, dataset_id):
    entry = db.scalar(select(Dataset).where(Dataset.id == dataset_id, Dataset.owner_id == user.id))
    if not entry:
        raise HTTPException(404, "Dataset not found.")
    return entry


def describe(entry):
    return {key: getattr(entry, key) for key in ("id", "name", "filename", "synthetic", "row_count", "quality", "details", "created_at")}


def mapping_for(raw):
    try:
        mapping = json.loads(raw)
    except (ValueError, RecursionError):
        raise HTTPException(422, "Mapping must be a JSON object.") from None
    if not isinstance(mapping, dict) or any(not isinstance(value, str) for value in mapping.values()):
        raise HTTPException(422, "Mapping must associate source columns with field names.")
    return mapping


def upload_bytes(file):
    filename = Path((file.filename or "").replace("\\", "/")).name[:255]
    data = file.file.read(settings.max_upload_mb * 1024**2 + 1)
    if len(data) > settings.max_upload_mb * 1024**2:
        raise HTTPException(413, "The file exceeds the configured upload limit.")
    return data, filename


def import_data(db, user, data, filename, mapping, name, synthetic=False):
    job = EtlJob(owner_id=user.id, filename=filename, status="running")
    db.add(job)
    db.commit()
    try:
        raw, _ = extract(data, filename, mapping)
        cleaned, stats, quality = transform(raw)
        dataset = load_dataset(db, user.id, filename, name, cleaned, stats, quality, synthetic)
        job.dataset_id, job.status, job.detail = dataset.id, "completed", stats
        db.add(Notification(owner_id=user.id, message=f"{name} imported with {len(cleaned):,} rows."))
        audit(db, user, "dataset.imported", dataset_id=dataset.id, rows=len(cleaned))
        db.commit()
    except Exception as exc:
        db.rollback()
        job.status = "failed"
        message = str(exc) if isinstance(exc, ValueError) else "An internal processing error occurred."
        job.detail = {"error": message}
        audit(db, user, "dataset.import_failed", job_id=job.id)
        db.commit()
        if isinstance(exc, ValueError):
            raise HTTPException(422, message) from None
        raise
    return describe(dataset)


@router.get("/datasets")
def datasets(db: DB, user: Current, page: Page = 1, q: Annotated[str, Query(max_length=120)] = ""):
    rows = db.scalars(select(Dataset).where(Dataset.owner_id == user.id, Dataset.name.icontains(q, autoescape=True))
                     .order_by(Dataset.id.desc()).offset((page - 1) * 25).limit(26)).all()
    return {"items": [describe(row) for row in rows[:25]], "has_more": len(rows) > 25}


@router.post("/datasets/preview")
def preview_upload(user: Editor, file: Annotated[UploadFile, File()], mapping: Annotated[str, Form(max_length=12000)] = "{}"):
    data, filename = upload_bytes(file)
    try:
        return preview(data, filename, mapping_for(mapping))
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


@router.post("/datasets/upload", status_code=201)
def upload(db: DB, user: Editor, file: Annotated[UploadFile, File()],
           name: Annotated[str, Form(max_length=140)] = "", mapping: Annotated[str, Form(max_length=12000)] = "{}"):
    data, filename = upload_bytes(file)
    return import_data(db, user, data, filename, mapping_for(mapping), name.strip() or filename[:140])


@router.post("/datasets/demo", status_code=201)
def demo(db: DB, user: Editor):
    if not settings.demo_enabled:
        raise HTTPException(403, "Demo imports are disabled.")
    file = ROOT / "datasets" / "synthetic-business-sales.csv"
    return import_data(db, user, file.read_bytes(), file.name, {}, "Retail operations · Synthetic", synthetic=True)


@router.get("/datasets/{dataset_id}")
def dataset_detail(dataset_id: int, db: DB, user: Current):
    return describe(owned(db, user, dataset_id))


@router.delete("/datasets/{dataset_id}")
def delete(dataset_id: int, db: DB, user: Editor):
    entry = owned(db, user, dataset_id)
    audit(db, user, "dataset.deleted", dataset_id=dataset_id)
    db.delete(entry)
    db.commit()
    return {"status": "deleted"}


@router.get("/datasets/{dataset_id}/records")
def records(dataset_id: int, db: DB, user: Current, page: Page = 1, q: Annotated[str, Query(max_length=120)] = ""):
    owned(db, user, dataset_id)
    return record_page(db, dataset_id, page, q)


def matching_records(q):
    return or_(*(col.icontains(q, autoescape=True) for col in
                 (Record.order_id, Record.product_name, Record.customer_name, Record.region, Record.category)))


def record_page(db, dataset_id, page, q):
    query = select(Record).where(Record.dataset_id == dataset_id)
    if q:
        query = query.where(matching_records(q))
    rows = db.scalars(query.order_by(Record.id).offset((page - 1) * 25).limit(26)).all()
    return {"items": [{column.name: getattr(row, column.name) for column in Record.__table__.columns
                      if column.name != "dataset_id"} for row in rows[:25]], "has_more": len(rows) > 25}


@router.get("/datasets/{dataset_id}/options")
def options(dataset_id: int, db: DB, user: Current):
    owned(db, user, dataset_id)
    return dataset_options(db, dataset_id)


def dataset_options(db, dataset_id):
    return {key: db.scalars(select(column).where(Record.dataset_id == dataset_id).distinct().order_by(column).limit(250)).all()
            for key, column in (("regions", Record.region), ("categories", Record.category))}


def search_results(db, scope, q):
    q = q.strip()
    if len(q) < 2:
        return {"datasets": [], "records": []}
    matches = db.execute(select(Dataset.id, Dataset.name).where(scope, Dataset.name.icontains(q, autoescape=True))
                         .order_by(Dataset.id.desc()).limit(6))
    datasets = [{"id": row.id, "name": row.name} for row in matches]
    rows = db.execute(select(Record.id, Record.dataset_id, Record.order_id, Record.product_name, Record.customer_name, Dataset.name)
                      .join(Dataset, Dataset.id == Record.dataset_id).where(scope, matching_records(q))
                      .order_by(Record.order_date.desc(), Record.id.desc()).limit(8))
    return {"datasets": datasets, "records": [dict(row._mapping) for row in rows]}


@router.get("/search")
def workspace_search(q: Search, db: DB, user: Current):
    return search_results(db, Dataset.owner_id == user.id, q)


@router.get("/etl")
def etl(db: DB, user: Current, page: Page = 1):
    rows = db.scalars(select(EtlJob).where(EtlJob.owner_id == user.id).order_by(EtlJob.id.desc())
                     .offset((page - 1) * 25).limit(26)).all()
    return {"items": [{key: getattr(row, key) for key in ("id", "filename", "status", "dataset_id", "created_at", "detail")}
                      for row in rows[:25]], "has_more": len(rows) > 25}
