import type { MarketTickerItem } from "@/types/market";
import { IDX_UNIVERSE_BY_TICKER } from "@/lib/idx-universe";
import { STOCKS_DATA } from "@/data/stocksData";
import { formatDesimal } from "@/lib/format";

export type MacroDriverId = "USD_IDR" | "US_10Y" | "DXY" | "BRENT" | "COAL" | "GOLD" | "SP500";
export type MacroShockOverrides = Partial<Record<MacroDriverId, number>>;

export interface MacroShockPreset {
  id: string;
  label: string;
  description: string;
  shocks: MacroShockOverrides;
}

export const MACRO_SHOCK_PRESETS: readonly MacroShockPreset[] = [
  {
    id: "rupiah_yield_crisis",
    label: "Krisis Rupiah & Yield",
    description: "Simulasi USD/IDR +3,0%, US 10Y +4,0%, DXY +2,5%, S&P 500 -3,0%, Brent +1,5%",
    shocks: { USD_IDR: 3.0, US_10Y: 4.0, DXY: 2.5, SP500: -3.0, BRENT: 1.5 },
  },
  {
    id: "commodity_rally",
    label: "Reli Komoditas",
    description: "Simulasi lonjakan energi & logam: Brent +5,0%, Coal +5,0%, Gold +2,5%",
    shocks: { BRENT: 5.0, COAL: 5.0, GOLD: 2.5, USD_IDR: 0.5 },
  },
  {
    id: "fed_pivot_riskon",
    label: "Risk-On / Fed Pivot",
    description: "Simulasi pelonggaran global: US 10Y -4,0%, DXY -2,5%, USD/IDR -2,0%, S&P +3,0%",
    shocks: { US_10Y: -4.0, DXY: -2.5, USD_IDR: -2.0, SP500: 3.0, GOLD: 1.5 },
  },
  {
    id: "neutral_reset",
    label: "Reset (0%)",
    description: "Kembalikan seluruh kejutan simulasi menjadi 0%",
    shocks: { USD_IDR: 0, US_10Y: 0, DXY: 0, BRENT: 0, COAL: 0, GOLD: 0, SP500: 0 },
  },
];

export interface PortfolioMacroHoldingInput {
  ticker: string;
  sector?: string;
  weightPct: number;
  valueRp?: number;
}

export interface PortfolioMacroHoldingImpact {
  ticker: string;
  sectorLabel: string;
  weightPct: number;
  netImpulse: number;
  estimatedImpactPct: number;
  signal: MacroSignalKind;
}

export interface PortfolioMacroShockResult {
  sourceMode: "paper" | "watchlist";
  totalImpulseScore: number;
  estimatedPortfolioImpactPct: number;
  estimatedImpactRp: number | null;
  signal: MacroSignalKind;
  holdings: PortfolioMacroHoldingImpact[];
  mostExposedTicker: string | null;
  bestHedgeTicker: string | null;
}

export type MacroSensitivityWeight = -2 | -1 | 0 | 1 | 2;
export type MacroSignalKind = "TAILWIND" | "NEUTRAL" | "HEADWIND";
export type MacroConfidenceLevel = "Tinggi" | "Menengah";

export interface MacroDriverSnapshot {
  id: MacroDriverId;
  shortLabel: string;
  label: string;
  unitHint: string;
  available: boolean;
  valueLabel: string;
  changePercent: number;
  positiveMoveMeaning: string;
}

export interface MacroSectorCell {
  driverId: MacroDriverId;
  driverShortLabel: string;
  sensitivity: MacroSensitivityWeight;
  confidence: MacroConfidenceLevel;
  mechanism: string;
  liveImpulse: number;
  liveSignal: MacroSignalKind;
}

export interface MacroSectorRow {
  sectorKey: string;
  sectorLabel: string;
  tickers: string[];
  netImpulse: number;
  signal: MacroSignalKind;
  dominantDriverLabel: string;
  cells: MacroSectorCell[];
}

export interface MacroSectorMatrixResult {
  drivers: MacroDriverSnapshot[];
  rows: MacroSectorRow[];
  activeDriverCount: number;
  strongestTailwindSector: MacroSectorRow | null;
  strongestHeadwindSector: MacroSectorRow | null;
}

interface DriverSpec {
  id: MacroDriverId;
  shortLabel: string;
  label: string;
  unitHint: string;
  aliases: string[];
  positiveMoveMeaning: string;
}

interface SectorSpec {
  sectorKey: string;
  sectorLabel: string;
  matchTokens: string[];
  tickers: string[];
  sensitivities: Record<
    MacroDriverId,
    {
      weight: MacroSensitivityWeight;
      confidence: MacroConfidenceLevel;
      mechanism: string;
    }
  >;
}

const DRIVER_SPECS: DriverSpec[] = [
  {
    id: "USD_IDR",
    shortLabel: "USD/IDR",
    label: "Kurs USD/IDR",
    unitHint: "Naik = Rupiah melemah",
    aliases: ["USD/IDR", "USDIDR", "IDR=X"],
    positiveMoveMeaning: "USD menguat / IDR melemah",
  },
  {
    id: "US_10Y",
    shortLabel: "US 10Y",
    label: "Yield US Treasury 10Y",
    unitHint: "Naik = Biaya modal global ketat",
    aliases: ["US 10Y", "US10Y", "^TNX"],
    positiveMoveMeaning: "Imbal hasil obligasi AS naik",
  },
  {
    id: "DXY",
    shortLabel: "DXY",
    label: "Indeks Dolar AS (DXY)",
    unitHint: "Naik = Arus dana keluar EM",
    aliases: ["DXY", "DX-Y.NYB"],
    positiveMoveMeaning: "Indeks dolar global menguat",
  },
  {
    id: "BRENT",
    shortLabel: "BRENT",
    label: "Minyak Brent",
    unitHint: "USD/bbl",
    aliases: ["BRENT", "BZ=F"],
    positiveMoveMeaning: "Harga minyak naik",
  },
  {
    id: "COAL",
    shortLabel: "COAL",
    label: "Batu Bara",
    unitHint: "USD/ton",
    aliases: ["COAL", "MTF=F"],
    positiveMoveMeaning: "Harga batu bara naik",
  },
  {
    id: "GOLD",
    shortLabel: "GOLD",
    label: "Emas",
    unitHint: "USD/oz",
    aliases: ["GOLD", "GC=F"],
    positiveMoveMeaning: "Harga emas naik",
  },
  {
    id: "SP500",
    shortLabel: "S&P 500",
    label: "Indeks S&P 500",
    unitHint: "Sentimen Risiko Global",
    aliases: ["S&P 500", "SP500", "^GSPC"],
    positiveMoveMeaning: "Risk-on arus modal asing",
  },
];

const SECTOR_SPECS: SectorSpec[] = [
  {
    sectorKey: "Financials",
    sectorLabel: "Perbankan",
    matchTokens: ["financial", "keuangan", "bank"],
    tickers: ["BBCA", "BBRI", "BMRI"],
    sensitivities: {
      USD_IDR: {
        weight: -2,
        confidence: "Tinggi",
        mechanism:
          "Pelemahan Rupiah memicu tekanan arus keluar dana asing (foreign outflow) pada saham bank berkapitalisasi besar dan memperketat ruang pelonggaran suku bunga BI.",
      },
      US_10Y: {
        weight: -2,
        confidence: "Tinggi",
        mechanism:
          "Kenaikan yield US Treasury 10Y menyempitkan spread imbal hasil SUN RI, menahan ruang pemangkasan BI-Rate, dan memicu outflow asing pada bank big caps.",
      },
      DXY: {
        weight: -2,
        confidence: "Tinggi",
        mechanism:
          "Penguatan indeks dolar global (DXY) menekan mata uang negara berkembang dan memperbesar tekanan jual institusi global pada proksi IHSG.",
      },
      BRENT: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Lonjakan energi impor berisiko mendorong inflasi domestik dan menahan penurunan biaya dana (CoF) perbankan.",
      },
      COAL: {
        weight: 1,
        confidence: "Menengah",
        mechanism:
          "Harga komoditas ekspor yang solid menjaga kualitas kredit korporasi dan likuiditas simpanan (CASA) di daerah penghasil tambang.",
      },
      GOLD: {
        weight: 0,
        confidence: "Menengah",
        mechanism:
          "Dampak langsung ke margin bunga bersih (NIM) relatif netral, kecuali lonjakan emas menandakan fase risk-off global.",
      },
      SP500: {
        weight: 2,
        confidence: "Tinggi",
        mechanism:
          "Sentimen risk-on pasar AS biasanya diikuti inflow investor institusi asing ke proksi utama IHSG (BBCA, BMRI, BBRI).",
      },
    },
  },
  {
    sectorKey: "Energy",
    sectorLabel: "Energi & Migas",
    matchTokens: ["energy", "energi", "coal", "migas"],
    tickers: ["ADRO", "MEDC"],
    sensitivities: {
      USD_IDR: {
        weight: 2,
        confidence: "Tinggi",
        mechanism:
          "Mayoritas pendapatan ekspor batu bara dan migas berdenominasi USD sehingga penguatan dolar mengangkat translasi laba bersih dalam Rupiah.",
      },
      US_10Y: {
        weight: 0,
        confidence: "Menengah",
        mechanism:
          "Arus kas jangka pendek produsen energi lebih sensitif pada harga komoditas spot ketimbang tingkat diskonto obligasi jangka panjang.",
      },
      DXY: {
        weight: 1,
        confidence: "Menengah",
        mechanism:
          "Pendapatan berbasis dolar AS memberi lindung nilai alami terhadap penguatan DXY meskipun harga komoditas global bisa sedikit tertahan.",
      },
      BRENT: {
        weight: 2,
        confidence: "Tinggi",
        mechanism:
          "Kenaikan Brent langsung mendongkrak realisasi harga jual (ASP) dan arus kas operasional produsen hulu migas.",
      },
      COAL: {
        weight: 2,
        confidence: "Tinggi",
        mechanism:
          "Harga batu bara acuan menjadi penentu langsung margin EBITDA dan kapasitas dividen emiten tambang termal.",
      },
      GOLD: {
        weight: 0,
        confidence: "Menengah",
        mechanism:
          "Eksposur tidak langsung; pergerakan emas lebih mencerminkan lindung nilai inflasi dibanding permintaan energi.",
      },
      SP500: {
        weight: 1,
        confidence: "Menengah",
        mechanism:
          "Ekspansi ekonomi global yang mendukung ekuitas AS umumnya menopang permintaan energi industri.",
      },
    },
  },
  {
    sectorKey: "Materials",
    sectorLabel: "Tambang & Logam",
    matchTokens: ["material", "bahan baku", "tambang", "metal"],
    tickers: ["ANTM"],
    sensitivities: {
      USD_IDR: {
        weight: 1,
        confidence: "Tinggi",
        mechanism:
          "Harga jual logam mulia dan nikel mengacu patokan USD sehingga pelemahan Rupiah menambah bantalan margin ekspor.",
      },
      US_10Y: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Kenaikan imbal hasil riil AS cenderung menekan harga logam mulia & mempertinggi biaya pembiayaan ekspansi smelter.",
      },
      DXY: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Dolar global yang terlalu kuat secara historis berkorelasi terbalik dengan harga komoditas logam dasar & emas global.",
      },
      BRENT: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Operasi penambangan dan smelter bersifat padat energi; kenaikan BBM/minyak menaikkan cash cost produksi.",
      },
      COAL: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Batu bara merupakan komponen biaya energi utama pada sebagian fasilitas pengolahan logam (smelter).",
      },
      GOLD: {
        weight: 2,
        confidence: "Tinggi",
        mechanism:
          "Penguatan emas global langsung menaikkan volume dan margin segmen emas batangan maupun tambang logam mulia.",
      },
      SP500: {
        weight: 1,
        confidence: "Menengah",
        mechanism:
          "Selera risiko global yang membaik mendorong aliran dana ke saham komoditas siklikal emerging markets.",
      },
    },
  },
  {
    sectorKey: "Consumer Staples",
    sectorLabel: "Konsumer Primer",
    matchTokens: ["consumer staples", "konsumer primer", "consumer defensive"],
    tickers: ["ICBP"],
    sensitivities: {
      USD_IDR: {
        weight: -2,
        confidence: "Tinggi",
        mechanism:
          "Bahan baku pangan olahan (gandum, kemasan) dan sebagian liabilitas luar negeri sensitif terhadap pelemahan Rupiah.",
      },
      US_10Y: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Kenaikan suku bunga global menurunkan daya tarik valuasi saham defensif berdividen moderat dibanding imbal hasil obligasi bebas risiko.",
      },
      DXY: {
        weight: -1,
        confidence: "Tinggi",
        mechanism:
          "Penguatan DXY umumnya ikut menekan Rupiah dan menaikkan ongkos impor bahan baku pangan/kemasan.",
      },
      BRENT: {
        weight: -1,
        confidence: "Tinggi",
        mechanism:
          "Kenaikan minyak meningkatkan ongkos distribusi logistik dan biaya kemasan berbasis petrokimia.",
      },
      COAL: {
        weight: 0,
        confidence: "Menengah",
        mechanism:
          "Dampak tidak langsung; daya beli masyarakat daerah komoditas tertopang namun biaya utilitas bisa sedikit naik.",
      },
      GOLD: {
        weight: 1,
        confidence: "Menengah",
        mechanism:
          "Saat pasar memasuki fase defensif (emas menguat), emiten kebutuhan pokok kerap menjadi rotasi defensif portofolio.",
      },
      SP500: {
        weight: 0,
        confidence: "Menengah",
        mechanism:
          "Permintaan domestik yang inelastis membuat korelasi harian terhadap ekuitas AS relatif rendah.",
      },
    },
  },
  {
    sectorKey: "Consumer Discretionary",
    sectorLabel: "Otomotif & Siklikal",
    matchTokens: ["consumer discretionary", "konsumer siklikal", "otomotif", "consumer cyclical"],
    tickers: ["ASII"],
    sensitivities: {
      USD_IDR: {
        weight: -1,
        confidence: "Tinggi",
        mechanism:
          "Pelemahan Rupiah menaikkan biaya komponen impor otomotif dan berisiko menahan penurunan bunga kredit kendaraan.",
      },
      US_10Y: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Yield obligasi yang bertahan tinggi membatasi penurunan bunga pembiayaan multifinance/kredit kendaraan ritel.",
      },
      DXY: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Penguatan dolar global berpotensi menekan sentimen konsumsi siklikal negara berkembang dan biaya impor komponen.",
      },
      BRENT: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Tekanan biaya bahan bakar dan inflasi dapat menunda keputusan pembelian kendaraan konsumen ritel.",
      },
      COAL: {
        weight: 1,
        confidence: "Tinggi",
        mechanism:
          "Konglomerasi otomotif-alat berat (seperti ASII/UNTR) meraih lindung nilai alami dari kontraktor tambang saat batu bara kuat.",
      },
      GOLD: {
        weight: 0,
        confidence: "Menengah",
        mechanism:
          "Sensitivitas langsung rendah; kinerja lebih banyak digerakkan siklus penjualan mobil/motor dan alat berat.",
      },
      SP500: {
        weight: 1,
        confidence: "Menengah",
        mechanism:
          "Iklim investasi global yang kondusif menopang sentimen saham siklikal dan valuasi pasar domestik.",
      },
    },
  },
  {
    sectorKey: "Communication Services",
    sectorLabel: "Telekomunikasi",
    matchTokens: ["communication", "telekomunikasi", "telco"],
    tickers: ["TLKM"],
    sensitivities: {
      USD_IDR: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Sebagian belanja modal (capex) perangkat jaringan BTS dan transmisi diimpor dalam valuta asing.",
      },
      US_10Y: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Emiten telekomunikasi & menara yang padat capex/utang cenderung tertekan valuasinya saat suku bunga obligasi global melonjak.",
      },
      DXY: {
        weight: -1,
        confidence: "Menengah",
        mechanism:
          "Penguatan DXY sering diikuti arus keluar investor institusi asing dari saham kapitalisasi besar IHSG termasuk telekomunikasi.",
      },
      BRENT: {
        weight: 0,
        confidence: "Menengah",
        mechanism:
          "Model bisnis berbasis langganan data dan konektivitas memiliki eksposur rendah terhadap fluktuasi minyak mentah.",
      },
      COAL: {
        weight: 0,
        confidence: "Menengah",
        mechanism:
          "Pendapatan seluler & broadband relatif stabil lintas siklus komoditas energi.",
      },
      GOLD: {
        weight: 0,
        confidence: "Menengah",
        mechanism:
          "Karakteristik arus kas defensif berdividen menjadikan telekomunikasi relatif netral terhadap harga emas.",
      },
      SP500: {
        weight: 1,
        confidence: "Menengah",
        mechanism:
          "Sebagai emiten bobot besar IHSG, sentimen indeks global ikut memengaruhi aliran modal asing ke TLKM.",
      },
    },
  },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function normalizeSymbolKey(sym: string): string {
  return sym.trim().toUpperCase();
}

function findMatchingTicker(
  macroTickers: MarketTickerItem[],
  aliases: string[]
): MarketTickerItem | undefined {
  const aliasSet = new Set(aliases.map(normalizeSymbolKey));
  return macroTickers.find((item) => aliasSet.has(normalizeSymbolKey(item.symbol)));
}

function classifySignal(impulse: number, threshold: number): MacroSignalKind {
  if (impulse >= threshold) return "TAILWIND";
  if (impulse <= -threshold) return "HEADWIND";
  return "NEUTRAL";
}

/**
 * Evaluates live or illustrative macro drivers into an IDX Macro-to-Sector Transmission Matrix.
 */
export function evaluateMacroSectorMatrix(
  macroTickers: MarketTickerItem[]
): MacroSectorMatrixResult {
  const drivers: MacroDriverSnapshot[] = DRIVER_SPECS.map((spec) => {
    const match = findMatchingTicker(macroTickers, spec.aliases);
    const changePercent =
      match && typeof match.change === "number" && Number.isFinite(match.change)
        ? match.change
        : 0;

    return {
      id: spec.id,
      shortLabel: spec.shortLabel,
      label: spec.label,
      unitHint: spec.unitHint,
      available: Boolean(match),
      valueLabel: match?.value ?? "—",
      changePercent,
      positiveMoveMeaning: spec.positiveMoveMeaning,
    };
  });

  const driverById = new Map(drivers.map((d) => [d.id, d]));
  const activeDriverCount = drivers.filter((d) => d.available).length;

  const rows: MacroSectorRow[] = SECTOR_SPECS.map((sector) => {
    let weightedSum = 0;
    let absWeightTotal = 0;
    let topDriverLabel = "Stabil";
    let topDriverMagnitude = 0;

    const cells: MacroSectorCell[] = DRIVER_SPECS.map((driverSpec) => {
      const driver = driverById.get(driverSpec.id)!;
      const specCell = sector.sensitivities[driverSpec.id];

      // Normalize 1D move: +/-1.5% counts as a strong single-day unit impulse, capped at +/-1.5x
      const normalizedMove = driver.available ? clamp(driver.changePercent / 1.5, -1.5, 1.5) : 0;
      const liveImpulse = Number((specCell.weight * normalizedMove).toFixed(2));

      if (driver.available && specCell.weight !== 0) {
        weightedSum += liveImpulse;
        absWeightTotal += Math.abs(specCell.weight);

        const mag = Math.abs(liveImpulse);
        if (mag > topDriverMagnitude) {
          topDriverMagnitude = mag;
          topDriverLabel = driver.shortLabel;
        }
      }

      return {
        driverId: driverSpec.id,
        driverShortLabel: driverSpec.shortLabel,
        sensitivity: specCell.weight,
        confidence: specCell.confidence,
        mechanism: specCell.mechanism,
        liveImpulse,
        liveSignal: classifySignal(liveImpulse, 0.2),
      };
    });

    const netImpulse =
      absWeightTotal > 0 ? Number((weightedSum / absWeightTotal).toFixed(2)) : 0;

    return {
      sectorKey: sector.sectorKey,
      sectorLabel: sector.sectorLabel,
      tickers: sector.tickers,
      netImpulse,
      signal: classifySignal(netImpulse, 0.14),
      dominantDriverLabel: topDriverMagnitude >= 0.15 ? topDriverLabel : "Seimbang",
      cells,
    };
  });

  const sortedByImpulse = [...rows].sort((a, b) => b.netImpulse - a.netImpulse);
  const strongestTailwindSector =
    sortedByImpulse.length > 0 && sortedByImpulse[0].netImpulse > 0.08
      ? sortedByImpulse[0]
      : null;
  const worst = sortedByImpulse[sortedByImpulse.length - 1];
  const strongestHeadwindSector =
    worst && worst.netImpulse < -0.08 ? worst : null;

  return {
    drivers,
    rows,
    activeDriverCount,
    strongestTailwindSector,
    strongestHeadwindSector,
  };
}

/**
 * Looks up macro transmission context for an individual stock's sector.
 */
export function getSectorMacroContext(
  sectorName: string | undefined,
  macroTickers: MarketTickerItem[]
): MacroSectorRow | null {
  if (!sectorName) return null;
  const lower = sectorName.toLowerCase();
  const matrix = evaluateMacroSectorMatrix(macroTickers);
  const specMatch = SECTOR_SPECS.find((s) =>
    s.matchTokens.some((tok) => lower.includes(tok))
  );
  if (!specMatch) return null;
  return matrix.rows.find((row) => row.sectorKey === specMatch.sectorKey) ?? null;
}

/**
 * Evaluates a What-If macro shock scenario by overlaying simulated percent shocks (-10%..+10%)
 * onto the structural Macro-to-Sector transmission matrix.
 */
export function evaluateMacroShockScenario(
  macroTickers: MarketTickerItem[],
  shockOverrides: MacroShockOverrides
): MacroSectorMatrixResult {
  const syntheticTickers: MarketTickerItem[] = DRIVER_SPECS.map((spec) => {
    const existing = findMatchingTicker(macroTickers, spec.aliases);
    const hasOverride = typeof shockOverrides[spec.id] === "number";
    const shockVal = hasOverride
      ? clamp(shockOverrides[spec.id] as number, -10, 10)
      : existing?.change ?? 0;

    return {
      symbol: spec.aliases[0],
      name: existing?.name ?? spec.label,
      value: hasOverride
        ? `Sim ${shockVal > 0 ? "+" : ""}${formatDesimal(shockVal, 1)}%`
        : existing?.value ?? "—",
      change: Number(shockVal.toFixed(2)),
      isPositive: shockVal >= 0,
      isFallback: existing?.isFallback ?? false,
    };
  });

  return evaluateMacroSectorMatrix(syntheticTickers);
}

const CURATED_SECTOR_BY_TICKER = new Map(STOCKS_DATA.map((s) => [s.ticker, s.sector]));

function resolveHoldingSectorRow(
  ticker: string,
  explicitSector: string | undefined,
  rows: readonly MacroSectorRow[]
): MacroSectorRow | null {
  const upper = ticker.trim().toUpperCase();
  const sectorCandidate =
    explicitSector ||
    IDX_UNIVERSE_BY_TICKER.get(upper)?.sector ||
    CURATED_SECTOR_BY_TICKER.get(upper) ||
    "";
  if (!sectorCandidate) return null;
  const lower = sectorCandidate.toLowerCase();
  const specMatch = SECTOR_SPECS.find((s) =>
    s.matchTokens.some((tok) => lower.includes(tok))
  );
  if (!specMatch) return null;
  return rows.find((r) => r.sectorKey === specMatch.sectorKey) ?? null;
}

/**
 * Stress-tests the user's Paper Portfolio or Watchlist proxy against a macro matrix scenario.
 * Note: Returns an illustrative structural sensitivity estimate (not a guaranteed price forecast).
 */
export function simulatePortfolioMacroShock(
  matrix: MacroSectorMatrixResult,
  holdings: readonly PortfolioMacroHoldingInput[],
  sourceMode: "paper" | "watchlist"
): PortfolioMacroShockResult {
  if (holdings.length === 0) {
    return {
      sourceMode,
      totalImpulseScore: 0,
      estimatedPortfolioImpactPct: 0,
      estimatedImpactRp: null,
      signal: "NEUTRAL",
      holdings: [],
      mostExposedTicker: null,
      bestHedgeTicker: null,
    };
  }

  const rawWeightSum = holdings.reduce(
    (sum, h) => sum + (Number.isFinite(h.weightPct) && h.weightPct > 0 ? h.weightPct : 0),
    0
  );
  const equalWeight = 100 / holdings.length;

  let weightedImpulse = 0;
  let totalValueRp = 0;
  let hasValues = true;

  const impacts: PortfolioMacroHoldingImpact[] = holdings.map((h) => {
    const ticker = h.ticker.trim().toUpperCase();
    const normWeight =
      rawWeightSum > 0 && Number.isFinite(h.weightPct) && h.weightPct > 0
        ? (h.weightPct / rawWeightSum) * 100
        : equalWeight;

    if (typeof h.valueRp === "number" && Number.isFinite(h.valueRp) && h.valueRp > 0) {
      totalValueRp += h.valueRp;
    } else {
      hasValues = false;
    }

    const row = resolveHoldingSectorRow(ticker, h.sector, matrix.rows);
    const netImpulse = row?.netImpulse ?? 0;
    const signal: MacroSignalKind = row?.signal ?? "NEUTRAL";
    const estimatedImpactPct = Number(clamp(netImpulse * 1.65, -12, 12).toFixed(2));
    weightedImpulse += netImpulse * (normWeight / 100);

    return {
      ticker,
      sectorLabel: row?.sectorLabel ?? (h.sector || "Sektor Lain"),
      weightPct: Number(normWeight.toFixed(1)),
      netImpulse,
      estimatedImpactPct,
      signal,
    };
  });

  const totalImpulseScore = Number(weightedImpulse.toFixed(2));
  const estimatedPortfolioImpactPct = Number(clamp(totalImpulseScore * 1.65, -12, 12).toFixed(2));
  const estimatedImpactRp =
    hasValues && totalValueRp > 0
      ? Math.round(totalValueRp * (estimatedPortfolioImpactPct / 100))
      : null;

  const sortedByImpact = [...impacts].sort((a, b) => a.estimatedImpactPct - b.estimatedImpactPct);
  const worst = sortedByImpact[0];
  const best = sortedByImpact[sortedByImpact.length - 1];

  return {
    sourceMode,
    totalImpulseScore,
    estimatedPortfolioImpactPct,
    estimatedImpactRp,
    signal: classifySignal(totalImpulseScore, 0.14),
    holdings: impacts.sort((a, b) => Math.abs(b.estimatedImpactPct) - Math.abs(a.estimatedImpactPct)),
    mostExposedTicker: worst && worst.estimatedImpactPct < -0.15 ? worst.ticker : null,
    bestHedgeTicker: best && best.estimatedImpactPct > 0.15 ? best.ticker : null,
  };
}

export interface SunUstSpreadSummary {
  sun10yPct: number;
  us10yPct: number;
  spreadPct: number;
  spreadBps: number;
  bpsLabel: string;
  regimeLabel: string;
}

/**
 * Menghitung selisih imbal hasil Obligasi Negara RI 10Y (SUN) terhadap US Treasury 10Y.
 */
export function computeSunUstSpread(
  sun10yPct: number,
  us10yPct: number
): SunUstSpreadSummary | null {
  if (
    !Number.isFinite(sun10yPct) ||
    !Number.isFinite(us10yPct) ||
    sun10yPct <= 0 ||
    us10yPct <= 0
  ) {
    return null;
  }

  const spreadPct = Number((sun10yPct - us10yPct).toFixed(2));
  const spreadBps = Math.round(spreadPct * 100);
  const bpsLabel = `${spreadBps >= 0 ? "+" : ""}${spreadBps} bps`;
  const regimeLabel =
    spreadBps >= 200
      ? "Selisih imbal hasil SUN-UST lebar (penyangga kuat terhadap arus modal asing & stabilitas Rupiah)."
      : spreadBps >= 100
      ? "Selisih imbal hasil SUN-UST moderat; sensitif terhadap arah suku bunga The Fed & DXY."
      : "Selisih imbal hasil SUN-UST ketat (<100 bps); tingkatkan kewaspadaan terhadap tekanan nilai tukar & outflow.";

  return {
    sun10yPct,
    us10yPct,
    spreadPct,
    spreadBps,
    bpsLabel,
    regimeLabel,
  };
}

/**
 * Mengekstrak nilai numerik acuan SUN 10Y (%) dari daftar MarketTickerItem bila tersedia.
 */
export function parseSun10yRateFromTickers(
  tickers: readonly Pick<MarketTickerItem, "symbol" | "value">[]
): number | null {
  const item = tickers.find((t) => t.symbol.toUpperCase() === "SUN 10Y");
  if (!item?.value) return null;
  const cleaned = item.value.replace(/[^0-9,.-]/g, "").replace(",", ".");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 && parsed < 30 ? Number(parsed.toFixed(2)) : null;
}
