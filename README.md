<p align="left">
  <img src="src/app/icon.svg" width="48" height="48" alt="StocksSense Diamond Seal Logo" />
</p>

# StocksSense — Indonesian Stock & Global Macro Intelligence Terminal

> 🌐 **English** | [Bahasa Indonesia](README.id.md)

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?style=for-the-badge&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![Three.js](https://img.shields.io/badge/Three.js-3D_Globe-000000?style=for-the-badge&logo=threedotjs)](https://threejs.org/)
[![Neon](https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=for-the-badge&logo=postgresql&logoColor=black)](https://neon.tech/)
[![Better Auth](https://img.shields.io/badge/Better_Auth-OAuth_2.0-111827?style=for-the-badge)](https://www.better-auth.com/)
[![Vitest](https://img.shields.io/badge/Vitest-177_Tests-6E9F18?style=for-the-badge&logo=vitest)](https://vitest.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

**StocksSense** is an Indonesian stock market (IDX / IHSG) and global macro intelligence web platform that combines a **Financial Times-inspired full-bleed 3D global news & video broadsheet**, an **institutional Matte Obsidian trading & quant workstation**, and a **2.5D spatial Investigation Research Canvas** with **Neon PostgreSQL cloud sync** inside a cleanly isolated **Tri-Mode** architecture:

1. **News Mode (`/?mode=berita` — Warm Ivory `#FBFBFA`):** Opens onto an unobstructed full-bleed 3D Earth (`Satelit Atlas ↔ Kartografi FT` live GLSL crossfade) with optical off-center `camera.setViewOffset()` scrollytelling across 5 macro regions, an Orbital Velocity ticker synced to the globe, an **FT Spotlight Video & Live Broadcast Desk**, and a real-time Indonesian IDX broadsheet with **inline live `%` quote chips** and **AI Market Brief**.
2. **Terminal Mode (`/?mode=terminal` — Matte Obsidian `#080A0F`):** A top-down Matte Obsidian + StocksSense Teal command center unifying a **Hybrid Dark Orbital 3D Globe (NASA Blue/Black Marble + UTC Day/Night Terminator)**, **TradingView Lightweight Charts v5** (`15m` intraday, `MA20/50`, `EMA20`, `Bollinger Bands`, multi-pane `RSI` & `MACD`), **Time Machine 3D Probability Terrain**, **Pro Side Docks** (Snowflake Score, Technicals, Pivot Points, ARA/ARB, Risk/Reward & Paper Trading with headless Limit/TP/SL watcher), and a **Mobile Trading Desk slide-over drawer**.
3. **Investigation Research Canvas (`/?mode=canvas` — Warm Editorial Desk `#F2EFE7` ↔ Obsidian `#090C12`):** A manual, distraction-free 2.5D detective evidence board for connecting pinned news clippings, live IDX mini-charts, thesis notes, and grouping zones with **curved catenary threads**, directional arrowheads (`→`), solid/dashed styles, smart Zone group-drag, Undo/Redo, 2-finger pinch-to-zoom, JSON backup, and Neon PostgreSQL cloud sync.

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

## 🌟 Key Features

### 1. 🗞️ News Mode: FT Editorial 3D Scrollytelling, Spotlight Video & IDX Broadsheet
* **Full-Bleed Interactive 3D Global News Globe (Dual-Style GLSL Shader):**
  * Live GLSL crossfade between **Satelit Atlas** (NASA Blue Marble daylight atlas, soft clouds, UTC terminator, paper contact shadow, architectural meridian ring) and **Kartografi FT** (porcelain oceans, bone-ivory stippled continents, charcoal ink borders, FT Teal country highlight).
  * **Style A Optical Off-Center Scrollytelling (`camera.setViewOffset()`):** Opens centered and unobstructed (`pointer-events` pass-through so you can drag/spin anywhere), then glides optically left as 5 regional news chapters (`01 Wall Street & The Fed` → `05 Domestik & IHSG`) scroll down the right.
  * **Vertical Timeline Rail + Unified Bottom-Left Dock + Explore Mode (`H`):** Frosted timeline progress rail, portaled control dock (`Atlas/Kartografi`, `Siang/Malam`, `Awan`, `Titik`, `Zoom`, `Explore H`), and 1-click Explore Mode.
* **FT Spotlight Video & Live Market Broadcast Desk (`/api/news/videos`):**
  * Dedicated editorial video band kept outside filter re-keying so YouTube playback and video feeds never reset while filtering or searching, with touch & keyboard-accessible volume controls and expanded 70+ IDX ticker detection.
* **Hybrid Global & Indonesian RSS Pipeline (`/api/news/global` + `/api/news`):**
  * Aggregates live global wires (CNBC World/Finance, BBC Business, Google News Global Markets) geo-tagged to 6 hotspots (`US`, `EU`, `ME`, `CN`, `JP`, `ID`) with **Impact to IHSG & IDX Tickers** pull-quotes and 1-click **"Translate & Bedah Impact (AI)"**.
  * Hardened RSS parser blocking unsafe non-HTTP(S) links, negation- and macro-aware Indonesian sentiment classifier (e.g. `inflasi naik`, `suku bunga dikerek`, `gagal rebound`), case-sensitive uppercase ticker matching, and stale-while-revalidate protection so transient timeouts never blank rendered news.
* **Domestic IDX Broadsheet (`#editorial-paper-section`):**
  * Warm-ivory broadsheet featuring 3-day multi-source Indonesian capital market news (CNBC Indonesia, ANTARA, CNN Indonesia, Kontan, Google News IDX), **inline live `%` quote chips** (lazy batch `/api/quotes`), **AI Market Brief**, publisher/sentiment/watchlist filters, 1-click **Pin to Canvas**, persistent cloud/local bookmarks, portaled `NewsReaderDrawer` (`z-[70]`), and automatic WebGL GPU pause (`IntersectionObserver`).

### 2. 🌍 Unified Terminal: Hybrid Dark Orbital 3D Globe + Pro Trading & Quant Suite
* **Hybrid Dark Orbital Earth (Three.js + NASA Textures):**
  * Tracks **10 global financial hubs** (`ID`, `US`, `JP`, `HK`, `SG`, `KR`, `CN`, `UK`, `DE`, `AU`) and **40 live blue-chip equities** with local-currency normalization (including `GBp → GBP`), NASA Blue/Black Marble, UTC Day/Night terminator, ~5,400 Fibonacci instanced micro-dots, animated 3D comet arcs into Jakarta (`IDX`), market spikes, and radar ripples.
  * Automatically collapses by default on mobile (`< 768px`) so the active IDX stock header, KPIs, and chart sit immediately above the fold.
* **TradingView Lightweight Charts v5 (Multi-Pane & Zoom-Preserving):**
  * Supports `Candlestick`/`Line`, `15m` intraday (with 60s live candle tick sync), `Volume`, `MA20`, `MA50`, **`EMA 20`**, **`Bollinger Bands (20, 2σ)`**, dynamic multi-pane **`RSI (14)`** and **`MACD (12, 26, 9)`**, dividend markers, and Fair Value / Target Buy lines — updating in-place on background polls without resetting user zoom/pan.
* **Live Yahoo Fundamentals & Institutional Quant Toolkit:**
  * Live Yahoo Finance `ROE`, `DER`, `Payout Ratio`, `PBV`, `EPS`, and scale-normalized `Dividend Yield` across both curated IDX blue chips and custom IDX tickers (with transparent fallback labeling).
  * **5-Pillar Stock Health Ribbon**, **Interactive P/E Valuation Gauge Arc (`-2 SD`..`+2 SD`) & Graham Intrinsic Value**, **Time Machine 3D Probability Terrain** (Monte Carlo IDX bootstrap), **Multi-Factor Quant Scorecard**, **Split-Adjusted DCA & Lump-Sum Simulator** (vs IHSG), **Multi-Stock Comparison**, and **Watchlist Allocation**.
* **Pro Side Docks, Mobile Slide-Over Desk & Headless Pending Orders:**
  * **Left Intelligence Dock:** 5-axis **Snowflake Score**, **Technical Summary Meter**, **Pivot Points** (`S3`–`R3`), and **IDX ARA / ARB Calculator** with official IDX price-fraction tick snapping.
  * **Right Trading Desk Dock (`Desk & Lot` slide-over drawer on `< 1280px`):** **Risk/Reward & Position Sizer** (`1R`/`2R`/`3R`) and **Paper Trading IDX Simulator** (`Rp 100M` virtual portfolio with `0.15%`/`0.25%` BEI fees and `Limit Buy` / `Take Profit` / `Stop Loss` conditional orders watched headlessly across all screen sizes and layouts).

### 3. 🧵 Investigation Research Canvas (`/?mode=canvas`)
* **Pure Manual Research Desk (Warm Editorial Desk `#F2EFE7` ↔ Obsidian `#090C12`):**
  * Distraction-free 2.5D spatial canvas with an auto-expanding floating left rail, sibling unclipped **Board Manager Flyout** (up to 5 boards), minimap navigation, and zoom/fit controls.
  * Pin **News Clippings**, **Live IDX Stock Mini-Charts** (with interactive `1Bl`/`3Bl`/`1Th` sparklines), **Thesis Notes**, and resizable **Grouping Zones** directly from Berita, Terminal, or the Canvas Insert Drawer.
* **Detective Catenary Threads & Power UX:**
  * Curved gravity-sag SVG catenary strings with **directional arrowheads (`→`)**, **Flip Direction (`⇄`)**, **Solid (Causal) vs. Dashed (Hypothesis)** line styles, custom causal labels, and 3 semantic tones (`Kausal`, `Konfirmasi`, `Risiko`).
  * **Undo & Redo** history stack (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, `Ctrl/Cmd+Y`), **Smart Zone Group-Drag** (dragging a Zone moves all enclosed cards atomically; hold `Alt` to move the frame alone), 60 FPS in-memory drag buffering, mobile `touch-none` + **2-finger pinch-to-zoom**, and hardened JSON export/import.

### 4. ⌨️ Navigation & Keyboard Shortcuts
* **News Mode:** `H` (Toggle 3D Globe Explore Mode), `/` (Search domestic news), `J`/`K` (Navigate wire rows), `Enter` (Open Reader Drawer), `←`/`→`/`Esc` (Navigate/close drawer).
* **Terminal Mode:** `S` or `⌘K`/`Ctrl+K` (Command Search), `G` (Toggle 3D Global Deck), `[` (Toggle Watchlist), `]` (Toggle Right Rail), `F` (Focus Chart preset).
* **Canvas Mode:** `Ctrl/Cmd+Z` (Undo), `Ctrl/Cmd+Shift+Z` or `Ctrl/Cmd+Y` (Redo), `Delete`/`Backspace` (Remove selected card/thread), `Alt+Drag Zone` (Move zone frame without enclosed cards), `Esc` (Clear selection/connect mode).

### 5. 🤖 Integrated Gemini AI Analyst
* Contextual research drawer (`POST /api/ai/analyze`) automatically aware of active stock fundamentals, valuation bands, Watchlist targets, global & domestic news catalysts, portfolio allocation, and 3D Globe regional transmissions.
* Supports both server-configured keys (`GEMINI_API_KEY`) and client-side Bring-Your-Own-Key (BYOK), protected by a serverless sliding-window rate limiter and strict server-side payload validation.

### 6. 🔐 Orbital Observatory Auth, Neon Cloud Sync & Security Hardening
* **Orbital Observatory `/login`:** Full-bleed **Real-Time UTC Day/Night 3D Earth** backdrop (`LoginEarthBackdrop`), **Orbital Cursor Field**, Live Global Exchange Clock (`IDX`, `TSE`, `LSE`, `NYSE`), and adaptive post-login curtains.
* **Full Hybrid Guest ↔ Cloud Persistence (Neon PostgreSQL + Drizzle ORM + Better Auth):** Supports **GitHub & Google OAuth 2.0** with automatic verified-email linking, `HttpOnly` session cookies, 1-click guest `localStorage` migration (`POST /api/user/sync`), and real-time cloud sync across **Watchlist**, **Paper Trading Portfolio**, **Paper Pending Orders**, **News Bookmarks**, and **Research Canvas Boards** — with zero cross-account `localStorage` leakage on sign-out.
* **Defense-in-Depth Security:** Server-side session & ownership enforcement on `/api/user/*`, Zod v4 validation, authoritative server-side Yahoo price verification & BEI fee recalculation for Paper Trading, RSS/Canvas URL sanitization (`http(s)://` only), SHA-256-hashed rate limiting, and strict HTTP security headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `nosniff`).

---

## 🛠️ Tech Stack & Architecture

* **Framework:** [Next.js 16](https://nextjs.org/) (App Router, `"use cache"` Cache Components, Webpack production build)
* **Runtime & Language:** [React 19](https://react.dev/), [TypeScript 5](https://www.typescriptlang.org/)
* **Styling & Motion:** [Tailwind CSS v4](https://tailwindcss.com/), [Framer Motion](https://www.framer.com/motion/), [Lucide Icons](https://lucide.dev/), bespoke Diamond Seal SVG brand mark
* **3D & Financial Charts:** [Three.js](https://threejs.org/) (`world-atlas` + `topojson-client` + NASA local textures), [TradingView Lightweight Charts v5](https://tradingview.github.io/lightweight-charts/)
* **Database, Auth & Validation:** [Neon Serverless PostgreSQL](https://neon.tech/), [Drizzle ORM](https://orm.drizzle.team/), [Better Auth](https://www.better-auth.com/) (GitHub & Google OAuth), [Zod v4](https://zod.dev/)
* **Market Data & AI:** [yahoo-finance2](https://github.com/gadicc/node-yahoo-finance2), Multi-source Global & IDX RSS aggregators, Google Gemini API
* **Testing:** [Vitest](https://vitest.dev/) (**177** unit tests across **35** test files)
* **Typography & Localization:** *Literata*, *IBM Plex Sans*, *IBM Plex Mono* (`tabular-nums`), centralized Indonesian number formatting (`id-ID`) in [src/lib/format.ts](src/lib/format.ts).

```text
stocksense/
├── docs/screenshots/                       # Tri-Mode README showcase captures (6 views)
├── public/textures/                        # Local NASA Earth textures (day, night, topology, clouds)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── ai/analyze/route.ts         # Contextual Gemini AI analyst endpoint
│   │   │   ├── auth/                       # Better Auth OAuth 2.0 handler & provider status
│   │   │   ├── global-markets/route.ts     # 10 global exchanges + 40 blue chips snapshot
│   │   │   ├── history/[ticker]/route.ts   # OHLCV (15m..All) & dividend history
│   │   │   ├── macro/route.ts              # Macro tickers (IHSG, USD/IDR, S&P500, Gold, Brent, Coal)
│   │   │   ├── news/                       # IDX RSS, Global 3D RSS, AI Brief & Spotlight Videos
│   │   │   ├── quotes/route.ts             # Batched live IDX equity quotes + ROE/DER enrichment
│   │   │   ├── stocks/                     # Live IDX company fundamentals & ticker search
│   │   │   └── user/                       # Cloud Sync: watchlist, paper-trading, paper-orders, bookmarks, canvas, sync
│   │   ├── login/page.tsx                  # Orbital Observatory OAuth 2.0 sign-in page
│   │   ├── page.tsx                        # Tri-Mode orchestrator (Berita, Terminal & Canvas)
│   │   └── terminal/page.tsx               # Permalink redirect into Terminal Mode
│   ├── components/
│   │   ├── ai/                             # Contextual Gemini AI side drawer
│   │   ├── auth/                           # UserDataProvider, GuestSyncBanner, Orbital Login backdrop
│   │   ├── canvas/                         # ResearchCanvasWorkspace, CanvasLeftRail, CanvasEdgeLayer,
│   │   │                                   # CanvasEdgeInspector, CanvasOverlaysAndMinimap, CanvasNodeCard, InsertDrawer
│   │   ├── layout/                         # Adaptive Navbar, Orbital Velocity MarketTicker, SmartTransitionCurtain
│   │   ├── news/                           # NewsWorldScrollytelling, NewsView, NewsEditorialCards, NewsFilterBar,
│   │   │                                   # NewsVideoDesk, NewsReaderDrawer, MarketBriefPanel, EditorialCursorField
│   │   └── terminal/                       # WorldGlobe3D, UnifiedGlobalCommandDeck, LightweightPriceChart,
│   │                                       # TerminalMainPane, TerminalAssetHeader, StockValuationTab, StockDcaSimulatorTab,
│   │                                       # StockFundamentalTab, StockNewsTab, TimeMachine3DPane, Side Docks
│   ├── db/                                 # Neon Drizzle client & PostgreSQL schema (auth + user cloud tables)
│   ├── hooks/                              # useMarketData, useGlobalMarkets, useGlobalNews, useLiveNews,
│   │                                       # useAiChat, usePaperPendingOrderWatcher
│   ├── data/                               # Curated IDX reference & fallback macro datasets
│   └── lib/                                # Quant scoring, EMA/BB/MACD/RSI, Yahoo/RSS cache, canvas engine & __tests__/ (35 files)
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
   DATABASE_URL=postgresql://...
   BETTER_AUTH_SECRET=your_32_byte_random_base64_secret
   BETTER_AUTH_URL=http://localhost:3000
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```
   > Without `.env.local`, the app runs cleanly out of the box in `illustrative` + **Guest Mode** (`localStorage`), and users can still supply a personal Gemini API key directly inside the AI side panel.

3. **Push PostgreSQL schema (only needed when `DATABASE_URL` is configured):**
   ```bash
   npm run db:push
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` (FT Editorial 3D News Mode), `http://localhost:3000/?mode=terminal` (Unified 3D Terminal), `http://localhost:3000/?mode=canvas` (Investigation Research Canvas), or `http://localhost:3000/login` (Orbital Observatory Auth).

5. **Run Tests, Typecheck, Linting, and Production Build:**
   ```bash
   npm test
   npm run typecheck
   npm run lint
   npm run build
   ```

---

## ⚖️ Data Integrity & Disclaimer

1. **Transparent Data Sourcing:** When `MARKET_DATA_PROVIDER=yahoo` is enabled, IDX equities, live fundamental metrics (`ROE`, `DER`, `PBV`, `Dividend Yield`, `Payout Ratio`), global benchmark indices, and international blue-chip quotes are fetched via **Yahoo Finance** (~10–15 minute delayed depending on exchange) with server-side caching, while global & Indonesian market news is aggregated from public **capital-market RSS feeds**. Whenever an upstream source is unavailable or `illustrative` mode is active, the UI explicitly labels metrics as **Illustrative / Reference Data**.
2. **Not Financial Advice:** All charts, technical indicators, valuation models, DCA/Time Machine/paper-trading simulations, canvas boards, and AI-generated outputs are provided strictly for **research and educational purposes** and do not constitute licensed investment advice or buy/sell recommendations.

---

## 👤 Author & License

* **Created by:** **Christian Landra W** ([@christianlandrawicaksono-collab](https://github.com/christianlandrawicaksono-collab))
* **License:** [MIT License](LICENSE) — Copyright © 2026 Christian Landra W
