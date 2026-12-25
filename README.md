# AXIOM — Snapshot & Multi-Asset Valuation Terminal

> **Live Web App:** [Launch AXIOM on Vercel](https://axiom-dcf.vercel.app) · **Android App:** [Download Signed APK (v3.0.0 TWA)](https://github.com/Vismay-G/Axiom/releases/download/v3.0.0/Axiom-v3.0.0.apk)

![Version v3.7.0](https://img.shields.io/badge/Release-v3.7.0-111113?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-111113?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-111113?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-111113?style=flat-square&logo=tailwindcss&logoColor=white)
![Android TWA](https://img.shields.io/badge/Android-TWA_%2B_PWA-111113?style=flat-square&logo=android&logoColor=white)
![Vercel](https://img.shields.io/badge/Hosted_on-Vercel-111113?style=flat-square&logo=vercel&logoColor=white)

**AXIOM** is a full-stack **Financial Research & Multi-Asset Valuation Platform** available across **Web**, **Installable PWA**, and **Full-Screen Android TWA**. It pairs **AXIOM Snapshot**—a beginner-friendly 30-second investment briefing experience—with **AXIOM Terminal**, a zero-lag institutional valuation workbench across Indian Equities (`NSE .NS`, `BSE .BO`), Global Equities (`NASDAQ`, `NYSE`, `LSE`, `TSE`), Mutual Funds & ETFs (`AMFI` + `MFapi.in`), Crypto & Tokens, and Live Financial News.

---

## Mobile App & Installation

- **Android APK (Recommended on Android):**
  1. Download the compatible signed [`Axiom-v3.0.0.apk`](https://github.com/Vismay-G/Axiom/releases/download/v3.0.0/Axiom-v3.0.0.apk) from [GitHub Releases](https://github.com/Vismay-G/Axiom/releases).
  2. Tap the downloaded `.apk` to install. AXIOM runs full-screen via Trusted Web Activity (`app.axiom.terminal`, verified via Digital Asset Links) and automatically receives all **v3.7.0** web, Ticker, Portfolio, Snapshot, engine, and market data updates with zero APK reinstall required.
- **Installable PWA (iOS, Android & Desktop):**
  Open [https://axiom-dcf.vercel.app](https://axiom-dcf.vercel.app) in Chrome, Edge, or Safari and select **Install App** from the header `⋯` overflow menu (or your browser's *Add to Home Screen* / *Install* action).

---

## Portfolio

Open **Portfolio** from the sidebar or the AXIOM mobile drawer. The local-first workspace uses IndexedDB on the current browser and origin. Separate portfolios can hold Indian and foreign equities and ETFs, AMFI mutual funds and crypto across multiple broker aliases.

- **Start** with a manual trade or import [fictional transactions](docs/portfolio-fictional.csv) in a separate test portfolio. The sample uses invented executions on real instruments, so today's values will vary. Use one alias per broker account. Avoid entering identity and account numbers.
- **Fund Portfolio** opens monthly disclosures as separate local snapshots. Analyze asset, sector and top holdings or simulate a custom amount using the published weights. When no weight is provided, the original portfolio total is the denominator. Ineligible exposure stays unallocated. Only explicit opening-holdings confirmation writes positions to the personal ledger.
- **Reconciliation** compares accounting rows with the published control, keeping derivative schedules separate. The initial tolerance is half of the last reported unit. Review unresolved instruments and verify the multiplier. Missing costs suppress aggregate gain and XIRR.
- **Listing data** combines [NSE equities](https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv), [Upstox NSE REITs](https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz), [State Street identifiers](https://www.ssga.com/us/en/intermediary/library-content/products/fund-data/etfs/us/holdings-daily-us-en-spy.xlsx) and [iShares US exchanges](https://www.ishares.com/us/products/239726/ishares-core-s-p-500-etf/latest-holdings.csv). Refresh with `node scripts/update-listings.mjs` or supply the four downloaded paths in that order. US matches use the CUSIP inside a validated US ISIN. Cross-currency fund values remain in the reporting currency and require separate personal ledger review. A valid ISIN alone does not establish an exchange. Other exchanges may require a qualified symbol or manual mapping. To test an original disclosure locally, set `AXIOM_DISCLOSURE` to its path and run `npm test -- disclosure.test`.
- **Holdings snapshots** use the statement date and verified exchange. Confirm the worksheet, header, reporting currency and market value multiplier before importing. Current prices are references only. Positions without acquisition cost wait separately until you enter the unit cost. Reconcile existing positions manually. Optional institutional scaling creates a separate simulated portfolio. Parsing stays on device. Resolve symbols sends only reviewed company names to market search.
- **Import** Excel (.xlsx and .xls), TSV, AXIOM CSV, the verified Zerodha equity header or a manually mapped CSV. Groww, Upstox and Angel One require mapping. Verify symbols, exchanges, currency, execution IDs and dates before confirming. Use ISO dates, AMFI scheme codes for plan variants and Yahoo symbols for overseas listings. Enter cash amounts in Price, extra bonus units in Quantity, and split factors as new units per old unit. Enter transfers once with both accounts. Review flagged fills and compare optional signed net cash totals separately. Internal checks cannot establish statement completeness.
- **Accounting** uses decimal FIFO within each account. Purchases include charges, sales use net proceeds, and transfers preserve acquisition dates and costs. Enter reinvestments as income plus a purchase. Use the original currency and enter historical reporting-currency units per foreign unit. Cash settles on trade dates in the reporting currency. Settlement dates are informational. No foreign cash revaluation, short selling, automatic corporate actions or tax reporting.
- **Performance** uses dated investment flows in holdings-only mode. Enable the cash ledger only with complete external flows. This switches portfolio XIRR to deposits, withdrawals and terminal value including cash. XIRR uses actual days over 365 with a bounded numerical search. Review sign changes and short periods carefully. Opening balances, missing valuations or ambiguous solutions can prevent a return. Historical values cover up to five years and use the last available close and FX within seven days, with gaps for insufficient coverage. Check delayed prices and split records against your broker.
- **Privacy and backups**. Files, quantities, fees, purchase prices, notes and aliases remain local. Market lookups use search terms, public symbols, fund codes and FX pairs. Excel and CSV files are generated locally and are unencrypted. Masking only changes the display. Device storage may be cleared or evicted. Use **More → Backup portfolio**, save the encrypted file and keep its password separately. Restore on the target browser using **Restore backup**. Lost passwords cannot be recovered. No cloud sync. Large tradebooks need enough device memory for replay and export.

The portfolio implementation is original TypeScript. [Chavanni](https://github.com/shantanugoel/chavanni) was reviewed for ledger and import design. Its [Zerodha sample](https://github.com/shantanugoel/chavanni/blob/main/tests/fixtures/zerodha_tradebook_sample.csv) informed the header check. No application source was copied.

## Interface Preview

| Light Mode (Default) | Dark Mode |
| :---: | :---: |
| ![AXIOM Light Mode](docs/preview-light.png) | ![AXIOM Dark Mode](docs/preview-dark.png) |

### Live Financial News & Market Pulse

![AXIOM Live Financial News & Market Pulse](docs/preview-news.png)

---

## Key Capabilities

- **Two Integrated Experiences (`Snapshot` & `Terminal`):**
  - **AXIOM Snapshot:** Designed for a 30-second investment briefing across a full-width unified asset header (with `[ ★ | ⌄ ]` Watchlist browsing and interactive data-status provenance), sticky smooth-scroll section anchors (`Overview`, `Fundamentals`, `Insights`, `News`), a `65/35` interactive price-history chart (with volume bars where available) paired with a rule-based **30-second summary** and **Valuation Insights** deep links, borderless **Key statistics** with inline definitions, expandable **What's going well** / **What to watch** checks, and a collapsible methodology & glossary audit.
  - **AXIOM Terminal:** Spacious two-column institutional modeling workspace featuring a persistent **Valuation Header** with a split **Watchlist Control** (`★` toggle + floating/pinned/mobile browser), underlined workspace tabs (**Overview**, **Analysis**, **Forecast**, **Peers**, **News**), collapsible model assumptions (with live-summary mobile bottom sheets), genuine industry-classified **Peer Comparison** (supporting custom peer add/remove, sorting, observation-counted medians, and banking-specific ratios), borderless **Cash Flow / Excess Return Forecast** with contextual floating numeric editors and override history, an on-demand **Axiom Copilot** drawer + verified Valuation Football Field, and the integrated **Analytical Workbench** (with full-viewport **Expand** mode):
    - **Reverse DCF & Reverse Residual Income:** Solves numerically for the market-implied annual revenue growth rate (or sustained ROE for banks/NBFCs) embedded in the current or custom target share price, with shaded historical vs. Base vs. market-implied trajectory charts.
    - **Bear / Base / Bull Scenario Analysis:** Independently editable multi-case valuation engine with editable scenario weights (requiring 100% sum), probability-weighted fair value, horizontal valuation range chart, Base-Case resync detection, and confirmed apply-to-main workflow.
    - **Configurable Sensitivity Matrix (`3×3`, `5×5`, `7×7`):** Dynamic X/Y variable selection across all engine-supported drivers, editable step intervals, Fair Value vs. Upside/Downside toggle, hover/tap inspection, and convergence guardrails.
    - **Interactive Tornado Chart:** One-variable-at-a-time sensitivity ranking variables by absolute valuation swing with collapsible shock controls, currency vs. percentage impact modes, and directional/asymmetric bar handling.
- **Three-Level Navigation Architecture:**
  - **Collapsible Sidebar & Mobile Drawer:** Click or tap the `AXIOM` header branding to expand/collapse the configuration-driven navigation sidebar on desktop or open the full-height slide-over drawer on mobile & Android TWA—giving instant access to **Valuation**, **Market News**, and **Settings** while preserving active workspace state.
  - **Level 1:** Unified `[ Snapshot | Terminal ]` experience selector in the global header, preserving selected assets, watchlists, and model assumptions across switches.
  - **Level 2:** Single-row asset workspace switcher across **Indian Stocks**, **Foreign Stocks**, **Mutual Funds** (interactive Step-Up SIP & Lump-Sum wealth compounding calculator and `5×5` maturity matrix across Overview/Maturity Matrix/News views), and **Crypto** (Market Cap, FDV, circulating/max supply dilution, and ATH drawdown scenarios across Overview/Scenario Matrix/News views).
  - **Level 3:** Asset-specific analytical panels tailored to corporate FCFF, Bank/NBFC Residual Income, AMFI/ETF funds, or digital assets.
- **Cross-Workspace Parity (`Share` & Formula-Driven `.xlsx`):** Deep-link model sharing (`Share`) and styled formula-driven `.xlsx` workbook exports (`Export .XLSX`) work identically across **all four asset workspaces** and preserve Snapshot/Terminal view context.
- **Editorial Live Financial News & Market Pulse:** Zero-thumbnail news wire with semantic topic borders, persistent custom tag pinning, clickable ticker chips, asset-specific headlines, and market-wide **Top Gainers** / **Top Losers** synced to active regional and asset-class filters (`India / NSE`, `Global Markets`, `Crypto`, `All Stories`).
- **PWA + Android TWA Native Ergonomics:** Full-screen Trusted Web Activity (`app.axiom.terminal`), adaptive Light/Dark status bar & notch blending, Android hardware back-button dismissal for modals/drawers, network-first HTML + network-only live API Service Worker (`sw.js`), universal `"Search markets..."` command bar (`Alt+A` / `⌘K` / `/`), and lag-free mobile theme crossfades alongside desktop circular View Transitions.

---

## Architecture

| Layer | Stack / Endpoint | Responsibility |
| :--- | :--- | :--- |
| **Frontend** (`src/`) | React 19, TypeScript, Vite, Tailwind v4, Motion, NumberFlow | Four isolated asset workspaces, adaptive Light/Dark themes, interactive SVG trajectory & price charts, URL state sync, and offline seed datasets |
| **PWA & Android TWA** (`public/`, `android/`, `.github/workflows/`) | `manifest.webmanifest`, `sw.js`, `assetlinks.json`, Android TWA (`app.axiom.terminal`), GitHub Actions | Standalone installable PWA with network-only `/api/*` freshness, adaptive status-bar blending, Digital Asset Links verification, and automated signed APK builds |
| `GET /api/search?q=&scope=` | Vercel Function (`yahoo-finance2`) | Cross-market and workspace-scoped autocomplete across NSE, BSE, global exchanges, funds, and crypto |
| `GET /api/ticker/[symbol]` | Vercel Function (`yahoo-finance2`) | Live quote, beta, capital structure, and 4–5Y `fundamentalsTimeSeries` with FX normalization & HTTP caching |
| `GET /api/peers?symbol=&custom=` | Vercel Function (`yahoo-finance2`) | Verified competitor discovery, sub-industry peer matching, TTM ratios, and custom comparable hydration |
| `GET /api/chart/[symbol]` | Vercel Function (`yahoo-finance2`) | Historical OHLCV candles (`1D` to `MAX`) for the interactive Price History modal |
| `GET /api/mf` | Vercel Function (`api.mfapi.in` + `yahoo-finance2`) | Indian AMFI Mutual Fund search, Direct/Regular NAV history, 1Y/3Y/5Y CAGRs, and global fund/ETF quotes |
| `GET /api/crypto/[symbol]` | Vercel Function (`yahoo-finance2`) | Crypto spot price, Market Cap, FDV, circulating/max supply, 24h volume, ATH drawdown, and sparkline |
| `GET /api/news` | Vercel Function (`yahoo-finance2` + RSS) | Real-time financial headlines across India, Global, Crypto, and asset-specific contextual feeds |
| `GET /api/movers` | Vercel Function (`yahoo-finance2`) | Category-synced market-wide Top Gainers & Losers (Yahoo screeners, Nifty 50/Next 50 basket, top-22 crypto universe) + watchlist quotes |
| `POST /api/export-xlsx` | Vercel Function (`exceljs`) | Streams a styled, formula-driven `.xlsx` valuation workbook |
| `GET /api/health` | Vercel Function | Lightweight runtime health check |
| `GET /api/prices?symbol=` | Vercel Function | Daily Yahoo market and FX closes with split metadata for local portfolio replay |
| `GET /api/market-intel` | Vercel Function (`yahoo-finance2` + CoinGecko) | Cached overview indicators, CoinGecko global cap/dominance, sector performance (`1D`–`1Y`), and calendar events for Ticker 2.0 |

---

## Versioning & Release Policy

AXIOM follows strict Semantic Versioning (`vMAJOR.MINOR.PATCH`). See [AGENTS.md](AGENTS.md) for release rules and [CHANGELOG.md](CHANGELOG.md) for release history.

---

## Valuation Methodology

### Standard Corporate FCFF Engine (`src/engine/dcf.ts`)

```math
\text{NOPAT} = \text{EBIT} \times (1 - \text{Tax Rate})
```

```math
\text{FCFF} = \text{NOPAT} + \text{D\&A} - \text{CapEx} - \Delta\text{NWC}
```

```math
\text{WACC} = \left(\frac{E}{D + E}\right)(R_f + \beta \cdot \text{ERP}) + \left(\frac{D}{D + E}\right)K_d(1 - \text{Tax Rate})
```

```math
\text{Terminal Value (Gordon Growth)} = \frac{\text{FCFF}_n \times (1 + g)}{\text{WACC} - g}
```

```math
\text{Equity Value} = \text{Enterprise Value} + \text{Cash \& Equivalents} - \text{Total Debt} - \text{Minority Interest} - \text{Preferred Stock}
```

### Financial Institutions — Residual Income Engine (`src/engine/residualIncome.ts`)

```math
K_e = R_f + \beta \cdot \text{ERP}
```

```math
\text{Excess Return}_t = (\text{ROE} - K_e) \times \text{Beginning Book Value}_t
```

```math
\text{Intrinsic Equity Value} = \text{Current Book Value} + \sum_{t=1}^{n} \frac{\text{Excess Return}_t}{(1 + K_e)^t} + \text{PV}(\text{Terminal Excess Return})
```

---

## Local Development

```bash
git clone https://github.com/Vismay-G/Axiom.git
cd Axiom
npm install
npm run dev
```

Verify types, unit tests, and production bundle locally:

```bash
npx tsc --noEmit
npm test
npm run build
```

---

## Disclaimer

Market prices, mutual fund NAVs, crypto metrics, news feeds, and financial statements are sourced from public Yahoo Finance, AMFI (`api.mfapi.in`), and RSS endpoints for educational and analytical purposes only. Nothing in this application constitutes investment advice.

## Portfolio analytics · v3.5.0

Select a book and account in Portfolio, then open Performance, Risk, Allocation or Attribution. The analytics controls leave your ledger and reconciliation history unchanged. The original all-date performance report remains available below the selected range.

- MAX uses the available five-year price window. The opening close includes that day's activity. Daily returns remove closing flows and compound geometrically. Securities-only analysis treats settlements as boundary flows. Cash mode requires a funded ledger. Transfers crossing an account boundary use closing marks. No acquisition date is inferred for unknown-cost snapshots.
- Yahoo Finance supplies historical closes, FX and optional current profiles. MFapi supplies fund NAVs. Prior marks can carry for seven calendar days. Splits are reversed in historical ledger prices and handled through position quantities. Price benchmarks exclude dividends. A mix such as `^NSEI:60,^GSPC:40` resets weights at each close. Benchmark amounts settle at the available closing mark, including on holidays. Gold futures do not represent spot gold. NIFTY 50 TRI, SENSEX TRI and MSCI World lack a verified series in this integration.
- Risk uses daily calendar returns, including carried valuations, and 365 periods per year. The optional manual annual rate applies to the full period in the selected currency. Historical one-day tail losses use the worst rounded-up 5% and 1% of observations. Security correlations use common observed price periods. Classification data describes current instruments, with unknown entries retained.
- Daily contributions equal net marked gains divided by opening value, multiplied by cumulative wealth through the prior day. The reconciliation tolerance is 0.00000001 in return units. FIFO gains and the change in unrealized value are complementary disclosures. They are not added to gross capital gains again.

## Ticker 2.0 & Market Intelligence · v3.7.0

Open **Ticker** from the sidebar or mobile drawer for a unified market intelligence workspace connecting **Overview**, **News**, **Trending**, **Movers**, **Sectors**, **Events**, **Watchlist**, and **Portfolio** views across India, US, Global, Cryptocurrency, Indices, and Commodities.

- **Market Snapshot & Briefs:** Displays supported indices, BTC/ETH (with CoinGecko global cap/dominance when reachable), Gold, Silver, Crude Oil, and USD/INR alongside universe-labeled Market Pulse breadth and deterministic Daily Market Briefs.
- **News Engine 2.0 & Deterministic Sentiment:** Reuses RSS (`Economic Times`, `Mint Markets`, `RBI`, `Federal Reserve`, `Yahoo Finance`, `Cointelegraph`, `CoinDesk`) and Yahoo search feeds with multi-category classification, story clustering/deduplication, ambiguous-symbol mapping guards with local overrides, and contextual rule-based sentiment (`-100` to `+100`).
- **Activity Scoring & Research Drawer:** Ranks securities independently of direction (`Momentum 25%`, `Rel. Volume 20%`, `News 20%`, `Benchmark-Rel 15%`, `Material Event 10%`, `Sector-Rel 10%`) alongside an evidence-quality Confidence score and a **"Why is this moving?"** drawer linking directly to Terminal, Watchlist, Virtual Simulator, and Alerts.
- **Local Alerts, Strip & Privacy:** Real and virtual portfolio relevance matching runs locally without transmitting holdings or quantities externally. Alerts operate locally while AXIOM is open (browser notifications require explicit opt-in), and Time Travel historical replay isolates itself from live ticker strips and alerts.

## Investment Sandbox · v3.6.0

Under Portfolio, choose Virtual Portfolio · Simulator and open Demos. These books use a separate local IndexedDB database and stay outside personal reports, encrypted real-ledger backups and share links. Clearing site data removes virtual portfolios. No brokerage connection or background service runs.

- Search by investment name. Set an amount or percentage per holding, or explicitly split available cash. The first investment starts at the opening budget. Each additional allocation starts at zero under Custom amount. Duplicate configurations share one position, reinvestment policy and sale balance. A sale percentage applies to the entire position. Templates stay in this browser.
- SIP dates use the selected calendar interval and clamp missing days to month-end. Initial purchases draw opening cash. New contributions enter once on execution. Independent scheduled deposits enter cash before orders. Unfilled and pending instructions require review and recalculation.
- Comparisons begin and end on dates with completed observations for the portfolio instruments, benchmark components and required FX. Each series uses its own exchange-local date, so these closes can be hours apart. Inside the period the latest earlier observation may carry up to seven days. Standalone portfolio valuation may use newer prices. Recent missing NIFTY 50 closes are checked against dated NSE index files. Unverified TRI and scheme benchmarks stay unavailable.
- Estimated charges cover Indian mutual fund purchase stamp duty of 0.005% from 1 July 2020. Custom rates replace estimates. Fees come out of trade budgets, with fractional units available for funds and crypto. A fee-free run uses the same market history. Exit charges apply only to sales. Published NAVs include fund expenses.
- Historical simulations start automatically at the earliest configured purchase, SIP or cash deposit. Editing the portfolio start pins that date. The inline extension changes only the window. MAX spans the virtual ledger from opening cash through the valuation date. Full daily histories are requested by public identifier without transmitting investment dates. NSE equity history is restricted to the current listing when exchange metadata is available.
- Historical orders use the next observed close or NAV within seven days. Each order must fall within its own instrument’s historical coverage, and foreign executions require same-day FX. Current-day observations may be provisional. Review skipped dates and missing data before interpreting results. Yahoo close history is restored to contemporaneous units for splits. Dividends are approximated on ex-dates. Other reorganizations and fund distributions can be incomplete.
- Import a local CSV with Date,Symbol,Close,Currency,Adjustment Type. Use ISO dates and Raw for the adjustment type. Local overrides persist until cleared and have no corporate action metadata. Paper fills require provider data.
- Saved recurring plans that you explicitly enable catch up on launch through two calendar days ago. Pause skips elapsed dates. Failed catch-up keeps the prior ledger intact. Check Saved for errors. Time Travel uses price-only snapshots. Earlier edits create a separate branch after confirmation.
- Future paper installments require manual application through two days ago before placing newer trades. Saving a replacement starts prospectively. Completed trades are retained.
- Paper orders are checked manually against later daily observations. An eligible session must start more than 14 hours after placement in UTC and its date must be more than 36 hours old. A stop crossing activates eligibility at a later close. No intraday sequence or partial fills are inferred. Limit orders require an eligible close including slippage. Review reservations, expiry and charges in Trade.
- Demo assets are disclosed before loading. The growth profile uses a mid-cap fund and small-cap ETF over two years. The household and conservative profiles use a liquid ETF as a debt proxy. Demo histories are educational scenarios, subject to provider revisions.
