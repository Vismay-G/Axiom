# AXIOM — Snapshot & Multi-Asset Valuation Terminal

> **Live Web App:** [Launch AXIOM on Vercel](https://axiom-dcf.vercel.app) · **Android App:** [Download Signed APK (v3.0.0 TWA)](https://github.com/Vismay-G/Axiom/releases/download/v3.0.0/Axiom-v3.0.0.apk)

![Version v3.1.1](https://img.shields.io/badge/Release-v3.1.1-111113?style=flat-square)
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
  2. Tap the downloaded `.apk` to install. AXIOM runs full-screen via Trusted Web Activity (`app.axiom.terminal`, verified via Digital Asset Links) and automatically receives all **v3.1.1** web, Snapshot, engine, and market data updates with zero APK reinstall required.
- **Installable PWA (iOS, Android & Desktop):**
  Open [https://axiom-dcf.vercel.app](https://axiom-dcf.vercel.app) in Chrome, Edge, or Safari and select **Install App** from the header `⋯` overflow menu (or your browser's *Add to Home Screen* / *Install* action).

---

## Interface Preview

| Light Mode (Default) | Dark Mode |
| :---: | :---: |
| ![AXIOM Light Mode](docs/preview-light.png) | ![AXIOM Dark Mode](docs/preview-dark.png) |

### Live Financial News & Market Pulse

![AXIOM Live Financial News & Market Pulse](docs/preview-news.png)

---

## Key Capabilities

- **Two Integrated Experiences (`Snapshot` & `Terminal`):**
  - **AXIOM Snapshot:** Designed for everyday investors—opens with `"Investing, explained."` discovery for first-time visitors and delivers a deterministic **30-second summary**, four expandable business checks (**Financial Health**, **Business Growth**, **Profitability**, **Valuation**), a currency-normalized **"Where does the money go?"** breakdown, simplified valuation checks, evidence-backed **"What's going well"** / **"What to watch"** cards, and a full **Data Transparency** audit panel.
  - **AXIOM Terminal:** Full institutional modeling experience with zero-lag client-side projections, **Axiom Copilot** + Valuation Football Field, inline-editable forecast schedules, `5×5` sensitivity matrices, and contextual hover/tap term tooltips across every workspace.
- **Three-Level Navigation Architecture:**
  - **Collapsible Sidebar & Mobile Drawer:** Click or tap the `AXIOM` header branding to expand/collapse the configuration-driven navigation sidebar on desktop or open the full-height slide-over drawer on mobile & Android TWA—giving instant access to **Valuation**, **Market News**, and **Settings** while preserving active workspace state.
  - **Level 1:** Unified `[ Snapshot | Terminal ]` experience selector in the global header, preserving selected assets, watchlists, and model assumptions across switches.
  - **Level 2:** Single-row asset workspace switcher across **Indian Stocks**, **Foreign Stocks**, **Mutual Funds** (interactive Step-Up SIP & Lump-Sum wealth compounding calculator and `5×5` maturity matrix), and **Crypto** (Market Cap, FDV, circulating/max supply dilution, and ATH drawdown scenarios).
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
| `GET /api/chart/[symbol]` | Vercel Function (`yahoo-finance2`) | Historical OHLCV candles (`1D` to `MAX`) for the interactive Price History modal |
| `GET /api/mf` | Vercel Function (`api.mfapi.in` + `yahoo-finance2`) | Indian AMFI Mutual Fund search, Direct/Regular NAV history, 1Y/3Y/5Y CAGRs, and global fund/ETF quotes |
| `GET /api/crypto/[symbol]` | Vercel Function (`yahoo-finance2`) | Crypto spot price, Market Cap, FDV, circulating/max supply, 24h volume, ATH drawdown, and sparkline |
| `GET /api/news` | Vercel Function (`yahoo-finance2` + RSS) | Real-time financial headlines across India, Global, Crypto, and asset-specific contextual feeds |
| `GET /api/movers` | Vercel Function (`yahoo-finance2`) | Category-synced market-wide Top Gainers & Losers (Yahoo screeners, Nifty 50/Next 50 basket, top-22 crypto universe) + watchlist quotes |
| `POST /api/export-xlsx` | Vercel Function (`exceljs`) | Streams a styled, formula-driven `.xlsx` valuation workbook |
| `GET /api/health` | Vercel Function | Lightweight runtime health check |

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
