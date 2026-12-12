from collections import OrderedDict
from contextlib import asynccontextmanager
from threading import Lock
from time import monotonic

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.api import account, datasets, intelligence, public_demo
from app.core.config import settings
from app.core.db import engine
from app.security import DB
from app.services.demo import seed_public_demo


@asynccontextmanager
async def lifespan(_):
    seed_public_demo()
    yield

production = settings.environment == "production"
app = FastAPI(title="Jebickson BI API", version="0.1.0", docs_url=None if production else "/docs",
              redoc_url=None if production else "/redoc", openapi_url=None if production else "/openapi.json",
              lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()],
                   allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type"])
for router in (account.router, datasets.router, intelligence.router, public_demo.router):
    app.include_router(router, prefix="/api")

windows = OrderedDict()
lock = Lock()


@app.middleware("http")
async def guard(request: Request, call_next):
    path = request.url.path
    public = path.startswith("/api/demo/")
    mutation = request.method in {"POST", "PATCH", "DELETE"} and path.startswith("/api/")
    if mutation or (public and request.method == "GET"):
        bucket, quota = ("demo", 180) if public else ("auth", 15) if path.startswith("/api/auth/") else ("write", 60)
        if public and path.startswith(("/api/demo/reports/", "/api/demo/forecast", "/api/demo/insights", "/api/demo/assistant")):
            bucket, quota = "demo_compute", 60
        key = (request.client.host if request.client else "local", bucket)
        with lock:
            now = monotonic()
            start, count = windows.pop(key, (now, 0))
            if now - start >= 60:
                start, count = now, 0
            windows[key] = (start, count + 1)
            if len(windows) > 10000:
                windows.popitem(last=False)
        if count >= quota:
            return JSONResponse({"detail": "Rate limit reached. Try again in one minute."}, 429, headers={"Retry-After": "60"})
    if mutation:
        content = request.headers.get("content-length")
        limit = settings.max_upload_mb * 1024**2 + 65536 if path in ("/api/datasets/preview", "/api/datasets/upload") else 65536
        if not content and (request.headers.get("transfer-encoding") or path in ("/api/datasets/preview", "/api/datasets/upload")):
            return JSONResponse({"detail": "Content-Length is required for request bodies."}, 411)
        if content and (not content.isdigit() or int(content) > limit):
            return JSONResponse({"detail": "Request exceeds the configured limit."}, 413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid_input(_, exc):
    return JSONResponse({"detail": [{"loc": err["loc"], "msg": err["msg"], "type": err["type"]} for err in exc.errors()]}, 422)


@app.get("/health", tags=["System"])
@app.get("/api/health", tags=["System"])
def health(db: DB):
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return JSONResponse({"status": "degraded", "database": "unavailable"}, 503)
    return {"status": "operational", "database": "connected", "engine": engine.dialect.name,
            "version": app.version, "demo_enabled": settings.demo_enabled, "max_upload_mb": settings.max_upload_mb}
