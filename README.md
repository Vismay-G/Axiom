# AXIOM — Multi-Asset Valuation & Market Terminal

> **Live Terminal:** [Launch AXIOM on Vercel](https://axiom-dcf.vercel.app)

![React 19](https://img.shields.io/badge/React-19-111113?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-111113?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-111113?style=flat-square&logo=tailwindcss&logoColor=white)
![Vercel](https://img.shields.io/badge/Hosted_on-Vercel-111113?style=flat-square&logo=vercel&logoColor=white)

**AXIOM** is a full-stack multi-asset valuation and market intelligence terminal supporting Indian Equities (`NSE .NS`, `BSE .BO`), Global Equities (`NASDAQ`, `NYSE`, `LSE`, `TSE`), Mutual Funds & ETFs (`AMFI` + `MFapi.in`), Crypto & Tokens, and Live Financial News. It pairs zero-lag client-side valuation and projection engines with real-time market data, automated accounting guardrails, and formula-driven `.xlsx` exports.

---

## Interface Preview

| Light Mode (Default) | Dark Mode |
| :---: | :---: |
| ![AXIOM Light Mode](docs/preview-light.png) | ![AXIOM Dark Mode](docs/preview-dark.png) |

### Live Financial News & Market Pulse

![AXIOM Live Financial News & Market Pulse](docs/preview-news.png)

---

## Key Capabilities

- **Multi-Asset Workspaces:** Seamless single-line switching between **Indian Stocks**, **Foreign Stocks**, **Mutual Funds** (with interactive Step-Up SIP & Lump-Sum wealth compounding calculator and 5×5 maturity matrix), and **Crypto** (Market Cap, FDV, supply dilution, and ATH drawdown scenario calculator) with isolated watchlists and state.
- **Cross-Workspace Parity (`Share`, `.xlsx`, & `Pro` / Learner Mode):** Deep-link model sharing (`Share`), formula-driven `.xlsx` workbook exports (`Export`), and the persistent **`Pro`** (default) / **Learner Mode** plain-English tooltip toggle now span **all four asset workspaces**.
- **Zero-Lag DCF & Residual Income Engine:** Client-side 5Y/10Y projections, bottom-up WACC modeling with live Sovereign 10Y yields, automatic Bank & NBFC accounting guardrails (`Residual Income` / Excess Return), inline-editable schedule overrides, interactive 5×5 sensitivity matrices, and formula-driven three-sheet `.xlsx` exports.
- **Editorial Live Financial News & Market Pulse:** 68%/32% zero-thumbnail news wire with 6px color-coded semantic borders, persistent custom tag pinning (`localStorage`), clickable ticker chips, contextual asset news prioritized below watchlists on mobile, and market-wide **Top Gainers** / **Top Losers** dynamically synced to active regional and asset-class filters (`India / NSE`, `Global Markets`, `Crypto`, `All Stories`).
- **Institutional Terminal & Responsive Mobile UX:** Universal `"Search markets..."` command bar (`Alt+A` / `⌘K` / `/`) across all four asset classes, single-row discoverable mobile workspace switcher (`India · Global · Funds · Crypto`), unclipped two-row mobile header with compact `⋯` utility menu, split-zone watchlists (click ticker to switch, click sparkline or price to expand interactive price history charts), and elevated Light Mode (default) + Discord-inspired neutral charcoal Dark Mode (`#141416` / `#1D1D21`) with lag-free mobile crossfades and desktop circular View Transitions.

---

## Architecture

| Layer | Stack / Endpoint | Responsibility |
| :--- | :--- | :--- |
| **Frontend** (`src/`) | React 19, TypeScript, Vite, Tailwind v4, Motion, NumberFlow | Four isolated asset workspaces, adaptive Light/Dark themes, interactive SVG trajectory & price charts, URL state sync, and offline seed datasets |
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
git clone https://github.com/vismayxy-oss/axiom.git
cd axiom
npm install
npm run dev
```

---

## Disclaimer

Market prices, mutual fund NAVs, crypto metrics, news feeds, and financial statements are sourced from public Yahoo Finance, AMFI (`api.mfapi.in`), and RSS endpoints for educational and analytical purposes only. Nothing in this application constitutes investment advice.
