from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import select

from app.analytics import breakdown, dashboard, inventory, where
from app.analytics.business import executive_dashboard, insights, scenario_baseline
from app.api.account import Page
from app.api.datasets import owned
from app.ml import anomalies, forecast, segments
from app.models import Anomaly, Forecast, Record, Report
from app.reports import render, sections
from app.schemas import Filters, Question
from app.security import Current, DB, Editor, audit
from app.services.assistant import answer

router = APIRouter(prefix="/datasets/{dataset_id}", tags=["Analytics and intelligence"])
Scope = Annotated[Filters, Query()]
Horizon = Annotated[int, Query(ge=1, le=90)]
Area = Literal["sales", "revenue", "customers", "financial", "inventory"]
Metric = Literal["revenue", "profit"]
ReportFormat = Literal["pdf", "xlsx", "csv"]


def calculate(function, *args):
    try:
        return function(*args)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


@router.get("/dashboard")
def executive(dataset_id: int, filters: Scope, db: DB, user: Current):
    owned(db, user, dataset_id)
    return executive_dashboard(db, dataset_id, filters)


@router.get("/analytics/{area}")
def analytics(dataset_id: int, area: Area, filters: Scope, db: DB, user: Current):
    owned(db, user, dataset_id)
    return analytics_result(db, dataset_id, area, filters)


def analytics_result(db, dataset_id, area, filters):
    result = dashboard(db, dataset_id, filters)
    scope = where(dataset_id, filters)
    if area == "sales":
        result["product_profit"] = breakdown(db, scope, Record.product_name, "profit", identity=Record.product_id)
    if area == "customers":
        result["customers"] = breakdown(db, scope & (Record.customer_id != "unknown"), Record.customer_name,
                                        identity=Record.customer_id)
        try:
            result["segments"] = segments(db, scope)
        except ValueError as exc:
            result["segments"], result["segment_status"] = [], str(exc)
    if area == "inventory":
        result["inventory"] = inventory(db, scope)
    return result


@router.post("/forecast")
def project(dataset_id: int, filters: Scope, db: DB, user: Editor, horizon: Horizon = 30, metric: Metric = "revenue"):
    owned(db, user, dataset_id)
    result = calculate(forecast, db, where(dataset_id, filters), horizon, metric)
    db.add(Forecast(dataset_id=dataset_id, result={"filters": filters.model_dump(mode="json"), **result}))
    audit(db, user, "forecast.generated", dataset_id=dataset_id, horizon=horizon)
    db.commit()
    return result


@router.get("/insights")
def smart_insights(dataset_id: int, filters: Scope, db: DB, user: Current):
    owned(db, user, dataset_id)
    return insights(db, dataset_id, filters)


@router.get("/scenario")
def scenario(dataset_id: int, filters: Scope, db: DB, user: Current):
    owned(db, user, dataset_id)
    return scenario_baseline(db, where(dataset_id, filters))


@router.post("/anomalies")
def detect(dataset_id: int, filters: Scope, db: DB, user: Editor, mode: Literal["sales", "expenses", "transactions"] = "transactions"):
    owned(db, user, dataset_id)
    result = calculate(anomalies, db, where(dataset_id, filters), mode)
    db.add(Anomaly(dataset_id=dataset_id, result={"filters": filters.model_dump(mode="json"), **result}))
    audit(db, user, "anomalies.generated", dataset_id=dataset_id, mode=mode)
    db.commit()
    return result


@router.post("/assistant")
def ask(dataset_id: int, filters: Scope, body: Question, db: DB, user: Current):
    owned(db, user, dataset_id)
    return {"engine": "Local analytics", "answer": calculate(answer, db, dataset_id, filters, body.question)}


@router.get("/reports")
def history(dataset_id: int, db: DB, user: Current, page: Page = 1):
    owned(db, user, dataset_id)
    rows = db.scalars(select(Report).where(Report.dataset_id == dataset_id).order_by(Report.id.desc())
                     .offset((page - 1) * 25).limit(26)).all()
    return {"items": [{"id": row.id, "format": row.format, "filters": row.filters, "created_at": row.created_at}
                      for row in rows[:25]], "has_more": len(rows) > 25}


@router.post("/reports/{format}")
def download(dataset_id: int, format: ReportFormat, filters: Scope, db: DB, user: Current):
    dataset = owned(db, user, dataset_id)
    response = report_output(db, dataset, format, filters)
    db.add(Report(dataset_id=dataset_id, format=format, filters=filters.model_dump(mode="json")))
    audit(db, user, "report.downloaded", dataset_id=dataset_id, format=format)
    db.commit()
    return response


def report_output(db, dataset, format, filters):
    dataset_id = dataset.id
    filter_values = filters.model_dump(mode="json")
    try:
        projection, error = forecast(db, where(dataset_id, filters), 30), None
    except ValueError as exc:
        projection, error = None, str(exc)
    output, media = render(sections(dataset, filter_values, dashboard(db, dataset_id, filters), projection, error), format)
    return Response(output, media_type=media, headers={"Content-Disposition": f'attachment; filename="jebickson-bi-{dataset_id}.{format}"'})
