# Jebickson BI project status

## Completed

| Scope | Implemented |
| --- | --- |
| Public demo | Landing-page link, anonymous workspace, a dedicated read-only 6,400-row synthetic dataset, scoped search, private-route isolation, and rate limits. The API seeds the dataset at startup after migrations. |
| Executive intelligence | Executive summary, 0–100 health score with visible thresholds, filtered alerts and recommendations, previous-period comparisons, and anomaly and seasonality signals when data is sufficient. |
| Planning | What-if controls for volume, price, cost, discount and operating expenses, modeled baseline comparisons, margin and break-even. Forecasting supports both revenue and recorded profit with chronological holdout metrics. |
| Analytics and reports | Revenue, sales, regional, product profitability, financial, inventory and RFM views. PDF, XLSX and CSV reports use active filters. Demo exports leave no shared report history. |
| Workspace | Ctrl+K search for permitted pages, datasets and records. Dataset comparison, data quality diagnostics, full-screen presentation, light/dark themes, About and System Health. |
| Foundation | Registration, login, roles, dataset ownership, CSV/XLSX/JSON imports, validation, ETL history, notifications and audit logs. |
| Launch configuration | GitHub Actions, Render Blueprint, Vercel project settings, Neon direct-TLS setup, startup migrations, ignored environment files and local databases, and a step-by-step deployment guide. |

## Current verification

| Check | Result |
| --- | --- |
| Locked dependencies and local migration | Python environment synchronized, npm dependencies present, Alembic at `0002 (head)` |
| Backend pytest | 9 passed on SQLite and 9 passed on PostgreSQL 17 |
| Frontend lint, TypeScript, and Next.js production build | Passed |
| Chromium Playwright | 4 passed on SQLite and 4 passed against the production-configured Compose stack |
| Responsive checks | Chromium exercised 390 px mobile, 820 px tablet, and 1440 px desktop |
| Deployment rehearsal | All Compose services healthy, PostgreSQL connected through the frontend, 6,400 synthetic demo rows seeded, and the CORS allow-list accepted the configured origin and rejected an unrelated origin |
| Source publication checks | Credential patterns, environment files, SQLite files, provider link state, and dependency/build folders reviewed before the local commit |

Pytest emitted Starlette's upstream HTTPX TestClient deprecation warning.

## Pending and limitations

- Hosted publishing, cloud migrations, GitHub Actions execution, and verification of both public origins are pending provider setup. The user selected local preparation. Follow [the deployment guide](docs/deployment.md).
- Custom widgets, PWA installation, guided onboarding, a unified activity timeline, and background alert delivery are deferred P2 features. Alerts are computed on demand in Insights.
- The score and recommendations are rule-based. Scenario outputs assume a fixed product mix and are shown in USD. See [assumptions and data definitions](docs/data.md).
- Imports and model runs are synchronous and bounded. Dataset ownership is per account. Rate limits are per process, so callers behind a shared proxy can share a quota. Render Free can take about a minute to wake after inactivity.
