# REST API reference

The base path is `/api`. In development, open `http://127.0.0.1:8000/docs` for the OpenAPI schema, parameters, and interactive requests. Direct API callers supply the JWT as `Authorization: Bearer <token>`. The Next.js proxy stores the JWT in an HttpOnly same-site cookie for browser requests.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register`, `/auth/login`, `/auth/logout` | Register, exchange credentials, revoke sessions |
| GET | `/auth/me`, `/users` | Current account, paginated admin user list |
| PATCH | `/users/me`, `/users/me/preferences`, `/users/{id}/role` | Profile, appearance, or admin role assignment |
| GET | `/datasets`, `/datasets/{id}`, `/datasets/{id}/records`, `/datasets/{id}/options` | Search, metadata, records, and filter options |
| POST | `/datasets/preview`, `/datasets/upload`, `/datasets/demo` | Validate and preview, process and insert, or import synthetic data |
| DELETE | `/datasets/{id}` | Remove dataset and dependent sales and analytics |
| GET | `/etl` | Account-scoped import history |
| GET | `/datasets/{id}/dashboard` | Executive KPIs, previous comparison, trends, and breakdowns |
| GET | `/datasets/{id}/analytics/{area}` | Sales, revenue, customers, financial or inventory |
| GET | `/datasets/{id}/insights`, `/datasets/{id}/scenario` | Rule-based insights and what-if baseline |
| GET | `/search` | Search permitted dataset names and records using `q` |
| POST | `/datasets/{id}/forecast`, `/datasets/{id}/anomalies`, `/datasets/{id}/assistant` | Forecast, anomaly run, or local intent-based question |
| GET | `/datasets/{id}/reports` | Paginated export history |
| POST | `/datasets/{id}/reports/{format}` | Generate and return PDF, XLSX or CSV bytes |
| GET | `/notifications`, `/audit`, `/health` | Notifications, audit events, readiness |
| PATCH | `/notifications/{id}` | Mark a notification read |

Analytics routes accept `start`, `end`, `region` and `category` as query parameters. Forecasts add `horizon` from 1 to 90 and `metric` with `revenue` or `profit`. Anomalies add `mode` with `transactions`, `expenses`, or `sales`. Upload and preview use multipart form data with `file`, optional `mapping` (JSON text mapping original headers to canonical names), and optional `name` for upload. Paginated collections return `items` and `has_more`, with up to 25 items per one-based `page`. Lists of datasets and records also accept `q`.

The anonymous demo uses `GET /demo/dataset`, `/demo/options`, `/demo/records`, `/demo/search`, `/demo/dashboard`, `/demo/analytics/{area}`, `/demo/insights` and `/demo/scenario`. `POST /demo/forecast`, `/demo/assistant` and `/demo/reports/{format}` compute responses without saving history. The public routes always select the server-owned synthetic dataset.

```powershell
# Set $biEmail and $biPassword to credentials for your local account.
$body = @{ email = $biEmail; password = $biPassword } | ConvertTo-Json
$session = Invoke-RestMethod -Uri http://127.0.0.1:8000/api/auth/login -Method Post -ContentType 'application/json' -Body $body
$headers = @{ Authorization = "Bearer $($session.access_token)" }
$dataset = Invoke-RestMethod -Uri http://127.0.0.1:8000/api/datasets/demo -Method Post -Headers $headers
Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/datasets/$($dataset.id)/dashboard?region=West" -Headers $headers
```

Errors use a `detail` string or a list of validation messages with location, message, and type. Common statuses are 201 for imports or registration, 401 for invalid sessions, 403 for disallowed actions, 404 for inaccessible or missing resources, 409 for duplicate accounts, 413 for upload limits, 422 for invalid or insufficient data, and 429 for rate limits.
