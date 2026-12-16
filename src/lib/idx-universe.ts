/**
 * Semesta Saham Likuid Bursa Efek Indonesia: IDX30 (30 emiten) & LQ45 (45 emiten).
 * Digunakan untuk Market Overview Treemap, Quantitative Screener, dan 4-Quadrant Map.
 * Metrik fallback hanya digunakan bila penyedia data live Yahoo sedang offline / mode ilustrasi.
 */

export type IdxUniverseId = "idx30" | "lq45";

export interface IdxUniverseEntry {
  ticker: string;
  name: string;
  sector: string;
  inIdx30: boolean;
  fallback: {
    price: number;
    changePercent: number;
    marketCapTrillion: number;
    peRatio: number;
    pbvRatio: number;
    roe: number;
    der: number;
    dividendYield: number;
  };
}

export const IDX_LQ45_UNIVERSE: readonly IdxUniverseEntry[] = [
  // ===================== IDX30 CORE (30 EMITEN) =====================
  {
    ticker: "BBCA",
    name: "Bank Central Asia Tbk",
    sector: "Keuangan",
    inIdx30: true,
    fallback: { price: 10450, changePercent: 0.96, marketCapTrillion: 1288.2, peRatio: 23.4, pbvRatio: 4.8, roe: 21.8, der: 4.8, dividendYield: 2.85 },
  },
  {
    ticker: "BBRI",
    name: "Bank Rakyat Indonesia (Persero) Tbk",
    sector: "Keuangan",
    inIdx30: true,
    fallback: { price: 4720, changePercent: -0.42, marketCapTrillion: 715.4, peRatio: 11.2, pbvRatio: 2.2, roe: 19.4, der: 5.6, dividendYield: 7.2 },
  },
  {
    ticker: "BMRI",
    name: "Bank Mandiri (Persero) Tbk",
    sector: "Keuangan",
    inIdx30: true,
    fallback: { price: 6650, changePercent: 1.52, marketCapTrillion: 620.6, peRatio: 10.8, pbvRatio: 2.1, roe: 22.5, der: 5.8, dividendYield: 5.8 },
  },
  {
    ticker: "BBNI",
    name: "Bank Negara Indonesia (Persero) Tbk",
    sector: "Keuangan",
    inIdx30: true,
    fallback: { price: 5150, changePercent: 0.58, marketCapTrillion: 192.1, peRatio: 8.9, pbvRatio: 1.25, roe: 14.6, der: 6.1, dividendYield: 5.4 },
  },
  {
    ticker: "BRIS",
    name: "Bank Syariah Indonesia Tbk",
    sector: "Keuangan",
    inIdx30: true,
    fallback: { price: 2940, changePercent: 1.38, marketCapTrillion: 135.6, peRatio: 19.8, pbvRatio: 3.15, roe: 16.5, der: 6.9, dividendYield: 0.9 },
  },
  {
    ticker: "BBTN",
    name: "Bank Tabungan Negara (Persero) Tbk",
    sector: "Keuangan",
    inIdx30: true,
    fallback: { price: 1340, changePercent: -0.74, marketCapTrillion: 18.8, peRatio: 5.8, pbvRatio: 0.59, roe: 10.8, der: 12.1, dividendYield: 3.7 },
  },
  {
    ticker: "TLKM",
    name: "Telkom Indonesia (Persero) Tbk",
    sector: "Telekomunikasi & Media",
    inIdx30: true,
    fallback: { price: 2880, changePercent: 0.35, marketCapTrillion: 285.3, peRatio: 11.8, pbvRatio: 2.1, roe: 17.8, der: 0.88, dividendYield: 6.2 },
  },
  {
    ticker: "ISAT",
    name: "Indosat Ooredoo Hutchison Tbk",
    sector: "Telekomunikasi & Media",
    inIdx30: true,
    fallback: { price: 2450, changePercent: 0.82, marketCapTrillion: 79.0, peRatio: 15.2, pbvRatio: 2.4, roe: 15.6, der: 1.95, dividendYield: 2.7 },
  },
  {
    ticker: "EXCL",
    name: "XL Axiata Tbk",
    sector: "Telekomunikasi & Media",
    inIdx30: true,
    fallback: { price: 2290, changePercent: -0.43, marketCapTrillion: 30.1, peRatio: 16.4, pbvRatio: 1.12, roe: 7.1, der: 1.82, dividendYield: 2.1 },
  },
  {
    ticker: "ASII",
    name: "Astra International Tbk",
    sector: "Konsumer Siklikal",
    inIdx30: true,
    fallback: { price: 5125, changePercent: -0.97, marketCapTrillion: 207.5, peRatio: 6.8, pbvRatio: 0.95, roe: 16.2, der: 0.72, dividendYield: 9.8 },
  },
  {
    ticker: "UNTR",
    name: "United Tractors Tbk",
    sector: "Industri",
    inIdx30: true,
    fallback: { price: 26850, changePercent: 1.13, marketCapTrillion: 100.1, peRatio: 4.9, pbvRatio: 1.1, roe: 23.1, der: 0.35, dividendYield: 8.6 },
  },
  {
    ticker: "ADRO",
    name: "Alamtri Resources Indonesia Tbk",
    sector: "Energi",
    inIdx30: true,
    fallback: { price: 3740, changePercent: 2.18, marketCapTrillion: 115.0, peRatio: 4.9, pbvRatio: 1.05, roe: 21.5, der: 0.24, dividendYield: 10.5 },
  },
  {
    ticker: "PTBA",
    name: "Bukit Asam Tbk",
    sector: "Energi",
    inIdx30: true,
    fallback: { price: 2810, changePercent: 1.44, marketCapTrillion: 32.4, peRatio: 6.2, pbvRatio: 1.48, roe: 24.2, der: 0.14, dividendYield: 14.1 },
  },
  {
    ticker: "ITMG",
    name: "Indo Tambangraya Megah Tbk",
    sector: "Energi",
    inIdx30: true,
    fallback: { price: 26200, changePercent: 0.77, marketCapTrillion: 29.6, peRatio: 5.1, pbvRatio: 1.02, roe: 20.4, der: 0.08, dividendYield: 12.8 },
  },
  {
    ticker: "MEDC",
    name: "Medco Energi Internasional Tbk",
    sector: "Energi",
    inIdx30: true,
    fallback: { price: 1325, changePercent: 1.92, marketCapTrillion: 33.3, peRatio: 5.4, pbvRatio: 0.98, roe: 18.2, der: 1.85, dividendYield: 3.8 },
  },
  {
    ticker: "PGAS",
    name: "Perusahaan Gas Negara Tbk",
    sector: "Energi",
    inIdx30: true,
    fallback: { price: 1585, changePercent: 0.63, marketCapTrillion: 38.4, peRatio: 7.4, pbvRatio: 0.86, roe: 11.8, der: 0.58, dividendYield: 9.2 },
  },
  {
    ticker: "AKRA",
    name: "AKR Corporindo Tbk",
    sector: "Energi",
    inIdx30: true,
    fallback: { price: 1380, changePercent: -0.36, marketCapTrillion: 27.7, peRatio: 10.6, pbvRatio: 2.35, roe: 22.8, der: 0.44, dividendYield: 7.4 },
  },
  {
    ticker: "ANTM",
    name: "Aneka Tambang Tbk",
    sector: "Bahan Baku & Tambang",
    inIdx30: true,
    fallback: { price: 1570, changePercent: 1.29, marketCapTrillion: 37.7, peRatio: 12.8, pbvRatio: 1.24, roe: 10.1, der: 0.28, dividendYield: 6.4 },
  },
  {
    ticker: "AMMN",
    name: "Amman Mineral Internasional Tbk",
    sector: "Bahan Baku & Tambang",
    inIdx30: true,
    fallback: { price: 9350, changePercent: 0.54, marketCapTrillion: 678.0, peRatio: 44.5, pbvRatio: 8.6, roe: 19.2, der: 0.85, dividendYield: 0 },
  },
  {
    ticker: "INCO",
    name: "Vale Indonesia Tbk",
    sector: "Bahan Baku & Tambang",
    inIdx30: true,
    fallback: { price: 3980, changePercent: -1.0, marketCapTrillion: 41.9, peRatio: 22.1, pbvRatio: 1.02, roe: 4.8, der: 0.12, dividendYield: 0 },
  },
  {
    ticker: "MDKA",
    name: "Merdeka Copper Gold Tbk",
    sector: "Bahan Baku & Tambang",
    inIdx30: true,
    fallback: { price: 2340, changePercent: -0.85, marketCapTrillion: 57.3, peRatio: 0, pbvRatio: 3.4, roe: 2.1, der: 1.15, dividendYield: 0 },
  },
  {
    ticker: "BRPT",
    name: "Barito Pacific Tbk",
    sector: "Bahan Baku & Tambang",
    inIdx30: true,
    fallback: { price: 985, changePercent: 1.03, marketCapTrillion: 92.3, peRatio: 68.0, pbvRatio: 3.3, roe: 4.9, der: 1.48, dividendYield: 0.3 },
  },
  {
    ticker: "ICBP",
    name: "Indofood CBP Sukses Makmur Tbk",
    sector: "Konsumer Primer",
    inIdx30: true,
    fallback: { price: 12200, changePercent: 0.41, marketCapTrillion: 142.3, peRatio: 16.2, pbvRatio: 3.25, roe: 20.5, der: 0.82, dividendYield: 1.85 },
  },
  {
    ticker: "INDF",
    name: "Indofood Sukses Makmur Tbk",
    sector: "Konsumer Primer",
    inIdx30: true,
    fallback: { price: 7650, changePercent: 0.66, marketCapTrillion: 67.2, peRatio: 6.4, pbvRatio: 1.05, roe: 16.8, der: 0.94, dividendYield: 3.6 },
  },
  {
    ticker: "AMRT",
    name: "Sumber Alfaria Trijaya Tbk",
    sector: "Konsumer Primer",
    inIdx30: true,
    fallback: { price: 3090, changePercent: 0.98, marketCapTrillion: 128.3, peRatio: 33.4, pbvRatio: 7.8, roe: 24.4, der: 0.65, dividendYield: 0.92 },
  },
  {
    ticker: "CPIN",
    name: "Charoen Pokphand Indonesia Tbk",
    sector: "Konsumer Primer",
    inIdx30: true,
    fallback: { price: 5025, changePercent: -0.5, marketCapTrillion: 82.4, peRatio: 26.8, pbvRatio: 2.9, roe: 11.4, der: 0.41, dividendYield: 1.2 },
  },
  {
    ticker: "KLBF",
    name: "Kalbe Farma Tbk",
    sector: "Kesehatan",
    inIdx30: true,
    fallback: { price: 1560, changePercent: 0.32, marketCapTrillion: 73.1, peRatio: 23.1, pbvRatio: 3.2, roe: 14.1, der: 0.09, dividendYield: 2.0 },
  },
  {
    ticker: "UNVR",
    name: "Unilever Indonesia Tbk",
    sector: "Konsumer Primer",
    inIdx30: true,
    fallback: { price: 1920, changePercent: -1.54, marketCapTrillion: 73.2, peRatio: 18.5, pbvRatio: 21.4, roe: 95.0, der: 3.4, dividendYield: 5.8 },
  },
  {
    ticker: "GOTO",
    name: "GoTo Gojek Tokopedia Tbk",
    sector: "Teknologi",
    inIdx30: true,
    fallback: { price: 68, changePercent: 1.49, marketCapTrillion: 81.6, peRatio: 0, pbvRatio: 2.1, roe: -8.5, der: 0.22, dividendYield: 0 },
  },
  {
    ticker: "SMGR",
    name: "Semen Indonesia (Persero) Tbk",
    sector: "Bahan Baku & Tambang",
    inIdx30: true,
    fallback: { price: 3790, changePercent: -1.3, marketCapTrillion: 25.6, peRatio: 15.8, pbvRatio: 0.58, roe: 3.8, der: 0.39, dividendYield: 2.2 },
  },

  // ===================== LQ45 EXTENSION (+15 EMITEN) =====================
  {
    ticker: "ARTO",
    name: "Bank Jago Tbk",
    sector: "Keuangan",
    inIdx30: false,
    fallback: { price: 2740, changePercent: 1.86, marketCapTrillion: 38.0, peRatio: 0, pbvRatio: 4.5, roe: 1.4, der: 1.9, dividendYield: 0 },
  },
  {
    ticker: "MYOR",
    name: "Mayora Indah Tbk",
    sector: "Konsumer Primer",
    inIdx30: false,
    fallback: { price: 2640, changePercent: 0.76, marketCapTrillion: 59.0, peRatio: 17.6, pbvRatio: 3.6, roe: 21.4, der: 0.42, dividendYield: 2.1 },
  },
  {
    ticker: "SIDO",
    name: "Industri Jamu & Farmasi Sido Muncul Tbk",
    sector: "Kesehatan",
    inIdx30: false,
    fallback: { price: 615, changePercent: 0.82, marketCapTrillion: 18.5, peRatio: 15.8, pbvRatio: 5.2, roe: 32.8, der: 0.05, dividendYield: 5.6 },
  },
  {
    ticker: "JPFA",
    name: "Japfa Comfeed Indonesia Tbk",
    sector: "Konsumer Primer",
    inIdx30: false,
    fallback: { price: 1760, changePercent: 1.73, marketCapTrillion: 20.6, peRatio: 7.8, pbvRatio: 1.38, roe: 18.5, der: 0.92, dividendYield: 4.0 },
  },
  {
    ticker: "MAPI",
    name: "Mitra Adiperkasa Tbk",
    sector: "Konsumer Siklikal",
    inIdx30: false,
    fallback: { price: 1490, changePercent: -0.67, marketCapTrillion: 24.7, peRatio: 12.9, pbvRatio: 2.15, roe: 17.5, der: 0.78, dividendYield: 0.6 },
  },
  {
    ticker: "ACES",
    name: "Aspirasi Hidup Indonesia Tbk",
    sector: "Konsumer Siklikal",
    inIdx30: false,
    fallback: { price: 845, changePercent: 0.6, marketCapTrillion: 14.5, peRatio: 17.2, pbvRatio: 2.3, roe: 13.8, der: 0.18, dividendYield: 3.9 },
  },
  {
    ticker: "BSDE",
    name: "Bumi Serpong Damai Tbk",
    sector: "Properti & Real Estat",
    inIdx30: false,
    fallback: { price: 1085, changePercent: -0.91, marketCapTrillion: 23.0, peRatio: 7.4, pbvRatio: 0.58, roe: 8.1, der: 0.36, dividendYield: 0 },
  },
  {
    ticker: "CTRA",
    name: "Ciputra Development Tbk",
    sector: "Properti & Real Estat",
    inIdx30: false,
    fallback: { price: 1120, changePercent: -0.44, marketCapTrillion: 20.8, peRatio: 10.2, pbvRatio: 0.98, roe: 10.1, der: 0.44, dividendYield: 1.9 },
  },
  {
    ticker: "PWON",
    name: "Pakuwon Jati Tbk",
    sector: "Properti & Real Estat",
    inIdx30: false,
    fallback: { price: 438, changePercent: 0.46, marketCapTrillion: 21.1, peRatio: 9.8, pbvRatio: 1.05, roe: 11.2, der: 0.31, dividendYield: 2.0 },
  },
  {
    ticker: "INTP",
    name: "Indocement Tunggal Prakarsa Tbk",
    sector: "Bahan Baku & Tambang",
    inIdx30: false,
    fallback: { price: 6975, changePercent: -0.36, marketCapTrillion: 25.7, peRatio: 13.8, pbvRatio: 1.15, roe: 8.6, der: 0.16, dividendYield: 1.3 },
  },
  {
    ticker: "INKP",
    name: "Indah Kiat Pulp & Paper Tbk",
    sector: "Bahan Baku & Tambang",
    inIdx30: false,
    fallback: { price: 7850, changePercent: 1.29, marketCapTrillion: 42.9, peRatio: 6.5, pbvRatio: 0.44, roe: 7.2, der: 0.72, dividendYield: 0.7 },
  },
  {
    ticker: "JSMR",
    name: "Jasa Marga (Persero) Tbk",
    sector: "Industri",
    inIdx30: false,
    fallback: { price: 4720, changePercent: 0.43, marketCapTrillion: 34.3, peRatio: 9.1, pbvRatio: 1.04, roe: 12.1, der: 1.85, dividendYield: 0.8 },
  },
  {
    ticker: "TOWR",
    name: "Sarana Menara Nusantara Tbk",
    sector: "Telekomunikasi & Media",
    inIdx30: false,
    fallback: { price: 765, changePercent: -0.65, marketCapTrillion: 39.0, peRatio: 11.5, pbvRatio: 2.1, roe: 19.2, der: 2.48, dividendYield: 3.1 },
  },
  {
    ticker: "PGEO",
    name: "Pertamina Geothermal Energy Tbk",
    sector: "Utilitas",
    inIdx30: false,
    fallback: { price: 1095, changePercent: 0.92, marketCapTrillion: 45.4, peRatio: 16.5, pbvRatio: 1.48, roe: 9.4, der: 0.38, dividendYield: 4.4 },
  },
  {
    ticker: "MBMA",
    name: "Merdeka Battery Materials Tbk",
    sector: "Bahan Baku & Tambang",
    inIdx30: false,
    fallback: { price: 545, changePercent: 1.87, marketCapTrillion: 58.9, peRatio: 42.0, pbvRatio: 2.3, roe: 5.5, der: 0.48, dividendYield: 0 },
  },
];

export const IDX_UNIVERSE_BY_TICKER: ReadonlyMap<string, IdxUniverseEntry> = new Map(
  IDX_LQ45_UNIVERSE.map((entry) => [entry.ticker, entry])
);

export function getIdxUniverseEntries(universe: IdxUniverseId): readonly IdxUniverseEntry[] {
  if (universe === "idx30") {
    return IDX_LQ45_UNIVERSE.filter((entry) => entry.inIdx30);
  }
  return IDX_LQ45_UNIVERSE;
}

export function getIdxUniverseTickers(universe: IdxUniverseId): string[] {
  return getIdxUniverseEntries(universe).map((entry) => entry.ticker);
}

export type IdxThematicBasketId =
  | "hilirisasi_mineral"
  | "dividen_jumbo"
  | "transisi_energi"
  | "infra_digital"
  | "properti_infra";

export interface IdxThematicBasket {
  id: IdxThematicBasketId;
  label: string;
  shortLabel: string;
  description: string;
  tickers: readonly string[];
}

export const IDX_THEMATIC_BASKETS: readonly IdxThematicBasket[] = [
  {
    id: "hilirisasi_mineral",
    label: "Hilirisasi Mineral & EV",
    shortLabel: "Hilirisasi",
    description: "Nikel, tembaga, emas, dan rantai pasok baterai kendaraan listrik RI.",
    tickers: ["ANTM", "INCO", "MDKA", "MBMA", "AMMN", "UNTR"],
  },
  {
    id: "dividen_jumbo",
    label: "Dividen High-Yield",
    shortLabel: "Dividen",
    description: "Emiten pembagi dividen tunai jumbo berarus kas bebas kuat.",
    tickers: ["ADRO", "PTBA", "ITMG", "BBRI", "BMRI", "BBNI", "TLKM", "PGAS", "ASII", "SIDO"],
  },
  {
    id: "transisi_energi",
    label: "Energi & Transisi Hijau",
    shortLabel: "Energi Hijau",
    description: "Panas bumi, gas bumi, energi terbarukan, dan petrokimia transisi.",
    tickers: ["PGEO", "ADRO", "BRPT", "MEDC", "PGAS", "AKRA"],
  },
  {
    id: "infra_digital",
    label: "Telko & Infrastruktur Data",
    shortLabel: "Telko/Digital",
    description: "Operator seluler, menara telekomunikasi, data center, & bank digital.",
    tickers: ["TLKM", "ISAT", "EXCL", "TOWR", "GOTO", "ARTO"],
  },
  {
    id: "properti_infra",
    label: "Properti & Infrastruktur",
    shortLabel: "Properti/Infra",
    description: "Pengembang township, jalan tol, dan bahan bangunan konstruksi nasional.",
    tickers: ["BSDE", "CTRA", "PWON", "JSMR", "SMGR", "INTP"],
  },
] as const;

export const IDX_THEMATIC_BASKET_BY_ID: ReadonlyMap<IdxThematicBasketId, IdxThematicBasket> = new Map(
  IDX_THEMATIC_BASKETS.map((b) => [b.id, b])
);

export function getThematicBasketTickers(basketId: IdxThematicBasketId | "ALL"): Set<string> | null {
  if (basketId === "ALL") return null;
  const found = IDX_THEMATIC_BASKET_BY_ID.get(basketId);
  return found ? new Set(found.tickers) : null;
}
