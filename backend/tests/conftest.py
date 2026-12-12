import os
from pathlib import Path

import pytest


@pytest.fixture(scope="session")
def client(tmp_path_factory):
    from alembic import command
    from alembic.config import Config

    database = tmp_path_factory.mktemp("bi") / "tests.db"
    os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", f"sqlite:///{database.as_posix()}")
    os.environ["DEMO_ENABLED"] = "true"
    os.environ["ENVIRONMENT"] = "test"
    os.environ["CORS_ORIGINS"] = "https://bi.example.com"
    os.environ["OMP_NUM_THREADS"] = "2"

    from fastapi.testclient import TestClient
    from app.main import app
    from app.core.db import engine

    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    command.upgrade(config, "head")
    with TestClient(app) as client:
        yield client
    engine.dispose()


@pytest.fixture
def register(client):
    from uuid import uuid4

    def create():
        credentials = {"email": f"testing-{uuid4().hex}@example.com", "password": "a-test-password-long"}
        result = client.post("/api/auth/register", json={"name": "Fixture User", **credentials})
        assert result.status_code == 201, result.text
        body = result.json()
        return credentials, {"Authorization": "Bearer " + body["access_token"]}, body["user"]
    return create
