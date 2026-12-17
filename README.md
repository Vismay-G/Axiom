# AXIOM — Equity Valuation Terminal

> **Live Terminal:** [Launch AXIOM on Vercel](https://axiom-dcf.vercel.app)

![React 19](https://img.shields.io/badge/React-19-111113?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-111113?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-111113?style=flat-square&logo=tailwindcss&logoColor=white)
![Vercel](https://img.shields.io/badge/Hosted_on-Vercel-111113?style=flat-square&logo=vercel&logoColor=white)

**AXIOM** is a full-stack equity valuation terminal supporting global markets (NASDAQ, NYSE, LSE, TSE) and Indian equities (NSE `.NS`, BSE `.BO`). It pairs zero-lag client-side DCF and Residual Income modeling with live market data, automated accounting guardrails, and formula-driven `.xlsx` exports.

---

## Interface Preview

| Dark Mode (Default) | Light Mode |
| :---: | :---: |
| ![AXIOM Dark Mode](docs/preview-dark.png) | ![AXIOM Light Mode](docs/preview-light.png) |

---

## Key Capabilities

- **Zero-Lag Interactive Valuation:** Fetches historical financials once per ticker and runs all 5Y/10Y projections, bottom-up WACC updates, EV-to-Equity bridges, and 5×5 sensitivity matrices client-side in TypeScript.
- **Bank & NBFC Accounting Guardrail:** Automatically detects `Financial Services` institutions (e.g., `HDFCBANK.NS`) where standard Free Cash Flow to Firm breaks down, switching to a **Residual Income (Excess Return)** model.
- **Inline-Editable Schedules:** Override any projected Revenue, EBIT, D&A, CapEx, or ΔNWC cell directly in the forecast table, with automatic handling and flagging (`Est.`) for patchy NSE/BSE statement line items.
- **Live Formula Excel Export (`.xlsx`):** Generates a formatted three-sheet workbook (`Assumptions`, `DCF_Model`, `Sensitivity_Matrix`) powered by live Excel formulas (`=NPV(...)`, `=SUM(...)`, cross-sheet cell references) rather than hardcoded values.
- **Zero-Friction Sharing:** Persists workspace state in `localStorage` and encodes active tickers and assumptions into shareable URL links (`?t=RELIANCE.NS&g=...`).

---

## Architecture

| Layer | Stack / Endpoint | Responsibility |
| :--- | :--- | :--- |
| **Frontend** (`src/`) | React 19, TypeScript, Vite, Tailwind v4, Motion, NumberFlow | Multi-column bento terminal, adaptive Dark/Light themes, interactive SVG charts, URL state sync, and 5 offline seed equities |
| `GET /api/search?q=` | Vercel Function (`yahoo-finance2`) | Live autocomplete across NSE, BSE, and global exchanges |
| `GET /api/ticker/[symbol]` | Vercel Function (`yahoo-finance2`) | Live quote, beta, capital structure, and 4–5Y `fundamentalsTimeSeries` with FX normalization & HTTP caching |
| `GET /api/chart/[symbol]` | Vercel Function (`yahoo-finance2`) | Historical OHLCV candles (`1D` to `MAX`) for the interactive Price History modal |
| `POST /api/export-xlsx` | Vercel Function (`exceljs`) | Streams a styled, formula-driven `.xlsx` valuation model |
| `GET /api/health` | Vercel Function | Lightweight runtime health check |

---

## Versioning & Release Policy

AXIOM follows strict Semantic Versioning (`vMAJOR.MINOR.PATCH`). See [AGENTS.md](AGENTS.md) for release rules and [CHANGELOG.md](CHANGELOG.md) for release history.

---

## Valuation Methodology

### Standard Corporate FCFF Engine (`src/engine/dcf.ts`)

$$\text{NOPAT} = \text{EBIT} \times (1 - \text{Tax Rate})$$

$$\text{FCFF} = \text{NOPAT} + \text{D\&A} - \text{CapEx} - \Delta\text{NWC}$$

$$\text{WACC} = \left(\frac{E}{D + E}\right)(R_f + \beta \cdot \text{ERP}) + \left(\frac{D}{D + E}\right)K_d(1 - \text{Tax Rate})$$

$$\text{Terminal Value (Gordon Growth)} = \frac{\text{FCFF}_n \times (1 + g)}{\text{WACC} - g}$$

$$\text{Equity Value} = \text{Enterprise Value} + \text{Cash \& Equivalents} - \text{Total Debt} - \text{Minority Interest} - \text{Preferred Stock}$$

### Financial Institutions — Residual Income Engine (`src/engine/residualIncome.ts`)

$$K_e = R_f + \beta \cdot \text{ERP}$$

$$\text{Excess Return}_t = (\text{ROE} - K_e) \times \text{Beginning Book Value}_t$$

$$\text{Intrinsic Equity Value} = \text{Current Book Value} + \sum_{t=1}^{n} \frac{\text{Excess Return}_t}{(1 + K_e)^t} + \text{PV}(\text{Terminal Excess Return})$$

---

## Local Development

```bash
git clone https://github.com/vismayxy-oss/axiom.git
cd axiom
npm install
npx vercel dev
```

---

## Disclaimer

Market prices and financial statements are sourced from public Yahoo Finance endpoints for educational and analytical purposes only. Nothing in this application constitutes investment advice.
