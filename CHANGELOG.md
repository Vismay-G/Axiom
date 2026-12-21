# Changelog

All notable releases of **AXIOM** follow Semantic Versioning (`vMAJOR.MINOR.PATCH`).

---

## [3.1.1] — 2026-12-21

**v3.1.1 — Unified Collapsible Sidebar**

Focused navigation and mobile usability patch replacing the static icon rail with a unified, scalable collapsible sidebar and mobile slide-over drawer.

### Added
- **Unified Collapsible Sidebar & Brand Toggle:** Turned the `AXIOM` monogram and wordmark into the unified navigation toggle—collapsing (`68px`, icon-only with tooltips) and expanding (`212px`, icons with full row labels) on desktop while persisting preference across reloads without resetting active models, watchlists, or scroll position.
- **Mobile & Android TWA Navigation Drawer:** Added a full-height slide-over navigation drawer on mobile screens (`<640px`), dimmed backdrop, Android hardware Back button dismissal, Escape key dismissal, safe-area padding, and `44px+` touch targets while keeping the `AXIOM` branding accessible above the drawer.
- **Full Mobile Market News Access:** Restored direct access to the complete **Market News** experience (live news feed, category filters, custom keyword pinning, Market Pulse, Top Gainers/Losers, and contextual asset headlines) directly from the mobile navigation drawer.
- **Extensible Module Registry:** Consolidated top-level navigation (`Valuation`, `Market News`, `Settings`) into a configuration-driven registry so future modules can be added cleanly without redesigning the shell.

---

## [3.1.0] — 2026-12-21

**v3.1.0 — Snapshot & Interface Overhaul**

Major consumer-facing expansion introducing **AXIOM Snapshot** alongside a streamlined **Terminal** workspace, unified mode switching, and refined desktop and mobile ergonomics.

### Added
- **AXIOM Snapshot Experience:** Introduced a beginner-friendly, editorial financial research experience alongside **Terminal** via a persistent `[ Snapshot | Terminal ]` header switcher—reusing the same live market feeds, watchlists, and valuation engines with zero duplicated formulas.
- **Guided First-Time Discovery:** New visitors start directly in Snapshot with `"Investing, explained."`, universal search, category shortcuts, and example assets, while existing Terminal users retain their familiar modeling workspace and deep links.
- **30-Second Plain-English Summary & Assessment Cards:** Added a deterministic, rule-based `"The 30-second summary"` narrative, four expandable business checks (**Financial Health**, **Business Growth**, **Profitability**, **Valuation**), a currency-matched **"Where does the money go?"** breakdown, and bank-specific Residual Income explanations.
- **Asset-Specific Mutual Fund, ETF & Crypto Snapshots:** Added dedicated views for Mutual Funds and ETFs (historical 1Y/3Y/5Y returns, verified historical growth illustrations, SIP compounding previews, and explicit disclosure of unavailable fund fields) and Crypto (Market Cap, FDV, circulating vs. uncapped maximum supply, drawdown from peak, and hypothetical network scenarios).
- **Simplified Valuation & Balanced Takeaways:** Added an accessible **"Is the current price reasonable?"** comparison with model suppression for invalid inputs, custom-assumption indicators, and expandable **"What's going well"** and **"What to watch"** sections backed by exact figures.
- **Trust & Data Transparency Layer:** Added an expandable **"How this analysis was prepared"** audit panel distinguishing live, delayed, stale, partial, and bundled seed data alongside reporting periods, observation timestamps, and original source links.

### Changed
- **Unified Two-Mode Architecture:** Removed the redundant `Pro` / Learner header toggle so **Snapshot** serves plain-English research and **Terminal** permanently provides the complete modeling experience with contextual metric tooltips.
- **Refined Global Header & Navigation Hierarchy:** Rebalanced the top command bar (`AXIOM` lockup + `Snapshot | Terminal` selector, centered search, and right-aligned theme/share/export/Copilot actions), moved the sovereign yield benchmark into the model drivers panel, relocated the active asset badge into the workspace bar, moved **Install App** into the overflow menu, and removed placeholder rail items.

### Fixed
- **Mouse Wheel & Touchpad Scrolling:** Eliminated nested scroll-container traps and scroll-chaining blocks across desktop and mobile layouts so native wheel, touchpad, and touch scrolling work smoothly across cards and charts while keeping the top command bar sticky.
- **Responsive Header & Mobile Ergonomics:** Tightened header spacing at tablet and narrow phone widths (`360px`–`768px`) to prevent search bar overlap and control clipping, and improved mobile watchlist chip wrapping and price header alignment.

---

## [3.0.0] — 2026-12-20

Major release bringing AXIOM to Android as an installable full-screen app alongside a standalone Progressive Web App (PWA) experience—automatically synced with every live web update.

### Added
- **Native-Feeling Android App (`.apk`):** Packaged AXIOM as a signed, full-screen Android Trusted Web Activity verified via Digital Asset Links—launching edge-to-edge with no browser address bar while automatically receiving future market, engine, and UI updates from the cloud.
- **Installable Progressive Web App (PWA):** Added web app manifest, adaptive maskable launcher icons, a lightweight Service Worker (caching static assets while keeping live market and news feeds strictly real-time), and an unobtrusive **Install App** option in the menu.
- **Automated Cloud APK Builds:** Added a signed release pipeline that builds and verifies AXIOM's Android `.apk` automatically on every release.

### Improved
- **Adaptive System Status Bar Blending:** Matched the phone's top status bar, camera cutout area, and bottom navigation bar directly to AXIOM's Light and Dark headers with high-contrast system icons.
- **Native Mobile Ergonomics:** Disabled browser rubber-band overscroll bounce and accidental button text selection across touch controls, and added Android hardware back-button support for closing open search, chart, and menu overlays.

### Fixed
- **Header Brand Logo Reliability:** Replaced the external header logo asset with a crisp inline vector monogram so the AXIOM badge renders instantaneously in both web and Android app sessions.

---

## [2.1.0] — 2026-12-18

Mobile-browser ergonomics overhaul, full feature parity across all four asset workspaces, and visual polish across Light and Dark modes.

### Added
- **Cross-Workspace `Pro` & Learner Mode Parity:** The `Pro` toggle now stays pinned in the header across Mutual Funds and Crypto (both desktop and mobile), with plain-English Learner Mode tooltips covering NAV, SIP vs. Lump-Sum, CAGR, Market Cap, FDV, and supply dilution.
- **Share & Excel Export for Funds and Crypto:** Added deep-link model sharing (`Share`) and formula-driven `.xlsx` workbook exports (`Export`) to both the Mutual Funds and Crypto workspaces.
- **Mobile-First Contextual News:** Moved ticker- and asset-specific headlines directly below the Watchlist on mobile so live catalysts stay visible without scrolling past valuation models.

### Improved
- **Discoverable Mobile Navigation:** Tightened the mobile workspace switcher into a compact single row (`India` · `Global` · `Funds` · `Crypto`) so all four markets are immediately visible without horizontal scrolling.
- **Unclipped Mobile Header & Full-Width Search:** Split the crowded mobile header into a clean top bar (moving `Share` and `Export` into a compact `⋯` menu) with a dedicated full-width `"Search markets..."` bar directly underneath.
- **Lag-Free Mobile Theme Switching:** Switched phones to a snappy `150ms` Light/Dark crossfade to eliminate animation stalls on long pages, while preserving the circular View Transitions reveal on desktop.

### Fixed
- **Watchlist Remove (`×`) Button Contrast & Clipping:** Fixed top-edge clipping on desktop and added high-contrast fills with outer cutout rings so remove buttons stand out cleanly against active card borders in both Light and Dark Mode.
- **Crypto Card Alignment:** Standardized mobile price headers for long prices (such as Bitcoin), aligned the `FDV/MCap` valuation bridge cleanly, and tidied the `5×5` scenario matrix corner header.

---

## [2.0.1] — 2026-12-18

Quick mobile layout patch.

### Fixed
- **Segmented Pill-Bar Overflow:** Prevented workspace and Live Wire filter bars from wrapping into distorted multi-row borders on narrow phone screens.

---

## [2.0.0] — 2026-12-17

Major platform release expanding AXIOM from an equity-only tool into a four-workspace multi-asset valuation and live news terminal.

### Added
- **Four Dedicated Asset Workspaces:**
  - **Indian Stocks:** Isolated NSE/BSE watchlist, corporate FCFF & bank Residual Income valuation, WACC builder, EV-to-Equity bridge, and `5×5` sensitivity matrix.
  - **Foreign Stocks:** Separate global equity watchlist (`NASDAQ`, `NYSE`, `LSE`, `TSE`) with automatic cross-currency normalization.
  - **Mutual Funds:** Live Indian AMFI fund data and global ETFs with 1Y/3Y/5Y CAGR metrics, interactive Step-Up SIP & Lump-Sum wealth projections, and a `5×5` horizon-vs-return matrix.
  - **Crypto:** Live token fundamentals (Market Cap, FDV, Circulating Supply %, 24h Volume, ATH drawdown) with Conservative, Base, and Bull adoption & dilution scenario modeling.
- **Live Financial News & Market Pulse:** Editorial news wire aggregating global, Indian, and crypto headlines with color-coded topic borders, persistent custom tag pinning, and market-wide **Top Gainers / Top Losers** synced to the active filter.
- **Universal Market Search & Expanded Charts:** Upgraded the top `"Search markets..."` bar (`Alt+A` / `⌘K`) to search and jump straight across all four workspaces, and added expandable trajectory and price history modals.

### Improved
- **Refined Dark Mode & Theme Reveal:** Introduced a deeper neutral-charcoal Dark Mode palette paired with a circular View Transitions reveal when switching themes.
- **`Pro` Mode Default:** Replaced the `Learn` button with a default-ON `Pro` toggle (toggling it off enables Learner Mode tooltips without text underlines).
- **Split-Zone Watchlists:** Clicking a ticker name switches the active asset cleanly, while clicking the sparkline or price expands the full price history chart.

---

## [1.0.3] — 2026-12-17

Brand identity update.

### Added
- **Custom AXIOM Branding:** Added vector and high-resolution favicons, an Apple Touch icon, and the matching AXIOM monogram badge in the top header.

---

## [1.0.2] — 2026-12-17

Theme default and watchlist stability patch.

### Improved
- **Light Mode by Default:** New sessions now open directly in AXIOM's clean Light Mode with zero dark-flash on load, while remembering users who switch to Dark Mode.

### Fixed
- **Rapid Watchlist Removals:** Fixed card overlap and stray remove buttons when deleting multiple watchlist items back-to-back.

---

## [1.0.1] — 2026-12-17

Usability and contrast refinements.

### Added
- **Watchlist Management & Undo:** Added circular `×` remove buttons on Watchlist cards with smooth row collapse, a 4-second Undo toast, and a `"Reset defaults"` option in search.

### Improved
- **Clearer Valuation Model Badges:** Renamed diagnostic labels to `CORPORATE CASH FLOW`, `BANK EQUITY MODEL`, and `ETF / FUND (NO DCF)` with plain-English hover explanations.

### Fixed
- **Active Pill Contrast:** Resolved dark-on-dark hover text issues across segmented toggles and interactive concept labels in both Light and Dark Mode.

---

## [1.0.0] — 2026-12-17

Initial production launch of **AXIOM** on Vercel (`https://axiom-dcf.vercel.app`).

### Valuation & Financial Modeling
- **Zero-Lag Client-Side DCF Engine:** Instant 5-year and 10-year Unlevered Free Cash Flow (`FCFF`) projections with Gordon Growth & EV/EBITDA exit modes, bottom-up CAPM WACC builder, EV-to-Equity bridge, and interactive `5×5` sensitivity matrix.
- **Automatic Accounting Guardrails:** Detects Banks, NBFCs, and insurers to switch automatically to a Residual Income (`ROE` vs. `Ke`) model, and flags ETFs/funds away from corporate DCF assumptions.

### Market Data & Exports
- **Live Global & Indian Feeds:** Serverless market API powering autocomplete search, multi-year financial statements with currency normalization, and interactive historical OHLCV price charts (`1D` through `MAX`) with a Fair Value overlay.
- **Formula-Driven Excel Exports:** Downloads styled 3-sheet `.xlsx` valuation workbooks (`Assumptions`, `DCF_Model`, `Sensitivity_Matrix`) with live Excel formulas ready for Protected View.

### Experience & Learning
- **Zero-Friction Terminal:** Instant access with saved browser state, shareable model URLs, inline-editable forecast cells, adaptive Light/Dark themes, and an optional Beginner Mode with plain-English explanations for 19 core finance and valuation concepts alongside an Axiom Copilot scorecard.
