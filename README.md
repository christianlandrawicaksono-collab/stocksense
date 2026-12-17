<p align="left">
  <img src="src/app/icon.svg" width="48" height="48" alt="StocksSense Diamond Seal Logo" />
</p>

# StocksSense — Indonesian Stock & Global Macro Intelligence Terminal

> 🌐 **English** | [Bahasa Indonesia](README.id.md)

[![Next.js](https://img.shields.io/badge/Next.js-16.4-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.3-blue?style=for-the-badge&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![Three.js](https://img.shields.io/badge/Three.js-3D_Globe-000000?style=for-the-badge&logo=threedotjs)](https://threejs.org/)
[![Neon](https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=for-the-badge&logo=postgresql&logoColor=black)](https://neon.tech/)
[![Better Auth](https://img.shields.io/badge/Better_Auth-OAuth_2.0-111827?style=for-the-badge)](https://www.better-auth.com/)
[![Vitest](https://img.shields.io/badge/Vitest-312_Tests-6E9F18?style=for-the-badge&logo=vitest)](https://vitest.dev/)
[![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?style=for-the-badge&logo=playwright)](https://playwright.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

**StocksSense** is an institutional-grade Indonesian stock market (**IDX / IHSG**) and global macro intelligence web platform that unifies a **Financial Times-inspired 3D global news & physical-world telemetry broadsheet**, a **Matte Obsidian trading & quantitative workstation**, and a **2.5D spatial Investigation Research Canvas** backed by **Neon Serverless PostgreSQL** inside a cleanly isolated **Tri-Mode** architecture:

1. **News Mode (`/?mode=berita` — Warm Ivory `#FBFBFA`):** Opens onto an unobstructed full-bleed 3D Earth (`Satelit Atlas ↔ Kartografi FT` live GLSL crossfade) featuring **3D Physical Corridors & live open-data feeds** (BMKG InfoGempa, GDACS, Open-Meteo Marine, optional NASA FIRMS), optical off-center `camera.setViewOffset()` scrollytelling across 5 macro regions, an adaptive **Personal Editorial Desk** for signed-in users, **`id-ID` Audio Briefing**, **FT Spotlight Video Desk**, and a domestic IDX broadsheet with **Morning IDX Brief**, **Watchlist Catalyst Digest**, inline live `%` quote chips, and **AI Market Brief**.
2. **Terminal Mode (`/?mode=terminal` — Matte Obsidian `#080A0F`):** A high-density Matte Obsidian + StocksSense Teal workstation unifying a **Persistent WebGL Hybrid Dark Orbital 3D Globe**, **TradingView Lightweight Charts v5** (`15m` intraday, `MA20/50`, `EMA20`, `Bollinger Bands`, `RSI`, `MACD`, **Event Pins**, **60 FPS Volume Profile**, **Relative `%` Overlay**, and cloud-synced **S/R Drawings**), **IDX30/LQ45 Quant Screener & Thematic Baskets**, **Piotroski F-Score & CFO/FCF Quality Engine**, **BEI 2026 Tick/ARB & FCA/UMA Notation Radar**, **Macro What-If Stress-Test**, **Time Machine 3D Probability Terrain**, **Strategy Replay**, **IDX Catalyst Calendar**, **Trade Journal**, **Alert Center**, and atomic **Paper Trading** with headless `Limit Buy` / `TP` / `SL` monitoring.
3. **Investigation Research Canvas (`/?mode=canvas` — Warm Editorial Desk `#F2EFE7` ↔ Obsidian `#090C12`):** A pure-manual, AI-free 2.5D detective evidence board for connecting pinned news clippings, live IDX mini-charts with manual **Target/Invalidasi** price thresholds, macro & video nodes, thesis notes, and collapsible **Grouping Zones** using **semantic catenary threads**, **The Evidence Ledger**, `Shift+Drag` marquee selection, cross-mode backlinks, **SVG/PNG/JSON export**, Neon cloud sync with `409` conflict resolution, and **public read-only shareable snapshots (`/canvas/share/[slug]`)**.

---

## 📑 Table of Contents

- [Interface Showcase](#-interface-showcase)
- [Tri-Mode Deep Feature Breakdown](#-tri-mode-deep-feature-breakdown)
  - [1. News Mode (`/?mode=berita`)](#1--news-mode-modeberita-ft-editorial-3d-physical-corridors--idx-broadsheet)
  - [2. Terminal Mode (`/?mode=terminal`)](#2--terminal-mode-modeterminal-dark-orbital-globe-quant-screener--pro-trading)
  - [3. Investigation Research Canvas (`/?mode=canvas`)](#3--investigation-research-canvas-modecanvas-semantic-graph-ledger--share-snapshots)
  - [4. Epistemic Data Provenance Architecture](#4--epistemic-data-provenance-architecture)
  - [5. Contextual Gemini AI Analyst](#5--contextual-gemini-ai-analyst)
  - [6. Orbital Observatory Auth, Cloud Sync & Security Hardening](#6--orbital-observatory-auth-neon-cloud-sync--security-hardening)
- [Keyboard Shortcuts Reference](#-keyboard-shortcuts-reference)
- [API Routes & Caching Architecture (27 Endpoints)](#-api-routes--caching-architecture-27-endpoints)
- [Database Schema (Neon PostgreSQL + Drizzle ORM)](#-database-schema-neon-postgresql--drizzle-orm)
- [Tech Stack & Project Structure](#-tech-stack--project-structure)
- [Getting Started Locally](#-getting-started-locally)
- [Testing & Verification](#-testing--verification)
- [Data Integrity & Disclaimer](#-data-integrity--disclaimer)
- [Author & License](#-author--license)

---

## 🖼️ Interface Showcase

| FT Editorial 3D Hero — Kartografi FT Mode | Style A Off-Center Scrollytelling — Satelit Atlas |
| :---: | :---: |
| ![FT Editorial 3D Hero — Kartografi FT](docs/screenshots/news-hero-cartography.jpg) | ![Style A Scrollytelling — Satelit Atlas](docs/screenshots/news-scrollytelling-atlas.jpg) |

| Domestic IDX Broadsheet & AI Market Brief | Unified Dark Obsidian Terminal & 3D Globe |
| :---: | :---: |
| ![Domestic IDX Broadsheet](docs/screenshots/news-broadsheet-bei.jpg) | ![Unified Dark Obsidian Terminal](docs/screenshots/terminal-dark-globe.jpg) |

| Pro Multi-Pane Chart (`EMA20`, `BB`, `RSI`, `MACD`) | Investigation Research Canvas — Warm Editorial Desk |
| :---: | :---: |
| ![Pro Multi-Pane Chart Indicators](docs/screenshots/terminal-pro-indicators.jpg) | ![Investigation Research Canvas Warm Desk](docs/screenshots/canvas-warm-desk.jpg) |

---

## 🌟 Tri-Mode Deep Feature Breakdown

### 1. 🗞️ News Mode (`/?mode=berita`): FT Editorial 3D, Physical Corridors & IDX Broadsheet

* **Full-Bleed Interactive 3D Global News Globe (Dual-Style GLSL Shader):**
  * Real-time GLSL shader crossfade between **Satelit Atlas** (NASA Blue Marble daylight atlas, soft cloud layer, UTC day/night terminator, paper contact shadow, architectural meridian ring) and **Kartografi FT** (porcelain oceans, bone-ivory stippled continents, charcoal ink borders, FT Teal highlights).
  * **Style A Optical Off-Center Scrollytelling (`camera.setViewOffset()`):** Opens unobstructed (`pointer-events` pass-through so you can drag/spin directly), then shifts optically left as 5 macro regional chapters (`01 Wall Street & The Fed` → `05 Domestik & IHSG`) with **Regional Pulse Bars** scroll down the right.
  * **3D Physical Corridors & Real-World Open-Data Telemetry (`/api/corridors`):** Plots strategic maritime/commodity corridors and live physical hazards onto the 3D Globe using **BMKG InfoGempa**, **GDACS (UN/EC)** disaster alerts, **Open-Meteo Marine** checkpoint wave heights, and optional server-only **NASA FIRMS VIIRS** thermal hotspots — linked via a **causal theme resolver** directly to exposed IDX sectors and tickers.
  * **Vertical Timeline Rail + Unified Bottom-Left Dock + Explore Mode (`H`):** Frosted progress rail with anti-collision label positioning, portaled control dock (`Atlas/Kartografi`, `Siang/Malam`, `Awan`, `Titik`, `Zoom`, `Explore H`), and automatic WebGL GPU pause (`IntersectionObserver`) when scrolling into the broadsheet.
* **Adaptive Hero — Guest View vs. Logged-In Personal Editorial Desk (`LoggedInBriefHero`):**
  * When authenticated, replaces the generic guest hero with a *myFT × FirstFT*-inspired **Personal Editorial Desk**: live WIB IDX trading session status, optional Paper Portfolio summary pill, up to 3 prioritized **Radar Pantauanmu** rows (Watchlist target triggers, near-buy proximity, active catalysts, fresh headlines) wired straight into Terminal & 3D Globe regions, and a dynamic **Lanjut Canvas / Buka Terminal** secondary CTA.
* **FT Editorial Impact Strip & `id-ID` Audio Briefing (`useSpeechSynthesisPlayer`):**
  * High-signal editorial impact strip plus built-in Indonesian (`id-ID`) **Web SpeechSynthesis** audio narration for both the **Audio Morning Desk** and individual articles inside `NewsReaderDrawer`.
* **FT Spotlight Video & Live Market Broadcast Desk (`/api/news/videos`):**
  * Isolated outside filter re-keying so YouTube playback never resets during filtering/searching, backed by Next.js `"use cache"`, 70+ IDX ticker detection, keyboard/touch volume controls, and a resilient timeout fallback UI with one-click retry & direct YouTube launch when embeds stall.
* **Hybrid Global & Indonesian RSS Pipeline (`/api/news/global` + `/api/news`):**
  * Aggregates global wires (CNBC World/Finance, BBC Business, Google News Global Markets) geo-tagged to 6 hotspots (`US`, `EU`, `ME`, `CN`, `JP`, `ID`) with **Impact to IHSG & IDX Tickers** pull-quotes and 1-click **"Translate & Bedah Impact (AI)"**.
  * Hardened RSS sanitizer blocking unsafe non-`http(s)://` links, negation- and macro-aware Indonesian sentiment classifier (`inflasi naik`, `suku bunga dikerek`, `gagal rebound`), case-sensitive uppercase IDX ticker matcher, and stale-while-revalidate protection.
* **Domestic IDX Broadsheet (`#editorial-paper-section`):**
  * 3-day multi-source Indonesian capital market desk (CNBC Indonesia, ANTARA, CNN Indonesia, Kontan, Google News IDX) featuring **Morning IDX Brief**, **Watchlist Catalyst Digest** (with `Riwayat` badges for past corporate actions), **inline live `%` quote chips** (lazy batch `/api/quotes`), **AI Market Brief**, decluttered FT-style `NewsFilterBar` with origin-aware editorial popovers, scroll-revealed right-aligned `NewsFloatingDock`, 1-click **Pin to Canvas** (with **Cross-Mode Backlinks**), cloud/local bookmarks, and focus-trapped portaled `NewsReaderDrawer` (`z-[70]`).

---

### 2. 🌍 Terminal Mode (`/?mode=terminal`): Dark Orbital Globe, Quant Screener & Pro Trading

* **Persistent WebGL Hybrid Dark Orbital Earth (`WorldGlobe3D` + `UnifiedGlobalCommandDeck`):**
  * Preserves the Three.js WebGL context across view transitions to eliminate expensive re-initialization lag.
  * Tracks **10 global financial hubs** (`ID`, `US`, `JP`, `HK`, `SG`, `KR`, `CN`, `UK`, `DE`, `AU`) and **40 live blue-chip equities** with currency normalization (`GBp → GBP`), NASA Blue/Black Marble, UTC terminator, ~5,400 Fibonacci instanced micro-dots, animated 3D comet arcs into Jakarta (`IDX`), market spikes, radar ripples, and **3D Physical Corridors** overlay.
  * Automatically collapses by default on mobile (`< 768px`) so the active IDX ticker header, KPIs, and chart stay above the fold.
* **TradingView Lightweight Charts v5 (Institutional Multi-Pane Engine):**
  * Supports `Candlestick`/`Line`, `15m` intraday (with 60s live candle tick sync), `Volume`, `MA20`, `MA50`, **`EMA 20`**, **`Bollinger Bands (20, 2σ)`**, dynamic multi-pane **`RSI (14)`** and **`MACD (12, 26, 9)`**, dividend markers, and Fair Value / Target Buy lines — updating in-place without resetting user zoom/pan.
  * **Advanced Chart v5 Overlays:** **60 FPS Volume Profile** histogram, **Event Pins** (news & corporate action markers directly on candles), **Relative `%` Comparison Overlay** (compare price performance against IHSG or peer IDX tickers), and cloud-synced horizontal **Support / Resistance / Note Drawings** (`/api/user/chart-drawings`).
* **8-Tab Institutional Analysis Suite (`TerminalTabsBar`):**
  1. **Valuasi & P/E (`StockValuationTab`):** Interactive **P/E Valuation Gauge Arc (`-2 SD`..`+2 SD`)**, Graham Intrinsic Value, Margin of Safety, and **Macro What-If Stress-Test (`MacroSensitivityMatrix`)** modeling sensitivity to BI Rate, USD/IDR, Brent, Coal, Gold, and S&P 500 shocks.
  2. **Simulasi & Replay (`StockDcaSimulatorTab` + `StrategyReplayPanel`):** Split-adjusted **DCA & Lump-Sum Simulator** (with DRIP vs. IHSG benchmark) plus interactive **Strategy Replay** to step through historical paper-trading executions bar-by-bar.
  3. **Time Machine 3D (`TimeMachine3DPane`):** Interactive Three.js **3D Probability Terrain** generated via Monte Carlo IDX return bootstrapping.
  4. **Profil & Quant (`StockFundamentalTab` + `StockQuantScorecard`):** Live Yahoo Finance fundamentals (`ROE`, `DER`, `PBV`, `EPS` with USD-to-IDR conversion, `Payout Ratio`, scale-normalized `Dividend Yield`), **CFO & FCF cash-flow quality metrics**, **Piotroski F-Score (0–9)** engine with honest `N/A` handling for IDX banks (Current Ratio / COGS Gross Margin), Yahoo historical financial charts, **Ringkas ↔ Detail Institusi** toggle, **5-Pillar Stock Health Ribbon**, and **Epistemic Provenance Badges**.
  5. **Screener BEI (`IdxScreenerPane` + `/api/screener`):** Live **IDX30 & LQ45 Quantitative Screener**, interactive quadrant map, multi-factor sorting/filtering, and **IDX Thematic Baskets** quick-filter chips (e.g., Big Banks, Commodity Exporters, High Dividend, Telco/Infra).
  6. **Berita & Katalis (`StockNewsTab` + `CatalystCalendarPanel`):** Ticker-scoped news wire + **IDX Corporate Action & Catalyst Calendar** (`/api/catalysts`) + **Sector Treemap Canvas** & **Market Overview** (`MarketOverviewPane`) with IDX domestic macro anchors.
  7. **Bandingkan (`StockCompareTab`):** Side-by-side head-to-head fundamental, valuation, and quant factor comparison across multiple IDX tickers.
  8. **Alokasi (`StockAllocationTab` + `PortfolioAnalyticsPanel`):** Watchlist capital allocation & lot calculator plus live **Portfolio Analytics** (sector concentration, risk/return breakdown, P&L attribution).
* **BEI 2026 Compliance, FCA/UMA Notation Radar & Pro Side Docks:**
  * **IDX Special Notation & FCA Radar (`idx-notations.ts`):** Automatically flags **FCA price-watch stocks (`≤ Rp50`)**, special-notation alerts, and **UMA (Unusual Market Activity)** news signals directly in `TerminalAssetHeader`.
  * **Left Intelligence Dock:** 5-axis **Snowflake Score** (prioritizing live Yahoo ROE/DER over static reference), **Technical Summary Meter**, **Pivot Points** (`S3`–`R3`), and **BEI 2026 ARA / ARB Calculator** featuring official IDX tick-fraction snapping and regime switcher (**`Reg 7%`**, **`Reg 15%`**, **`FCA 10%`**).
  * **Right Trading Desk Dock (`Desk & Lot` slide-over drawer on `< 1280px`):** **Risk/Reward & Position Sizer** (`1R`/`2R`/`3R`), **Paper Trading IDX Simulator** (`Rp 100M` virtual equity, BEI `0.15%` buy / `0.25%` sell fees, atomic PostgreSQL transactions, headless `Limit Buy` / `Take Profit` / `Stop Loss` order watcher), **Trade Journal** (strategy tags: `VALUE`, `BREAKOUT`, `DIVIDEND`, `SWING`, `MACRO` + notes), and **Synced Price & Volume Alert Center**.

---

### 3. 🧵 Investigation Research Canvas (`/?mode=canvas`): Semantic Graph, Ledger & Share Snapshots

* **Pure Manual 2.5D Detective Workspace (`Warm Editorial Desk #F2EFE7` ↔ `Obsidian #090C12`):**
  * Distraction-free research canvas with **zero AI button clutter** (`Konsultasi AI` is hidden in Navbar when in Canvas mode).
  * Auto-expanding floating left rail (with touch expand button on mobile), unclipped sibling **Board Manager Flyout** (up to 5 boards), **1-click Thesis Board Templates**, minimap navigation, alignment snap guides, and **viewport culling** for smooth 60 FPS panning/zooming even on dense boards.
* **Rich Node Types & Live Thesis Thresholds:**
  * Pin **News Clippings**, **Live IDX Stock Mini-Charts** (`1Bl`/`3Bl`/`1Th` sparklines with manual **Target** & **Invalidasi** horizontal threshold lines and live trigger badges), **Macro Indicator Cards**, **Video Evidence Cards**, **Thesis Notes**, and collapsible **Grouping Zones** (collapsing hides enclosed cards and auto-expands when focused from the Ledger).
  * **Cross-Mode Backlinks:** Open any pinned article in `NewsReaderDrawer` or jump straight to `TerminalAssetHeader` — and jump back directly to the linked Canvas board & node.
* **Semantic Catenary Threads & The Evidence Ledger (`CanvasLedgerOverlay`):**
  * Gravity-sag SVG catenary strings supporting **semantic causal relations**, directional arrowheads (`→`), **Flip Direction (`⇄`)**, **Solid (Causal) vs. Dashed (Hypothesis)** line styles, custom causal annotations, and semantic tones (`Kausal`, `Konfirmasi`, `Risiko`).
  * **The Ledger (`L`):** Side/overlay audit panel listing every piece of evidence by epistemic status (`● Terverifikasi`, `○ Klaim/Rumor`, `◌ Target/Jadwal`) and computing manual **conviction balance** across supporting vs. invalidating threads.
* **Power UX, Export & Public Read-Only Sharing:**
  * Full **Undo/Redo** stack, **`Shift+Drag` Marquee Multi-Select** (wrap selected cards into a Zone or bulk-delete with Undo), **Smart Zone Group-Drag** (`Alt+Drag` moves frame alone), **In-Board Search (`Ctrl/Cmd+F` or `/`)**, 2-finger pinch-to-zoom, **optimistic-concurrency `409` conflict resolution banner**, hardened **JSON** backup/import, **SVG & PNG** high-DPI board export, and **Public Read-Only Share Snapshots** (`/canvas/share/[slug]`) backed by Neon PostgreSQL with 1-click revoke or clone-to-workspace.

---

### 4. 🧭 Epistemic Data Provenance Architecture

StocksSense enforces an explicit **Epistemic Provenance Contract** ([src/lib/epistemic.ts](file:///d:/stocksense/src/lib/epistemic.ts)) across Terminal badges, Physical Corridors, and the Canvas Ledger so fallback estimates or unobservable telemetry are never disguised as live verified market data:

| Evidence Tier | Label | Used For |
| :--- | :--- | :--- |
| `verified_live` | Terverifikasi Live | Live Yahoo Finance quotes, fundamentals, OHLCV, and intraday ticks |
| `open_feed_event` | Feed Terbuka Resmi | Official open telemetry (BMKG InfoGempa, GDACS, Open-Meteo Marine, NASA FIRMS) |
| `media_claim` | Klaim / Liputan Media | RSS wire headlines, spotlight videos, and rumor/claim cards on Canvas |
| `scheduled_catalyst` | Target / Jadwal Terencana | Upcoming IDX dividends, earnings, RUPS, and manual Canvas target dates |
| `model_estimate` | Fallback / Estimasi Model | Curated illustrative datasets, Graham/DCF/Monte Carlo estimates, or upstream fallbacks |
| `not_observable` | Tidak Terobservasi | Optional feeds disabled or unconfigured (e.g., NASA FIRMS without `NASA_FIRMS_MAP_KEY`) |

---

### 5. 🤖 Contextual Gemini AI Analyst

* Side research drawer (`POST /api/ai/analyze`) and News **AI Market Brief** (`POST /api/news/brief`) automatically grounded in the active stock's live fundamentals, Piotroski F-Score, valuation bands, Watchlist targets, global & domestic news catalysts, portfolio allocation, and 3D Globe regional transmissions.
* Supports both server-configured keys (`GEMINI_API_KEY`) and browser-side **Bring-Your-Own-Key (BYOK)**, guarded by a serverless PostgreSQL-backed sliding-window rate limiter and strict Zod v4 payload validation.
* Intentionally kept out of `/?mode=canvas` to preserve a pure manual thinking environment.

---

### 6. 🔐 Orbital Observatory Auth, Neon Cloud Sync & Security Hardening

* **Orbital Observatory `/login`:** Full-bleed **Real-Time UTC Day/Night 3D Earth** backdrop (`LoginEarthBackdrop`), **Orbital Cursor Field**, Live Global Exchange Clock (`IDX`, `TSE`, `LSE`, `NYSE`), and adaptive post-login transition curtains.
* **Hybrid Guest ↔ Cloud Persistence (Neon PostgreSQL + Drizzle ORM + Better Auth):**
  * **GitHub & Google OAuth 2.0** with automatic verified-email account linking, `HttpOnly` session cookies, and 1-click guest `localStorage` migration (`POST /api/user/sync`).
  * Real-time multi-device cloud sync across **11 domain datasets**: Watchlist, Paper Portfolio, Paper Positions, Paper Trades, Paper Pending Orders, News Bookmarks, Research Canvas Workspaces, Public Canvas Snapshots, Chart S/R Drawings, Trade Journal Entries, and Price/Volume Alert Rules — with zero cross-account `localStorage` leakage on sign-out.
* **Defense-in-Depth Security Baseline:**
  * **Authoritative Server-Side Enforcement:** Session & row ownership checks on every `/api/user/*` endpoint, atomic PostgreSQL transactions for Paper Trading with server-side Yahoo price verification & BEI fee recalculation, and Zod v4 request/import schema validation.
  * **Input & Link Sanitization:** Blocks non-`http(s)://` URLs (`javascript:`, `data:`) in RSS items, Canvas nodes, and imported JSON backups; strict 4-letter uppercase IDX ticker validation (`^[A-Z]{4}$`).
  * **Rate Limiting & Caching:** SHA-256-hashed sliding-window rate limiter (`api_rate_limits`) across public market/news/corridors/share & AI endpoints, paired with **Weak ETag (`304 Not Modified`)** conditional responses across 11 read APIs.
  * **Strict HTTP Security Headers ([next.config.ts](file:///d:/stocksense/next.config.ts)):** `Content-Security-Policy` (restricting scripts, frames to YouTube/nocookie, `frame-ancestors 'none'`, `object-src 'none'`), `Strict-Transport-Security` (production), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and `poweredByHeader: false`.

---

## ⌨️ Keyboard Shortcuts Reference

| Mode | Shortcut | Action |
| :--- | :--- | :--- |
| **News (`berita`)** | `H` | Toggle 3D Globe Explore Mode (`Esc` exits Explore Mode) |
| **News (`berita`)** | `/` | Focus domestic IDX news search (`Esc` blurs) |
| **News (`berita`)** | `J` / `K` | Move focus down / up across market wire rows |
| **News (`berita`)** | `Enter` | Open focused wire story in `NewsReaderDrawer` |
| **News (`berita`)** | `←` / `→` / `Esc` | Previous / Next article or close `NewsReaderDrawer` |
| **Terminal (`terminal`)** | `S` or `Ctrl/Cmd + K` | Open Command Search for IDX tickers |
| **Terminal (`terminal`)** | `G` | Collapse / expand 3D Global Command Deck |
| **Terminal (`terminal`)** | `[` | Toggle Watchlist sidebar |
| **Terminal (`terminal`)** | `]` | Toggle Right Trading Rail (desktop) / Mobile Desk Drawer |
| **Terminal (`terminal`)** | `F` | Toggle Focus Chart layout preset |
| **Canvas (`canvas`)** | `Ctrl/Cmd + F` or `/` | Open In-Board Search Modal (`CanvasSearchModal`) |
| **Canvas (`canvas`)** | `L` | Toggle Evidence & Conviction Ledger (`CanvasLedgerOverlay`) |
| **Canvas (`canvas`)** | `Ctrl/Cmd + Z` | Undo last canvas action |
| **Canvas (`canvas`)** | `Ctrl/Cmd + Shift + Z` / `Ctrl/Cmd + Y` | Redo canvas action |
| **Canvas (`canvas`)** | `Shift + Drag` | Marquee multi-select cards (wrap into Zone or bulk-delete) |
| **Canvas (`canvas`)** | `Alt + Drag Zone` | Move Zone frame without moving enclosed cards |
| **Canvas (`canvas`)** | `Delete` / `Backspace` | Delete selected card(s) or catenary thread |
| **Canvas (`canvas`)** | `Esc` | Close active overlay / cancel connect mode / clear selection |

---

## 🔌 API Routes & Caching Architecture (27 Endpoints)

### Market, Macro, Physical Telemetry & News APIs (Public)

| Endpoint | Methods | Caching / Protection | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/quotes` | `GET` | Weak ETag `304`, Rate Limit | Batched live IDX equity quotes + ROE/DER enrichment |
| `/api/stocks/[ticker]` | `GET` | Weak ETag `304`, Rate Limit | Live IDX fundamentals, CFO/FCF, Piotroski inputs & financials |
| `/api/stocks/search` | `GET` | Weak ETag `304`, Rate Limit | IDX ticker autocomplete & company search |
| `/api/history/[ticker]` | `GET` | Weak ETag `304`, Rate Limit | OHLCV history (`15m` intraday..`All`) & dividend events |
| `/api/screener` | `GET` | Weak ETag `304`, Rate Limit | IDX30 / LQ45 quantitative screener universe |
| `/api/macro` | `GET` | Weak ETag `304`, Rate Limit | Global & domestic IDX macro indicators (IHSG, USD/IDR, commodities) |
| `/api/global-markets` | `GET` | Weak ETag `304`, Rate Limit | Snapshot of 10 global exchanges & 40 live blue-chip equities |
| `/api/catalysts` | `GET` | Weak ETag `304`, Rate Limit | Corporate actions, dividends & IDX catalyst calendar ledger |
| `/api/corridors` | `GET` | Weak ETag `304`, Rate Limit | Physical feeds (BMKG, GDACS, Open-Meteo Marine, optional NASA FIRMS) |
| `/api/news` | `GET` | Weak ETag `304`, Rate Limit | Multi-source Indonesian IDX capital-market RSS wire |
| `/api/news/global` | `GET` | Weak ETag `304`, Rate Limit | Geo-tagged global financial RSS wires across 6 macro hotspots |
| `/api/news/videos` | `GET` | Weak ETag `304`, Rate Limit | FT Spotlight Video & live market broadcast desk (`"use cache"`) |
| `/api/canvas/share/[slug]` | `GET` | Rate Limit | Public read-only shared Research Canvas snapshot payload |

### AI & Authentication APIs

| Endpoint | Methods | Caching / Protection | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/ai/analyze` | `POST` | Rate Limit, Zod v4 | Contextual Gemini AI research analyst (server key or BYOK) |
| `/api/news/brief` | `POST` | Rate Limit, Zod v4 | AI Market Brief synthesis from live headlines |
| `/api/auth/[...all]` | `GET, POST` | Better Auth `HttpOnly` | GitHub & Google OAuth 2.0 session and callback handler |
| `/api/auth/providers` | `GET` | Public | Discovery of configured OAuth providers for `/login` |

### Authenticated Cloud Sync APIs (`/api/user/*` — Session & Ownership Verified)

| Endpoint | Methods | Protection | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/user/sync` | `POST` | Auth, Zod v4 | 1-click guest `localStorage` → Neon PostgreSQL migration |
| `/api/user/watchlist` | `GET, PUT` | Auth, Zod v4 | Synced IDX Watchlist, target buy prices & personal notes |
| `/api/user/paper-trading` | `GET, POST, DELETE` | Auth, Rate Limit, Atomic Tx | Server-verified Paper Trading execution, portfolio state & reset |
| `/api/user/paper-orders` | `GET, PUT` | Auth, Zod v4 | Synced conditional `LIMIT_BUY` / `TAKE_PROFIT` / `STOP_LOSS` orders |
| `/api/user/trade-journal` | `GET, PUT, DELETE` | Auth, Zod v4 | Synced trade strategy tags (`VALUE`..`MACRO`) & journal notes |
| `/api/user/chart-drawings` | `GET, PUT` | Auth, Zod v4 | Synced per-ticker horizontal S/R & note chart levels |
| `/api/user/alerts` | `GET, PUT` | Auth, Zod v4 | Synced price & volume alert rules |
| `/api/user/bookmarks` | `GET, POST` | Auth, Zod v4 | Synced domestic & global news bookmarks |
| `/api/user/canvas` | `GET, PUT` | Auth, Optimistic Lock (`409`) | Synced Research Canvas boards with conflict detection |
| `/api/user/canvas/share` | `GET, POST, DELETE` | Auth, Rate Limit | Publish, list & revoke public `/canvas/share/[slug]` links |

---

## 🗄️ Database Schema (Neon PostgreSQL + Drizzle ORM)

Defined in [src/db/schema.ts](file:///d:/stocksense/src/db/schema.ts) (`npm run db:push`):

| Group | Tables | Purpose |
| :--- | :--- | :--- |
| **Better Auth Core (4)** | `user`, `session`, `account`, `verification` | OAuth 2.0 users, `HttpOnly` sessions, linked GitHub/Google accounts |
| **Watchlist & Alerts (2)** | `watchlist_items`, `price_alert_rules` | Per-user tickers, target buy prices, notes, and price/volume trigger rules |
| **Paper Trading & Journal (5)** | `paper_portfolios`, `paper_positions`, `paper_trades`, `paper_pending_orders`, `trade_journal_entries` | Virtual equity (`Rp 100M` default), positions, atomic fills with BEI fees, conditional orders, strategy journal |
| **Charts & News (2)** | `chart_drawings`, `news_bookmarks` | Horizontal S/R/note drawings per ticker and saved news articles |
| **Research Canvas (2)** | `research_canvas_workspaces`, `canvas_shared_snapshots` | Full JSONB multi-board canvas state and public read-only snapshot links |
| **Security Infrastructure (1)** | `api_rate_limits` | Serverless sliding-window rate-limit buckets keyed by SHA-256 hash |

---

## 🛠️ Tech Stack & Project Structure

* **Framework:** [Next.js 16.4](https://nextjs.org/) (App Router, `cacheComponents: true` / `"use cache"`, `partialPrefetching: true`, Webpack production build)
* **Runtime & Language:** [React 19.3](https://react.dev/), [TypeScript 5](https://www.typescriptlang.org/) (strict checking with `--noUnusedLocals --noUnusedParameters`)
* **Styling & Motion:** [Tailwind CSS v4](https://tailwindcss.com/) (`@tailwindcss/postcss`), [Framer Motion](https://www.framer.com/motion/), [Lucide Icons](https://lucide.dev/), bespoke Diamond Seal SVG brand mark
* **3D & Financial Charts:** [Three.js](https://threejs.org/) (`world-atlas` + `topojson-client` + local NASA textures + custom GLSL shaders), [TradingView Lightweight Charts v5](https://tradingview.github.io/lightweight-charts/)
* **Database, Auth & Validation:** [Neon Serverless PostgreSQL](https://neon.tech/), [Drizzle ORM](https://orm.drizzle.team/), [Better Auth](https://www.better-auth.com/) (GitHub & Google OAuth 2.0), [Zod v4](https://zod.dev/)
* **Market, News & Physical Data:** [yahoo-finance2](https://github.com/gadicc/node-yahoo-finance2), Multi-source Global & IDX RSS aggregators, BMKG InfoGempa, GDACS, Open-Meteo Marine, optional NASA FIRMS, Google Gemini API
* **Testing:** [Vitest](https://vitest.dev/) + Testing Library (**312** tests across **66** test files) & [Playwright](https://playwright.dev/) E2E
* **Typography & Localization:** *Literata*, *IBM Plex Sans*, *IBM Plex Mono* (`tabular-nums`), centralized Indonesian number formatting (`id-ID`) in [src/lib/format.ts](file:///d:/stocksense/src/lib/format.ts)

```text
stocksense/
├── docs/screenshots/                       # Tri-Mode README showcase captures (6 views)
├── e2e/
│   └── critical-flows.spec.ts              # Playwright E2E suite (Tri-Mode, deep-links, Terminal & mobile 390px)
├── public/textures/                        # Local NASA Earth textures (day, night, topology, clouds)
├── src/
│   ├── app/
│   │   ├── api/                            # 27 Next.js Route Handlers (Weak ETag 304, rate-limiting, Zod v4)
│   │   │   ├── ai/analyze/route.ts         # Contextual Gemini AI analyst
│   │   │   ├── auth/                       # Better Auth OAuth 2.0 handler & provider discovery
│   │   │   ├── canvas/share/[slug]/route.ts# Public read-only Canvas snapshot payload
│   │   │   ├── catalysts/route.ts          # IDX corporate actions & catalyst ledger
│   │   │   ├── corridors/route.ts          # Physical open-data feeds (BMKG/GDACS/Marine/FIRMS)
│   │   │   ├── global-markets/route.ts     # 10 global exchanges + 40 blue chips
│   │   │   ├── history/[ticker]/route.ts   # OHLCV (15m..All) & dividend history
│   │   │   ├── macro/route.ts              # Global & domestic IDX macro indicators
│   │   │   ├── news/                       # IDX RSS, Global 3D RSS, AI Brief & Spotlight Videos
│   │   │   ├── quotes/route.ts             # Batched live IDX quotes + ROE/DER enrichment
│   │   │   ├── screener/route.ts           # IDX30 / LQ45 quant screener universe
│   │   │   ├── stocks/                     # Live IDX fundamentals & ticker search
│   │   │   └── user/                       # 10 authenticated Cloud Sync endpoints (alerts, bookmarks, canvas,
│   │   │                                   # canvas/share, chart-drawings, paper-orders, paper-trading,
│   │   │                                   # sync, trade-journal, watchlist)
│   │   ├── canvas/share/[slug]/page.tsx    # Public read-only Research Canvas snapshot viewer page
│   │   ├── login/page.tsx                  # Orbital Observatory OAuth 2.0 sign-in page
│   │   ├── page.tsx                        # Tri-Mode orchestrator (Berita, Terminal & Canvas)
│   │   └── terminal/page.tsx               # Permalink redirect into Terminal Mode
│   ├── components/
│   │   ├── ai/                             # Contextual Gemini AI side drawer & Markdown renderer
│   │   ├── auth/                           # UserDataProvider, GuestSyncBanner, Orbital Login 3D Earth backdrop
│   │   ├── brand/                          # StocksSense Diamond Seal logo component
│   │   ├── canvas/                         # ResearchCanvasWorkspace, CanvasLeftRail, CanvasEdgeLayer,
│   │   │                                   # CanvasEdgeInspector, CanvasLedgerOverlay, CanvasSearchModal,
│   │   │                                   # CanvasNodeCard, CanvasInsertDrawer, SharedCanvasViewer & __tests__/
│   │   ├── layout/                         # Adaptive Navbar, Orbital Velocity MarketTicker, SmartTransitionCurtain
│   │   ├── news/                           # NewsWorldScrollytelling, LoggedInBriefHero, NewsView, NewsFilterBar,
│   │   │                                   # NewsFloatingDock, NewsEditorialCards, NewsVideoDesk, NewsReaderDrawer,
│   │   │                                   # MarketBriefPanel, WatchlistCatalystDigest, SpeechSynthesis hook & __tests__/
│   │   ├── terminal/                       # WorldGlobe3D, UnifiedGlobalCommandDeck, LightweightPriceChart,
│   │   │                                   # IdxScreenerPane, MarketOverviewPane, SectorTreemapCanvas,
│   │   │                                   # MacroSensitivityMatrix, CatalystCalendarPanel, StrategyReplayPanel,
│   │   │                                   # PortfolioAnalyticsPanel, StockValuationTab, StockFundamentalTab,
│   │   │                                   # StockDcaSimulatorTab, TimeMachine3DPane, Side Docks, EpistemicBadge & __tests__/
│   │   └── workspace/                      # BeritaWorkspaceShell, TerminalWorkspaceShell, navigation & alert hooks
│   ├── db/                                 # Neon Drizzle client & 16-table PostgreSQL schema
│   ├── hooks/                              # useMarketData, useGlobalMarkets, useGlobalNews, useLiveNews,
│   │                                       # useCorridors, useAiChat, usePaperPendingOrderWatcher
│   ├── data/                               # Curated IDX reference & fallback macro datasets
│   └── lib/                                # Quant/Piotroski engine, BEI 2026 rules, epistemic provenance,
│                                           # physical-feeds aggregator, Weak ETag, canvas engine & __tests__/ (52 files)
├── drizzle.config.ts
├── next.config.ts                          # CSP, HSTS, security headers & Next.js 16 cacheComponents config
├── playwright.config.ts
├── vitest.config.mts
└── package.json
```

---

## 🚀 Getting Started Locally

Make sure you have [Node.js](https://nodejs.org/) **v22+** (or v20+) installed.

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/christianlandrawicaksono-collab/stocksense.git
   cd stocksense
   npm install
   ```

2. **Configure Environment Variables (optional — copy `.env.example` to `.env.local`):**
   ```env
   # Use "yahoo" for live market quotes & RSS news, or "illustrative" for offline reference data
   MARKET_DATA_PROVIDER=yahoo
   NEXT_PUBLIC_MARKET_DATA_PROVIDER=yahoo

   # Optional: Google Gemini API key for AI Analyst & AI Market Brief
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3-flash-preview

   # Optional: Neon PostgreSQL + Better Auth (GitHub & Google OAuth) for Cloud Sync
   DATABASE_URL=postgresql://user:password@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   BETTER_AUTH_SECRET=your_32_byte_random_base64_secret
   BETTER_AUTH_URL=http://localhost:3000
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...

   # Optional (Server-Only — never prefix with NEXT_PUBLIC_): NASA FIRMS VIIRS thermal hotspots for /api/corridors
   # BMKG, GDACS & Open-Meteo Marine work out of the box without any API key
   NASA_FIRMS_MAP_KEY=your_nasa_firms_map_key
   ```
   > Without `.env.local`, StocksSense runs out of the box in `illustrative` + **Guest Mode** (`localStorage`), with live open-data physical feeds (BMKG, GDACS, Open-Meteo Marine) active and optional client-side Gemini BYOK inside the AI drawer.

3. **Push PostgreSQL schema (only required when `DATABASE_URL` is configured):**
   ```bash
   npm run db:push
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open:
   * `http://localhost:3000` — FT Editorial 3D News Mode (`/?mode=berita`)
   * `http://localhost:3000/?mode=terminal` — Unified 3D Trading & Quant Terminal
   * `http://localhost:3000/?mode=canvas` — Investigation Research Canvas
   * `http://localhost:3000/login` — Orbital Observatory OAuth 2.0 Sign-In

---

## 🧪 Testing & Verification

```bash
# Run all 312 Vitest unit & React component tests (66 files)
npm test

# Strict TypeScript check (--noUnusedLocals --noUnusedParameters)
npm run typecheck

# ESLint check
npm run lint

# Production Webpack build
npm run build

# Playwright end-to-end critical flows (Tri-Mode switching, deep links, Terminal, 390px mobile)
npm run test:e2e
```

---

## ⚖️ Data Integrity & Disclaimer

1. **Transparent Epistemic Sourcing:** When `MARKET_DATA_PROVIDER=yahoo` is enabled, IDX equities, live fundamentals (`ROE`, `DER`, `PBV`, `CFO/FCF`, `Piotroski F-Score`, `Dividend Yield`, `Payout Ratio`), global indices, and international blue chips are fetched via **Yahoo Finance** (~10–15 minute delayed depending on exchange) with server-side caching and Weak ETag `304` revalidation. Global & domestic market news is aggregated from public **capital-market RSS feeds**, while physical corridor telemetry comes from **BMKG**, **GDACS**, **Open-Meteo Marine**, and optional **NASA FIRMS**. Whenever an upstream feed is unavailable, unconfigured, or `illustrative` mode is active, the UI explicitly labels provenance via standardized epistemic badges (`Fallback / Estimasi Model` or `Tidak Terobservasi`).
2. **Not Financial Advice:** All charts, technical indicators, Piotroski/quant scorecards, valuation models, stress-tests, DCA/Time Machine/Strategy Replay/Paper Trading simulations, Research Canvas boards, and AI-generated outputs are provided strictly for **research and educational purposes** and do not constitute licensed investment advice or buy/sell recommendations.

---

## 👤 Author & License

* **Created by:** **Christian Landra W** ([@christianlandrawicaksono-collab](https://github.com/christianlandrawicaksono-collab))
* **License:** [MIT License](LICENSE) — Copyright © 2026 Christian Landra W
