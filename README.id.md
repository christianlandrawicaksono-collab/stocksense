<p align="left">
  <img src="src/app/icon.svg" width="48" height="48" alt="Logo Diamond Seal StocksSense" />
</p>

# StocksSense — Terminal Riset Saham Indonesia & Makro Global

> 🌐 [English](README.md) | **Bahasa Indonesia**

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

**StocksSense** adalah platform riset pasar modal Indonesia (**BEI / IHSG**) dan intelijen makro global berbasis web yang memadukan **broadsheet berita global 3D & telemetri dunia nyata bergaya Financial Times**, **workstation trading & kuantitatif Matte Obsidian**, serta **papan investigasi spasial 2.5D (Research Canvas)** yang tersinkronisasi ke **Neon Serverless PostgreSQL** dalam satu arsitektur **Tri-Mode** yang terisolasi bersih:

1. **Mode Berita (`/?mode=berita` — Warm Ivory `#FBFBFA`):** Dibuka oleh Bumi 3D layar penuh bebas halangan (crossfade GLSL live **Satelit Atlas ↔ Kartografi FT**) dengan **Koridor Fisik 3D & feed open-data live** (BMKG InfoGempa, GDACS, Open-Meteo Marine, opsional NASA FIRMS), scrollytelling off-center optik `camera.setViewOffset()` lintas 5 kawasan makro, **Personal Editorial Desk** adaptif bagi pengguna yang sudah login, **Audio Briefing `id-ID`**, **FT Spotlight Video Desk**, serta broadsheet berita BEI domestik dengan **Morning IDX Brief**, **Watchlist Catalyst Digest**, chip `%` harga live, dan **AI Market Brief**.
2. **Mode Terminal (`/?mode=terminal` — Matte Obsidian `#080A0F`):** Ruang kerja padat-data Matte Obsidian + StocksSense Teal yang menyatukan **Persistent WebGL Hybrid Dark Orbital 3D Globe**, **TradingView Lightweight Charts v5** (`15m` intraday, `MA20/50`, `EMA20`, `Bollinger Bands`, `RSI`, `MACD`, **Event Pins**, **Volume Profile 60 FPS**, **Relative `%` Overlay**, serta **Gambar S/R tersinkron cloud**), **Screener Kuantitatif IDX30/LQ45 & Thematic Baskets**, **Piotroski F-Score & Kualitas Arus Kas CFO/FCF**, **Aturan Fraksi/ARB BEI 2026 & Radar Notasi FCA/UMA**, **Macro What-If Stress-Test**, **Time Machine 3D Probability Terrain**, **Strategy Replay**, **Kalender Katalis BEI**, **Trade Journal**, **Alert Center**, serta **Paper Trading** atomik dengan watcher `Limit Buy` / `TP` / `SL` headless.
3. **Mode Research Canvas (`/?mode=canvas` — Warm Editorial Desk `#F2EFE7` ↔ Obsidian `#090C12`):** Papan investigasi detektif 2.5D murni manual tanpa tombol AI untuk menghubungkan kliping berita, mini-chart saham BEI live dengan garis ambang manual **Target/Invalidasi**, node makro & video, catatan tesis, dan **Zona Pengelompokan** yang bisa dilipat menggunakan **tali catenary semantik**, **Evidence Ledger**, seleksi marquee `Shift+Drag`, tautan balik lintas-mode (*backlinks*), ekspor **SVG/PNG/JSON**, cloud sync Neon dengan resolusi konflik `409`, serta **tautan snapshot publik read-only (`/canvas/share/[slug]`)**.

---

## 📑 Daftar Isi

- [Cuplikan Antarmuka](#-cuplikan-antarmuka)
- [Bedah Fitur Lengkap Tri-Mode](#-bedah-fitur-lengkap-tri-mode)
  - [1. Mode Berita (`/?mode=berita`)](#1--mode-berita-modeberita-ft-editorial-3d-koridor-fisik--broadsheet-bei)
  - [2. Mode Terminal (`/?mode=terminal`)](#2--mode-terminal-modeterminal-globe-orbital-gelap-screener-quant--trading-pro)
  - [3. Mode Research Canvas (`/?mode=canvas`)](#3--mode-research-canvas-modecanvas-graf-semantik-ledger--share-snapshot)
  - [4. Arsitektur Provenance Epistemic](#4--arsitektur-provenance-epistemic)
  - [5. Asisten Konsultasi Gemini AI](#5--asisten-konsultasi-gemini-ai)
  - [6. Login Orbital Observatory, Cloud Sync & Keamanan](#6--login-orbital-observatory-cloud-sync-neon--keamanan-berlapis)
- [Referensi Pintasan Keyboard](#-referensi-pintasan-keyboard)
- [Arsitektur API & Caching (27 Endpoint)](#-arsitektur-api--caching-27-endpoint)
- [Skema Database (Neon PostgreSQL + Drizzle ORM)](#-skema-database-neon-postgresql--drizzle-orm)
- [Tech Stack & Struktur Proyek](#-tech-stack--struktur-proyek)
- [Cara Menjalankan Secara Lokal](#-cara-menjalankan-secara-lokal)
- [Pengujian & Verifikasi](#-pengujian--verifikasi)
- [Integritas Data & Disclaimer](#-integritas-data--disclaimer)
- [Pembuat & Lisensi](#-pembuat--lisensi)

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

## 🌟 Bedah Fitur Lengkap Tri-Mode

### 1. 🗞️ Mode Berita (`/?mode=berita`): FT Editorial 3D, Koridor Fisik & Broadsheet BEI

* **Full-Bleed Interactive 3D Global News Globe (Dual-Style GLSL Shader):**
  * Crossfade shader GLSL real-time antara **Satelit Atlas** (NASA Blue Marble, awan lembut, terminator siang/malam UTC, bayangan halus di kertas, cincin meridian arsitektur) dan **Kartografi FT** (lautan biru pucat porselen, daratan putih tulang stippling, batas negara tinta charcoal, highlight FT Teal).
  * **Style A Optical Off-Center Scrollytelling (`camera.setViewOffset()`):** Terbuka di tengah layar 100% bebas halangan (`pointer-events` pass-through agar bisa langsung diputar), lalu bergeser optik ke kiri saat 5 bab kawasan makro (`01 Wall Street & The Fed` → `05 Domestik & IHSG`) dengan **Regional Pulse Bars** meluncur di kanan.
  * **Koridor Fisik 3D & Telemetri Open-Data Dunia Nyata (`/api/corridors`):** Memetakan koridor maritim/komoditas strategis serta risiko fisik live ke atas Bumi 3D dari **BMKG InfoGempa**, peringatan bencana **GDACS (UN/EC)**, tinggi gelombang selat strategis **Open-Meteo Marine**, dan opsional titik panas **NASA FIRMS VIIRS** (server-only) — terhubung lewat **causal theme resolver** ke sektor dan emiten BEI terdampak.
  * **Vertical Timeline Rail + Unified Bottom-Left Dock + Mode Explore (`H`):** Rel progres vertikal *frosted glass* dengan anti-tabrakan label, dock kontrol kiri-bawah berbasis portal (`Atlas/Kartografi`, `Siang/Malam`, `Awan`, `Titik`, `Zoom`, `Explore H`), serta auto-pause GPU WebGL (`IntersectionObserver`) saat menggulir ke broadsheet.
* **Hero Adaptif — Mode Tamu vs. Personal Editorial Desk Saat Login (`LoggedInBriefHero`):**
  * Saat pengguna sudah login, hero tamu otomatis diganti dengan **Personal Editorial Desk** (*myFT × FirstFT*): status sesi bursa BEI (WIB), pill ringkasan Portofolio Paper Trading, hingga 3 baris prioritas **Radar Pantauanmu** (pemicu target beli Watchlist, jarak harga beli, katalis aktif, berita terbaru) yang langsung mengarah ke Terminal & kawasan 3D Globe, serta tombol sekunder dinamis **Lanjut Canvas / Buka Terminal**.
* **FT Editorial Impact Strip & Audio Briefing `id-ID` (`useSpeechSynthesisPlayer`):**
  * Pita dampak editorial ringkas plus narasi suara berbahasa Indonesia (`id-ID`) berbasis **Web SpeechSynthesis** untuk **Audio Morning Desk** maupun pembacaan tiap artikel di dalam `NewsReaderDrawer`.
* **FT Spotlight Video & Meja Siaran Langsung (`/api/news/videos`):**
  * Terisolasi di luar re-key filter sehingga pemutaran YouTube tidak pernah ter-reset saat pengguna memfilter atau mencari berita, ditenagai Next.js `"use cache"`, deteksi 70+ kode emiten BEI, kontrol volume ramah sentuh & keyboard, serta fallback UI + tombol retry/tautan YouTube saat embed mengalami timeout.
* **Pipeline RSS Global & Indonesia (`/api/news/global` + `/api/news`):**
  * Mengagregasi berita global (CNBC World/Finance, BBC Business, Google News Global Markets) yang di-geo-tag ke 6 hotspot (`US`, `EU`, `ME`, `CN`, `JP`, `ID`) dengan *pull-quote* **Impact ke IHSG & Saham BEI** dan 1-klik **"Translate & Bedah Impact (AI)"**.
  * Parser RSS tervalidasi (memblokir tautan non-`http(s)://`), klasifikasi sentimen finansial Indonesia sadar negasi & makro (`inflasi naik`, `suku bunga dikerek`, `gagal rebound`), deteksi ticker kapital *case-sensitive*, dan proteksi *stale-while-revalidate*.
* **Broadsheet Domestik BEI (`#editorial-paper-section`):**
  * Meja berita pasar modal Indonesia 3 hari terakhir (CNBC Indonesia, ANTARA, CNN Indonesia, Kontan, Google News IDX) dilengkapi **Morning IDX Brief**, **Watchlist Catalyst Digest** (dengan badge `Riwayat` untuk aksi korporasi lampau), **chip `%` harga live** (lazy batch `/api/quotes`), **AI Market Brief**, `NewsFilterBar` gaya FT yang ringkas dengan popover *origin-aware*, `NewsFloatingDock` adaptif saat scroll, 1-klik **Pin ke Canvas** (lengkap dengan **Cross-Mode Backlinks**), bookmark cloud/lokal, serta `NewsReaderDrawer` berbasis portal (`z-[70]`) dengan *focus trap*.

---

### 2. 🌍 Mode Terminal (`/?mode=terminal`): Globe Orbital Gelap, Screener Quant & Trading Pro

* **Persistent WebGL Hybrid Dark Orbital Earth (`WorldGlobe3D` + `UnifiedGlobalCommandDeck`):**
  * Mempertahankan konteks WebGL Three.js lintas transisi tampilan agar bebas jeda inisialisasi ulang.
  * Memantau **10 pusat bursa global** (`ID`, `US`, `JP`, `HK`, `SG`, `KR`, `CN`, `UK`, `DE`, `AU`) dan **40 saham blue-chip live** dengan normalisasi mata uang lokal (`GBp → GBP`), tekstur NASA Blue/Black Marble, terminator UTC, ~5.400 Fibonacci instanced micro-dots, busur komet 3D menuju Jakarta (`IDX`), market spikes, radar ripples, dan lapisan **Koridor Fisik 3D**.
  * Otomatis terlipat (*collapsed*) secara default pada layar mobile (`< 768px`) agar header saham BEI, KPI, dan chart langsung tampil di atas lipatan layar.
* **TradingView Lightweight Charts v5 (Engine Multi-Pane Institusional):**
  * Mendukung `Lilin`/`Garis`, intraday `15m` (sinkron tick live 60 detik), `Volume`, `MA20`, `MA50`, **`EMA 20`**, **`Bollinger Bands (20, 2σ)`**, sub-pane dinamis **`RSI (14)`** dan **`MACD (12, 26, 9)`**, penanda dividen, serta garis Harga Wajar / Target Beli — memperbarui data in-place tanpa mereset zoom/pan pengguna.
  * **Overlay Chart v5 Lanjutan:** Histogram **Volume Profile 60 FPS**, **Event Pins** (penanda berita & aksi korporasi langsung pada candlestick), **Relative `%` Comparison Overlay** (bandingkan kinerja relatif terhadap IHSG atau emiten pembanding), serta gambar garis **Support / Resistance / Catatan** yang tersinkron ke cloud (`/api/user/chart-drawings`).
* **Rangkaian 8 Tab Analisis Institusional (`TerminalTabsBar`):**
  1. **Valuasi & P/E (`StockValuationTab`):** **Interactive P/E Valuation Gauge Arc (`-2 SD`..`+2 SD`)**, Nilai Intrinsik Graham, Margin of Safety, serta **Macro What-If Stress-Test (`MacroSensitivityMatrix`)** untuk mensimulasikan dampak guncangan BI Rate, USD/IDR, Brent, Batu Bara, Emas, dan S&P 500.
  2. **Simulasi & Replay (`StockDcaSimulatorTab` + `StrategyReplayPanel`):** **Simulasi DCA & Lump-Sum** (split-adjusted + DRIP vs. IHSG) ditambah **Strategy Replay** interaktif untuk memutar ulang eksekusi strategi historis bar demi bar.
  3. **Time Machine 3D (`TimeMachine3DPane`):** **3D Probability Terrain** berbasis Three.js dari simulasi Monte Carlo bootstrap return historis BEI.
  4. **Profil & Quant (`StockFundamentalTab` + `StockQuantScorecard`):** Fundamental live Yahoo Finance (`ROE`, `DER`, `PBV`, `EPS` dengan konversi USD→IDR, `Payout Ratio`, `Dividend Yield` ternormalisasi skala), metrik kualitas arus kas **CFO & FCF**, mesin **Piotroski F-Score (0–9)** dengan penanganan jujur `N/A` untuk perbankan BEI (*Current Ratio* / *Gross Margin COGS*), grafik laporan keuangan historis Yahoo, toggle **Ringkas ↔ Detail Institusi**, **5-Pillar Stock Health Ribbon**, dan **Epistemic Provenance Badges**.
  5. **Screener BEI (`IdxScreenerPane` + `/api/screener`):** **Screener Kuantitatif IDX30 & LQ45** live, peta kuadran interaktif, sortir/filter multi-faktor, serta chip filter **IDX Thematic Baskets** (Big Banks, Komoditas, Dividen Tinggi, Telco/Infra, dll.).
  6. **Berita & Katalis (`StockNewsTab` + `CatalystCalendarPanel`):** Kawat berita per emiten + **Kalender Katalis & Aksi Korporasi BEI** (`/api/catalysts`) + **Sector Treemap Canvas** & **Market Overview** (`MarketOverviewPane`) dengan jangkar makro domestik BEI.
  7. **Bandingkan (`StockCompareTab`):** Perbandingan *head-to-head* metrik fundamental, valuasi, dan skor kuantitatif lintas emiten BEI.
  8. **Alokasi (`StockAllocationTab` + `PortfolioAnalyticsPanel`):** Kalkulator alokasi modal & lot Watchlist ditambah **Portfolio Analytics** (konsentrasi sektor, profil risiko/imbal hasil, atribusi P&L).
* **Aturan BEI 2026, Radar Notasi FCA/UMA & Pro Side Docks:**
  * **Radar Notasi Khusus & FCA BEI (`idx-notations.ts`):** Secara otomatis menampilkan peringatan **pantauan FCA (`≤ Rp50`)**, notasi khusus, dan sinyal berita **UMA (Unusual Market Activity)** langsung pada `TerminalAssetHeader`.
  * **Left Intelligence Dock:** **Snowflake Score** 5 sumbu (memprioritaskan live Yahoo ROE/DER di atas data statis), **Technical Summary Meter**, **Pivot Points** (`S3`–`R3`), serta **Kalkulator ARA / ARB BEI 2026** dengan *tick-fraction snapping* resmi dan switcher rezim (**`Reg 7%`**, **`Reg 15%`**, **`FCA 10%`**).
  * **Right Trading Desk Dock (drawer slide-over `Desk & Lot` pada `< 1280px`):** **Risk/Reward & Position Sizer** (`1R`/`2R`/`3R`), **Simulasi Paper Trading BEI** (modal virtual `Rp 100 Jt`, fee BEI beli `0,15%` / jual `0,25%`, transaksi atomik PostgreSQL, watcher order kondisional `Limit Buy` / `Take Profit` / `Stop Loss` headless), **Trade Journal** (tag strategi: `VALUE`, `BREAKOUT`, `DIVIDEND`, `SWING`, `MACRO` + catatan), serta **Alert Center Harga & Volume** tersinkron cloud.

---

### 3. 🧵 Mode Research Canvas (`/?mode=canvas`): Graf Semantik, Ledger & Share Snapshot

* **Meja Detektif Spasial 2.5D Murni Manual (`Warm Editorial Desk #F2EFE7` ↔ `Obsidian #090C12`):**
  * Ruang berpikir bebas gangguan **tanpa tombol AI** (tombol `Konsultasi AI` disembunyikan di Navbar saat mode Canvas aktif).
  * Floating left rail *auto-expand* (dengan tombol expand sentuh di mobile), sibling **Board Manager Flyout** anti-clipping (hingga 5 papan), **Template Papan Tesis 1-Klik**, minimap navigasi, *alignment snap guides*, dan **viewport culling** untuk performa geser/zoom 60 FPS bahkan pada papan dengan banyak kartu.
* **Tipe Kartu Kaya & Ambang Tesis Live:**
  * Sematkan **Kliping Berita**, **Mini-Chart Saham BEI Live** (`1Bl`/`3Bl`/`1Th` lengkap dengan garis horizontal manual **Target** & **Invalidasi** plus badge status pemicu live), **Kartu Indikator Makro**, **Kartu Bukti Video**, **Catatan Tesis**, serta **Zona Pengelompokan** yang dapat dilipat (*collapse/expand* — otomatis terbuka saat kartu di dalamnya difokus dari Ledger).
  * **Cross-Mode Backlinks:** Buka artikel tersimpan langsung di `NewsReaderDrawer` atau lompat ke `TerminalAssetHeader`, lalu kembali langsung ke papan & kartu Canvas asalnya.
* **Tali Catenary Semantik & Evidence Ledger (`CanvasLedgerOverlay`):**
  * Tali kurva gravitasi SVG dengan **relasi kausal semantik**, ujung panah arah (`→`), **Balik Arah (`⇄`)**, gaya garis **Solid (Kausal) vs. Putus-Putus (Hipotesis)**, label kausal bebas, dan nada semantik (`Kausal`, `Konfirmasi`, `Risiko`).
  * **The Ledger (`L`):** Panel audit bukti yang mengelompokkan seluruh kartu berdasarkan status epistemic (`● Terverifikasi`, `○ Klaim/Rumor`, `◌ Target/Jadwal`) serta menghitung keseimbangan keyakinan (*conviction balance*) antara bukti pendukung dan risiko/invalidasi secara manual.
* **Power UX, Ekspor & Berbagi Snapshot Publik:**
  * **Undo/Redo** penuh, **`Shift+Drag` Marquee Multi-Select** (bungkus kartu terpilih menjadi Zona atau hapus massal dengan Undo), **Smart Zone Group-Drag** (`Alt+Drag` menggeser bingkai saja), **Pencarian Dalam Papan (`Ctrl/Cmd+F` atau `/`)**, pinch-to-zoom 2 jari, **banner resolusi konflik sinkronisasi `409`**, ekspor/impor **JSON** tervalidasi, ekspor gambar **SVG & PNG** beresolusi tinggi, serta **Public Read-Only Share Snapshots (`/canvas/share/[slug]`)** di Neon PostgreSQL lengkap dengan tombol cabut tautan atau salin ke workspace.

---

### 4. 🧭 Arsitektur Provenance Epistemic

StocksSense menerapkan **Kontrak Provenance Epistemic** ([src/lib/epistemic.ts](file:///d:/stocksense/src/lib/epistemic.ts)) secara konsisten di Terminal, Koridor Fisik 3D, dan Canvas Ledger sehingga estimasi model atau data yang tidak terobservasi tidak pernah disamarkan sebagai data live terverifikasi:

| Evidence Tier | Label Antarmuka | Digunakan Untuk |
| :--- | :--- | :--- |
| `verified_live` | Terverifikasi Live | Harga saham, fundamental, OHLCV, dan tick intraday live dari Yahoo Finance |
| `open_feed_event` | Feed Terbuka Resmi | Telemetri terbuka resmi (BMKG InfoGempa, GDACS, Open-Meteo Marine, NASA FIRMS) |
| `media_claim` | Klaim / Liputan Media | Berita RSS pasar modal, video spotlight, dan kartu klaim/rumor di Canvas |
| `scheduled_catalyst` | Target / Jadwal Terencana | Jadwal dividen, rilis kinerja, RUPS BEI, dan target waktu manual di Canvas |
| `model_estimate` | Fallback / Estimasi Model | Dataset ilustrasi kurasi, estimasi Graham/DCF/Monte Carlo, atau fallback saat upstream gagal |
| `not_observable` | Tidak Terobservasi | Feed opsional yang belum dikonfigurasi (misal NASA FIRMS tanpa `NASA_FIRMS_MAP_KEY`) |

---

### 5. 🤖 Asisten Konsultasi Gemini AI

* Side drawer konsultasi kontekstual (`POST /api/ai/analyze`) dan **AI Market Brief** (`POST /api/news/brief`) yang otomatis membaca saham aktif, skor Piotroski & valuasi, target Watchlist, katalis berita global & domestik, alokasi portofolio, hingga transmisi kawasan 3D Globe ke IHSG.
* Mendukung kunci server (`GEMINI_API_KEY`) maupun kunci pribadi browser (**BYOK**), dilindungi serverless sliding-window rate limiter berbasis PostgreSQL serta validasi skema Zod v4 ketat.
* Sengaja tidak ditampilkan di `/?mode=canvas` agar alur investigasi tetap 100% manual.

---

### 6. 🔐 Login Orbital Observatory, Cloud Sync Neon & Keamanan Berlapis

* **Halaman `/login` Orbital Observatory:** Latar **Bumi 3D Siang–Malam UTC Real-Time** (`LoginEarthBackdrop`), **Orbital Cursor Field**, Jam Bursa Global Live (`BEI`, `TSE`, `LSE`, `NYSE`), serta tirai transisi pasca-login adaptif.
* **Hybrid Guest ↔ Cloud Sync Penuh (Neon PostgreSQL + Drizzle ORM + Better Auth):**
  * Mendukung **GitHub & Google OAuth 2.0** dengan *account linking* otomatis berbasis email terverifikasi, cookie sesi `HttpOnly`, serta migrasi `localStorage` guest 1-klik (`POST /api/user/sync`).
  * Sinkronisasi cloud real-time lintas perangkat untuk **11 domain data pengguna**: Watchlist, Portofolio Paper Trading, Posisi Saham, Riwayat Transaksi, Order Pending, Bookmark Berita, Papan Research Canvas, Snapshot Canvas Publik, Gambar Garis S/R Chart, Jurnal Trading, dan Aturan Alert Harga/Volume — tanpa kebocoran data lintas akun di `localStorage` saat keluar.
* **Keamanan Berlapis (*Defense-in-Depth*):**
  * **Otoritas Server-Side:** Verifikasi sesi & kepemilikan data di seluruh endpoint `/api/user/*`, transaksi atomik PostgreSQL untuk Paper Trading disertai verifikasi harga Yahoo & kalkulasi ulang fee BEI di server, serta validasi payload Zod v4.
  * **Sanitasi Input & Tautan:** Memblokir protokol non-`http(s)://` (`javascript:`, `data:`) pada RSS, kartu Canvas, dan file JSON impor; validasi ketat kode emiten BEI 4 huruf kapital (`^[A-Z]{4}$`).
  * **Rate Limiting & Caching:** Rate limiter *sliding-window* berbasis hash SHA-256 (`api_rate_limits`) di seluruh API publik, AI, share snapshot, dan Paper Trading, dipadukan dengan respons kondisional **Weak ETag (`304 Not Modified`)** di 11 API baca.
  * **HTTP Security Headers Ketat ([next.config.ts](file:///d:/stocksense/next.config.ts)):** `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, whitelist iframe hanya YouTube), `Strict-Transport-Security` (produksi), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, dan `poweredByHeader: false`.

---

## ⌨️ Referensi Pintasan Keyboard

| Mode | Pintasan | Aksi |
| :--- | :--- | :--- |
| **Berita (`berita`)** | `H` | Toggle Mode Explore 3D Globe (`Esc` keluar dari Mode Explore) |
| **Berita (`berita`)** | `/` | Fokus kotak pencarian berita domestik BEI (`Esc` lepas fokus) |
| **Berita (`berita`)** | `J` / `K` | Pindah fokus ke bawah / atas pada baris kawat pasar |
| **Berita (`berita`)** | `Enter` | Buka berita terfokus di `NewsReaderDrawer` |
| **Berita (`berita`)** | `←` / `→` / `Esc` | Berita sebelumnya / berikutnya atau tutup `NewsReaderDrawer` |
| **Terminal (`terminal`)** | `S` atau `Ctrl/Cmd + K` | Buka Command Search pencarian cepat emiten BEI |
| **Terminal (`terminal`)** | `G` | Lipat / buka 3D Global Command Deck |
| **Terminal (`terminal`)** | `[` | Toggle panel Watchlist kiri |
| **Terminal (`terminal`)** | `]` | Toggle Right Trading Rail (desktop) / Mobile Desk Drawer |
| **Terminal (`terminal`)** | `F` | Toggle preset tata letak Fokus Chart |
| **Canvas (`canvas`)** | `Ctrl/Cmd + F` atau `/` | Buka Modal Pencarian Dalam Papan (`CanvasSearchModal`) |
| **Canvas (`canvas`)** | `L` | Toggle Evidence & Conviction Ledger (`CanvasLedgerOverlay`) |
| **Canvas (`canvas`)** | `Ctrl/Cmd + Z` | Undo aksi terakhir di kanvas |
| **Canvas (`canvas`)** | `Ctrl/Cmd + Shift + Z` / `Ctrl/Cmd + Y` | Redo aksi di kanvas |
| **Canvas (`canvas`)** | `Shift + Drag` | Seleksi marquee multi-kartu (bungkus Zona atau hapus massal) |
| **Canvas (`canvas`)** | `Alt + Drag Zona` | Geser bingkai Zona tanpa ikut menggeser kartu di dalamnya |
| **Canvas (`canvas`)** | `Delete` / `Backspace` | Hapus kartu atau tali catenary yang sedang dipilih |
| **Canvas (`canvas`)** | `Esc` | Tutup overlay / batalkan mode sambung tali / bersihkan pilihan |

---

## 🔌 Arsitektur API & Caching (27 Endpoint)

### API Pasar, Makro, Telemetri Fisik & Berita (Publik)

| Endpoint | Metode | Caching / Proteksi | Fungsi |
| :--- | :--- | :--- | :--- |
| `/api/quotes` | `GET` | Weak ETag `304`, Rate Limit | Batch harga saham BEI live + pengayaan ROE/DER |
| `/api/stocks/[ticker]` | `GET` | Weak ETag `304`, Rate Limit | Fundamental live BEI, CFO/FCF, input Piotroski & laporan keuangan |
| `/api/stocks/search` | `GET` | Weak ETag `304`, Rate Limit | Pencarian & autocomplete emiten BEI |
| `/api/history/[ticker]` | `GET` | Weak ETag `304`, Rate Limit | Riwayat OHLCV (`15m` intraday..`Semua`) & riwayat dividen |
| `/api/screener` | `GET` | Weak ETag `304`, Rate Limit | Semesta Screener Kuantitatif IDX30 / LQ45 |
| `/api/macro` | `GET` | Weak ETag `304`, Rate Limit | Indikator makro global & domestik BEI (IHSG, USD/IDR, komoditas) |
| `/api/global-markets` | `GET` | Weak ETag `304`, Rate Limit | Snapshot 10 bursa global & 40 saham blue-chip live |
| `/api/catalysts` | `GET` | Weak ETag `304`, Rate Limit | Kalender aksi korporasi, dividen & katalis emiten BEI |
| `/api/corridors` | `GET` | Weak ETag `304`, Rate Limit | Feed fisik terbuka (BMKG, GDACS, Open-Meteo Marine, opsional NASA FIRMS) |
| `/api/news` | `GET` | Weak ETag `304`, Rate Limit | Agregasi RSS pasar modal Indonesia multi-sumber |
| `/api/news/global` | `GET` | Weak ETag `304`, Rate Limit | Berita finansial global ter-geo-tag di 6 hotspot makro |
| `/api/news/videos` | `GET` | Weak ETag `304`, Rate Limit | FT Spotlight Video & siaran pasar langsung (`"use cache"`) |
| `/api/canvas/share/[slug]` | `GET` | Rate Limit | Payload publik read-only untuk snapshot Research Canvas |

### API AI & Autentikasi

| Endpoint | Metode | Caching / Proteksi | Fungsi |
| :--- | :--- | :--- | :--- |
| `/api/ai/analyze` | `POST` | Rate Limit, Zod v4 | Analis riset kontekstual Gemini AI (kunci server atau BYOK) |
| `/api/news/brief` | `POST` | Rate Limit, Zod v4 | Sintesis AI Market Brief dari berita live |
| `/api/auth/[...all]` | `GET, POST` | Better Auth `HttpOnly` | Handler sesi & callback GitHub / Google OAuth 2.0 |
| `/api/auth/providers` | `GET` | Publik | Daftar provider OAuth aktif untuk halaman `/login` |

### API Cloud Sync Terautentikasi (`/api/user/*` — Verifikasi Sesi & Kepemilikan)

| Endpoint | Metode | Proteksi | Fungsi |
| :--- | :--- | :--- | :--- |
| `/api/user/sync` | `POST` | Auth, Zod v4 | Migrasi 1-klik `localStorage` tamu → Neon PostgreSQL |
| `/api/user/watchlist` | `GET, PUT` | Auth, Zod v4 | Sinkronisasi Watchlist BEI, target harga beli & catatan |
| `/api/user/paper-trading` | `GET, POST, DELETE` | Auth, Rate Limit, Atomic Tx | Eksekusi Paper Trading terverifikasi server, portofolio & reset |
| `/api/user/paper-orders` | `GET, PUT` | Auth, Zod v4 | Sinkronisasi order kondisional `LIMIT_BUY` / `TAKE_PROFIT` / `STOP_LOSS` |
| `/api/user/trade-journal` | `GET, PUT, DELETE` | Auth, Zod v4 | Sinkronisasi tag strategi (`VALUE`..`MACRO`) & catatan jurnal |
| `/api/user/chart-drawings` | `GET, PUT` | Auth, Zod v4 | Sinkronisasi garis horizontal Support/Resistance & catatan per emiten |
| `/api/user/alerts` | `GET, PUT` | Auth, Zod v4 | Sinkronisasi aturan alert harga & lonjakan volume |
| `/api/user/bookmarks` | `GET, POST` | Auth, Zod v4 | Sinkronisasi bookmark berita domestik & global |
| `/api/user/canvas` | `GET, PUT` | Auth, Optimistic Lock (`409`) | Sinkronisasi papan Research Canvas dengan deteksi konflik |
| `/api/user/canvas/share` | `GET, POST, DELETE` | Auth, Rate Limit | Publikasi, daftar & cabut tautan publik `/canvas/share/[slug]` |

---

## 🗄️ Skema Database (Neon PostgreSQL + Drizzle ORM)

Didefinisikan di [src/db/schema.ts](file:///d:/stocksense/src/db/schema.ts) (`npm run db:push`):

| Kelompok | Tabel | Fungsi |
| :--- | :--- | :--- |
| **Better Auth Core (4)** | `user`, `session`, `account`, `verification` | Data pengguna OAuth 2.0, sesi `HttpOnly`, tautan akun GitHub/Google |
| **Watchlist & Alert (2)** | `watchlist_items`, `price_alert_rules` | Daftar emiten pantauan, target beli, catatan, serta aturan alert harga/volume |
| **Paper Trading & Jurnal (5)** | `paper_portfolios`, `paper_positions`, `paper_trades`, `paper_pending_orders`, `trade_journal_entries` | Modal virtual (`Rp 100 Jt` default), posisi saham, eksekusi atomik ber-fee BEI, order kondisional, dan jurnal strategi |
| **Chart & Berita (2)** | `chart_drawings`, `news_bookmarks` | Garis S/R/catatan per emiten dan artikel berita tersimpan |
| **Research Canvas (2)** | `research_canvas_workspaces`, `canvas_shared_snapshots` | State JSONB multi-papan Canvas dan snapshot publik read-only |
| **Infrastruktur Keamanan (1)** | `api_rate_limits` | Bucket rate limiter *sliding-window* serverless berbasis hash SHA-256 |

---

## 🛠️ Tech Stack & Struktur Proyek

* **Framework:** [Next.js 16.4](https://nextjs.org/) (App Router, `cacheComponents: true` / `"use cache"`, `partialPrefetching: true`, Webpack production build)
* **Runtime & Bahasa:** [React 19.3](https://react.dev/), [TypeScript 5](https://www.typescriptlang.org/) (pengecekan ketat `--noUnusedLocals --noUnusedParameters`)
* **Styling & Animasi:** [Tailwind CSS v4](https://tailwindcss.com/) (`@tailwindcss/postcss`), [Framer Motion](https://www.framer.com/motion/), [Lucide Icons](https://lucide.dev/), logo vektor *Diamond Seal* kustom
* **Visualisasi 3D & Grafik:** [Three.js](https://threejs.org/) (`world-atlas` + `topojson-client` + tekstur NASA lokal + GLSL shader kustom), [TradingView Lightweight Charts v5](https://tradingview.github.io/lightweight-charts/)
* **Database, Auth & Validasi:** [Neon Serverless PostgreSQL](https://neon.tech/), [Drizzle ORM](https://orm.drizzle.team/), [Better Auth](https://www.better-auth.com/) (GitHub & Google OAuth 2.0), [Zod v4](https://zod.dev/)
* **Data Pasar, Berita & Fisik:** [yahoo-finance2](https://github.com/gadicc/node-yahoo-finance2), Agregasi RSS Global & BEI, BMKG InfoGempa, GDACS, Open-Meteo Marine, opsional NASA FIRMS, Google Gemini API
* **Pengujian:** [Vitest](https://vitest.dev/) + Testing Library (**312** tests pada **66** file uji) & [Playwright](https://playwright.dev/) E2E
* **Tipografi & Lokalisasi:** *Literata*, *IBM Plex Sans*, *IBM Plex Mono* (`tabular-nums`), format angka standar Indonesia (`id-ID`) melalui [src/lib/format.ts](file:///d:/stocksense/src/lib/format.ts)

```text
stocksense/
├── docs/screenshots/                       # Screenshot showcase Tri-Mode untuk README (6 tampilan)
├── e2e/
│   └── critical-flows.spec.ts              # Suite E2E Playwright (Tri-Mode, deep-link, Terminal & mobile 390px)
├── public/textures/                        # Tekstur Bumi NASA lokal (day, night, topology, clouds)
├── src/
│   ├── app/
│   │   ├── api/                            # 27 Route Handler Next.js (Weak ETag 304, rate-limit, Zod v4)
│   │   │   ├── ai/analyze/route.ts         # Konsultasi Gemini AI kontekstual
│   │   │   ├── auth/                       # Better Auth OAuth 2.0 handler & discovery provider
│   │   │   ├── canvas/share/[slug]/route.ts# Payload publik read-only snapshot Research Canvas
│   │   │   ├── catalysts/route.ts          # Aksi korporasi & kalender katalis BEI
│   │   │   ├── corridors/route.ts          # Feed open-data fisik (BMKG/GDACS/Marine/FIRMS)
│   │   │   ├── global-markets/route.ts     # Snapshot 10 bursa global + 40 blue chips
│   │   │   ├── history/[ticker]/route.ts   # Riwayat OHLCV (15m..Semua) & dividen
│   │   │   ├── macro/route.ts              # Indikator makro global & domestik BEI
│   │   │   ├── news/                       # RSS BEI, RSS Global 3D, AI Brief & Spotlight Video
│   │   │   ├── quotes/route.ts             # Batch live quotes emiten BEI + pengayaan ROE/DER
│   │   │   ├── screener/route.ts           # Semesta Screener kuantitatif IDX30 / LQ45
│   │   │   ├── stocks/                     # Fundamental live & pencarian emiten BEI
│   │   │   └── user/                       # 10 endpoint Cloud Sync terautentikasi (alerts, bookmarks, canvas,
│   │   │                                   # canvas/share, chart-drawings, paper-orders, paper-trading,
│   │   │                                   # sync, trade-journal, watchlist)
│   │   ├── canvas/share/[slug]/page.tsx    # Halaman penampil publik read-only snapshot Research Canvas
│   │   ├── login/page.tsx                  # Halaman login Orbital Observatory OAuth 2.0
│   │   ├── page.tsx                        # Orkestrator Tri-Mode (Berita, Terminal & Canvas)
│   │   └── terminal/page.tsx               # Permalink redirect ke Mode Terminal
│   ├── components/
│   │   ├── ai/                             # Side panel Gemini AI & renderer Markdown
│   │   ├── auth/                           # UserDataProvider, GuestSyncBanner, latar Bumi 3D Orbital Login
│   │   ├── brand/                          # Komponen logo Diamond Seal StocksSense
│   │   ├── canvas/                         # ResearchCanvasWorkspace, CanvasLeftRail, CanvasEdgeLayer,
│   │   │                                   # CanvasEdgeInspector, CanvasLedgerOverlay, CanvasSearchModal,
│   │   │                                   # CanvasNodeCard, CanvasInsertDrawer, SharedCanvasViewer & __tests__/
│   │   ├── layout/                         # Navbar adaptif, Orbital Velocity MarketTicker, SmartTransitionCurtain
│   │   ├── news/                           # NewsWorldScrollytelling, LoggedInBriefHero, NewsView, NewsFilterBar,
│   │   │                                   # NewsFloatingDock, NewsEditorialCards, NewsVideoDesk, NewsReaderDrawer,
│   │   │                                   # MarketBriefPanel, WatchlistCatalystDigest, SpeechSynthesis hook & __tests__/
│   │   ├── terminal/                       # WorldGlobe3D, UnifiedGlobalCommandDeck, LightweightPriceChart,
│   │   │                                   # IdxScreenerPane, MarketOverviewPane, SectorTreemapCanvas,
│   │   │                                   # MacroSensitivityMatrix, CatalystCalendarPanel, StrategyReplayPanel,
│   │   │                                   # PortfolioAnalyticsPanel, StockValuationTab, StockFundamentalTab,
│   │   │                                   # StockDcaSimulatorTab, TimeMachine3DPane, Side Docks, EpistemicBadge & __tests__/
│   │   └── workspace/                      # BeritaWorkspaceShell, TerminalWorkspaceShell, hook navigasi & alert
│   ├── db/                                 # Client Drizzle Neon & skema PostgreSQL 16 tabel
│   ├── hooks/                              # useMarketData, useGlobalMarkets, useGlobalNews, useLiveNews,
│   │                                       # useCorridors, useAiChat, usePaperPendingOrderWatcher
│   ├── data/                               # Dataset kurasi BEI & makro fallback
│   └── lib/                                # Mesin Quant/Piotroski, aturan BEI 2026, provenance epistemic,
│                                           # agregator feed fisik, Weak ETag, mesin Canvas & __tests__/ (52 file)
├── drizzle.config.ts
├── next.config.ts                          # CSP, HSTS, security headers & konfigurasi cacheComponents Next.js 16
├── playwright.config.ts
├── vitest.config.mts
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
   DATABASE_URL=postgresql://user:password@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   BETTER_AUTH_SECRET=random_secret_32_byte_base64
   BETTER_AUTH_URL=http://localhost:3000
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...

   # Opsional (Server-Only — jangan pernah pakai prefix NEXT_PUBLIC_): titik panas NASA FIRMS VIIRS untuk /api/corridors
   # Feed BMKG, GDACS & Open-Meteo Marine tetap aktif penuh tanpa API key
   NASA_FIRMS_MAP_KEY=your_nasa_firms_map_key
   ```
   > Tanpa `.env.local`, StocksSense tetap berjalan mulus dalam mode `illustrative` + **Guest Mode** (`localStorage`), feed fisik terbuka (BMKG, GDACS, Open-Meteo Marine) tetap aktif, dan pengguna tetap dapat memasukkan kunci Gemini pribadi (BYOK) langsung di panel AI.

3. **Sinkronisasi skema PostgreSQL (hanya bila `DATABASE_URL` diisi):**
   ```bash
   npm run db:push
   ```

4. **Jalankan development server:**
   ```bash
   npm run dev
   ```
   Buka:
   * `http://localhost:3000` — Mode Berita 3D Editorial FT (`/?mode=berita`)
   * `http://localhost:3000/?mode=terminal` — Unified 3D Trading & Quant Terminal
   * `http://localhost:3000/?mode=canvas` — Investigation Research Canvas
   * `http://localhost:3000/login` — Halaman Login Orbital Observatory OAuth 2.0

---

## 🧪 Pengujian & Verifikasi

```bash
# Jalankan seluruh 312 unit & component test Vitest (66 file)
npm test

# Pengecekan TypeScript ketat (--noUnusedLocals --noUnusedParameters)
npm run typecheck

# Pengecekan ESLint
npm run lint

# Build produksi Webpack
npm run build

# Pengujian E2E Playwright (Tri-Mode switching, deep-link, Terminal & layout mobile 390px)
npm run test:e2e
```

---

## ⚖️ Integritas Data & Disclaimer

1. **Sumber Data Epistemic Transparan:** Saat `MARKET_DATA_PROVIDER=yahoo` aktif, harga saham BEI, fundamental live (`ROE`, `DER`, `PBV`, `CFO/FCF`, `Piotroski F-Score`, `Dividend Yield`, `Payout Ratio`), indeks global, dan saham unggulan mancanegara diambil dari **Yahoo Finance** (~10–15 menit tertunda sesuai bursa) dengan cache server dan revalidasi Weak ETag `304`. Berita global & domestik diagregasi dari **RSS pasar modal publik**, sedangkan telemetri koridor fisik bersumber dari **BMKG**, **GDACS**, **Open-Meteo Marine**, dan opsional **NASA FIRMS**. Saat penyedia upstream tidak tersedia, belum dikonfigurasi, atau mode `illustrative` aktif, antarmuka secara eksplisit menandai statusnya lewat badge epistemic terstandar (`Fallback / Estimasi Model` atau `Tidak Terobservasi`).
2. **Bukan Rekomendasi Finansial:** Seluruh grafik, indikator teknikal, kartu skor Piotroski/kuantitatif, model valuasi, stress-test makro, simulasi DCA/Time Machine/Strategy Replay/Paper Trading, papan Research Canvas, dan keluaran AI disediakan murni untuk **riset dan edukasi pasar modal**, bukan nasihat investasi berlisensi atau ajakan beli/jual saham.

---

## 👤 Pembuat & Lisensi

* **Dibuat oleh:** **Christian Landra W** ([@christianlandrawicaksono-collab](https://github.com/christianlandrawicaksono-collab))
* **Lisensi:** [MIT License](LICENSE) — Hak Cipta © 2026 Christian Landra W
