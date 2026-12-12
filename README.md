# Enterprise Business Intelligence Platform

**Jebickson BI** · Developed by Jebickson

Turn Business Data Into Intelligent Decisions.

Jebickson BI turns a private CSV, Excel workbook, or JSON export into an executive dashboard, detailed business views, forecasts, and downloadable reports. The repository includes 6,400 deterministic, synthetic retail transactions for exploring the full workflow on SQLite.

## Features

- Executive scorecard with eight KPIs, date/region/category filters, previous-period comparisons, and eight chart views.
- Public synthetic demo, executive summary, transparent business health score, and a what-if simulator with break-even estimates.
- Rule-based insights, Ctrl+K search, private dataset comparison, import quality diagnostics, and full-screen presentation.
- Sales, revenue, customer, financial, and inventory dashboards backed by SQL aggregation.
- Dataset preview, column mapping, drag-and-drop upload, progress, quality checks, ETL history, search, and paginated record exploration.
- Daily sales forecasts with a chronological holdout, a last-seven-day mean baseline, Ridge regression, and MAE/RMSE.
- Isolation Forest for revenue, expense, and multivariate transaction anomalies. K-means customer segmentation using recency, frequency, and monetary value.
- Local analytics assistant and PDF, Excel, and CSV exports.
- Role-based accounts, JWT sessions, Argon2, notifications, audit logs, and system health.
- Responsive layouts, light and dark themes, keyboard navigation, and loading, empty, and error states.

## Stack and architecture

| Layer | Technology |
| --- | --- |
| Web | Next.js App Router, TypeScript, Tailwind CSS, shadcn-style Button with Radix Slot and CVA, Recharts, Lucide, Framer Motion |
| API | Python 3.12, uv, FastAPI, Uvicorn, Pydantic, SQLAlchemy and Alembic |
| Database | SQLite locally, PostgreSQL with psycopg for Compose and Neon |
| Data and ML | Pandas, NumPy, OpenPyXL, Scikit-learn and ReportLab |
| Verification | Pytest, HTTPX, Playwright and GitHub Actions |

```mermaid
flowchart LR
    Browser[Browser] --> Web[Next.js workspace and same-origin API proxy]
    Web -->|Bearer JWT| API[FastAPI]
    API --> ETL[Pandas validation and ETL]
    ETL --> SQL[(SQLite or PostgreSQL)]
    API --> SQL
    SQL --> Analytics[SQL aggregation and scikit-learn]
    Analytics --> API
    API --> Reports[PDF, Excel, CSV]
```

### Database schema

| Tables | Purpose |
| --- | --- |
| `roles`, `users` | Account identity, role, theme and session version |
| `datasets`, `dataset_records` | Owner-scoped metadata and indexed cleaned fact rows |
| `products`, `customers`, `orders`, `inventory` | Dataset-specific entity summaries and stock snapshots |
| `sales`, `expenses` | Revenue and expense facts linked to cleaned records |
| `forecasts`, `anomalies`, `reports` | Generated model results and report export history |
| `notifications`, `audit_logs`, `etl_jobs` | User notifications, security and application activity, and import outcomes |

Migrations create the schema and seed the four roles. Dataset deletion cascades through its cleaned records and result tables. The import history retains the outcome and filename.

```mermaid
erDiagram
    ROLES ||--o{ USERS : defines
    USERS ||--o{ DATASETS : owns
    USERS ||--o{ NOTIFICATIONS : receives
    USERS |o--o{ AUDIT_LOGS : performs
    USERS ||--o{ ETL_JOBS : requests
    DATASETS |o--o{ ETL_JOBS : produced_by
    DATASETS ||--o{ DATASET_RECORDS : contains
    DATASET_RECORDS ||--o| SALES : supplies
    DATASET_RECORDS ||--o| EXPENSES : supplies
    DATASETS ||--o{ PRODUCTS : describes
    DATASETS ||--o{ CUSTOMERS : describes
    DATASETS ||--o{ ORDERS : describes
    DATASETS ||--o{ INVENTORY : snapshots
    DATASETS ||--o{ FORECASTS : supplies
    DATASETS ||--o{ ANOMALIES : supplies
    DATASETS ||--o{ REPORTS : supplies
```

## Run locally in Windows PowerShell

Install Node.js 24, uv, and Git. Python 3.12 can be installed through uv. Use `npm.cmd` in PowerShell to avoid depending on the PowerShell execution policy.

From the workspace root, open two VS Code terminals.

**Terminal 1 · FastAPI and SQLite**

```powershell
Set-Location backend
New-Item -ItemType Directory -Force ../.runtime | Out-Null
$env:DATABASE_URL = 'sqlite:///../.runtime/local.db'
uv sync --locked --python 3.12
uv run --locked alembic upgrade head
uv run --locked uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Terminal 2 · Next.js**

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

| Service | URL |
| --- | --- |
| App | http://localhost:3000 |
| Dashboard | http://localhost:3000/dashboard |
| Swagger and OpenAPI | http://127.0.0.1:8000/docs and http://127.0.0.1:8000/openapi.json |
| Health | http://127.0.0.1:8000/health |

Choose **Explore Live Demo** on the landing page for a read-only workspace with synthetic data, forecasts, reports, insights, and a what-if simulator. Register and select **Load synthetic demo** to create a private copy you can manage. To import the file manually, select [synthetic-business-sales.csv](datasets/synthetic-business-sales.csv). To regenerate it from the root, use `uv run --project backend python scripts/generate_sample.py`.

### Roles

| Role | Permissions |
| --- | --- |
| Viewer | View previously owned datasets and download reports |
| Analyst | Viewer access plus dataset import and deletion and persisted ML runs |
| Manager | Analyst access plus an audit view of their own activity |
| Admin | Manager access plus global audit events and role management |

Registration assigns Analyst. To provision the first administrator, run this from `backend` with the same `DATABASE_URL` as the API. The command prompts for the password.

```powershell
uv run --locked python -m app.cli create-admin --email admin@example.com --name "BI Administrator"
```

Every dataset lookup is owner-scoped, including administrator requests. Logging out revokes existing JWTs for the account. With a generated local secret, restarting the API also invalidates existing sessions.

### Environment variables

Local SQLite development uses defaults. For overrides, copy `.env.example` to `.env` at the repository root. Set `API_URL` in the frontend process environment or in `frontend/.env.local` when overriding the API target.

| Variable | Value or default |
| --- | --- |
| `ENVIRONMENT` | `development`. Use `production` for hosted service settings and hidden OpenAPI routes. |
| `DATABASE_URL` | `sqlite:///./jebickson.db` in local development. A PostgreSQL connection URL is required in production. |
| `JWT_SECRET` | Generated per development process unless configured. Production requires a secret of 32 or more characters. |
| `TOKEN_MINUTES` | `480` |
| `CORS_ORIGINS` | Comma-separated browser origins. Locally includes localhost and 127.0.0.1 on port 3000. |
| `MAX_UPLOAD_MB` | `12` locally, configurable from 1 to 50 |
| `MAX_ROWS` | `100000`, configurable up to 250000 |
| `DEMO_ENABLED` | `true`. Set `false` to disable public demo access and private synthetic imports. |
| `API_URL` | Server-side Next.js proxy target, defaults to `http://127.0.0.1:8000` |
| `POSTGRES_PASSWORD` | Required by local PostgreSQL Compose service. Use a URL-safe password. |

## Data and API

See [Import and KPI definitions](docs/data.md) for supported columns, cleaning rules, and aggregation semantics. See [API reference](docs/api.md) for the route map and sample requests. Swagger uses username (the email) and password for interactive authentication.

## Testing

```powershell
Set-Location backend
uv run --locked pytest -q
Set-Location ../frontend
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Playwright boots an isolated API on port 8100 and the production frontend on port 3100. The GitHub Actions workflow has SQLite, PostgreSQL, and browser jobs. For local PostgreSQL verification set `TEST_DATABASE_URL` to a disposable database before running pytest.

## Deployment

The [deployment guide](docs/deployment.md) covers Docker Compose, Render, Neon and Vercel with the included configuration files.

## Known limitations and future improvements

- Imports and model runs execute in the request process. A background queue, resumable ingestion, concurrent-run controls, and warehouse-scale processing are future work.
- Dataset ownership is per account. Team sharing and granular dataset grants are future work.
- Rate limits are fixed per process and keyed by the API’s observed peer address. Behind a shared proxy, callers can share a quota. Shared, identity-aware production limits and operational monitoring are future work.
- The sample and browser presentation use USD. Uploaded amounts must already use a single consistent currency. Currency conversion and multi-currency reporting are future work.
- The assistant recognizes a defined set of analytics intents. Forecasts use historical revenue and weekday features, without holiday, promotion, or external inputs. Anomaly flags are candidates for review.
- Password reset, account email verification, single sign-on, MFA, interactive permission reviews, and production load testing are outside the current implementation.

See [PROJECT_STATUS.md](PROJECT_STATUS.md) for verification results and remaining limitations.

## Resume project description

Built a full-stack business intelligence platform with a responsive Next.js workspace, a FastAPI analytics API, and a portable PostgreSQL/SQLite schema. Implemented file ingestion and data quality checks, filtered SQL KPIs, chronological revenue forecasting, Isolation Forest anomaly detection, K-means customer segmentation, and downloadable business reports. Added automated API and browser verification and reproducible deployment configuration.

Source distributed under the [MIT License](LICENSE).
