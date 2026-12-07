# Running PhishGuard on Windows (PowerShell)

Every command below is for Windows PowerShell. No Unix shell is needed.

## 1. Install the tools (once)

1. **Python 3.13**: download from https://www.python.org/downloads/ and tick *Add python.exe to PATH* during setup.
   Check: `py -3.13 --version`
2. **Node.js 22 LTS**: download from https://nodejs.org/. Check: `node --version` and `npm --version`
3. **Git** (to push to GitHub): https://git-scm.com/download/win

If PowerShell refuses to run the virtual-environment script, allow local scripts for your user once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## 2. Start the API

```powershell
cd C:\path\to\phishguard\backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

Leave this window open. In a browser, open http://127.0.0.1:8000/health. You should see `"status":"ok"` and
`"integrity_verified":true`. Swagger is at http://127.0.0.1:8000/docs.

## 3. Start the website

Open a **second** PowerShell window:

```powershell
cd C:\path\to\phishguard\frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:5173. The green dot in the top bar says *Model online, verified* when the site can reach the API.

## 4. Run the tests

```powershell
cd C:\path\to\phishguard\backend
.\.venv\Scripts\Activate.ps1
python -m pytest -q
```

Expected: `29 passed`. The parity tests take about a minute.

## 5. Build the website for production (optional check)

```powershell
cd C:\path\to\phishguard\frontend
$env:VITE_API_BASE_URL = "http://127.0.0.1:8000"
npm run build
npm run preview
```

Open http://localhost:4173. Remove the variable afterwards with `Remove-Item Env:VITE_API_BASE_URL`.

## 6. Put the project on GitHub

```powershell
cd C:\path\to\phishguard
git init
git add .
git commit -m "PhishGuard web application"
git branch -M main
git remote add origin https://github.com/<your-username>/phishguard.git
git push -u origin main
```

`.gitignore` already keeps out `node_modules`, virtual environments, `.env` files and raw datasets. The two model bundles
(0.4 MB and 2.9 MB) are committed on purpose because the API needs them.

## Common problems

| Message | Fix |
|---|---|
| `py : The term 'py' is not recognized` | Reinstall Python with *Add to PATH*, or use `python` instead of `py -3.13`. |
| `Activate.ps1 cannot be loaded because running scripts is disabled` | Run the `Set-ExecutionPolicy` command in step 1. |
| `Address already in use` on port 8000 | Another API is running. Close it, or start with `--port 8001` and set `VITE_API_BASE_URL=http://127.0.0.1:8001` in `.env.local`. |
| Site says *Model offline* | The API window is closed or crashed. Check its output, then reload the page. |
| Site says *Can't reach the analysis server* and the API is running | The site's address is missing from `CORS_ORIGINS`. Locally, use http://localhost:5173 exactly. |
| `Integrity check failed` in `/health` | A model file was changed or corrupted. Restore `backend/models` from the repository. |
