# Changelog

All notable changes to **AXIOM** follow Semantic Versioning (`vMAJOR.MINOR.PATCH`). See [AGENTS.md](AGENTS.md) for release and versioning rules.

---

## [1.0.0] — 2026-12-17

Initial production release of the **AXIOM** institutional equity valuation terminal on Vercel (`https://axiom-dcf.vercel.app`).

### Valuation Engines & Financial Modeling
- **Client-Side Corporate FCFF Engine (`src/engine/dcf.ts`):** Zero-lag 5Y/10Y Unlevered Free Cash Flow projections (`EBIT (1 - t) [NOPAT]`, `Depreciation & Amortization`, `CapEx`, `ΔNWC`), Gordon Growth & Terminal Multiple (`EV/EBITDA`) modes, EV-to-Equity Bridge, and 5×5 `WACC` vs `Terminal g` Sensitivity Matrix.
- **Bank & NBFC Residual Income Guardrail (`src/engine/residualIncome.ts`):** Automatically switches Financial Services, Banking, NBFC, and Insurance tickers (`HDFCBANK.NS`) to Excess Return / Residual Income valuation (`ROE` vs `Ke`).
- **Bottom-Up WACC Builder (`src/engine/wacc.ts`):** Live CAPM Cost of Equity (`Ke = Rf + β × ERP`) and after-tax Cost of Debt weighting with interactive Sovereign 5Y/10Y yields.
- **ETF / Fund Guardrail:** Detects ETFs and Mutual Funds (`quoteType === "ETF" | "MUTUALFUND"`) in Diagnostics and Copilot, steering users to market price history instead of corporate cash-flow valuation.

### Live Global + NSE/BSE Market Data & Exports
- **Native Vercel Serverless API (`api/`):**
  - `GET /api/search`: Live autocomplete across NSE, BSE, NASDAQ, NYSE, LSE, TSX, and TSE via `yahoo-finance2`.
  - `GET /api/ticker/[symbol]`: Quote, profile, capital structure, and multi-year `fundamentalsTimeSeries` with cross-currency (`financialCurrency`) normalization, low-rate terminal growth clamping, patchy-statement `Est.` tags, and HTTP caching.
  - `GET /api/chart/[symbol]`: Historical OHLCV price candles (`1D`, `1W`, `1M`, `6M`, `1Y`, `5Y`, `MAX`) powering the interactive Price History Modal.
  - `POST /api/export-xlsx`: Generates styled 3-sheet workbooks (`Assumptions`, `DCF_Model`, `Sensitivity_Matrix`) via `exceljs` with live Excel formulas, pre-computed numeric cached results (Protected-View-safe), and `fullCalcOnLoad`.
  - `GET /api/health`: Runtime status endpoint.

### Interface, Education & UX
- **Zero-Friction Terminal:** Direct dashboard entry, `localStorage` persistence, URL query-param model sharing (`?t=RELIANCE.NS&g=...`), 5 offline seed equities, and inline-editable schedule overrides with 650ms downstream ripple highlight.
- **Adaptive Dark & Light Themes:** Obsidian Dark Mode default and zero-blue elevated Light Mode toggle (`#F2F4F7` / `#FFFFFF` / `#111113`), Watchlist inline SVG sparklines, and emerald/crimson financial signals.
- **Interactive Price History Modal:** Clicking any Watchlist sparkline opens a timeframe-switchable OHLCV area chart with magnetic scrubbing and an `"Overlay Fair Value"` toggle.
- **Beginner Education Layer:** Optional `Learn Mode` toggle, `@floating-ui/react` concept cards for 19 Mumbai University / B.Com / institutional finance terms (with `hoverOnly` control priority on buttons/tabs), live slider delta badges & intuition hints, and **Axiom Copilot** featuring an Entry Signal Verdict, *What's Good vs. What's Bad* scorecard, 4-block plain-English breakdown, and track-aligned Valuation Football Field.
