# AXIOM — Multi-Asset Valuation, Portfolio & Market Intelligence Terminal

> **Live Web App:** [axiom-dcf.vercel.app](https://axiom-dcf.vercel.app) · **Latest Release:** [v3.9.0](https://github.com/Vismay-G/Axiom/releases/tag/v3.9.0) · **Android APK:** [Axiom-v3.0.0.apk (TWA)](https://github.com/Vismay-G/Axiom/releases/download/v3.0.0/Axiom-v3.0.0.apk)

![Release v3.9.0](https://img.shields.io/badge/Release-v3.9.0-111113?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-111113?style=flat-square&logo=react&logoColor=white)
![TypeScript 5](https://img.shields.io/badge/TypeScript-5-111113?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-111113?style=flat-square&logo=tailwindcss&logoColor=white)
![Vercel](https://img.shields.io/badge/Hosted_on-Vercel-111113?style=flat-square&logo=vercel&logoColor=white)
![License MIT](https://img.shields.io/badge/License-MIT-111113?style=flat-square)

**AXIOM** is an integrated, local-first financial research, intrinsic valuation, portfolio tracking, mutual fund analytics, market intelligence, and investment calendar platform for **Indian equities (`NSE` / `BSE`)**, **global equities**, **AMFI mutual funds & ETFs**, and **cryptocurrencies**. Available as a responsive web app, installable PWA, and full-screen Android TWA (`app.axiom.terminal`).

---

## Core Workspaces & Features

### 1. Research Terminal & Snapshot
- **Snapshot Mode:** Fast 30-second investment briefing with unified asset header, interactive price history chart, rule-based strengths/risks checks, key statistics, provenance status, and asset headlines.
- **Terminal Mode:** Two-column modeling workspace with **Overview**, **Analysis**, **Forecast**, **Peers**, and **News** views across Indian Stocks, Foreign Stocks, Mutual Funds, and Crypto.
- **Financial Data & Peers:** Live quotes, 4–5 year financial statement series, FX normalization, banking-specific ratios, and industry-classified peer comparison tables with custom peer hydration.
- **Cryptocurrency Research:** Spot price, market cap, FDV, circulating/max supply dilution, volume, and ATH drawdown scenarios.

### 2. Valuation & Forecasting
- **Auto-Routed Models:** Corporate operating companies use **FCFF DCF**; Banks/NBFCs use **Residual Income**; ETFs/funds display non-DCF notices.
- **Analytical Workbench:**
  - **Reverse DCF / Reverse Residual Income** solving for market-implied revenue growth or sustained ROE.
  - **Bear / Base / Bull Scenario Analysis** with editable weights and probability-weighted fair value.
  - **Configurable Sensitivity Matrix** (`3×3`, `5×5`, `7×7`) with fair-value and upside/downside views.
  - **Interactive Tornado Chart** ranking key valuation drivers by absolute swing.
- **Overrides, Sharing & Export:** Contextual forecast-table numeric overrides, shareable model deep links, and formula-driven `.xlsx` workbook exports (`exceljs`).

### 3. Portfolio Management & Analytics
- **Local-First Multi-Asset Ledger:** IndexedDB storage supporting Indian/global equities, ETFs, AMFI mutual funds, and crypto across isolated broker accounts (`FIFO` lot accounting).
- **Statement Imports & Reconciliation:** Parse Excel (`.xlsx`, `.xls`), CSV/TSV, verified Zerodha equity headers, mapped broker files (Groww, Upstox, Angel One), CAS PDFs, and AMC monthly portfolio disclosures on-device with duplicate detection and import batch rollback.
- **Performance, Risk & Attribution:** Period-scoped `TWR` and `XIRR` (holdings-only or cash-ledger modes), benchmark comparisons (`^NSEI`, `^GSPC`, crypto, gold futures, or weighted blends), drawdown curves, rolling returns, historical VaR, correlation matrices, asset/sector allocation, and daily contribution attribution.
- **Encrypted Backups:** Password-encrypted local backup/restore archives (`More → Backup portfolio`).

### 4. Investment Sandbox & Virtual Portfolios
- **Isolated Virtual Ledgers:** Separate IndexedDB store with eight disclosed demo investor profiles kept strictly outside real portfolios and backups.
- **Historical Simulation & SIP Engine:** Multi-asset backtesting with lump sums, recurring SIPs, annual step-ups, scheduled deposits, partial exits, fee/stamp-duty modeling, and full daily history retrieval.
- **Paper Trading & Time Travel:** Manual paper orders (limit/stop rules evaluated against eligible later closes) and price-only historical replay clocks isolated from live data.

### 5. Ticker & Market Intelligence
- **Market Overview & Pulse:** Global indices, BTC/ETH (with CoinGecko market cap & dominance when available), commodities, USD/INR, universe breadth, and deterministic Daily Market Briefs.
- **News Engine 2.0 & Activity Scoring:** Multi-category classification, story clustering/deduplication, ambiguous-symbol mapping guards with local overrides, contextual rule-based sentiment (`-100` to `+100`), directional-independent Activity Score, sector heatmaps, movers, watchlist/portfolio intelligence, configurable Global Ticker Strip, and local alerts.

### 6. Mutual Fund Intelligence
- **Discovery & Terminal:** Live AMFI scheme search/screening with Direct/Regular, Growth/IDCW, and structure filters, plus **Overview**, **Performance**, **Holdings**, **Risk**, **SIP Analysis**, **Expenses**, **Management**, **Compare**, **Changes**, and **News** views.
- **Overlap & Look-Through Exposure:** Pairwise `Σ min(weight A, weight B)` portfolio overlap calculator across 2–10 funds, recursive Fund-of-Funds/ETF look-through exposure inside Portfolio, Direct vs. Regular TER drag analysis, and fund-level historical SIP backtesting.

### 7. Investment Calendar & Income Intelligence *(New in v3.9.0)*
- **Dedicated Calendar Workspace:** Eight internal tabs — **Overview**, **Calendar**, **Income**, **Corporate Actions**, **Earnings**, **Economic Events**, **Recurring**, and **Forecast** — with global market, portfolio, currency, and timezone filters persisted locally.
- **Interactive Financial Calendar:** **Month**, **Week**, **Day**, **Agenda**, and **Annual** views with search, category filters, `+N more` overflow, lifecycle-stage display (ex-date, record date, payment date without duplicating transactions), mobile semantic dot indicators, and a contextual event detail drawer linking to Terminal, News, Virtual Portfolios, Reminders, and `.ics` export.
- **Dividend Calendar & Historical Entitlement:** Replays ledger history per account prior to market-specific ex-date cutoffs (`T+1` India since Jan 2023; `T+1` US since May 28, 2024), preserving eligibility after subsequent sales and never marking overdue payouts as received without a recorded receipt. Distinguishes Trailing Yield, Forward Yield, and split-adjusted Yield on Cost without auto-annualizing special dividends.
- **Income Analytics & Forecasting:** Strict income classification (excluding deposits, withdrawals, redemptions, and principal repayments), gross/withholding/net separation, `1M–MAX` breakdowns across 9 dimensions, Conservative/Base/Optimistic passive income projections (zero double-counting of confirmed Year 1 payouts), 4-way **DRIP Reinvestment Simulator** (whole-share residual cash + XIRR), and custom **Income Goals**.
- **Corporate Actions, Earnings & Macro:** Expandable split/bonus/rights/buyback impact previews with duplicate-accounting safeguards, quarterly earnings tables with honest surprise calculations, and verified central bank RSS releases (Federal Reserve, RBI, ECB) plus macro news with origin/local timezone conversion and an Indicator Guide.
- **Recurring Schedules, Funding Calendar & Exports:** Mutual fund SIP, equity/ETF/crypto DCA, deposit, SWP, and STP tracking with annual step-ups, pause/resume/skip controls, monthly cash shortfall detection, local personal reminders with quiet hours, RFC 5545 `.ics` export, and formula-safe `.csv` export.

---

## Application Screenshots

> Captured directly from AXIOM `v3.9.0` at `1440×900` using demo portfolios and public market data (zero private user records).

| Snapshot Briefing (Light) | Valuation Terminal (Light) |
| :---: | :---: |
| ![AXIOM Snapshot Briefing](docs/screenshots/terminal-overview.png) | ![AXIOM Valuation Terminal](docs/screenshots/valuation-workspace.png) |

| Calendar Overview (Light) | Calendar Grid (Dark) |
| :---: | :---: |
| ![AXIOM Calendar Overview](docs/screenshots/calendar-overview.png) | ![AXIOM Calendar Dark Mode](docs/screenshots/calendar-dark.png) |

| Income Analytics (Light) | Ticker Market Intelligence |
| :---: | :---: |
| ![AXIOM Income Analytics](docs/screenshots/income-analytics.png) | ![AXIOM Ticker Market Intelligence](docs/screenshots/ticker-intelligence.png) |

| Portfolio Performance (Virtual Demo) | Investment Simulator (Virtual Demo) |
| :---: | :---: |
| ![AXIOM Portfolio Performance](docs/screenshots/portfolio-performance.png) | ![AXIOM Investment Simulator](docs/screenshots/investment-simulator.png) |

| Mutual Fund Overlap Calculator |
| :---: |
| ![AXIOM Mutual Fund Overlap](docs/screenshots/mutual-fund-overlap.png) |

---

## Technology Stack

| Category | Verified Packages / Services |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5, Vite 6, Tailwind CSS v4, Motion (`motion`), `@number-flow/react`, `@floating-ui/react`, `lucide-react` |
| **Financial Math & Parsing** | `decimal.js`, `exceljs`, `xlsx`, `papaparse`, `pdfjs-dist` |
| **Client Storage** | IndexedDB (`idb`) for real/virtual portfolios and MF disclosures; `localStorage` for workspace preferences, watchlists, reminders, and alert history |
| **Backend & Hosting** | Vercel Serverless Functions (`api/*.ts`), `yahoo-finance2`, `api.mfapi.in`, public RSS feeds, CoinGecko (public stats where available) |
| **Testing & Tooling** | Vitest 3, `fake-indexeddb`, `playwright-core`, Prettier 3 |
| **Mobile Packaging** | Web App Manifest (`manifest.webmanifest`), Service Worker (`sw.js`), Digital Asset Links, Android TWA (`app.axiom.terminal`) |

### Serverless API Routes (`api/`)

| Endpoint | Purpose |
| :--- | :--- |
| `GET /api/search` | Cross-market and workspace-scoped ticker/fund search |
| `GET /api/ticker/[symbol]` | Quotes, fundamentals, capital structure, and FX-normalized series |
| `GET /api/peers` | Competitor discovery, TTM ratios, and custom peer hydration |
| `GET /api/chart/[symbol]` | Historical OHLCV candles (`1D`–`MAX`) |
| `GET /api/prices` | Daily closes, FX pairs, and split metadata for ledger replay |
| `GET /api/mf` | AMFI catalog search and full daily NAV histories |
| `GET /api/crypto/[symbol]` | Crypto spot price, market cap, FDV, supply, and ATH metrics |
| `GET /api/news` | Regional and asset-scoped financial headlines |
| `GET /api/movers` | Gainers/losers screeners and universe quotes |
| `GET /api/market-intel` | Cached market indicators, sectors, Ticker 2.0 events, and Calendar dividends/splits/earnings/central bank RSS releases (`mode=calendar-symbols`, `mode=calendar-economic`) |
| `POST /api/export-xlsx` | Formula-driven `.xlsx` valuation workbook generation |
| `GET /api/health` | Runtime health check |

---

## Installation & Local Development

### Prerequisites
- **Node.js** 20+ (recommended) and `npm`
- **Git**

### Setup & Commands

```bash
git clone https://github.com/Vismay-G/Axiom.git
cd Axiom
npm install
npm run dev
```

Verification commands:

```bash
# Type-check frontend
npx tsc --noEmit

# Run all unit, integration, and financial regression tests
npm test

# Production build
npm run build

# Preview production build locally
npm run preview
```

> **Note:** No separate `lint` script is currently configured in `package.json`; formatting is supported via `npx prettier --check .`.

---

## Environment Variables

AXIOM operates with zero paid LLM or market-data API keys.

| Variable | Purpose | Required | Availability |
| :--- | :--- | :--- | :--- |
| `VERCEL_OIDC_TOKEN` | Managed automatically by Vercel CLI for linked environments | No | Local/Vercel runtime |
| `AXIOM_DISCLOSURE` | Optional path to a local AMC disclosure file when running `disclosure.test` | No | Local test only |

---

## Data Sources & Methodology

- **Equity Quotes, Statements, Splits, Dividends & Earnings:** `yahoo-finance2` (quotes may be delayed; payment dates, record dates, bonus/rights/buyback terms, and crypto unlocks are shown as unavailable when absent and support manual entry).
- **Mutual Funds:** Public `api.mfapi.in` / AMFI NAV histories and user-imported local AMC monthly disclosures (`.xlsx`, `.xls`, `.csv`, `.tsv`, text `.pdf`).
- **News & Economic Events:** Public RSS feeds (`Federal Reserve`, `RBI`, `ECB`, `Economic Times`, `Mint Markets`, `Cointelegraph`, `CoinDesk`, Google News macro queries) and Yahoo search feeds. Official central bank feeds provide verified releases without fabricating unconfirmed future consensus prints.
- **Core Methodologies:**
  - **Valuation:** Corporate `FCFF` (`NOPAT + D&A - CapEx - ΔNWC`, discounted at `WACC`) and Bank/NBFC `Residual Income` (`(ROE - Ke) × Beginning Book Value`).
  - **Portfolio Returns:** Geometric daily `TWR` and Newton/bisection `XIRR` over `days / 365` with decimal `FIFO` lot isolation per account.
  - **Portfolio Overlap & Look-Through:** Pairwise ISIN-verified `Σ min(weight A, weight B)` overlap and recursive Fund-of-Funds/ETF expansion with cycle protection.
  - **Dividend Entitlement & Income Forecasts:** Chronological ledger replay prior to ex-date cutoffs; confirmed Year 1 payouts subtracted from run-rate extrapolation to prevent double-counting.
  - **Activity Scoring:** Direction-independent composite (`Momentum 25%`, `Rel. Volume 20%`, `News 20%`, `Benchmark-Rel 15%`, `Material Event 10%`, `Sector-Rel 10%`) paired with evidence-quality confidence.

---

## Privacy & Security

- **Local-First Ledgers:** Real portfolios, virtual portfolios, imported statements, personal reminders, income records, and alert histories stay on your device (`IndexedDB` / `localStorage`). No cloud sync or external account login exists.
- **Minimal External Requests:** API calls transmit only public identifiers (ticker symbols, AMFI codes, FX pairs, search terms) — never holdings, quantities, balances, broker aliases, or uploaded files.
- **Client-Side File Parsing:** Excel, CSV, and password-protected CAS PDF parsing occurs strictly inside the browser.
- **Backups & Persistence:** Clearing browser/site data deletes local portfolios. Use encrypted `.axiom` backups for real ledgers; lost backup passwords cannot be recovered. Exported `.xlsx`, `.csv`, and `.ics` files are unencrypted and omit sensitive account details by default.

---

## Release History

See [CHANGELOG.md](CHANGELOG.md) and [GitHub Releases](https://github.com/Vismay-G/Axiom/releases) for full notes.

| Version | Highlights |
| :--- | :--- |
| **[v3.9.0](https://github.com/Vismay-G/Axiom/releases/tag/v3.9.0)** | Investment Calendar & Income Intelligence (dividends, entitlements, corporate actions, earnings, macro, recurring SIP funding, DRIP, goals, `.ics`/`.csv` export) |
| **[v3.8.0](https://github.com/Vismay-G/Axiom/releases/tag/v3.8.0)** | Mutual Fund Intelligence & Portfolio Overlap (AMFI screener, holdings disclosures, overlap heatmap, look-through exposure, Direct vs. Regular) |
| **[v3.7.0](https://github.com/Vismay-G/Axiom/releases/tag/v3.7.0)** | Ticker 2.0 & Market Intelligence (News Engine 2.0, sentiment, trending activity score, movers, sectors, alerts, global ticker strip) |
| **[v3.6.0](https://github.com/Vismay-G/Axiom/releases/tag/v3.6.0)** | Investment Sandbox & Historical Simulation (virtual portfolios, 8 demo profiles, SIP engine, paper trading, Time Travel) |
| **[v3.5.0](https://github.com/Vismay-G/Axiom/releases/tag/v3.5.0)** | Portfolio Intelligence & Risk Analytics (TWR, benchmarks, drawdowns, correlations, VaR, attribution) |
| **[v3.4.1](https://github.com/Vismay-G/Axiom/releases/tag/v3.4.1)** | Local CAS PDF imports and dated holdings reconciliation |
| **[v3.3.1](https://github.com/Vismay-G/Axiom/releases/tag/v3.3.1)** | Intelligent Excel imports, security matching, and fund disclosure reconciliation |
| **[v3.3.0](https://github.com/Vismay-G/Axiom/releases/tag/v3.3.0)** | Local multi-asset Portfolio Management ledger, XIRR, and broker imports |
| **[v3.2.0](https://github.com/Vismay-G/Axiom/releases/tag/v3.2.0)** | Analytical Workbench (Reverse DCF, Scenarios, Sensitivity Matrix, Tornado) & real peer comparisons |
| **[v3.1.0](https://github.com/Vismay-G/Axiom/releases/tag/v3.1.0)** | AXIOM Snapshot experience and unified collapsible sidebar |
| **[v3.0.0](https://github.com/Vismay-G/Axiom/releases/tag/v3.0.0)** | Installable PWA and signed Android TWA APK |

---

## Acknowledgments & License

The portfolio ledger architecture is original TypeScript; [Chavanni](https://github.com/shantanugoel/chavanni) was reviewed for ledger and Zerodha CSV import design reference (no application source code was copied).

Licensed under the [MIT License](LICENSE).

---

## Financial Disclaimer

AXIOM provides financial data, valuation models, simulations, and event calendars for educational and research purposes only. Market quotes, NAVs, corporate actions, and macro feeds may be delayed, revised, or incomplete. Virtual portfolios use simulated capital. Historical performance does not guarantee future results, forecasts depend strictly on user assumptions, and AXIOM does not execute real brokerage orders or constitute investment advice.
