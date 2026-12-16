# AXIOM — Institutional DCF & Residual Income Valuation Terminal

**AXIOM** is a full-stack institutional equity valuation terminal supporting global equities (NASDAQ, NYSE, LSE, TSE) and Indian equities (NSE `.NS`, BSE `.BO`) with zero-lag client-side DCF/WACC calculations, automated Bank/NBFC Residual Income modeling, and live formula-driven `.xlsx` exports.

---

## Architecture

- **Frontend (`src/`):** React 19 + TypeScript + Vite + Tailwind CSS v4 + Motion + NumberFlow. Zero-friction `localStorage` persistence, URL query-param model sharing (`?t=RELIANCE.NS&g=...`), Dark/Light Apple-grade themes, and 5 bundled offline seed equities.
- **Vercel Serverless Proxy (`api/`, `vercel.json`):** Web Request/Response edge-safe proxy routes (`/api/search`, `/api/ticker/[symbol]`, `/api/export-xlsx`, `/api/health`) that attach `X-Internal-Proxy-Secret` server-side so the Render backend URL and secret are never exposed to the browser.
- **Render Python Backend (`backend/`, `render.yaml`):** FastAPI + `yfinance` + `openpyxl` + `slowapi` with SQLite/in-memory TTL caching (24h fundamentals, 15m spot price), strict Pydantic validation, and live Excel formula generation (`Assumptions`, `DCF_Model`, `Sensitivity_Matrix`).

---

## Valuation Math

### Standard Corporate FCFF Engine (`src/engine/dcf.ts`)
- $\text{NOPAT} = \text{EBIT} \times (1 - \text{TaxRate})$
- $\text{FCFF} = \text{NOPAT} + \text{D\&A} - \text{CapEx} - \Delta\text{NWC}$
- $\text{WACC} = \left(\frac{E}{D+E}\right)(R_f + \beta \cdot \text{ERP}) + \left(\frac{D}{D+E}\right) K_d (1 - T)$
- Terminal Value supports **Gordon Growth** ($\frac{\text{FCFF}_n(1+g)}{\text{WACC}-g}$) and **Exit EV/EBITDA Multiple**.

### Bank / NBFC Residual Income Guardrail (`src/engine/residualIncome.ts`)
- Automatically activated when `sector` or `industry` matches Financial Services, Banking, NBFC, or Insurance (e.g., `HDFCBANK.NS`).
- $\text{Cost of Equity } (K_e) = R_f + \beta \cdot \text{ERP}$
- $\text{Excess Return}_t = (\text{ROE} - K_e) \times \text{Beginning Book Value}_t$
- $\text{Intrinsic Equity Value} = \text{Current Book Value} + \sum \text{PV}(\text{Excess Returns}) + \text{PV}(\text{Terminal Excess Return})$

---

## Local Development

```bash
# 1. Frontend
npm install
npm run dev

# 2. Backend (in a separate terminal)
cd backend
pip install -r requirements.txt
set INTERNAL_PROXY_SECRET=local-dev-secret
uvicorn main:app --reload --port 8000
```

---

## Deployment (GitHub → Render → Vercel)

1. **GitHub:** Push repository to GitHub (never commit `.env*` or `*.db`).
2. **Render (`render.yaml`):** Deploy Blueprint on Render (`backend/`), set `INTERNAL_PROXY_SECRET` to a random 64-char secret, and copy the live `https://*.onrender.com` URL.
3. **Vercel (`api/`, `vercel.json`):** Import repository in Vercel (root directory), set `RENDER_BACKEND_URL` and `INTERNAL_PROXY_SECRET` in Vercel Environment Variables, and deploy to production.
