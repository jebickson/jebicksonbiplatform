from typing import Annotated

from fastapi import APIRouter, Depends, Query
from app.analytics import where
from app.analytics.business import executive_dashboard, insights, scenario_baseline
from app.api.account import Page
from app.api.datasets import Search, describe, dataset_options, record_page, search_results
from app.api.intelligence import Area, Horizon, Metric, ReportFormat, Scope, analytics_result, calculate, report_output
from app.ml import forecast
from app.models import Dataset
from app.schemas import Question
from app.security import DB
from app.services.assistant import answer
from app.services.demo import public_dataset

router = APIRouter(prefix="/demo", tags=["Public synthetic demo"])


Demo = Annotated[Dataset, Depends(public_dataset)]


@router.get("/dataset")
def metadata(dataset: Demo):
    return describe(dataset)


@router.get("/options")
def options(db: DB, dataset: Demo):
    return dataset_options(db, dataset.id)


@router.get("/search")
def search(q: Search, db: DB, dataset: Demo):
    return search_results(db, Dataset.id == dataset.id, q)


@router.get("/records")
def records(db: DB, dataset: Demo, page: Page = 1, q: Annotated[str, Query(max_length=120)] = ""):
    return record_page(db, dataset.id, page, q)


@router.get("/dashboard")
def executive(filters: Scope, db: DB, dataset: Demo):
    return executive_dashboard(db, dataset.id, filters)


@router.get("/analytics/{area}")
def analytics(area: Area, filters: Scope, db: DB, dataset: Demo):
    return analytics_result(db, dataset.id, area, filters)


@router.get("/insights")
def smart_insights(filters: Scope, db: DB, dataset: Demo):
    return insights(db, dataset.id, filters)


@router.get("/scenario")
def scenario(filters: Scope, db: DB, dataset: Demo):
    return scenario_baseline(db, where(dataset.id, filters))


@router.post("/forecast")
def project(filters: Scope, db: DB, dataset: Demo, horizon: Horizon = 30, metric: Metric = "revenue"):
    return calculate(forecast, db, where(dataset.id, filters), horizon, metric)


@router.post("/assistant")
def ask(filters: Scope, body: Question, db: DB, dataset: Demo):
    return {"engine": "Local analytics", "answer": calculate(answer, db, dataset.id, filters, body.question)}


@router.post("/reports/{format}")
def download(format: ReportFormat, filters: Scope, db: DB, dataset: Demo):
    return report_output(db, dataset, format, filters)
