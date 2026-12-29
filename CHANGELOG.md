# Changelog

## v4.0.0 — UI 2.0 & Research Workspace · 2026-12-29

> Major release transitioning **AXIOM** from `v3.9.0` to **`v4.0.0`** — introducing a desktop-oriented multi-panel terminal architecture alongside a fully local personal research workspace. All existing `v3.x` portfolios, watchlists, saved models, and preferences remain compatible.

### Interface Redesign & Multi-Panel Shell
- **Desktop Multi-Panel Research Shell:** Introduced a compact 52px persistent primary navigation rail, a resizable contextual secondary sidebar (180–320px), an optional collapsible asset inspector (240–400px), and a flexible main research workspace with keyboard-accessible splitters, double-click width reset, persistent panel preferences, Focus Mode (`Escape` to exit), and independent desktop/mobile layouts.
- **Refined Design System & Tokens:** Unified Light Mode (`#F5F5F5` canvas, pure white panels, strict zero-blue palette) and neutral charcoal Dark Mode (`#101112` canvas, `#18191B` panels) with tighter border radii, subtle hairline separators, Inter UI typography, and tabular numeric alignment.
- **Compact Research Terminal Header:** Replaced stacked top chrome with a unified 44px bar housing single-label asset workspace tabs, watchlist previous/next navigation, Snapshot/Terminal toggle, Share, Export `.xlsx`, theme toggle, and panel controls, bringing research content significantly higher above the fold.
- **Persistent Market Status Footer:** Added a compact sidebar footer showing market open/closed status, benchmark selector (NIFTY 50, SENSEX, S&P 500, Bitcoin, or Portfolio), value, daily change, and sparkline.

### Watchlists, Command Palette & Customization
- **Unified Custom Watchlists:** Migrated existing workspace watchlists into a named multi-asset watchlist system supporting create, rename, descriptions, icons, duplicate, delete, pinning, reordering, drag-and-drop and keyboard alternatives, per-instrument notes, JSON import/export, and rich context menus.
- **Rule-Based Smart Watchlists & Screener:** Added dynamic smart watchlists with AND/OR rule groups, 14 optional templates (Reporting Soon, Upcoming Dividends, Below Saved Fair Value, Near 52-Week High/Low, High Conviction, and more), strict missing-metric handling (never treating missing data as zero), explainable match reasons, and a full-screen screener view.
- **Global Command Palette (`Ctrl+K` / `Cmd+K`):** Added fuzzy search across saved and live instruments, watchlists, research notes, saved valuation models, and `/commands` (`/note`, `/watchlist`, `/alert`, `/compare`, `/calendar`, `/simulate`, `/export`, `/theme`, `/settings`, `/focus`, `/valuation`).
- **Workspace Presets & Settings Workspace:** Replaced the single reset modal with a structured multi-section Settings workspace offering **Analyst**, **Investor**, **Market Monitor**, **Researcher**, and **Minimal** layout presets, custom saved layouts, formatting controls, keyboard shortcut reference, and full local JSON backup and restore.

### Personal Research Workspace & Financial Tables
- **Persistent Asset Inspector:** Displays company logo monograms, pricing, daily changes, market status, quick actions (Copilot, Alert, Note, Watchlist, Snapshot, Virtual Simulation), expandable details, Day and 52-week visual range bars, valuation summary, personal research profile (status, 1–5 conviction, targets, Calendar-synced review date), and separated real vs. virtual portfolio exposure, adapting cleanly for Equities, Mutual Funds, and Crypto.
- **Research Notes Workspace:** Added a top-level local-first notebook with folders, tags, color labels, pins, favorites, trash/restore, 9 reusable templates, custom templates, rich-text formatting with sanitized paste, `$SYMBOL` mentions, frozen dated financial snapshots, revision history with restore, cross-tab conflict notice, Research Board status columns, and Markdown, plain text, and print-to-PDF export.
- **Saved Valuation Models:** Enabled saving multiple named DCF / Residual Income models per security with immutable version snapshots, side-by-side assumption diff comparison, preferred model flagging, archiving, and seamless integration into the Asset Inspector and smart watchlists.
- **Personal Activity Timeline:** Added a chronological per-instrument timeline tracking watchlist changes, notes, thesis/conviction/status edits, saved valuations, and scheduled reviews with category filters and deduplication.
- **Dedicated Historical Prices & Spreadsheet Table System:** Upgraded Equities, Mutual Funds (NAV history), and Crypto with a dedicated **Prices** tab (`1M`–`MAX`, daily/weekly/monthly intervals, custom date range, date search, two-date period return & annualized return calculator, and simulation shortcut), backed by a reusable financial table featuring sorting, column resize/visibility, density toggle, drag/shift cell selection, live summary statistics (Sum, Avg, Min, Max, Median), TSV copy, CSV/XLSX export, and fullscreen mode.

### Financial Accuracy, UX & Reliability Fixes
- **Market Capitalization & Ratio Alignment:** Fixed double unit scaling in the Asset Inspector so Indian equities display accurate crore values (`₹8.94 L Cr` / `₹8,93,921 Cr` for TCS) and global equities display accurate trillion/billion values (`$5.00T` for Apple). Aligned `P/E (TTM)` and `EPS (TTM)` across both **Snapshot** and **Terminal** with explicit annual fallback labeling (`EPS (FYxxxx)`), guarded loss-making P/E against clamping artifacts, unified `ROCE` as `EBIT / (Book Equity + Total Debt)` while excluding banks and NBFCs, and prevented cross-currency peer market-cap mixing even for bundled reference peers.
- **Refined Chrome & Platform Awareness:** Consolidated to a single desktop theme toggle in the primary navigation rail (mobile menu accessible on narrow screens), aligned asset class tabs evenly, hid redundant header search while the sidebar search is open, switched keyboard hints to OS-aware labels (`Ctrl+K` / `Cmd+K`, `Ctrl+C` / `Cmd+C`), and applied matte obsidian checkbox accents in Light Mode.
- **Navigation, Focus & Calendar Fixes:** Fixed the Equity Terminal `More` tab menu below `1536px` so overflow tabs never clip, prevented the Snapshot sticky section bar from floating across charts inside the scrollable workspace, synchronized Calendar Economic Events directly with the top market-scope selector (`India`, `United States`, `Global`), prevented `"report"` headlines from falsely matching `"repo"`, made watchlist action buttons touch-accessible on tablets, and flushed Research Notes autosave synchronously on note switch, tab hide, and page unload.
- **Independent QA Infrastructure:** Added reusable read-only UI, browser, and financial QA subagent definitions plus an automated local Chrome Playwright regression suite covering multi-viewport layouts, theme consistency, overflow checks, and synchronized table scrolling.

## v3.9.0 — Investment Calendar & Income Intelligence · 2026-12-26

### New Features
- **Dedicated Calendar Workspace:** Added a top-level **Calendar** workspace in the primary sidebar with **Overview**, **Calendar**, **Income**, **Corporate Actions**, **Earnings**, **Economic Events**, **Recurring**, and **Forecast** views, global market/portfolio/currency/timezone filters, and full functionality with or without an existing portfolio.
- **Calendar Overview Dashboard:** Summarizes received income, confirmed upcoming income, estimated 12-month run-rate, upcoming investment commitments, 30-day portfolio events, and next scheduled installment — strictly distinguishing actual receipts from declared and estimated income — alongside Today/Tomorrow/7D/Month/30D event feeds, a compact monthly calendar, monthly income timeline, and recent receipts.
- **Interactive Financial Calendar:** Implemented Month, Week, Day, Agenda, and Annual views with date navigation, month/year/date jumpers, search, category filters, `+N more` overflow handling, lifecycle-stage expansion (ex-date, record date, payment date without duplicating transactions), and a contextual event detail drawer linking directly to Terminal, News, Virtual Portfolios, Reminders, and `.ics` export.
- **Historical Dividend Entitlement & Yield Analytics:** Calculates eligible dividend quantities by replaying ledger history per account prior to market-specific ex-date cutoffs (preserving entitlement after subsequent sales and never assuming ex-date equals payment date or marking overdue payouts as received), plus Trailing Yield, Forward Yield, and split-adjusted Yield on Cost without auto-annualizing one-time special dividends.
- **Income Analytics Dashboard:** Classifies investment income strictly from ledgers (excluding external deposits, withdrawals, redemptions, and principal repayments) with `1M` to `MAX` period controls, gross/withholding/net separation, breakdowns by Month, Quarter, Calendar Year, Indian Financial Year, Sector, Asset Class, Account, Currency, and Income Type, top contributor concentration (HHI), and privacy-safe CSV export.
- **Corporate Actions & Earnings Calendar:** Added expandable impact previews for stock splits, reverse splits, bonus issues, rights issues, and buybacks with duplicate-accounting safeguards and explicit confirmation requirements, alongside quarterly earnings calendars displaying consensus EPS estimates (only where available), actual EPS, and honest surprise calculations.
- **Economic Events Calendar:** Aggregates verified central bank RSS releases (Federal Reserve, RBI, ECB) and public macro news with origin and user-local timezone conversion, importance tags, and an educational indicator guide without hardcoding unconfirmed future dates.
- **Recurring Investment Management & Funding Calendar:** Supports mutual fund SIPs, equity/ETF recurring buys, crypto DCA, deposits, SWPs, STPs, and virtual schedules with annual step-ups, pause/resume/skip controls, and monthly cash shortfall detection identifying affected installments.
- **Passive Income Forecast, DRIP Simulator & Income Goals:** Projects Conservative, Base, and Optimistic passive income scenarios (preventing double-counting of confirmed Year 1 payouts), compares 4 dividend reinvestment strategies respecting whole-share residual cash and XIRR, and evaluates custom monthly income goals with required-capital calculations.
- **Manual Events, Reminders & Standard ICS Export:** Added local personal reminders with recurrence, completion toggles, duplicate/edit/delete actions, quiet-hour notification controls, and RFC 5545 `.ics` export compatible with Google Calendar, Outlook, and Apple Calendar.

### Reliability & Isolation
- Added cross-provider event deduplication with revision history tracking, strict historical replay point-in-time filtering (hiding future/unannounced events and stripping future actuals), and strict separation between real and virtual portfolios.

## v3.8.0 — Mutual Fund Intelligence & Portfolio Overlap · 2026-12-25

### New Features
- **Mutual Fund Discovery & Screener:** Added live AMFI scheme universe discovery supporting search by scheme name, AMC, AMFI code, ISIN, and category, with Direct/Regular, Growth/IDCW, and structure filters, customizable columns, pagination, and saved screener presets.
- **Expanded Mutual Fund Terminal:** Upgraded the Mutual Fund workspace with **Discover**, **Overview**, **Performance**, **Holdings**, **Risk**, **SIP Analysis**, **Expenses**, **Management**, **Compare**, **Changes**, and **News** views, while preserving the wealth compounding curve and Maturity Matrix.
- **Full Historical NAV & Rolling Returns:** Loaded full daily NAV histories from AMFI/MFapi with `1M` to `MAX` and custom ranges, 8 interactive chart modes, synchronized benchmark comparisons, calendar and Indian financial-year return tables, rolling-return consistency histograms, and comprehensive risk metrics (including Tracking Difference for passive funds).
- **Underlying Holdings Engine & Local AMC Importer:** Connected the local disclosure importer (`.xlsx`, `.xls`, `.csv`, `.tsv`, and text-based `.pdf`) directly inside Mutual Fund Holdings, storing dated portfolio snapshots independently from personal transactions with reconciliation validation and equity drill-down.
- **Weighted Portfolio Overlap Calculator:** Added pairwise overlap heatmap analysis for 2–10 funds using ISIN-verified `Σ min(weight A, weight B)` matching, Jaccard similarity, scope filters (Total, Equity, Debt, Issuer, Sector), optional cash inclusion, date-mismatch warnings, and shared/unique security breakdowns.
- **Look-Through Portfolio Exposure & Hidden Concentration:** Added a **Direct Holdings / Look-Through Holdings** toggle inside Portfolio, supporting recursive Fund-of-Funds/ETF expansion with cycle guards, exact reconciliation preserving undisclosed funds, expandable contributing fund paths, and Before-vs-After HHI and concentration metrics.
- **Direct vs. Regular, Expense Drag & SIP Intelligence:** Added synchronized historical Direct vs. Regular plan comparison (zero double-counting of TER), an interactive long-term Expense Ratio & Fee Drag calculator, and fund-level historical SIP backtesting with installment breakdowns and equal-cash-flow comparisons.
- **Monthly Portfolio Change Tracking & Fund Management:** Added multi-snapshot diffing reporting weight shifts in percentage points without misclassifying unchanged-quantity moves as trades, plus local verified factsheet metadata attribution.
- **Ticker 2.0 Integration:** Connected disclosed mutual fund holdings into Portfolio Intelligence for separate direct vs. estimated indirect exposure and deduplicated story matching, with strict historical replay isolation.

### Fixes
- Corrected two featured Indian mutual fund scheme identifiers after live AMFI verification (**Bandhan Multi Asset Allocation Fund** and **ICICI Prudential Floating Interest Rates Fund**).
- Fixed nested-parenthesis parsing in AMFI subcategory filter labels and ensured mutual fund holdings in Ticker Portfolio Intelligence display human-readable fund names instead of raw AMFI codes.

## v3.7.0 — Ticker 2.0 & Market Intelligence · 2026-12-25

### New Features
- Upgraded **Ticker** into a unified market intelligence workspace with **Overview**, **News**, **Trending**, **Movers**, **Sectors**, **Events**, **Watchlist**, and **Portfolio** views, plus shared market and time filters persisted locally.
- Added a compact **Market Snapshot** across Indian indices, US indices, Bitcoin/Ethereum (with global market cap and dominance where available), Gold, Silver, Crude Oil, and USD/INR, paired with a universe-labeled **Market Pulse** breadth bar and an expandable deterministic **Daily Market Brief**.
- Added **News Engine 2.0** with multi-category event classification, story clustering and syndicated duplicate folding, publication-date protection against stale breaking tags, security-to-news mapping with ambiguous-symbol guards and local override controls, and a deterministic contextual **Financial Sentiment Engine** supporting asymmetric instrument-level impact.
- Added the **Trending & Market Activity** scoring engine (Activity Score, independent directional signal, and Data Confidence) with a sortable, column-configurable table and **Market Movers** covering gainers, losers, volume, turnover, unusual volume, gaps, session reversals, 52-week highs/lows, and benchmark-relative performance.
- Added the **"Why is this moving?"** research drawer with confirmed vs. possible catalysts, component breakdowns, interactive price chart with mapped event markers, chronological developments, and quick actions to open **Terminal**, **Watchlist**, **Compare**, **Historical Simulation**, **Invest Virtually**, or **Alerts** while preserving originating filters.
- Added **Sector Intelligence** (interactive heatmap, constituent drill-down, and verified index vs. constituent-sample disclosures), **Market Events**, **Personalized Watchlist Intelligence**, local-only **Real & Virtual Portfolio Intelligence** (direct sector exposure, daily contribution estimates, and Portfolio Daily Brief), dedicated **Cryptocurrency Intelligence** views, a configurable **Global Ticker Strip**, and a local-first **Alert Center**.

### Reliability & Isolation
- Added request deduplication, shared TTL caching, exponential backoff, cancellation, visibility-aware polling, and honest unavailable/delayed states across market intelligence endpoints.
- Preserved strict **Time Travel** historical replay isolation so live ticker strips, live alerts, and current market intelligence never leak into past simulated dates.

## v3.6.0 — Investment Sandbox & Virtual Portfolio Management · 2026-12-23

### New Features
- Create local virtual portfolios or explore eight demo investor profiles separately from your real holdings.
- Launch historical simulations from Terminal, replay daily closes and fund NAVs with Time Travel, and model lump sums, SIPs, recurring deposits and partial withdrawals.
- Place paper orders, review their potential portfolio impact and record decisions in a journal. No orders reach a broker.
- Compare up to five investments and explore target-price scenarios.

### Improvements
- Set individual amounts, weights and schedules. Preview funding needs, save templates and recalculate a simulation before saving changes.
- Review longer market histories and compare portfolios with benchmarks on common closing dates.
- Compare fee-free results with estimated fund stamp duty or custom transaction costs.
- Read instrument and fund names, formatted amounts and interactive performance charts across desktop and mobile in both themes.

### Fixes
- Historical simulations follow the earliest investment or deposit. Fixed windows can be extended without moving other investments.
- Date validation explains unavailable coverage and prevents purchases before available history.
- Benchmark comparisons exclude provisional prices at period boundaries. Holdings rows no longer show an extra divider above each name.

## v3.5.0 — Portfolio Intelligence & Risk Analytics · 2026-12-22

### Performance and benchmarks

- Compare portfolio growth with a price index, Bitcoin, gold futures or a weighted mix. See what the same deposits and withdrawals would have been worth alongside your portfolio.
- Explore daily and rolling returns, calendar or April-start heatmaps and dated cash flows. Inspect the coverage behind each result.

### Risk and diversification

- Review drawdowns, recovery periods, historical losses and correlations. Enter a currency-specific risk-free rate to calculate excess-return ratios.
- Explore exposure by security, account and available classifications. Inspect concentration thresholds and trace linked contributions to ledger entries.

### Privacy and reliability

- Historical analysis runs locally. Missing prices, unknown costs and unavailable benchmark series are flagged. Existing imports, reconciliation and backup formats are preserved.

All notable releases of **AXIOM** follow Semantic Versioning (`vMAJOR.MINOR.PATCH`).

---

## v3.4.1 · 2026-12-22

### Portfolio
- Detailed CAS imports now read equity and mutual fund tables separately. Closing quantities check the ledger without adding extra shares or units.
- Matching broker executions are excluded from overlapping statements. Review discrepancies and rejected lines before saving.
- Holdings with unknown acquisition costs now count toward quantities and available market value. Cost-based returns stay unavailable until the basis is complete.

### Terminal
- Rounded the scenario, forecast and peer tables and removed the contrasting strip behind row labels.

## v3.4.0 · 2026-12-22

### Portfolio imports

- Stage multiple spreadsheets and text-based CAS PDFs locally, including password-protected statements. Review the detected source and destination before saving.
- Compare statement quantities with dated ledger balances, inspect overlapping trades and confirm reconciled opening replacements.
- Inspect local import decisions, export exceptions and check for dependent edits before undoing a batch.

PDF support is limited to recognized text tables. Scans and unfamiliar layouts require a spreadsheet export.


## [3.3.1] — 2026-12-22

### Portfolio imports
- Open Excel, CSV and TSV statements locally. Check the suggested worksheet, headings, statement date and market value units before importing.
- Review automatic repairs, missing fields and excluded statement rows. Resolve company names through optional market search.
- Record opening positions with known costs and keep reference valuations separate while costs are missing. Compare overlapping positions before importing again.
- Analyze fund disclosures separately from personal holdings. Compare the reported total with accounting positions and inspect derivative exposure independently.
- Resolve NSE equities, listed REITs and covered US stocks locally by ISIN. Review unmatched names and unsupported assets in groups.
- Model a custom investment or scaling factor with fractional or whole units. See unallocated exposure and residual cash before saving.

## [3.3.0] — 2026-12-22

### Portfolio
- Track stocks, ETFs, mutual funds and crypto across portfolios and brokerage accounts. Inspect FIFO purchase lots, realised gains, open positions, income and expenses.
- Review allocation and historical values, then inspect the dated cash flows behind each annualised return. Choose holdings-only reporting or include a complete cash ledger.

### Imports and reports
- Add transactions individually or review CSVs before importing. Check duplicates, correct rows, compare cash totals and undo a batch with a fresh balance check.
- Export a nine-sheet Excel report or separate holdings and transaction CSVs directly from the browser.

### Mobile and navigation
- Review CSV entries on small screens with quantities, charges and duplicate decisions grouped together. Saved watchlist stars now appear in gold in Snapshot and Terminal.

### Privacy and recovery
- Hide financial figures and keep records on this device. Save password-protected backups to move portfolios between browsers or recover local history.

---

## [3.2.0] — 2026-12-22

**v3.2.0 — Advanced Valuation & Risk Analysis + Terminal Workspace Redesign**

Transforms AXIOM from a single-point valuation calculator into an interconnected valuation and risk analysis terminal with four client-side analytical tools, a spacious modular Terminal workspace, Snapshot insights, on-demand Axiom Copilot risk audits, and expanded formula-driven Excel exports.

### Added
- **Reverse DCF & Reverse Residual Income:** Added a bounded numerical solver (with root-bracketing and convergence checks) that solves for the annual revenue growth rate—or sustained ROE for Banks and NBFCs—implied by the current or custom target share price, paired with a shaded historical vs. Base Case vs. market-implied trajectory chart and pricing residual diagnostics.
- **Bear / Base / Bull Scenario Analysis:** Added three independently editable valuation cases evaluated through the full FCFF or Residual Income engine, editable scenario probabilities requiring an exact 100% total, a prominent probability-weighted fair value, an expanded horizontal Bear-to-Bull valuation range chart, Base Case resync detection without losing custom Bear/Bull edits, and confirmation-gated apply-to-main controls.
- **Configurable Sensitivity Matrix (`3×3`, `5×5`, `7×7`):** Upgraded the Terminal sensitivity matrix with dynamic X/Y axis variable selection scoped to the active model, editable step intervals, Fair Value vs. Upside/Downside display toggle, clean signed zero/decimal formatting, touch/hover cell inspection, and explicit `N/A` convergence guardrails.
- **Interactive Tornado Chart:** Added one-variable-at-a-time sensitivity analysis ranking valuation drivers by absolute per-share swing, supporting collapsible shock editors, currency vs. percentage impact toggles, asymmetric/same-side outcome handling, and dynamic driver insights.
- **Terminal Workspace Redesign & Cross-Asset Parity:** Rebuilt the Terminal across **Indian Stocks**, **Foreign Stocks**, **Mutual Funds**, and **Crypto** with a full-width persistent Valuation Header (`Market Price`, `Fair Value`, `Upside`, and `WACC` or `Cost of Equity`—or NAV/Corpus/Scenario equivalents for Mutual Funds and Crypto), underlined internal workspace tabs (`Overview`, `Analysis`, `Forecast`, `Peers`, `News`), a collapsible two-column layout with natural auto-collapse on Peers/News, and touch-friendly mobile bottom sheets showing live valuation figures while tuning assumptions.
- **On-Demand Watchlist Split-Control & Pinning:** Replaced the permanently fixed Terminal watchlist column with a compact split-control beside the asset title (`★` save/remove with Undo + `⌄` floating watchlist browser/mobile sheet) that can also be pinned into the left assumptions rail across sessions.
- **Expanded Analytical Workbench & On-Demand Copilot Drawer:** Added a distraction-free expanded modal inside the Analytical Workbench and converted **Axiom Copilot** (including its Valuation Football Field and deterministic **Risk & Expectations Audit**) into an on-demand overlay drawer closed by default.
- **Snapshot Valuation Insights:** Added a compact **Valuation Insights** card in Snapshot Mode surfacing market-implied growth/ROE, Bear–Bull range, probability-weighted fair value, and the top valuation driver with direct navigation to the corresponding Terminal Analysis tool.
- **Learner Mode & Expanded Formula-Driven `.xlsx` Exports:** Added plain-English glossary definitions for the new risk/analysis concepts alongside four new formula-linked Excel worksheets (**Reverse DCF**, **Scenarios**, **Sensitivity**, and **Tornado Analysis**) with Protected View cached value compatibility.
- **Real Peer Comparison & Bank-Specific Comparables:** Replaced synthetic peer placeholders with live competitor discovery and curated industry peer sets, excluded negative-earnings multiples and enterprise-value ratios on banks/financial institutions, excluded the selected company from peer medians, added observation counts alongside valuation premiums/discounts and percentage-point profitability spreads, added custom peer search/add/remove/reset controls, and safeguarded Axiom Copilot's Football Field against unverified comparables.
- **Modernised Borderless Forecast & Contextual Editing:** Replaced boxed inline table inputs with a borderless financial statement table featuring subtle hover cues, anchored desktop numeric popovers (with keyboard navigation, formula explanations, model-value restoration, and mobile bottom sheets), read-only formula popovers on calculated lines, Undo/Redo history, and an on-demand **Review changes** panel.
- **Contextual Scenario Analysis & Compact Sensitivity Controls:** Streamlined **Scenario analysis** with contextual assumption and probability editing, horizontal valuation range markers with anti-overlap labeling, and per-scenario `⋯` action menus, and simplified the top axis/step controls above the existing **Sensitivity** heatmap without altering the heatmap matrix itself.
- **Complete Snapshot Redesign:** Rebuilt **AXIOM Snapshot** across all four asset workspaces around a full-width unified asset header (with split Watchlist controls and interactive data-freshness transparency), sticky smooth-scroll section anchors (`Overview`, `Fundamentals`, `Insights`, `News`), a spacious `65/35` price-history chart (with genuine volume bars where supported) and 30-second summary workspace, borderless **Key statistics** with inline metric popovers, expandable **What's going well** / **What to watch** diagnostics, and collapsible glossary and provenance sections.
- **Responsive Layout, Alignment & Dynamic Chart Scaling:** Simplified asset workspace tabs to clean single-label navigation across desktop and single-row mobile layouts, aligned horizontal container boundaries across Snapshot and Terminal workspaces, and upgraded trajectory, revenue, price-history, and compounding SVG charts to scale cleanly to available container width across viewport resizes and panel toggles.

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
