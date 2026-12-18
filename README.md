# StatSense AI
### From Statistical Theory to Intelligent Predictions

A full-stack B.Sc. Computer Science (Data Science II) analytics, hypothesis testing, and predictive modeling platform built with React, TypeScript, Tailwind CSS, Recharts, Express/Vercel Serverless Functions, SQLite, and Gemini AI.

## Project Folder Structure

```
.
├── api/                               # Vercel Serverless Functions (Node.js runtime)
│   ├── ai/chat.ts                     # Server-side Gemini API proxy (reads GEMINI_API_KEY from env)
│   ├── datasets.ts                    # Serverless dataset endpoints
│   ├── datasets/[id].ts               # Dataset update/delete handler
│   ├── history.ts                     # Serverless analysis history endpoint
│   ├── health.ts                      # Runtime capability check
│   └── practicals/run.ts              # Honest serverless notice for Python execution
├── server.ts                          # Local/Full-stack Express server + SQLite + Python 3.11 runner
├── server/
│   ├── db.ts                          # Parameterized node:sqlite storage
│   └── sqlite.d.ts                    # TypeScript ambient module definition for node:sqlite
├── python_backend/                    # Standalone FastAPI + Pandas + NumPy + SciPy + Scikit-learn service
│   ├── main.py                        # FastAPI routes
│   ├── stat_engine.py                 # SciPy & Scikit-learn statistical/ML pipelines
│   ├── database.py                    # SQLAlchemy models (SQLite dev / PostgreSQL production)
│   └── requirements.txt               # Python package dependencies
├── src/
│   ├── App.tsx                        # Main 12-module workspace with SPA path routing
│   ├── lib/api.ts                     # Configurable backend base URL (VITE_API_BASE_URL)
│   ├── engine/                        # Verified mathematical & ML engines
│   └── components/                    # 12 interactive laboratory views
├── vercel.json                        # Vercel Vite build + SPA fallback + API rewrites
├── .env.example                       # Safe environment variable template (no real secrets)
└── tests/verify_engine.ts             # Automated mathematical & functional verification suite
```

## Security & Secret Hygiene

- `GEMINI_API_KEY` is read strictly on the server (`server.ts` and `api/ai/chat.ts`) via `process.env.GEMINI_API_KEY` and is never bundled into frontend JavaScript or prefixed with `VITE_`.
- `.env` and `.env.*` files are excluded via `.gitignore` (only `.env.example` is tracked).
- Uploaded CSV files are parsed strictly as inert data and never executed.

## Deploying to Vercel

1. Push the repository to GitHub (ensure `.env` is not committed).
2. Import the repository into Vercel with:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **Install Command**: `npm install`
3. Add `GEMINI_API_KEY` in **Vercel Project Settings → Environment Variables** (Serverless functions read it automatically).
4. Optional: If deploying `python_backend/` separately (e.g. Render or Railway) for live SciPy/Pandas endpoints, set `VITE_API_BASE_URL` in Vercel to that service URL.

## Local Development & Testing

```bash
npm install
npm run dev
npx tsx --test tests/verify_engine.ts
npm run lint
npm run build
```
