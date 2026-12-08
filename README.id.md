<p align="left">
  <img src="src/app/icon.svg" width="48" height="48" alt="Logo Diamond Seal StocksSense" />
</p>

# StocksSense — Terminal Riset Saham Indonesia & Makro Global

> 🌐 [English](README.md) | **Bahasa Indonesia**

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?style=for-the-badge&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![Three.js](https://img.shields.io/badge/Three.js-3D_Globe-000000?style=for-the-badge&logo=threedotjs)](https://threejs.org/)
[![Neon](https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=for-the-badge&logo=postgresql&logoColor=black)](https://neon.tech/)
[![Better Auth](https://img.shields.io/badge/Better_Auth-OAuth_2.0-111827?style=for-the-badge)](https://www.better-auth.com/)
[![Vitest](https://img.shields.io/badge/Vitest-177_Tests-6E9F18?style=for-the-badge&logo=vitest)](https://vitest.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

**StocksSense** adalah platform riset saham Indonesia (BEI/IHSG) dan intelijen makro global berbasis web yang memadukan **pengalaman 3D Global News & Spotlight Video bergaya Financial Times**, **workstation trading & kuantitatif Matte Obsidian**, serta **papan investigasi spasial 2.5D (Research Canvas)** dengan **sinkronisasi cloud Neon PostgreSQL** dalam satu arsitektur **Tri-Mode** yang terisolasi bersih:

1. **Mode Berita (`/?mode=berita` — Warm Ivory `#FBFBFA`):** Langsung dibuka oleh Bumi 3D penuh layar bebas halangan (toggle shader live **Satelit Atlas ↔ Kartografi FT**), scrollytelling off-center optik `camera.setViewOffset()` lintas 5 kawasan global, **Orbital Velocity Market Ticker**, **FT Spotlight Video & Siaran Langsung**, serta Broadsheet berita BEI domestik dengan **chip `%` harga live** dan **AI Market Brief**.
2. **Mode Terminal (`/?mode=terminal` — Matte Obsidian `#080A0F`):** Ruang kerja Matte Obsidian + StocksSense Teal yang menyatukan **Hybrid Dark Orbital 3D Earth (NASA Blue/Black Marble + UTC Day/Night Terminator)**, **TradingView Lightweight Charts v5** (`15m` intraday, `MA20/50`, `EMA20`, `Bollinger Bands`, multi-pane `RSI` & `MACD`), **Time Machine 3D Probability Terrain**, **Pro Side Docks** (Snowflake Score, Teknikal, Pivot Points, ARA/ARB, Risk/Reward & Paper Trading dengan watcher Limit/TP/SL headless), serta **Mobile Trading Desk slide-over drawer**.
3. **Mode Research Canvas (`/?mode=canvas` — Warm Editorial Desk `#F2EFE7` ↔ Obsidian `#090C12`):** Papan investigasi detektif 2.5D murni manual tanpa distraksi AI untuk merangkai kliping berita, mini-chart saham BEI live, catatan tesis, dan bingkai Zona dengan **tali catenary melengkung**, ujung panah arah (`→`), gaya solid/putus-putus, smart Zone group-drag, Undo/Redo, pinch-to-zoom 2 jari, ekspor/impor JSON, dan cloud sync Neon PostgreSQL.

---

## 🖼️ Cuplikan Antarmuka

| FT Editorial 3D Hero — Mode Kartografi FT | Style A Off-Center Scrollytelling — Satelit Atlas |
| :---: | :---: |
| ![FT Editorial 3D Hero — Kartografi FT](docs/screenshots/news-hero-cartography.jpg) | ![Style A Scrollytelling — Satelit Atlas](docs/screenshots/news-scrollytelling-atlas.jpg) |

| Broadsheet Domestik BEI & AI Market Brief | Unified Dark Obsidian Terminal & 3D Globe |
| :---: | :---: |
| ![Broadsheet Domestik BEI](docs/screenshots/news-broadsheet-bei.jpg) | ![Unified Dark Obsidian Terminal](docs/screenshots/terminal-dark-globe.jpg) |

| Chart Pro Multi-Pane (`EMA20`, `BB`, `RSI`, `MACD`) | Investigation Research Canvas — Warm Editorial Desk |
| :---: | :---: |
| ![Chart Pro Multi-Pane Indikator](docs/screenshots/terminal-pro-indicators.jpg) | ![Investigation Research Canvas Warm Desk](docs/screenshots/canvas-warm-desk.jpg) |

---

## 🌟 Fitur Utama

### 1. 🗞️ Mode Berita: FT Editorial 3D Scrollytelling, Spotlight Video & Broadsheet BEI
* **Full-Bleed Interactive 3D Global News Globe (Dual-Style GLSL Shader):**
  * Crossfade GLSL mulus secara real-time antara **Satelit Atlas** (tekstur siang NASA Blue Marble, awan lembut, terminator UTC, bayangan halus di kertas, cincin meridian arsitektur) dan **Kartografi FT** (lautan biru pucat porselen, daratan putih tulang stippling, garis negara tinta charcoal, highlight FT Teal).
  * **Style A Optical Off-Center Scrollytelling (`camera.setViewOffset()`):** Dibuka di tengah layar 100% bebas halangan (`pointer-events` pass-through), lalu bergeser optik ke kiri saat 5 bab berita global (`01 Wall Street & The Fed` → `05 Domestik & IHSG`) meluncur rapi di sisi kanan.
  * **Vertical Timeline Rail + Unified Bottom-Left Dock + Mode Explore (`H`):** Rel timeline vertikal *frosted glass*, bilah kontrol kiri-bawah berbasis portal (`Atlas/Kartografi`, `Siang/Malam`, `Awan`, `Titik`, `Zoom`, `Explore H`), serta tombol **Explore (`H`)**.
* **FT Spotlight Video & Meja Siaran Langsung (`/api/news/videos`):**
  * Pita video editorial khusus yang ditempatkan di luar re-key filter sehingga pemutaran YouTube & feed video tidak pernah reset saat ganti filter/pencarian, dilengkapi kontrol volume ramah sentuh & keyboard serta deteksi 70+ kode emiten BEI.
* **Pipeline RSS Global & Indonesia (`/api/news/global` + `/api/news`):**
  * Mengagregasi berita finansial global live (CNBC World/Finance, BBC Business, Google News Global Markets) yang di-geo-tag ke 6 hotspot 3D (`US`, `EU`, `ME`, `CN`, `JP`, `ID`), lengkap dengan *pull-quote* **Impact ke IHSG & Saham BEI** dan tombol 1-klik **"Translate & Bedah Impact (AI)"**.
  * Parser RSS tervalidasi (memblokir protokol non-`http(s)://`), klasifikasi sentimen finansial Indonesia sadar negasi & makro (`inflasi naik`, `suku bunga dikerek`, `gagal rebound`), filter ticker huruf kapital *case-sensitive*, dan proteksi *stale-while-revalidate* agar timeout sementara tidak menghapus berita yang sudah tampil.
* **Broadsheet Domestik BEI (`#editorial-paper-section`):**
  * Transisi mulus ke berita BEI 3 hari (CNBC Indonesia, ANTARA, CNN Indonesia, Kontan, Google News IDX), **chip emiten dengan `%` perubahan live** (lazy batch `/api/quotes`), **AI Market Brief**, filter media/sentimen/Watchlist, tombol 1-klik **Pin ke Canvas**, bookmark tersimpan, `NewsReaderDrawer` berbasis portal (`z-[70]`), serta auto-pause GPU WebGL (`IntersectionObserver`).

### 2. 🌍 Unified Terminal: Hybrid Dark Orbital 3D Globe + Pro Trading & Quant Suite
* **Hybrid Dark Orbital Earth (Three.js + Tekstur NASA):**
  * Memantau **10 pusat pasar global** (`ID`, `US`, `JP`, `HK`, `SG`, `KR`, `CN`, `UK`, `DE`, `AU`) beserta **40 saham blue-chip live** dengan normalisasi mata uang lokal (termasuk `GBp → GBP`), NASA Blue/Black Marble, terminator Siang/Malam UTC, ~5.400 Fibonacci instanced micro-dots, busur komet 3D ke Jakarta (`IDX`), market spikes, dan radar ripples.
  * Otomatis terlipat (*collapsed*) secara default di mobile (`< 768px`) agar header emiten, KPI, dan chart langsung tampil di atas lipatan layar.
* **TradingView Lightweight Charts v5 (Multi-Pane & Anti-Reset Zoom):**
  * Mendukung `Lilin`/`Garis`, intraday `15m` (sinkron tick live 60 detik), `Volume`, `MA20`, `MA50`, **`EMA 20`**, **`Bollinger Bands (20, 2σ)`**, sub-pane dinamis **`RSI (14)`** dan **`MACD (12, 26, 9)`**, penanda dividen, serta garis Harga Wajar & Target Beli — memperbarui data in-place saat polling tanpa mereset zoom/pan pengguna.
* **Fundamental Live Yahoo & Perangkat Kuantitatif Institusional:**
  * Penarikan live `ROE`, `DER`, `Payout Ratio`, `PBV`, `EPS`, dan `Dividend Yield` ternormalisasi skala untuk seluruh saham BEI termasuk 9 emiten kurasi (dengan label sumber data transparan).
  * **5-Pillar Stock Health Ribbon**, **Interactive P/E Valuation Gauge Arc (`-2 SD`..`+2 SD`) & Nilai Intrinsik Graham**, **Time Machine 3D Probability Terrain** (simulasi Monte Carlo bootstrap BEI), **Multi-Factor Quant Scorecard**, **Simulasi DCA & Lump-Sum** (split-adjusted + DRIP vs IHSG), **Multi-Saham Compare**, dan **Alokasi Modal Watchlist**.
* **Pro Side Docks, Mobile Slide-Over Desk & Headless Pending Orders:**
  * **Left Intelligence Dock:** **Snowflake Score** 5 sumbu, **Technical Summary Meter**, **Pivot Points** (`S3`–`R3`), dan **Kalkulator ARA / ARB BEI** dengan fraksi harga otomatis.
  * **Right Trading Desk Dock (drawer slide-over `Desk & Lot` pada `< 1280px`):** **Risk/Reward & Position Sizer** (`1R`/`2R`/`3R`) serta **Simulasi Paper Trading BEI** (`Rp 100 Jt` modal virtual, fee BEI `0,15%`/`0,25%`, dan order kondisional `Limit Buy` / `Take Profit` / `Stop Loss` yang dipantau secara headless di seluruh ukuran layar).

### 3. 🧵 Investigation Research Canvas (`/?mode=canvas`)
* **Meja Riset Manual Murni (Warm Editorial Desk `#F2EFE7` ↔ Obsidian `#090C12`):**
  * Kanvas spasial 2.5D bebas gangguan dengan floating left rail *auto-expand*, sibling **Board Manager Flyout** anti-clipping (hingga 5 papan), minimap navigasi, dan kontrol zoom/Fit All.
  * Sematkan **Kliping Berita**, **Mini-Chart Saham BEI Live** (`1Bl`/`3Bl`/`1Th`), **Catatan Tesis**, dan **Zona Pengelompokan** yang dapat diubah ukurannya langsung dari Berita, Terminal, atau Canvas Insert Drawer.
* **Tali Catenary Detektif & Power UX:**
  * Tali kurva gravitasi SVG dengan **ujung panah arah (`→`)**, tombol **Balik Arah (`⇄`)**, gaya **Solid (Kausal) vs. Putus-Putus (Hipotesis)**, label kausal bebas, serta 3 warna semantik (`Kausal`, `Konfirmasi`, `Risiko`).
  * **Undo & Redo** (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, `Ctrl/Cmd+Y`), **Smart Zone Group-Drag** (seret bingkai Zona otomatis membawa seluruh kartu di dalamnya; tahan `Alt` untuk geser bingkai saja), buffer drag 60 FPS in-memory, `touch-none` + **pinch-to-zoom 2 jari** di mobile, serta ekspor/impor JSON tervalidasi.

### 4. ⌨️ Navigasi & Pintasan Keyboard
* **Mode Berita:** `H` (Toggle Explore Mode 3D Globe), `/` (Cari berita domestik), `J`/`K` (Navigasi baris kawat pasar), `Enter` (Buka Reader Drawer), `←`/`→`/`Esc` (Navigasi/tutup drawer).
* **Mode Terminal:** `S` atau `⌘K`/`Ctrl+K` (Command Search emiten), `G` (Lipat/buka Radar Global 3D), `[` (Toggle Watchlist), `]` (Toggle Right Rail), `F` (Preset Fokus Chart).
* **Mode Canvas:** `Ctrl/Cmd+Z` (Undo), `Ctrl/Cmd+Shift+Z` atau `Ctrl/Cmd+Y` (Redo), `Delete`/`Backspace` (Hapus kartu/tali terpilih), `Alt+Drag Zona` (Geser bingkai Zona tanpa kartu di dalamnya), `Esc` (Batalkan pilihan/mode sambung tali).

### 5. 🤖 Asisten Konsultasi Gemini AI
* Side panel konsultasi kontekstual (`POST /api/ai/analyze`) yang otomatis membaca saham aktif, metrik valuasi, Watchlist, berita global & domestik, alokasi portofolio, hingga dampak transmisi kawasan 3D Globe ke IHSG.
* Mendukung kunci API server (`GEMINI_API_KEY`) maupun kunci pribadi (BYOK) di browser, dilindungi serverless sliding-window rate limiter dan validasi payload server ketat.

### 6. 🔐 Login Orbital Observatory, Cloud Sync Neon & Security Hardening
* **Halaman `/login` Orbital Observatory:** Latar **Bumi 3D Siang–Malam UTC Real-Time** (`LoginEarthBackdrop`), **Orbital Cursor Field**, Live Global Market Clock (`BEI`, `TSE`, `LSE`, `NYSE`), serta tirai transisi pasca-login adaptif.
* **Hybrid Guest ↔ Cloud Sync Penuh (Neon PostgreSQL + Drizzle ORM + Better Auth):** Mendukung **GitHub & Google OAuth 2.0** dengan *account linking* otomatis, session cookie `HttpOnly`, migrasi data guest 1-klik (`POST /api/user/sync`), dan sinkronisasi cloud lintas perangkat untuk **Watchlist**, **Portofolio Paper Trading**, **Order Pending**, **Bookmark Berita**, dan **Papan Research Canvas** — tanpa kebocoran data ke `localStorage` saat keluar akun.
* **Keamanan Berlapis:** Verifikasi sesi & kepemilikan server-side di `/api/user/*`, validasi Zod v4, verifikasi harga pasar otoritatif & kalkulasi ulang fee Paper Trading BEI di server, sanitasi tautan RSS & Canvas (`http(s)://`), rate limiter berbasis hash SHA-256, serta HTTP Security Headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `nosniff`).

---

## 🛠️ Tech Stack & Arsitektur

* **Framework:** [Next.js 16](https://nextjs.org/) (App Router, Cache Components `"use cache"`, Webpack production build)
* **Runtime & Language:** [React 19](https://react.dev/), [TypeScript 5](https://www.typescriptlang.org/)
* **Styling & Motion:** [Tailwind CSS v4](https://tailwindcss.com/), [Framer Motion](https://www.framer.com/motion/), [Lucide Icons](https://lucide.dev/), logo vektor *Diamond Seal* kustom
* **Visualisasi 3D & Grafik:** [Three.js](https://threejs.org/) (`world-atlas` + `topojson-client` + tekstur NASA lokal), [TradingView Lightweight Charts v5](https://tradingview.github.io/lightweight-charts/)
* **Database, Auth & Validasi:** [Neon Serverless PostgreSQL](https://neon.tech/), [Drizzle ORM](https://orm.drizzle.team/), [Better Auth](https://www.better-auth.com/) (GitHub & Google OAuth), [Zod v4](https://zod.dev/)
* **Data Pasar & Berita:** [yahoo-finance2](https://github.com/gadicc/node-yahoo-finance2) + Agregasi RSS Global & BEI + Google Gemini API
* **Pengujian:** [Vitest](https://vitest.dev/) (**177** unit tests pada **35** file uji)
* **Tipografi & Lokalisasi:** *Literata*, *IBM Plex Sans*, *IBM Plex Mono* (`tabular-nums`), format angka standar Indonesia (`id-ID`) melalui [src/lib/format.ts](src/lib/format.ts).

```text
stocksense/
├── docs/screenshots/                       # Screenshot showcase Tri-Mode untuk README (6 tampilan)
├── public/textures/                        # Tekstur Bumi NASA lokal (day, night, topology, clouds)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── ai/analyze/route.ts         # Konsultasi Gemini AI kontekstual
│   │   │   ├── auth/                       # Better Auth OAuth 2.0 handler & status provider
│   │   │   ├── global-markets/route.ts     # Snapshot 10 bursa global + 40 blue chips
│   │   │   ├── history/[ticker]/route.ts   # Riwayat OHLCV (15m..Semua) & dividen
│   │   │   ├── macro/route.ts              # Indikator makro (IHSG, USD/IDR, S&P500, Gold, Brent, Coal)
│   │   │   ├── news/                       # RSS BEI, RSS Global 3D, AI Brief & Spotlight Video
│   │   │   ├── quotes/route.ts             # Batch live quotes emiten BEI + enrich ROE/DER
│   │   │   ├── stocks/                     # Profil fundamental live & pencarian emiten BEI
│   │   │   └── user/                       # Cloud Sync: watchlist, paper-trading, paper-orders, bookmarks, canvas, sync
│   │   ├── login/page.tsx                  # Halaman login Orbital Observatory OAuth 2.0
│   │   ├── page.tsx                        # Orkestrator Tri-Mode (Berita, Terminal & Canvas)
│   │   └── terminal/page.tsx               # Permalink redirect ke Mode Terminal
│   ├── components/
│   │   ├── ai/                             # Side panel asisten analisis Gemini AI
│   │   ├── auth/                           # UserDataProvider, GuestSyncBanner, Orbital Login backdrop
│   │   ├── canvas/                         # ResearchCanvasWorkspace, CanvasLeftRail, CanvasEdgeLayer,
│   │   │                                   # CanvasEdgeInspector, CanvasOverlaysAndMinimap, CanvasNodeCard, InsertDrawer
│   │   ├── layout/                         # Navbar adaptif, Orbital Velocity MarketTicker, SmartTransitionCurtain
│   │   ├── news/                           # NewsWorldScrollytelling, NewsView, NewsEditorialCards, NewsFilterBar,
│   │   │                                   # NewsVideoDesk, NewsReaderDrawer, MarketBriefPanel, EditorialCursorField
│   │   └── terminal/                       # WorldGlobe3D, UnifiedGlobalCommandDeck, LightweightPriceChart,
│   │                                       # TerminalMainPane, TerminalAssetHeader, StockValuationTab, StockDcaSimulatorTab,
│   │                                       # StockFundamentalTab, StockNewsTab, TimeMachine3DPane, Side Docks
│   ├── db/                                 # Client Drizzle Neon & skema PostgreSQL (auth + tabel cloud user)
│   ├── hooks/                              # useMarketData, useGlobalMarkets, useGlobalNews, useLiveNews,
│   │                                       # useAiChat, usePaperPendingOrderWatcher
│   ├── data/                               # Dataset kurasi BEI & makro fallback
│   └── lib/                                # Quant scoring, EMA/BB/MACD/RSI, cache Yahoo/RSS, canvas engine & __tests__/ (35 file)
└── package.json
```

---

## 🚀 Cara Menjalankan Secara Lokal

Pastikan Anda telah memasang [Node.js](https://nodejs.org/) **v22+** (atau v20+).

1. **Clone repository & instal dependensi:**
   ```bash
   git clone https://github.com/christianlandrawicaksono-collab/stocksense.git
   cd stocksense
   npm install
   ```

2. **Konfigurasi Environment Variables (opsional — salin `.env.example` ke `.env.local`):**
   ```env
   # Gunakan "yahoo" untuk data pasar live & RSS berita, atau "illustrative" untuk mode data ilustrasi lokal
   MARKET_DATA_PROVIDER=yahoo
   NEXT_PUBLIC_MARKET_DATA_PROVIDER=yahoo

   # Opsional: kunci Google Gemini API untuk fitur AI Analis & AI Market Brief
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3-flash-preview

   # Opsional: Neon PostgreSQL + Better Auth (GitHub & Google OAuth) untuk Cloud Sync
   DATABASE_URL=postgresql://...
   BETTER_AUTH_SECRET=random_secret_32_byte_base64
   BETTER_AUTH_URL=http://localhost:3000
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```
   > Tanpa `.env.local`, aplikasi tetap berjalan mulus dalam mode `illustrative` + **Guest Mode** (`localStorage`), dan pengguna tetap bisa memasukkan kunci Gemini pribadi langsung dari panel AI.

3. **Sinkronisasi skema PostgreSQL (hanya bila `DATABASE_URL` diisi):**
   ```bash
   npm run db:push
   ```

4. **Jalankan development server:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000` (Mode Berita 3D Editorial FT), `http://localhost:3000/?mode=terminal` (Unified Terminal 3D), `http://localhost:3000/?mode=canvas` (Investigation Research Canvas), atau `http://localhost:3000/login` (Orbital Observatory Auth).

5. **Verifikasi Test, Typecheck, Lint, dan Production Build:**
   ```bash
   npm test
   npm run typecheck
   npm run lint
   npm run build
   ```

---

## ⚖️ Integritas Data & Disclaimer

1. **Sumber Data Transparan:** Saat `MARKET_DATA_PROVIDER=yahoo` aktif, harga saham BEI, metrik fundamental live (`ROE`, `DER`, `PBV`, `Dividend Yield`, `Payout Ratio`), indeks global, dan saham unggulan negara lain bersumber dari **Yahoo Finance** (~10–15 menit tertunda sesuai bursa) dengan cache server terkelola, serta berita global & domestik dari umpan **RSS pasar modal publik**. Bila penyedia eksternal tidak tersedia atau mode `illustrative` dipakai, aplikasi secara eksplisit menampilkan label **Ilustrasi / Data Acuan**.
2. **Bukan Rekomendasi Finansial:** Seluruh visualisasi, indikator teknikal, metrik valuasi, simulasi DCA/Time Machine/paper-trading, papan Canvas, serta analisis AI pada platform ini ditujukan untuk **riset dan edukasi pasar modal**, bukan anjuran transaksi beli/jual saham atau nasihat keuangan berlisensi.

---

## 👤 Pembuat & Lisensi

* **Dibuat oleh:** **Christian Landra W** ([@christianlandrawicaksono-collab](https://github.com/christianlandrawicaksono-collab))
* **Lisensi:** [MIT License](LICENSE) — Hak Cipta © 2026 Christian Landra W
