# AXIOM — Multi-Asset Valuation Terminal, Live News Wire & Android App

> **Live Web Terminal:** [Launch AXIOM on Vercel](https://axiom-dcf.vercel.app) · **Android App:** [Download Latest APK](https://github.com/Vismay-G/Axiom/releases/latest)

![Version v3.0.0](https://img.shields.io/badge/Release-v3.0.0-111113?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-111113?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-111113?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-111113?style=flat-square&logo=tailwindcss&logoColor=white)
![Android TWA](https://img.shields.io/badge/Android-TWA_%2B_PWA-111113?style=flat-square&logo=android&logoColor=white)
![Vercel](https://img.shields.io/badge/Hosted_on-Vercel-111113?style=flat-square&logo=vercel&logoColor=white)

**AXIOM** is a full-stack **Multi-Asset Valuation Terminal, Live Market News Wire & Native Android App** available across **Web**, **Installable PWA**, and **Full-Screen Android TWA**. It supports Indian Equities (`NSE .NS`, `BSE .BO`), Global Equities (`NASDAQ`, `NYSE`, `LSE`, `TSE`), Mutual Funds & ETFs (`AMFI` + `MFapi.in`), Crypto & Tokens, and Live Financial News—pairing zero-lag client-side valuation and projection engines with real-time market data, automated accounting guardrails, and formula-driven `.xlsx` exports.

---

## Mobile App & Installation

- **Android APK (Recommended on Android):**
  1. Download `Axiom-v3.0.0.apk` from the [Latest GitHub Release](https://github.com/Vismay-G/Axiom/releases/latest).
  2. Tap the downloaded `.apk` to install. AXIOM runs full-screen with no browser address bar (verified via Digital Asset Links for `app.axiom.terminal`) and automatically receives all live web, engine, and market data updates with zero manual APK reinstalls.
- **Installable PWA (iOS, Android & Desktop):**
  Open [https://axiom-dcf.vercel.app](https://axiom-dcf.vercel.app) in Chrome, Edge, or Safari and click the in-app **Install App** option (or use your browser's *Add to Home Screen* / *Install* action) for a standalone app window.

---

## Interface Preview

| Light Mode (Default) | Dark Mode |
| :---: | :---: |
| ![AXIOM Light Mode](docs/preview-light.png) | ![AXIOM Dark Mode](docs/preview-dark.png) |

### Live Financial News & Market Pulse

![AXIOM Live Financial News & Market Pulse](docs/preview-news.png)

---

## Key Capabilities

- **Four Isolated Asset Workspaces:** Seamless single-line switching between **Indian Stocks**, **Foreign Stocks**, **Mutual Funds** (interactive Step-Up SIP & Lump-Sum wealth compounding calculator and 5×5 maturity matrix), and **Crypto** (Market Cap, FDV, circulating/max supply dilution, and ATH drawdown scenario calculator) with strictly isolated watchlists and state.
- **Cross-Workspace Parity (`Pro` / Learner Mode, `Share`, & `.xlsx`):** The persistent **`Pro`** (default) / **Learner Mode** plain-English tooltip toggle, deep-link model sharing (`Share`), and formula-driven `.xlsx` workbook exports (`Export`) work identically across **all four asset workspaces**.
- **Zero-Lag DCF & Residual Income Engine:** Client-side 5Y/10Y projections, bottom-up CAPM WACC modeling with live Sovereign 10Y yields, automatic Bank & NBFC accounting guardrails (`Residual Income` / Excess Return), inline-editable schedule overrides, interactive 5×5 sensitivity matrices, and formula-driven three-sheet `.xlsx` exports.
- **Editorial Live Financial News & Market Pulse:** 68%/32% zero-thumbnail news wire with 6px color-coded semantic borders, persistent custom tag pinning, clickable ticker chips, contextual asset news prioritized below watchlists on mobile, and market-wide **Top Gainers** / **Top Losers** synced to active regional and asset-class filters (`India / NSE`, `Global Markets`, `Crypto`, `All Stories`).
- **PWA + Android TWA Native Ergonomics:** Full-screen Trusted Web Activity (`app.axiom.terminal`), adaptive Light/Dark status bar & notch blending, Android hardware back-button dismissal for modals/drawers, overscroll lock, network-first HTML + network-only live API Service Worker (`sw.js`), universal `"Search markets..."` command bar (`Alt+A` / `⌘K` / `/`), and lag-free mobile theme crossfades alongside desktop circular View Transitions.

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

---

## Disclaimer

Market prices, mutual fund NAVs, crypto metrics, news feeds, and financial statements are sourced from public Yahoo Finance, AMFI (`api.mfapi.in`), and RSS endpoints for educational and analytical purposes only. Nothing in this application constitutes investment advice.
