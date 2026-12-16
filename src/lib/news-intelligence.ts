import { IDX_UNIVERSE_BY_TICKER } from "@/lib/idx-universe";
import type { GlobalNewsChapterId } from "@/lib/global-news";
import type { MorningIdxDigest } from "@/lib/morning-brief";
import type { LiveMarketBrief } from "@/lib/news-brief";
import { formatPersen } from "@/lib/format";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

export interface QuoteChangeSlice {
  price: number;
  changePercent: number;
  isFallback?: boolean;
}

export interface StoryTickerDispersion {
  coveredCount: number;
  upCount: number;
  downCount: number;
  flatCount: number;
  avgChangePct: number | null;
  topMover: { ticker: string; changePercent: number } | null;
  summaryLabel: string;
}

export interface StoryTransmissionHint {
  channelLabel: string;
  mechanismSummary: string;
  impactedSectors: string[];
}

export interface StoryReadingEstimate {
  words: number;
  minutes: number;
  label: string;
}

export interface RegionalPulseBarItem {
  symbol: string;
  value: string;
  change: number;
  isPositive: boolean;
  barWidthPct: number;
}

/**
 * Menghitung dispersi pergerakan 1D emiten yang terhubung ke artikel berita.
 */
export function computeStoryTickerDispersion(
  tickers: readonly string[],
  quotes?: Record<string, QuoteChangeSlice>
): StoryTickerDispersion {
  const uniqueTickers = Array.from(
    new Set(tickers.map((t) => t.trim().toUpperCase()).filter((t) => /^[A-Z]{4}$/.test(t)))
  );

  if (uniqueTickers.length === 0 || !quotes) {
    return {
      coveredCount: 0,
      upCount: 0,
      downCount: 0,
      flatCount: 0,
      avgChangePct: null,
      topMover: null,
      summaryLabel: uniqueTickers.length > 0 ? "Menunggu kuotasi" : "Berita Makro / Umum",
    };
  }

  let coveredCount = 0;
  let upCount = 0;
  let downCount = 0;
  let flatCount = 0;
  let sumChange = 0;
  let topMover: { ticker: string; changePercent: number } | null = null;

  for (const ticker of uniqueTickers) {
    const q = quotes[ticker];
    if (!q || !Number.isFinite(q.price) || q.price <= 0 || !Number.isFinite(q.changePercent)) {
      continue;
    }

    coveredCount += 1;
    sumChange += q.changePercent;

    if (q.changePercent > 0.05) upCount += 1;
    else if (q.changePercent < -0.05) downCount += 1;
    else flatCount += 1;

    if (!topMover || Math.abs(q.changePercent) > Math.abs(topMover.changePercent)) {
      topMover = {
        ticker,
        changePercent: Number(q.changePercent.toFixed(2)),
      };
    }
  }

  if (coveredCount === 0) {
    return {
      coveredCount: 0,
      upCount: 0,
      downCount: 0,
      flatCount: 0,
      avgChangePct: null,
      topMover: null,
      summaryLabel: "Kuotasi belum tersedia",
    };
  }

  const avgChangePct = Number((sumChange / coveredCount).toFixed(2));
  const summaryLabel = `${formatPersen(avgChangePct, 1, true)} rata-rata (${upCount}↑ / ${downCount}↓)`;

  return {
    coveredCount,
    upCount,
    downCount,
    flatCount,
    avgChangePct,
    topMover,
    summaryLabel,
  };
}

/**
 * Memetakan berita ke kanal transmisi kausal menuju sektor/tema BEI secara deterministik.
 */
export function resolveStoryTransmissionHint(
  story: Pick<LiveMarketNewsItem, "title" | "summary" | "category" | "tickers">
): StoryTransmissionHint {
  const corpus = `${story.title} ${story.summary}`.toLowerCase();
  const sectorSet = new Set<string>();
  for (const ticker of story.tickers) {
    const entry = IDX_UNIVERSE_BY_TICKER.get(ticker.toUpperCase());
    if (entry?.sector) sectorSet.add(entry.sector);
  }
  const detectedSectors = Array.from(sectorSet).slice(0, 3);

  if (
    story.category === "MONETARY_CURRENCY" ||
    /\b(bi-rate|suku bunga|the fed|rupiah|usd\/idr|dxy|obligasi|sun\s*10y|yield|inflasi)\b/i.test(
      corpus
    )
  ) {
    return {
      channelLabel: "Likuiditas, Suku Bunga & Kurs",
      mechanismSummary:
        "Menggeser spread imbal hasil SUN-UST, biaya dana (CoF) perbankan, serta aliran modal asing ke saham big-caps BEI.",
      impactedSectors:
        detectedSectors.length > 0 ? detectedSectors : ["Keuangan", "Properti & Real Estat"],
    };
  }

  if (
    story.category === "COMMODITIES" ||
    /\b(minyak|brent|batu\s?bara|coal|nikel|tembaga|emas|gold|cpo|sawit|smelter|energi)\b/i.test(
      corpus
    )
  ) {
    return {
      channelLabel: "Harga Komoditas & Ekspor RI",
      mechanismSummary:
        "Mengubah ASP penjualan, marjin EBITDA emiten tambang/energi berpendapatan USD, serta biaya bahan baku manufaktur.",
      impactedSectors:
        detectedSectors.length > 0 ? detectedSectors : ["Energi", "Bahan Baku & Tambang"],
    };
  }

  if (
    story.category === "GLOBAL_MACRO" ||
    /\b(wall street|s&p|nasdaq|eropa|ecb|tiongkok|tarif|geopolitik|hormuz|ekspor|resesi)\b/i.test(
      corpus
    )
  ) {
    return {
      channelLabel: "Risk Appetite & Arus Dana Asing",
      mechanismSummary:
        "Sentimen risk-on/risk-off global memengaruhi valuasi ekuitas emerging market (EIDO) dan rotasi sektor defensif vs siklikal.",
      impactedSectors:
        detectedSectors.length > 0 ? detectedSectors : ["Keuangan", "Telekomunikasi & Media"],
    };
  }

  if (
    story.category === "DOMESTIC_POLITICS" ||
    /\b(apbn|fiskal|pajak|kementerian|ojk|regulasi|pemerintah|danantara|bumn|infrastruktur)\b/i.test(
      corpus
    )
  ) {
    return {
      channelLabel: "Kebijakan Fiskal & Regulasi BEI",
      mechanismSummary:
        "Berimbas ke ekspektasi belanja pemerintah, insentif industri, dan kepastian tata kelola emiten pelat merah maupun sektor riil.",
      impactedSectors:
        detectedSectors.length > 0 ? detectedSectors : ["Industri", "Properti & Real Estat"],
    };
  }

  return {
    channelLabel: "Katalis Fundamental Emiten",
    mechanismSummary:
      "Berpengaruh langsung terhadap ekspektasi laba bersih, rasio pembagian dividen, dan valuasi relatif emiten terkait.",
    impactedSectors:
      detectedSectors.length > 0 ? detectedSectors : ["Korporasi BEI"],
  };
}

/**
 * Mengestimasi waktu baca artikel berita berdasarkan jumlah kata pada judul dan ringkasan.
 */
export function estimateReadingMinutes(title: string, summary: string = ""): StoryReadingEstimate {
  const cleaned = `${title} ${summary}`
    .replace(/<[^>]*>/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .trim();
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean).length : 0;
  const minutes = Math.max(1, Math.ceil(words / 180));
  const label = words >= 160 ? `~${minutes} mnt baca` : "Ringkas (<1 mnt)";
  return { words, minutes, label };
}

/**
 * Menormalkan teks editorial ke kalimat wajar untuk Web SpeechSynthesis bahasa Indonesia.
 */
export function sanitizeTextForSpeech(rawText: string): string {
  if (!rawText) return "";
  return rawText
    .replace(/<[^>]*>/g, " ")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/&bull;|[•|·►▪]/g, ", ")
    .replace(
      /([A-Za-zÀ-ÿ]+\s+)?([+-]?\d+(?:[.,]\d+)?)\s*%/g,
      (_full, prevWord: string | undefined, num: string) => {
        const cleanNum = num.replace(/^[+-]/, "");
        const prev = (prevWord ?? "").trim().toLowerCase();
        if (
          [
            "naik",
            "menguat",
            "tumbuh",
            "melonjak",
            "untung",
            "turun",
            "melemah",
            "terkoreksi",
            "susut",
            "rugi",
          ].includes(prev)
        ) {
          return `${prevWord ?? ""}${cleanNum} persen`;
        }
        if (num.startsWith("+")) return `${prevWord ?? ""}naik ${cleanNum} persen`;
        if (num.startsWith("-")) return `${prevWord ?? ""}turun ${cleanNum} persen`;
        return `${prevWord ?? ""}${cleanNum} persen`;
      }
    )
    .replace(/\$(\d+(?:[.,]\d+)?)\/bbl/gi, "$1 dolar per barel")
    .replace(/\$(\d+(?:[.,]\d+)?)\/oz/gi, "$1 dolar per ons")
    .replace(/\$(\d+(?:[.,]\d+)?)\/t/gi, "$1 dolar per ton")
    .replace(/\bBEI\b/g, "Bursa Efek Indonesia")
    .replace(/\bUSD\/IDR\b/g, "Dolar Amerika terhadap Rupiah")
    .replace(/\bUS\s*10Y\b/g, "obligasi pemerintah Amerika 10 tahun")
    .replace(/\bSUN\s*10Y\b/g, "obligasi negara S U N 10 tahun")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();
}

/**
 * Membangun naskah suara ringkas Bahasa Indonesia untuk 1 artikel berita.
 */
export function buildArticleAudioScript(
  story: Pick<LiveMarketNewsItem, "title" | "summary" | "publisher" | "tickers">
): string {
  const parts: string[] = [];
  if (story.publisher) {
    parts.push(`Ringkasan berita dari ${story.publisher}.`);
  }
  parts.push(story.title);
  if (story.summary) {
    parts.push(story.summary);
  }
  if (story.tickers.length > 0) {
    parts.push(`Emiten terkait: ${story.tickers.slice(0, 5).join(", ")}.`);
  }
  return sanitizeTextForSpeech(parts.join(". "));
}

/**
 * Membangun naskah Audio Morning Desk untuk dibacakan oleh SpeechSynthesis id-ID.
 */
export function buildMorningAudioScript(
  brief: Pick<LiveMarketBrief, "headline" | "summary">,
  digest?: Pick<
    MorningIdxDigest,
    "editionLabel" | "dateWibLabel" | "sessionText" | "themeBullets"
  > | null,
  macroTickers: readonly Pick<MarketTickerItem, "symbol" | "value" | "change">[] = []
): string {
  const lines: string[] = [];
  if (digest) {
    lines.push(
      `Selamat datang di Audio Morning Desk StocksSense. ${digest.editionLabel}, tanggal ${digest.dateWibLabel}. Status sesi: ${digest.sessionText}.`
    );
  } else {
    lines.push(`Audio Morning Desk StocksSense. ${brief.headline}.`);
  }

  lines.push(brief.summary);

  const keyMacro = macroTickers.filter(
    (m) => m.symbol === "IHSG" || m.symbol === "USD/IDR" || m.symbol === "BRENT"
  );
  if (keyMacro.length > 0) {
    const macroDesc = keyMacro
      .slice(0, 3)
      .map(
        (m) =>
          `${m.symbol} di level ${m.value} (${m.change >= 0 ? "+" : ""}${m.change.toFixed(2)}%)`
      )
      .join(", ");
    lines.push(`Posisi indikator utama saat ini: ${macroDesc}.`);
  }

  if (digest && digest.themeBullets.length > 0) {
    lines.push(`Sorotan utama hari ini: ${digest.themeBullets.slice(0, 2).join(". ")}.`);
  }

  return sanitizeTextForSpeech(lines.join(" "));
}

const CHAPTER_PULSE_SYMBOLS: Readonly<Record<GlobalNewsChapterId, readonly string[]>> = {
  US: ["S&P 500", "US 10Y", "DXY"],
  EU: ["BRENT", "VIX", "GOLD"],
  ME: ["BRENT", "GOLD", "COAL"],
  ASIA: ["COPPER", "COAL", "SOYOIL"],
  ID: ["IHSG", "USD/IDR", "EIDO"],
};

/**
 * Memilih 3 indikator makro paling relevan sebagai micro-bar FT untuk kartu bab Global Atlas.
 */
export function selectRegionalPulseBars(
  chapterId: GlobalNewsChapterId,
  macroTickers: readonly MarketTickerItem[]
): RegionalPulseBarItem[] {
  if (!macroTickers || macroTickers.length === 0) return [];
  const wanted = CHAPTER_PULSE_SYMBOLS[chapterId] ?? [];
  const bySymbol = new Map<string, MarketTickerItem>();
  for (const item of macroTickers) {
    bySymbol.set(item.symbol.toUpperCase(), item);
  }

  const result: RegionalPulseBarItem[] = [];
  for (const sym of wanted) {
    const item = bySymbol.get(sym.toUpperCase());
    if (!item) continue;
    const absChange = Math.abs(item.change);
    const barWidthPct = Math.round(Math.max(12, Math.min(100, absChange * 32)));
    result.push({
      symbol: item.symbol,
      value: item.value,
      change: item.change,
      isPositive: item.isPositive,
      barWidthPct,
    });
  }

  return result.slice(0, 3);
}
