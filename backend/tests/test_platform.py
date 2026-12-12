import io
import json
from datetime import date, timedelta

from openpyxl import Workbook, load_workbook


def upload(client, headers, contents, filename="test.csv", **fields):
    return client.post("/api/datasets/upload", files={"file": (filename, contents)}, data=fields, headers=headers)


def small_csv():
    return (
        "Order ID,Order Date,Customer ID,Region,Category,Product Name,Revenue,Cost,Expenses,Stock\n"
        "1,2025-01-01,A,West,Office,Chair,100,50,5,15\n"
        "1,2025-01-01,A,West,Office,Chair,100,50,5,15\n"
        "2,2025-01-02,A,West,Office,Chair,200,80,20,10\n"
        "3,2025-01-03,B,East,Tech,Monitor,300,130,20,25\n"
        "4,bad-date,C,West,Office,Chair,500,70,15,10\n"
    ).encode()


def test_health_and_authentication(client, register):
    assert client.get("/health").json()["database"] == "connected"
    assert client.get("/api/auth/me").status_code == 401
    credentials, headers, user = register()
    assert user["role"] == "analyst"
    assert client.get("/api/auth/me", headers=headers).json()["id"] == user["id"]
    assert client.post("/api/auth/login", json={**credentials, "password": "wrong"}).status_code == 401
    login = client.post("/api/auth/login", json=credentials)
    assert login.status_code == 200
    assert client.post("/api/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert client.post("/api/auth/register", json={"name": "Test", **credentials, "role": "admin"}).status_code == 422


def test_cors_preflight(client):
    headers = {"Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type"}
    allowed = client.options("/api/auth/login", headers={**headers, "Origin": "https://bi.example.com"})
    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == "https://bi.example.com"
    denied = client.options("/api/auth/login", headers={**headers, "Origin": "https://other.example.com"})
    assert denied.status_code == 400
    assert "access-control-allow-origin" not in denied.headers


def test_production_database_configuration():
    import pytest
    from app.core.config import Settings

    with pytest.raises(ValueError, match="PostgreSQL connection string"):
        Settings(environment="production", jwt_secret="x" * 32, database_url="sqlite:///./test.db")
    config = Settings(environment="production", jwt_secret="x" * 32,
                      database_url="postgresql://example.test/bi?sslmode=require&channel_binding=require")
    assert config.database_url == "postgresql+psycopg://example.test/bi?sslmode=require&channel_binding=require"


def test_public_demo_uses_read_only_synthetic_records(client, register):
    from sqlalchemy import func, select
    from app.core.db import Session
    from app.models import AuditLog, Dataset, Forecast, Report

    anonymous = "/api/demo"
    demo = client.get(anonymous + "/dataset").json()
    assert demo["row_count"] == 6400 and demo["synthetic"]
    with Session() as db:
        models = (Dataset, AuditLog, Forecast, Report)
        before = [db.scalar(select(func.count()).select_from(model)) for model in models]
    kpis = client.get(anonymous + "/dashboard").json()
    assert kpis["kpis"]["records"] == 6400
    assert 0 <= kpis["brief"]["health"]["score"] <= 100
    assert kpis["brief"]["summary"]
    scenario = client.get(anonymous + "/scenario").json()
    assert scenario["revenue"] == kpis["kpis"]["revenue"]
    assert abs(scenario["price"] * (1 - scenario["discount"] / 100) * scenario["units"] - scenario["revenue"]) < 0.02
    projection = client.post(anonymous + "/forecast?metric=profit&horizon=7").json()
    assert projection["metric"] == "profit" and len(projection["future"]) == 7
    assert "profit" in projection["history"][0]
    assert client.get(anonymous + "/insights").json()["signals"]
    assert client.post(anonymous + "/reports/pdf").content.startswith(b"%PDF")
    assert client.post(anonymous + "/assistant", json={"question": "What is the total revenue?"}).status_code == 200
    assert client.delete(anonymous + "/dataset").status_code == 405
    assert client.get("/api/datasets").status_code == 401
    with Session() as db:
        assert [db.scalar(select(func.count()).select_from(model)) for model in models] == before
    _, owner, _ = register()
    private = upload(client, owner, small_csv()).json()
    assert client.get(f"/api/datasets/{demo['id']}/dashboard", headers=owner).status_code == 404
    assert client.get(f"/api/datasets/{private['id']}/dashboard").status_code == 401
    assert client.get(anonymous + f"/dashboard?dataset_id={private['id']}").json()["kpis"]["records"] == 6400
    public_results = client.get(anonymous + "/search?q=JB-10001").json()["records"]
    assert public_results and all(row["dataset_id"] == demo["id"] for row in public_results)
    assert not client.get("/api/search?q=JB-10001", headers=owner).json()["records"]
    assert client.get("/api/search?q=Chair", headers=owner).json()["records"]


def test_authorization_and_ownership(client, register):
    _, owner, account = register()
    _, outsider, _ = register()
    dataset_id = upload(client, owner, small_csv()).json()["id"]
    assert client.get("/api/users", headers=outsider).status_code == 403
    assert client.get("/api/audit", headers=outsider).status_code == 403
    assert client.patch(f"/api/users/{account['id']}/role", headers=outsider, json={"role": "admin"}).status_code == 403
    for suffix in ("", "/records", "/options", "/dashboard", "/analytics/customers", "/reports"):
        assert client.get(f"/api/datasets/{dataset_id}{suffix}", headers=outsider).status_code == 404
    assert client.post(f"/api/datasets/{dataset_id}/forecast", headers=outsider).status_code == 404
    assert client.post(f"/api/datasets/{dataset_id}/reports/pdf", headers=outsider).status_code == 404
    assert client.delete(f"/api/datasets/{dataset_id}", headers=outsider).status_code == 404
    assert client.delete(f"/api/datasets/{dataset_id}", headers=owner).status_code == 200
    assert client.get("/api/etl", headers=owner).json()["items"][0]["dataset_id"] is None


def test_admin_and_manager_role_permissions(client, register):
    from app.core.db import Session
    from app.models import User

    _, admin_headers, admin = register()
    _, member_headers, member = register()
    with Session() as db:
        db.get(User, admin["id"]).role = "admin"
        db.commit()

    member_id = member["id"]
    endpoint = f"/api/users/{member_id}/role"
    assert client.get("/api/users", headers=admin_headers).status_code == 200
    assert client.patch(endpoint, headers=admin_headers, json={"role": "manager"}).status_code == 200
    events = client.get("/api/audit", headers=member_headers).json()["items"]
    assert events and all(event["actor_id"] == member_id for event in events)
    assert client.patch(endpoint, headers=admin_headers, json={"role": "viewer"}).status_code == 200
    assert client.get("/api/audit", headers=member_headers).status_code == 403
    assert client.post("/api/datasets/demo", headers=member_headers).status_code == 403
    assert upload(client, member_headers, small_csv()).status_code == 403
    assert client.get("/api/datasets", headers=member_headers).status_code == 200


def test_csv_etl_kpis_filters_and_inventory(client, register):
    _, headers, _ = register()
    preview = client.post("/api/datasets/preview", files={"file": ("test.csv", small_csv())}, headers=headers)
    assert preview.status_code == 200
    assert preview.json()["duplicates"] == 1
    assert preview.json()["invalid_by_field"]["order_date"] == 1
    assert preview.json()["quality"] == 60
    response = upload(client, headers, small_csv(), name="Known values")
    assert response.status_code == 201, response.text
    dataset = response.json()
    assert dataset["row_count"] == 3
    assert dataset["details"]["invalid_rows"] == 1
    assert dataset["quality"] == 60
    base = f"/api/datasets/{dataset['id']}"
    result = client.get(base + "/dashboard", headers=headers).json()
    assert result["kpis"]["revenue"] == 600
    assert result["kpis"]["profit"] == 295
    assert result["kpis"]["orders"] == 3
    assert result["kpis"]["customers"] == 2
    assert result["kpis"]["aov"] == 200
    assert result["kpis"]["margin"] == 49.17
    result = client.get(base + "/analytics/sales", params={"region": "West"}, headers=headers).json()
    assert result["kpis"]["revenue"] == 300
    assert result["categories"][0]["name"] == "Office"
    result = client.get(base + "/dashboard", params={"start": "2025-01-02", "end": "2025-01-02"}, headers=headers).json()
    assert result["kpis"]["revenue_growth"] == 100
    assert result["previous"]["revenue"] == 100
    assert client.get(base + "/analytics/inventory", headers=headers).json()["inventory"][0]["stock"] == 10
    assert client.get(base + "/records", params={"q": "Monitor"}, headers=headers).json()["items"][0]["order_id"] == "3"
    assert client.get("/api/etl", headers=headers).json()["items"][0]["status"] == "completed"
    notification = client.get("/api/notifications", headers=headers).json()["items"][0]
    assert not notification["read"]
    assert client.patch(f"/api/notifications/{notification['id']}", headers=headers).status_code == 200


def test_json_excel_and_validation(client, register):
    _, headers, _ = register()
    payload = [{"transaction day": "2025-01-03", "turnover": 147.5, "notes": "plain text"}]
    uploaded = upload(client, headers, json.dumps(payload), "mapped.json",
                      mapping=json.dumps({"transaction day": "order_date", "turnover": "revenue"}))
    assert uploaded.status_code == 201, uploaded.text
    db_id = uploaded.json()["id"]
    assert client.get(f"/api/datasets/{db_id}/dashboard", headers=headers).json()["kpis"]["revenue"] == 147.5
    assert client.get(f"/api/datasets/{db_id}/dashboard?start=2025-02-01&end=2025-01-01", headers=headers).status_code == 422
    assert upload(client, headers, b"bad", "no.exe").status_code == 422
    assert upload(client, headers, b"bad", "bad.xlsx").status_code == 422
    assert upload(client, headers, b'{"nested":true}', "bad.json").status_code == 422
    assert upload(client, headers, b"Date,Revenue\n2025-01-01,inf").status_code == 422
    assert upload(client, headers, b"x" * (13 * 1024**2)).status_code == 413
    assert client.get("/api/etl", headers=headers).json()["items"][0]["status"] == "failed"
    book = Workbook()
    book.active.append(["Date", "Revenue", "Category"])
    book.active.append([date(2025, 1, 1), 83.12, "Books"])
    buffer = io.BytesIO()
    book.save(buffer)
    assert upload(client, headers, buffer.getvalue(), "example.xlsx").status_code == 201


def test_ml_assistant_reports_and_demo(client, register):
    _, headers, _ = register()
    demo = client.post("/api/datasets/demo", headers=headers)
    assert demo.status_code == 201, demo.text
    assert demo.json()["synthetic"] and demo.json()["row_count"] == 6400
    start = date(2025, 1, 1)
    rows = ["Date,Revenue,Expenses,Customer,Quantity"]
    rows.extend(f"{start + timedelta(days=i)},{(100+i*2) if i!=30 else 7000},{10+i%5},Customer {i%12},{1+i%6}" for i in range(60))
    response = upload(client, headers, "\n".join(rows).encode())
    assert response.status_code == 201, response.text
    base = f"/api/datasets/{response.json()['id']}"
    result = client.post(base + "/forecast?horizon=12", headers=headers)
    assert result.status_code == 200, result.text
    result = result.json()
    assert len(result["future"]) == 12 and result["holdout_days"] == 12
    assert result["metrics"]["regression"]["rmse"] >= result["metrics"]["regression"]["mae"] >= 0
    assert client.post(base + "/forecast?end=2025-01-02", headers=headers).status_code == 422
    outliers = client.post(base + "/anomalies?mode=sales", headers=headers).json()
    assert outliers["analyzed_records"] == 60
    assert outliers["items"][0]["revenue"] == 7000
    assert sum(row["customers"] for row in client.get(base + "/analytics/customers", headers=headers).json()["segments"]) == 12
    assistant = client.post(base + "/assistant", headers=headers, json={"question": "What is the total revenue?"}).json()
    assert assistant["engine"] == "Local analytics"
    assert "16,380.00" in assistant["answer"]
    for format, sig in (("pdf", b"%PDF"), ("xlsx", b"PK"), ("csv", b"\xef\xbb\xbf")):
        report = client.post(base + "/reports/" + format, headers=headers)
        assert report.status_code == 200, report.text
        assert report.content.startswith(sig)
        if format == "xlsx":
            book = load_workbook(io.BytesIO(report.content))
            assert "Forecast" in book.sheetnames
            assert book["Key metrics"]["B2"].value == 16380
        if format == "csv":
            assert b"Forecast evaluation" in report.content
    assert len(client.get(base + "/reports", headers=headers).json()["items"]) == 3
