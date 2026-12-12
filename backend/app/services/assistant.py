import re

from app.analytics import breakdown, dashboard, where
from app.ml import anomalies
from app.models import Record


def answer(db, dataset_id, filters, question):
    q = question.lower()
    scope = where(dataset_id, filters)
    data = dashboard(db, dataset_id, filters)
    kpi = data["kpis"]
    if not kpi["records"]:
        return "No records match the selected filters."
    top = None
    if re.search(r"anomal|unusual|outlier", q):
        result = anomalies(db, scope, "transactions")
        items = result["items"]
        examples = ", ".join(item["order"] for item in items[:5])
        return (f"Isolation Forest flagged {len(items)} displayed transactions across {result['analyzed_records']:,} analyzed records. Examples: {examples}."
                if items else f"No transactions were flagged across {result['analyzed_records']:,} analyzed records.")
    if "product" in q:
        metric = "profit" if "profit" in q else "revenue"
        top = breakdown(db, scope, Record.product_name, metric, 5, identity=Record.product_id)
    elif "region" in q:
        metric, top = "revenue", data["regions"]
    elif "customer" in q and re.search(r"top|most|highest|generate", q):
        metric, top = "revenue", breakdown(db, scope & (Record.customer_id != "unknown"), Record.customer_name,
                                          limit=5, identity=Record.customer_id)
    if top is not None:
        return "\n".join(f"{index}. {row['name']} · {row[metric]:,.2f} {metric}" for index, row in enumerate(top[:5], 1)) or "No matching records."
    if "trend" in q or "monthly" in q:
        return "\n".join(f"{row['name']} · {row['revenue']:,.2f} revenue" for row in data["trend"][-12:])
    if re.search(r"summar|performance|overview", q):
        return f"Revenue was {kpi['revenue']:,.2f} across {kpi['orders']:,} orders and {kpi['customers']:,} known customers. Net profit was {kpi['profit']:,.2f}, with a margin of {kpi['margin']:.2f}%."
    for keyword, field in (("margin", "margin"), ("profit", "profit"), ("revenue", "revenue"), ("sales", "revenue"),
                           ("expense", "expenses"), ("order", "orders"), ("customer", "customers")):
        if keyword in q:
            value = kpi[field]
            formatted = f"{value:,}" if field in ("orders", "customers") else f"{value:,.2f}"
            return f"{field.title()} for the selected dataset and filters: {formatted}{'%' if field == 'margin' else ''}."
    return "I can answer questions about revenue, profit, top products, regions, customers, monthly trends, unusual transactions and overall business performance."
