# AXIOM Agent & Release Guidelines

## Semantic Versioning Policy (`vMAJOR.MINOR.PATCH`)

All releases and GitHub deployments for **AXIOM** must strictly follow `vMAJOR.MINOR.PATCH` starting from **`v1.0.0`**:

- **MAJOR (`X.0.0`)** — Massive changes, architectural overhauls, or major new top-level modules (for example: Portfolio Optimization tab, Live Market News tab, or full Crypto Valuation Mode).
- **MINOR (`1.X.0`)** — Small-to-medium new features or backwards-compatible enhancements (for example: a new chart overlay, scorecard enhancement, or additional Excel export sheet).
- **PATCH (`1.0.X`)** — Small fixes, bug patches, copy tweaks, or minor UI polish.

## Required Release Workflow

For every release pushed to GitHub and deployed to production:

1. **Bump Version:** Update `"version"` in `package.json` (and the version badge in `src/components/LeftIconRail.tsx`).
2. **Update Changelog:** Prepend a dated section in `CHANGELOG.md` summarizing changes grouped by category.
3. **Verify Locally:** Run `npm test`, `npm run build`, and type-check all `api/*.ts` serverless routes.
4. **Commit & Push:** Commit cleanly to `main` (never commit `.env*` or `.db` files) and push to `origin`.
5. **Deploy:** Run `vercel --prod` and smoke-test the live deployment.
6. **Tag & Publish Release:**
   ```bash
   git tag -a vX.Y.Z -m "AXIOM vX.Y.Z — <short release summary>"
   git push origin vX.Y.Z
   gh release create vX.Y.Z --title "AXIOM vX.Y.Z" --notes "<notes from CHANGELOG.md>"
   ```
## Design & Theme Guardrails (Strict)

- **Light Mode Default:** Light Mode is the default theme for new sessions (with Dark Mode's neutral charcoal palette available when toggled).
- **Dark Mode Palette (Discord-Inspired Neutral Charcoal, Zero Blue):**
  - App Canvas Background: `#141416`
  - Top Header & Left Icon Rail: `#18181B` with `#27272A` dividers
  - Primary Cards & Panels: `#1D1D21` with `#2A2A30` borders
  - Elevated Sub-Cards, Inputs & Hover Rows: `#25252A` with `#323238` borders
  - Primary Text: `#F4F4F5`, Secondary / Muted Text: `#A1A1AA`
- **Zero-Blue Light Mode:** Never use blue anywhere in Light Mode (no blue charts, sliders, active pills, borders, badges, or sensitivity tiles).
  - Canvas `#F2F4F7`, elevated pure-white `#FFFFFF` `rounded-3xl` cards, high-contrast charcoal ink.
  - Matte obsidian black (`#111113`) with crisp white text for all primary buttons, active tabs/pills, sliders, and active selections.
  - Emerald green and crimson red strictly for financial signals, charts, sparklines, and sensitivity gradients.
- **Typography & Motion:** Keep `tabular-nums` (`JetBrains Mono`) on all numeric figures, `60fps` GPU-accelerated `motion/react` transitions (`layoutId` springs), and respect `prefers-reduced-motion`.

## UX, Terminology & Engine Rules

- **Interactive Priority & Contrast:** Clicking buttons/segmented controls must always switch state immediately—never let `TermPopover` intercept clicks (use hover-only with delay on interactive controls). `TermPopover` triggers must use `text-inherit` so active dark pills never lose hover contrast.
- **Clear Commerce Terminology:** Keep row labels and diagnostics accessible (e.g., `EBIT (1 - t) [NOPAT]`, `Free Cash Flow (FCFF)`, `PV Factor (PVF @ WACC)`, `Perpetuity Check (g < WACC)`, `Industry Model Check`), keeping standard institutional abbreviations in brackets.
- **Zero-Cost ($0) Architecture:** Axiom Copilot, Learn Mode, Mutual Fund SIP Projector, Crypto Scenario Engine, and Zero-Jargon Scorecards must remain 100% deterministic and client-side with zero paid LLM API calls. Market data uses `yahoo-finance2` (`api/search.ts`, `api/ticker/[symbol].ts`, `api/chart/[symbol].ts`, `api/crypto/[symbol].ts`), free keyless `api.mfapi.in` (`api/mf.ts`), and `yahoo-finance2` + public RSS feeds (`api/news.ts`).
- **Four Isolated Asset-Class Workspaces:** Keep state, watchlists (`axiom_watchlist_in`, `axiom_watchlist_global`, `axiom_watchlist_mf`, `axiom_watchlist_crypto`), search scopes, and valuation/projection engines strictly isolated across **Indian Stocks**, **Foreign Stocks**, **Mutual Funds**, and **Crypto** so formulas and tickers never cross-contaminate.
- **Valuation & Export Guardrails:**
  - Auto-route operating companies to FCFF (`CORPORATE CASH FLOW`), Banks/NBFCs to Residual Income (`BANK EQUITY MODEL`), and ETFs/Funds to the non-DCF banner (`ETF / FUND (NO DCF)`).
  - Normalize all global currencies (NSE/BSE, US, JPY, CAD, etc.) to consistent per-share quote units before feeding the DCF engine and Valuation Football Field.
  - Keep `.xlsx` exports formula-driven and Microsoft Excel Protected-View-safe.
  - Keep Crypto valuation anchored to transparent Market Cap, FDV, Circulating/Max Supply, Liquidity, and ATH Drawdown scenario analysis.