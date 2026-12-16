# AXIOM — Institutional DCF & Residual Income Valuation Terminal

**AXIOM** is a full-stack institutional equity valuation terminal supporting global equities (NASDAQ, NYSE, LSE, TSE) and Indian equities (NSE `.NS`, BSE `.BO`) with zero-lag client-side DCF/WACC calculations, automated Bank/NBFC Residual Income modeling, and live formula-driven `.xlsx` exports — hosted 100% on **Vercel** with zero external backends.

---

## Architecture

- **Frontend (`src/`):** React 19 + TypeScript + Vite + Tailwind CSS v4 + Motion + NumberFlow. Zero-friction `localStorage` persistence, URL query-param model sharing (`?t=RELIANCE.NS&g=...`), Dark/Light Apple-grade themes, and 5 bundled offline seed equities.
- **Vercel Serverless Functions (`api/`, `vercel.json`):**
  - `GET /api/health` — Returns `{ status: "ok", runtime: "vercel" }`.
  - `GET /api/search?q=...` — Live global + NSE/BSE equity autocomplete via `yahoo-finance2` `.search()`.
  - `GET /api/ticker/[symbol]` — Live quote, sector/industry, diluted shares, cash, debt, beta, and 4–5 years of historical statements via `yahoo-finance2` (`quote`, `quoteSummary`, `fundamentalsTimeSeries`) with automatic `financialCurrency` FX conversion, patchy NSE/BSE estimation tags (`Est.`), and in-memory + HTTP `Cache-Control` caching.
  - `POST /api/export-xlsx` — Generates and streams a styled `.xlsx` workbook (`Assumptions`, `DCF_Model`, `Sensitivity_Matrix`) via `exceljs` using 100% live Excel formulas (`=NPV(...)`, `=SUM(...)`, cross-sheet cell references).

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

## Local Development & Deployment

```bash
# Install dependencies
npm install

# Run frontend + serverless API locally via Vercel CLI
vercel dev

# Run unit tests & production build
npm test
npm run build

# Deploy to production on Vercel Hobby
vercel --prod
```
