# AXIOM — Financial Research & Investment Intelligence

> **Live Web App:** [axiom-dcf.vercel.app](https://axiom-dcf.vercel.app) · **Latest Release:** [v4.0.0](https://github.com/Vismay-G/Axiom/releases/tag/v4.0.0) · **Android APK:** [Axiom-v3.0.0.apk (TWA)](https://github.com/Vismay-G/Axiom/releases/download/v3.0.0/Axiom-v3.0.0.apk)

![Release v4.0.0](https://img.shields.io/badge/Release-v4.0.0-111113?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-111113?style=flat-square&logo=react&logoColor=white)
![TypeScript 5](https://img.shields.io/badge/TypeScript-5-111113?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-111113?style=flat-square&logo=tailwindcss&logoColor=white)
![Vercel](https://img.shields.io/badge/Hosted_on-Vercel-111113?style=flat-square&logo=vercel&logoColor=white)
![License MIT](https://img.shields.io/badge/License-MIT-111113?style=flat-square)

**AXIOM** is a local-first **Financial Research & Investment Intelligence** terminal for **Indian equities (`NSE` / `BSE`)**, **global equities**, **AMFI mutual funds & ETFs**, and **cryptocurrencies**.

**AXIOM v4.0.0** marks a major architectural upgrade (**UI 2.0 & Research Workspace**): transitioning from stacked single-page views to a cohesive, desktop-oriented **multi-panel research terminal** with customizable watchlists, rule-based smart watchlists, a persistent asset inspector, local rich-text research notes, multi-model saved DCF valuations, spreadsheet-style financial tables, and full backward compatibility with all `v3.x` portfolios, watchlists, and preferences.

![AXIOM v4.0.0 Research Terminal](docs/screenshots/terminal-overview.png)

---

## What's New in AXIOM v4.0.0 (UI 2.0 & Research Workspace)

- **Multi-Panel Terminal Shell:** 52px persistent primary navigation rail, resizable contextual secondary sidebar (`180–320px`), optional collapsible **Asset Inspector** (`240–360px`), and main analytical workspace with keyboard-accessible splitters, double-click width reset, persistent panel preferences, **Focus Mode** (`Esc` to exit), and independent desktop vs. mobile drawer layouts.
- **Persistent Asset Inspector:** Compact context panel showing full company names, quotes, daily change, market status, quick actions (Copilot, Alert, Note, Watchlist, Snapshot, Virtual Simulation), expandable details, Day / 52-week range bars, honest `P/E (TTM)` / `EPS (TTM)` / `ROCE` / `Div. yield` / `Forward P/E` metrics, valuation summary, personal research profile (status, 1–5 conviction, targets, Calendar-synced review dates), and separated real vs. virtual exposure — adapting automatically for Equities, Mutual Funds, and Crypto.
- **Unified Custom & Smart Watchlists:** Migrates existing `v3.x` watchlists into named multi-asset lists (create, rename, duplicate, pin, reorder, import/export JSON, drag-and-drop with keyboard/touch alternatives, and context menus) plus **14 dynamic smart watchlist templates** with AND/OR rule groups, strict missing-metric handling (never coerced to zero), explainable match reasons, and a full-screen screener.
- **Research Notes Workspace:** Local-first notebook with folders, tags, color labels, pins, favorites, trash/restore, 9 reusable templates, custom templates, rich-text formatting with sanitized paste, `$SYMBOL` mentions, frozen dated financial snapshots, revision history with restore, cross-tab conflict detection, a **Research Board** grouped by research status, and Markdown / Plain Text / Print-to-PDF export.
- **Saved Valuation Models & Activity Timeline:** Save, rename, duplicate, compare, archive, and version multiple named DCF / Residual Income models per instrument with preferred-model flags and immutable snapshots, paired with a deduplicated chronological per-instrument **Activity Timeline**.
- **Historical Prices & Spreadsheet Financial Tables:** Dedicated **Prices** tab across Equities, Mutual Funds (NAV history), and Crypto (`1M`–`MAX`, daily/weekly/monthly intervals, custom date range, date search, two-date period & annualized return calculator, and simulation shortcut), powered by a shared table with sorting, column resize/visibility, compact/comfortable density, drag/shift cell selection, live summary statistics (`Count`, `Sum`, `Avg`, `Min`, `Max`, `Median`), TSV clipboard copy, CSV/XLSX export, fullscreen mode, and synchronized horizontal scrolling on Forecast schedules.
- **Global Command Palette & Workspace Customization:** Press `Ctrl+K` (`Cmd+K` on macOS) for fuzzy search across saved/live instruments, watchlists, notes, saved models, and `/commands`, plus a structured **Settings** workspace with **Analyst**, **Investor**, **Market Monitor**, **Researcher**, and **Minimal** layout presets and full local JSON backup/restore.
- **Zero-Blue Light Mode & Neutral Dark Mode:** Strict monochrome Light Mode default (`#F5F5F5` canvas, pure white panels, matte obsidian controls, emerald/crimson strictly for financial signals) and neutral charcoal Dark Mode (`#101112` canvas, `#18191B` panels), with a single desktop theme toggle in the bottom-left primary navigation rail.

---

## Core Workspaces

| Workspace | Capabilities |
| :--- | :--- |
| **Snapshot** | Beginner-friendly 30-second investment briefing with sticky section navigation (`Overview`, `Fundamentals`, `Insights`, `News`), interactive price chart, aligned `P/E (TTM)` / `EPS (TTM)` metrics, strengths/risks, provenance status, and headlines. |
| **Research Terminal** | Multi-panel modeling across Indian Stocks, Foreign Stocks, Mutual Funds, and Crypto with **Overview**, **Valuation**, **Financials**, **Forecast**, **Prices**, **Peers**, **News**, **Activity**, **Notes**, and **Events**. |
| **Valuation & Forecasting** | Auto-routed **FCFF DCF** (corporates), **Residual Income** (Banks/NBFCs), and non-DCF banners (ETFs/Funds), plus **Reverse DCF**, **Bear/Base/Bull Scenarios**, **Sensitivity Matrix** (`3×3` / `5×5` / `7×7`), **Tornado Chart**, saved model comparisons, inline overrides, and formula-driven `.xlsx` export. |
| **Portfolio & Analytics** | Local IndexedDB multi-asset ledger (`FIFO` per account), Excel/CSV/CAS PDF/AMC disclosure imports with batch rollback, `TWR`, `XIRR`, benchmarks, drawdowns, VaR, correlation matrices, attribution, look-through exposure, and password-encrypted backups. |
| **Virtual Portfolio & Simulator** | Isolated virtual ledger with eight disclosed demo investor profiles, multi-asset historical backtesting, SIP/step-up/deposit schedules, fee/stamp-duty modeling, manual paper orders, and point-in-time historical replay. |
| **Ticker (Market Intelligence)** | Global indices, BTC/ETH, commodities, USD/INR, breadth pulse, deterministic Daily Market Briefs, News Engine 2.0 (clustering, contextual sentiment), Activity Score, movers, sector heatmaps, watchlist/portfolio intelligence, ticker strip, and local alerts. |
| **Mutual Fund Intelligence** | Live AMFI scheme search/screening, full daily NAV histories, holdings disclosure import, ISIN-verified pairwise **Portfolio Overlap** (`Σ min(weight A, weight B)`), recursive look-through exposure, Direct vs. Regular TER drag, and SIP backtesting. |
| **Calendar & Income** | Interactive Month/Week/Day/Agenda/Annual calendar, historical dividend entitlement replay (`T+1` India/US cutoffs), income analytics, passive income forecasts, 4-way DRIP simulator, income goals, corporate actions, earnings, verified central bank RSS releases (Federal Reserve, RBI, ECB) synchronized with top market filters, recurring SIP funding, `.ics`/`.csv` exports, and personal review reminders. |
| **Notes** | Personal research notebook integrated with `$SYMBOL` mentions, dated financial snapshots, saved valuation links, revision history, templates, Research Board, and Markdown/TXT/PDF export. |
| **Settings** | Structured configuration across General, Appearance, Markets, Formatting, Workspace Presets, Keyboard Shortcuts, Data Management (backup/restore), and About. |

---

## Application Screenshots

> Captured directly from AXIOM `v4.0.0` at `1440×900` (desktop) and `390×844` (mobile) using fictional sample notes, disposable demo portfolios, and public market feeds — zero private user records.

| Research Terminal (Dark Mode) | Valuation & DCF Workspace |
| :---: | :---: |
| ![AXIOM Terminal Dark Mode](docs/screenshots/terminal-dark.png) | ![AXIOM Valuation Workspace](docs/screenshots/valuation-workspace.png) |

| Historical Prices & Selection Stats | Research Notes Workspace |
| :---: | :---: |
| ![AXIOM Historical Prices](docs/screenshots/historical-prices.png) | ![AXIOM Research Notes](docs/screenshots/research-notes.png) |

<details>
<summary><strong>View more workspace screenshots (Portfolio, Simulator, Ticker, Mutual Funds, Calendar & Mobile)</strong></summary>

| Virtual Portfolio / Demos | Virtual Investment Simulator |
| :---: | :---: |
| ![AXIOM Portfolio Performance](docs/screenshots/portfolio-performance.png) | ![AXIOM Investment Simulator](docs/screenshots/investment-simulator.png) |

| Ticker Market Intelligence | Mutual Fund Comparison & Intelligence |
| :---: | :---: |
| ![AXIOM Ticker Market Intelligence](docs/screenshots/ticker-intelligence.png) | ![AXIOM Mutual Fund Intelligence](docs/screenshots/mutual-fund-overlap.png) |

| Calendar Overview (Light) | Calendar Grid (Dark) |
| :---: | :---: |
| ![AXIOM Calendar Overview](docs/screenshots/calendar-overview.png) | ![AXIOM Calendar Dark Mode](docs/screenshots/calendar-dark.png) |

| Responsive Mobile Terminal (`390×844`) |
| :---: |
| ![AXIOM Mobile Terminal](docs/screenshots/mobile-terminal.png) |

</details>

---

## Keyboard Shortcuts

Shortcuts pause automatically inside text inputs, spreadsheets, and the rich-text note editor.

| Action | Windows / Linux | macOS |
| :--- | :---: | :---: |
| Open Global Command Palette | `Ctrl + K` | `Cmd + K` |
| Quick search | `/` | `/` |
| Exit Focus Mode / close top dialog | `Escape` | `Escape` |
| Navigate financial table cells (`Prices` & `Financials`) | `Arrow Keys` | `Arrow Keys` |
| Extend cell range selection | `Shift + Arrow` / `Shift + Click` | `Shift + Arrow` / `Shift + Click` |
| Copy selected cells as Excel-compatible TSV | `Ctrl + C` | `Cmd + C` |
| Edit Forecast cell override (`Forecast` tab) | Click cell | Click cell |
| Resize focused panel splitter | `Arrow Left` / `Right` | `Arrow Left` / `Right` |

Command palette slash commands: `/note`, `/watchlist`, `/alert`, `/compare`, `/calendar`, `/simulate`, `/export`, `/theme`, `/settings`, `/focus`, `/valuation`.

---

## Technology Stack & Architecture

| Category | Packages / Services |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5, Vite 6, Tailwind CSS v4, Motion (`motion`), `@number-flow/react`, `@floating-ui/react`, `lucide-react` |
| **Financial Math & Parsing** | `decimal.js`, `exceljs`, `xlsx` (dynamically imported), `papaparse`, `pdfjs-dist` |
| **Client Storage** | IndexedDB (`idb`) for portfolios, MF disclosures, and research workspace stores (`axiom_research_v1`); `localStorage` for watchlists, preferences, reminders, and alerts |
| **Backend & Hosting** | Vercel Serverless Functions (`api/*.ts`), `yahoo-finance2`, `api.mfapi.in`, public RSS feeds, CoinGecko (public stats where available) |
| **Testing & QA** | Vitest 3, `fake-indexeddb`, `playwright-core` visual regression (`scripts/visual-regression.mjs`), Prettier 3, reusable QA subagents (`.agents/agents/`) |
| **Mobile Packaging** | Web App Manifest (`manifest.webmanifest`), Service Worker (`sw.js`), Digital Asset Links, Android TWA (`app.axiom.terminal`) |

### Serverless API Routes (`api/`)

| Endpoint | Purpose |
| :--- | :--- |
| `GET /api/search` | Cross-market and workspace-scoped ticker/fund search |
| `GET /api/ticker/[symbol]` | Quotes, fundamentals, capital structure, TTM EPS/P/E, Forward P/E, Dividend Yield, ROCE, and FX-normalized series |
| `GET /api/peers` | Competitor discovery, TTM ratios, and custom peer hydration |
| `GET /api/chart/[symbol]` | Historical OHLCV candles (`1D`–`MAX`) with `GBp → GBP` normalization |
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

### Verification & Visual Regression

```bash
# Type-check application
npx tsc -b --noEmit

# Run all unit, integration, and financial regression tests
npm test

# Build for production
npm run build

# Preview production build locally
npm run preview

# Run automated Playwright visual regression & DOM audit against local Chrome
# (requires dev server running on http://127.0.0.1:5173/)
node scripts/visual-regression.mjs
```

### Permanent QA Subagents

Reusable read-only reviewer definitions live under `.agents/agents/` and are documented in [AGENTS.md](AGENTS.md):

- `axiom-ui-auditor` — Audits layout hierarchy, spacing, duplicate controls, zero-blue Light Mode, Dark Mode contrast, truncation, and alignment from rendered screenshots.
- `axiom-browser-qa` — Audits interactive workflows, responsive viewports (`1920×1080` → `390×844`), keyboard/Escape behavior, console errors, failed requests, and overflow.
- `axiom-financial-qa` — Traces provider payloads through normalization, valuation engines, and display formatters for unit scaling, FX conversion, ratio basis alignment, and portfolio isolation.

> **Note:** No separate `lint` script is configured in `package.json`; formatting can be checked via `npx prettier --check .`.

---

## Environment Variables

AXIOM runs with zero paid LLM or market-data API keys.

| Variable | Purpose | Required | Availability |
| :--- | :--- | :--- | :--- |
| `VERCEL_OIDC_TOKEN` | Managed automatically by Vercel CLI for linked environments | No | Local/Vercel runtime |
| `AXIOM_BASE_URL` | Optional override URL for `scripts/visual-regression.mjs` | No | Local QA only |
| `AXIOM_SCREENSHOT_DIR` | Optional output folder for Playwright regression captures | No | Local QA only |
| `AXIOM_DISCLOSURE` | Optional path to a local AMC disclosure file for `disclosure.test` | No | Local test only |

---

## Data Sources, Methodology & Privacy

- **Equity Quotes, Statements & Corporate Actions:** `yahoo-finance2` (quotes may be delayed; payment/record dates and bonus/rights/buyback terms are disclosed as unavailable when missing). Market capitalization uses scaled reporting units (`Cr` = `1e7` INR, `M` = `1e6` local) with strict single-pass formatting.
- **Mutual Funds:** Public `api.mfapi.in` / AMFI NAV histories (4-decimal precision) and user-imported local AMC monthly disclosures.
- **News & Macro Events:** Public RSS feeds (`Federal Reserve`, `RBI`, `ECB`, `Economic Times`, `Mint Markets`, `Cointelegraph`, `CoinDesk`, Google News macro feeds) and Yahoo search feeds without fabricating unconfirmed future consensus dates.
- **Valuation Engines:** Corporate `FCFF` (`NOPAT + D&A − CapEx − ΔNWC`, discounted at `WACC`), Bank/NBFC `Residual Income` (`(ROE − Ke) × Opening Book Value`, Exit P/B excess `(M − 1) × B_N`), and transparent Crypto Market Cap / FDV / Supply Dilution scenarios.
- **Local-First Privacy:** Portfolios, virtual portfolios, watchlists, smart lists, personal research profiles, notes, saved valuation models, reminders, and alert histories stay strictly on your device (`IndexedDB` / `localStorage`). No mandatory account, cloud sync, or external AI transmission exists. API calls transmit only public identifiers (ticker symbols, AMFI codes, FX pairs, search queries).

---

## Release History

See [CHANGELOG.md](CHANGELOG.md) and [GitHub Releases](https://github.com/Vismay-G/Axiom/releases) for full notes.

| Version | Highlights |
| :--- | :--- |
| **[v4.0.0](https://github.com/Vismay-G/Axiom/releases/tag/v4.0.0)** | **UI 2.0 & Research Workspace** — multi-panel terminal shell, contextual sidebars, persistent Asset Inspector, custom & smart watchlists, Research Notes, saved valuation models, Activity Timeline, Historical Prices spreadsheet tables, Command Palette, Focus Mode, workspace presets, QA subagents, and financial accuracy fixes |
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
