# Deployment

## Local PostgreSQL with Docker Compose

Start Docker Desktop and run these from the repository root. Stop any local Jebickson BI processes using ports 3000 and 8000 before starting Compose. The generated password uses URL-safe hexadecimal because the Compose stack uses it in a connection URL.

```powershell
$env:POSTGRES_PASSWORD = [guid]::NewGuid().ToString('N')
$env:JWT_SECRET = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
docker compose up --build --wait
Invoke-RestMethod http://127.0.0.1:8000/health
```

Keep the database password stable when reusing the Docker volume. PostgreSQL initializes its password when it first creates the data directory. The backend container applies all migrations before listening. Open the frontend at `http://localhost:3000` and Swagger at `http://127.0.0.1:8000/docs`. To provision an administrator use `docker compose exec backend python -m app.cli create-admin --email admin@example.com --name "BI Administrator"`.

The frontend image runs the traced standalone Next.js output and includes the public and static assets. [Next.js standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)

## Hosted setup

### 1. Publish to a private GitHub repository

From the repository root in PowerShell, sign in with your personal GitHub account and push the prepared `main` branch. The demo site can be public with a private source repository.

```powershell
gh auth login --hostname github.com --git-protocol https --web
gh repo create jebickson/jebicksonbiplatform --private --source=. --remote=origin --push
```

If the destination already exists and is empty, connect it with `git remote add origin https://github.com/jebickson/jebicksonbiplatform.git`, then use `git push -u origin main`. If it already contains commits, review its history before pushing.

### 2. Create a fresh Neon database

In the Neon Console, create a project named `jebicksonbiplatform` on the free plan. Select **Connect**, turn off **Connection pooling**, and copy the connection string. Keep the SSL parameters Neon provides. Enter the string only in Render's `DATABASE_URL` field. A fresh database keeps local accounts, uploaded data, and administrator credentials outside the hosted demo. [Neon connection documentation](https://neon.com/docs/connect/connect-from-any-app)

### 3. Deploy the Render backend

In Render, choose **New → Blueprint**, connect the GitHub repository, and select `main` and the root `render.yaml`. Choose the free plan as declared in the Blueprint. Enter the Neon connection string for `DATABASE_URL`. Enter `https://jebicksonbiplatform.vercel.app` for `CORS_ORIGINS` as the planned frontend origin. Render generates `JWT_SECRET`. The backend runs Alembic migrations, then seeds the public synthetic dataset when `DEMO_ENABLED=true`. Startup is idempotent. After the service is live, copy its actual HTTPS origin and check `/health` for `status: operational` and `engine: postgresql`. [Render Blueprint specification](https://render.com/docs/blueprint-spec)

### 4. Deploy the Vercel frontend

In Vercel, choose **Add New → Project**, import the same repository, set **Root Directory** to `frontend`, and leave the **Next.js** framework preset. Set **Production** environment variable `API_URL` to the Render HTTPS origin, without `/api` or `/health`. Keep Fluid Compute enabled and deploy. Share the stable production domain shown in Vercel. Confirm it opens in a private window without a Vercel sign-in prompt. The app uses its own registration and session cookie. [Vercel monorepos](https://vercel.com/docs/monorepos) · [Vercel Deployment Protection](https://vercel.com/docs/deployment-protection)

### 5. Verify connectivity and CORS

Replace the two example origins below with the actual production origins. If the Vercel domain differs from the planned domain, update Render's `CORS_ORIGINS` to match it and redeploy the API. The value is the exact HTTPS frontend origin, with no trailing slash. The browser calls a same-origin Next.js endpoint, and the proxy calls Render from the server.

```powershell
$api = 'https://YOUR-SERVICE.onrender.com'
$site = 'https://YOUR-PROJECT.vercel.app'
Invoke-RestMethod -Uri "$api/health" -TimeoutSec 100
Invoke-RestMethod -Uri "$site/api/health" -TimeoutSec 100
Invoke-RestMethod -Uri "$site/api/demo/dataset" -TimeoutSec 100 | Select-Object name, synthetic, row_count
$preflight = Invoke-WebRequest -Uri "$api/api/auth/login" -Method Options -Headers @{
    Origin = $site
    'Access-Control-Request-Method' = 'POST'
    'Access-Control-Request-Headers' = 'content-type'
} -UseBasicParsing
if ([string]$preflight.Headers['Access-Control-Allow-Origin'] -ne $site) {
    throw 'Render CORS does not match the Vercel production origin.'
}
```

Both health calls should return `operational` and `postgresql`. Render's free service may take about a minute to wake after inactivity. [Render free-instance startup](https://render.com/articles/do-render-apps-sleep-or-have-cold-starts)

### 6. Verify the public demo and share it

In a private browser window, open the Vercel production domain and select **Explore Live Demo**. Confirm 6,400 matching records, a rendered revenue chart, the executive summary, a working scenario slider, and a download from **Reports**. Check this flow on a phone. In a separate session, register a regular account, sign out, and sign back in to verify the private workspace. Share the Vercel production URL or its `/demo` path. The public demo uses read-only routes over a dedicated synthetic dataset and needs no shared credentials.

The repository is configured for a free Render Blueprint service. Plan limits, available resources, cold starts, and managed database limits depend on the hosting accounts. The application can run entirely against local SQLite.
