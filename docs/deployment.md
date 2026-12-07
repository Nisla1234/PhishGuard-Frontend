# Deployment

Deploy the API first, because the website needs its address.

## 1. Deploy the API on Render

1. Push the repository to GitHub.
2. In Render: **New > Blueprint**, pick the repository. Render reads `render.yaml` and creates `phishguard-api`
   (root directory `backend`, Python 3.13, health check `/health`).
3. When asked for `CORS_ORIGINS`, enter a placeholder for now, e.g. `http://localhost:5173`. You will change it in step 2.
4. Wait for the first deploy, then open `https://<your-service>.onrender.com/health`. Expect `"integrity_verified": true`.

Without the blueprint: **New > Web Service**, root directory `backend`, build command
`pip install -r requirements.txt`, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers`,
environment variable `PYTHON_VERSION=3.13.1`.

**Docker instead** (Render, Railway, Fly.io, Azure Container Apps and others): the `backend/Dockerfile` runs as a
non-root user and listens on `$PORT` (default 8000).

```powershell
cd backend
docker build -t phishguard-api .
docker run -p 8000:8000 -e CORS_ORIGINS=http://localhost:5173 phishguard-api
```

Memory: about 200 MB with both models loaded, which fits Render's free 512 MB instance. Free instances sleep after
15 minutes idle; the first request then takes up to a minute, and the website tells the user it is waking the server.

## 2. Deploy the website on Vercel

1. In Vercel: **Add New > Project**, import the repository.
2. Set **Root Directory** to `frontend`. Vercel detects Vite; `vercel.json` adds the single-page-app rewrite and
   security headers.
3. Under **Environment Variables** add `VITE_API_BASE_URL` = `https://<your-service>.onrender.com` (no trailing slash)
   for Production and Preview.
4. Deploy. Note the site address, e.g. `https://phishguard.vercel.app`.

## 3. Connect them

Back in Render, set `CORS_ORIGINS` to the Vercel address (several addresses are separated by commas):

```
https://phishguard.vercel.app
```

To allow Vercel preview deployments too, set `CORS_ORIGIN_REGEX`, for example `https://phishguard-.*\.vercel\.app`.
Save; Render restarts the service. Reload the website: the top bar should show *Model online, verified*.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Site shows *The API address is not configured* | `VITE_API_BASE_URL` was missing at build time. Add it in Vercel and **redeploy** (Vite bakes it in during the build). |
| Browser console shows a CORS error | The exact site origin is not in `CORS_ORIGINS` (check `https`, no trailing slash). |
| Refreshing `/analysis` on Vercel gives 404 | Root directory is not `frontend`, so `vercel.json` was not used. |
| First check is very slow | Render free instance waking up. Later checks take about 0.1 s. |
| `/health` shows `status: error` | A model file failed its hash check or is missing. Redeploy from the repository; do not replace bundles by hand. |
| Build fails on Render with a scikit-learn error | Python version mismatch. Keep `PYTHON_VERSION=3.13.1`; the bundles were saved with scikit-learn 1.9.1. |
| 429 errors during a demo | Raise `RATE_LIMIT_PER_MINUTE` in Render. |
