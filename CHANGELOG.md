# Changelog

All notable changes to **AXIOM** follow Semantic Versioning (`vMAJOR.MINOR.PATCH`). See [AGENTS.md](AGENTS.md) for release and versioning rules.

---

## [1.0.3] — 2026-12-17

Patch release adding custom AXIOM browser favicons, Apple Touch icon, and matching in-app header brand logo.

### Added
- **Custom AXIOM Brand & Favicon Assets (`public/`):** Added centered `public/logo.png` (`512×512`), `public/apple-touch-icon.png` (`180×180` rounded on `#111113`), `public/favicon-32x32.png` (`32×32`), and razor-sharp vector `public/favicon.svg` (curvy white `A` monogram with emerald `#10B981` growth trend line on a `#111113` rounded-square badge).

### Changed
- **HTML Favicon & Header Brand Mark (`index.html`, `src/components/TopCommandBar.tsx`):** Wired `<link rel="icon">`, `<link rel="apple-touch-icon">`, and `<meta name="theme-color" content="#111113" />` into `index.html`, and replaced the placeholder dot in the top-left `AXIOM` header badge with the matching `#111113` `rounded-xl` AXIOM logo mark.

---

## [1.0.2] — 2026-12-17

Patch release making Light Mode the default theme for new sessions and fixing Watchlist rapid multi-item removal collisions.

### Changed
- **Light Mode Default Theme (`index.html`, `src/index.css`, `src/services/storage.ts`, `src/App.tsx`):** Updated the initial `<html>` theme, CSS `:root` defaults, pre-hydration storage script, and persisted state defaults so first-time visitors boot directly into Light Mode with zero dark flash, while preserving Dark Mode's locked obsidian palette and `localStorage` user theme persistence when toggled.

### Fixed
- **Watchlist Rapid Multi-Remove Overlap & Exit Animation (`src/components/TrackedEquitiesCard.tsx`, `src/App.tsx`):** Replaced container `space-y-*` + `layout` spring exits with a two-layer `WatchlistRow` wrapper inside `<AnimatePresence initial={false}>` (`overflow-hidden`, `pointer-events-none` on exit, crisp `0.18s` `height: 0` collapse, and synchronous ref-guarded functional state updates) so back-to-back removals never collide, leave lingering `×` buttons, or corrupt the active ticker or Undo toast.

---

## [1.0.1] — 2026-12-17

Patch release improving pill hover contrast, Watchlist management, and diagnostic readability.

### Fixed
- **Active Pill & `TermPopover` Hover Contrast:** Removed hardcoded dark hover text overrides on `TermLabel` (`TermPopover.tsx`) and active `layoutId` pills (`Gordon Growth` / `Terminal Multiple (EV/EBITDA)`, `5Y` / `10Y`, `Learn`, `Copilot`, `Explain in Plain English`, timeframe pills), preserving crisp contrast in both Light (`#111113` + white text) and Dark modes, and tidied `Terminal Multiple (EV/EBITDA)` vertical centering.

### Added
- **Watchlist Item Removal & Undo (`TrackedEquitiesCard.tsx`, `SearchModal.tsx`, `App.tsx`):** Added hover-reveal circular `×` remove buttons on Watchlist cards with smooth `AnimatePresence` + `layout` collapse, automatic active-ticker fallback, `localStorage` persistence (`removedSeedSymbols`), a 4-second `Removed [TICKER] — Undo` toast, a single-item guard, and a `"Reset defaults"` button in the `+ Add` search modal.

### Changed
- **Clearer `Industry Model Check` Badges (`DiagnosticsStrip.tsx`, `glossary.ts`):** Renamed status pills to `CORPORATE CASH FLOW`, `BANK EQUITY MODEL`, and `ETF / FUND (NO DCF)`, and wired an `Industry Model` hover popover explaining when FCFF, Bank Equity Return, or ETF guardrails apply.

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
