/**
 * Server-side Indonesian Capital Market & Macroeconomic RSS Fetcher & Parser.
 * Menggunakan feed RSS publik terpercaya (CNBC Indonesia, ANTARA, CNN Indonesia Ekonomi,
 * Kontan Investasi/Keuangan, & Google News IDX) melalui cache Next.js 16.
 */

import { createHash } from "node:crypto";
import { LiveMarketNewsItem, LiveNewsCategory, SentimentType } from "@/types/market";
import { filterNewsByTicker } from "./news-brief";
import { MAX_NEWS_WATCHLIST_ENRICHMENT, sanitizeWatchlistTickers } from "./watchlist";
import { fetchRssTextCached } from "./yahoo-cache";

export const MAX_NEWS_AGE_DAYS = 3;
export const MAX_NEWS_AGE_MS = MAX_NEWS_AGE_DAYS * 24 * 60 * 60 * 1000;
export const MAIN_MARKET_NEWS_LIMIT = 56;

interface RssFeedConfig {
  url: string;
  defaultPublisher: string;
  maxPerFeed: number;
  requireMarketRelevance?: boolean;
  requireTrustedPublisher?: boolean;
}

const RSS_FEEDS: readonly RssFeedConfig[] = [
  {
    url: "https://www.cnbcindonesia.com/market/rss",
    defaultPublisher: "CNBC Indonesia",
    maxPerFeed: 24,
  },
  {
    url: "https://www.antaranews.com/rss/ekonomi-bursa.xml",
    defaultPublisher: "ANTARA Ekonomi",
    maxPerFeed: 14,
  },
  {
    url: "https://www.antaranews.com/rss/ekonomi-finansial.xml",
    defaultPublisher: "ANTARA Finansial",
    maxPerFeed: 12,
  },
  {
    url: "https://www.antaranews.com/rss/ekonomi.xml",
    defaultPublisher: "ANTARA Ekonomi",
    maxPerFeed: 10,
    requireMarketRelevance: true,
  },
  {
    url: "https://www.cnnindonesia.com/ekonomi/rss",
    defaultPublisher: "CNN Indonesia",
    maxPerFeed: 16,
    requireMarketRelevance: true,
  },
  {
    url: "https://investasi.kontan.co.id/rss",
    defaultPublisher: "Kontan Investasi",
    maxPerFeed: 12,
  },
  {
    url: "https://keuangan.kontan.co.id/rss",
    defaultPublisher: "Kontan Keuangan",
    maxPerFeed: 10,
    requireMarketRelevance: true,
  },
  {
    url: "https://news.google.com/rss/search?q=IHSG+OR+saham+BEI+when:3d&hl=id&gl=ID&ceid=ID:id",
    defaultPublisher: "Google News IDX",
    maxPerFeed: 10,
    requireTrustedPublisher: true,
  },
];

const TRUSTED_PUBLISHER_PATTERN =
  /cnbc indonesia|antara|cnn indonesia|kontan|bisnis indonesia|bisnis\.com|investor\.id|investor daily|investortrust|bloomberg technoz|katadata|detik|kompas|tempo|bareksa|idx\s*channel|idn\s*financials|pasardana|emitennews|emiten\s*news|infobank|warta ekonomi|reuters|liputan6|sindonews|okezone|republika|media indonesia|fortune indonesia|stockbit|ajaib|ipotonnews/i;

export function isTrustedNewsPublisher(publisher: string, sourceDomain?: string): boolean {
  const combined = `${publisher} ${sourceDomain || ""}`;
  return TRUSTED_PUBLISHER_PATTERN.test(combined);
}

const MARKET_RELEVANCE_PATTERN =
  /\b(ihsg|bei|idx|saham|emiten|bursa|ojk|bank indonesia|bi-rate|suku bunga|rupiah|kurs|dolar|inflasi|apbn|fiskal|pajak|obligasi|sbn|dividen|laba|ipo|rights issue|buyback|reksadana|pasar modal|bumn|danantara|perbankan|kredit|likuiditas|the fed|ekspor|impor|pdb|ekonomi|resesi|minyak|brent|batubara|batu bara|nikel|emas|cpo|komoditas|tambang|energi|tarif|wall street|investor|asing|net buy|net sell)\b/i;

export function isMarketOrMacroRelevant(item: LiveMarketNewsItem): boolean {
  if (item.tickers.length > 0) return true;
  return MARKET_RELEVANCE_PATTERN.test(`${item.title} ${item.summary}`);
}

export function isWithinMaxNewsAge(
  publishedAt: string,
  nowMs: number = Date.now(),
  maxAgeMs: number = MAX_NEWS_AGE_MS
): boolean {
  const ts = Date.parse(publishedAt);
  if (!Number.isFinite(ts)) return false;
  const ageMs = nowMs - ts;
  // Izinkan sedikit clock skew ke depan (maks 6 jam), namun buang artikel lebih tua dari maxAgeMs (default 3 hari)
  return ageMs <= maxAgeMs && ageMs >= -6 * 60 * 60 * 1000;
}

const KNOWN_IDX_TICKERS = new Set([
  "BBCA", "BBRI", "BMRI", "BBNI", "BBTN", "BRIS", "BNGA", "NISP", "MEGA",
  "ARTO", "BBYB", "BDMN", "SMBC", "PNBN", "BTPS",
  "ASII", "AUTO", "UNTR", "ADRO", "AADI", "PTBA", "ITMG", "HRUM", "INDY", "BUMI",
  "TOBA", "BSSR", "ESSA",
  "ANTM", "INCO", "MDKA", "NCKL", "MBMA", "TINS", "BRMS", "AMMN", "ARCI", "HRTA",
  "MEDC", "ELSA", "ENRG", "PGAS", "AKRA", "RAJA", "RATU",
  "TLKM", "ISAT", "EXCL", "TBIG", "TOWR", "MTEL", "WIFI", "DCII",
  "ICBP", "INDF", "MYOR", "UNVR", "KLBF", "SIDO", "CPIN", "JPFA", "CMRY", "ULTJ",
  "AVIA", "HEAL", "MIKA", "SILO", "GGRM", "HMSP",
  "AMRT", "ACES", "MAPI", "MAPA", "ERAA", "MIDI",
  "SMGR", "INTP", "BSDE", "CTRA", "SMRA", "PWON", "DMAS", "SSIA", "PANI", "CBDK",
  "GOTO", "BUKA", "BREN", "BRPT", "TPIA", "CUAN", "PGEO", "PTRO", "JSMR", "DSSA",
  "INKP", "TKIM", "SRTG", "TAPG", "DSNG", "AALI", "LSIP", "SSMS",
  "ADHI", "PTPP", "WIKA", "SCMA", "EMTK", "MNCN",
]);

const COMPANY_NAME_TICKERS: [RegExp, string][] = [
  [/bank central asia|\bbca\b/i, "BBCA"],
  [/bank rakyat indonesia|\bbri\b/i, "BBRI"],
  [/bank mandiri/i, "BMRI"],
  [/bank negara indonesia|\bbni\b/i, "BBNI"],
  [/bank tabungan negara|\bbtn\b/i, "BBTN"],
  [/bank syariah indonesia|\bbsi\b/i, "BRIS"],
  [/cimb niaga/i, "BNGA"],
  [/bank jago/i, "ARTO"],
  [/bank aladin/i, "BANK"],
  [/astra international/i, "ASII"],
  [/united tractors/i, "UNTR"],
  [/adaro|alamtri/i, "ADRO"],
  [/aneka tambang|\bantam\b/i, "ANTM"],
  [/vale indonesia/i, "INCO"],
  [/merdeka copper/i, "MDKA"],
  [/merdeka battery/i, "MBMA"],
  [/amman mineral/i, "AMMN"],
  [/bukit asam/i, "PTBA"],
  [/indo tambangraya/i, "ITMG"],
  [/bumi resources/i, "BUMI"],
  [/telkom indonesia|\btelkom\b/i, "TLKM"],
  [/indosat/i, "ISAT"],
  [/xl axiata|xlsmart/i, "EXCL"],
  [/indofood cbp/i, "ICBP"],
  [/indofood sukses/i, "INDF"],
  [/unilever indonesia|\bunilever\b/i, "UNVR"],
  [/kalbe farma|\bkalbe\b/i, "KLBF"],
  [/sido muncul/i, "SIDO"],
  [/mayora indah|\bmayora\b/i, "MYOR"],
  [/charoen pokphand/i, "CPIN"],
  [/japfa comfeed|\bjapfa\b/i, "JPFA"],
  [/sumber alfaria|alfamart/i, "AMRT"],
  [/mitra adiperkasa/i, "MAPI"],
  [/aspirasi hidup|ace hardware/i, "ACES"],
  [/medco energi/i, "MEDC"],
  [/perusahaan gas negara|\bpgn\b/i, "PGAS"],
  [/akr corporindo/i, "AKRA"],
  [/petrosea/i, "PTRO"],
  [/petrindo jaya/i, "CUAN"],
  [/pertamina geothermal/i, "PGEO"],
  [/barito renewables/i, "BREN"],
  [/barito pacific/i, "BRPT"],
  [/chandra asri/i, "TPIA"],
  [/pantai indah kapuk|\bpik2\b/i, "PANI"],
  [/bumi serpong damai/i, "BSDE"],
  [/ciputra development/i, "CTRA"],
  [/pakuwon jati/i, "PWON"],
  [/semen indonesia/i, "SMGR"],
  [/indocement/i, "INTP"],
  [/jasa marga/i, "JSMR"],
  [/indah kiat/i, "INKP"],
  [/pabrik kertas tjiwi/i, "TKIM"],
  [/goto gojek|\bgoto\b/i, "GOTO"],
];

const NON_TICKER_CAPS = new Set([
  "IHSG", "BEI", "IDX", "OJK", "BI", "BUMN", "BUMD", "APBN", "APBD", "DPR", "DPRD", "RI",
  "USD", "IDR", "EUR", "JPY", "SGD", "CNY", "THE", "FED", "DPK", "KPR",
  "KUR", "PPN", "PPH", "IPO", "RUPS", "RKAP", "PMN", "PSAK", "IFRS", "SOFR",
  "TKDN", "KLHK", "KPPU", "LPDP", "LPSK", "KPK", "BPJS", "BPKH", "LPS", "PLN", "IKN",
  "CEO", "CFO", "ETF", "RDN", "TBK", "PT", "CV", "TMT", "HUT", "YOY", "QOQ", "YTD", "MTD", "QTQ",
  "EBITDA", "CPO", "LNG", "LPG", "BBM", "PLTU", "PLTS", "PLTB", "PSEL", "SPBU",
  "ESDM", "KSEI", "KPEI", "DMO", "KBLI", "BAPP",
  "LQ45", "IDX30", "MSCI", "FTSE", "FOMC", "GDP", "PDB", "PMK", "UU",
  "WIB", "WITA", "UMKM", "BRIN", "BPOM", "BMKG", "BNPB", "OPEC", "NATO", "APEC", "OECD",
  "LRT", "MRT", "KRL", "PDAM", "PNS", "ASN", "TNI", "KPI", "SOP", "MOU", "NDA",
  "HSBC", "OCBC", "CIMB", "LIVE", "NEWS", "INFO", "FOTO", "DATA",
  "NPL", "NIM", "ROA", "ROE", "PER", "PBV", "EPS", "NAV", "AUM",
  "BANK", "DANA", "LABA", "RUGI", "CASA", "CAGR", "ATAS", "BARU", "DARI", "YANG",
  "AKAN", "BISA", "JADI", "UNTUK", "SAAT", "LAGI", "TURUN", "NAIK", "JUAL", "BELI",
  "RIBU", "JUTA", "RP", "HARI", "KINI", "SAMA", "LAIN", "MANA", "PADA", "OLEH",
  "PARA", "ATAU", "JIKA", "AGAR", "DEMI", "JUGA", "NAMA", "KOTA", "DESA",
]);

export function decodeHtmlEntities(input: string): string {
  const withoutCdata = input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  // Hilangkan tag HTML sebelum decoding entitas agar pola angka seperti "&lt;10%" tidak ikut terhapus
  const strippedFirst = withoutCdata.replace(/<\/?[a-zA-Z][^>]*>/g, " ");
  const decoded = strippedFirst
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#8216;|&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, "-")
    .replace(/&#8203;|&#x200b;|&#65279;|&#xfeff;|[\u200B-\u200D\uFEFF]/gi, "")
    .replace(/&nbsp;|&#160;/g, " ");
  // Bersihkan tag HTML ter-encode ganda (seperti &lt;a href=...&gt;) sambil tetap mempertahankan "<10%"
  return decoded
    .replace(/<\/?[a-zA-Z][^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractIdxTickersFromText(text: string): string[] {
  const found = new Set<string>();

  for (const [pattern, ticker] of COMPANY_NAME_TICKERS) {
    if (pattern.test(text)) {
      found.add(ticker);
    }
  }

  // Cocokkan kode 4 huruf eksplisit dari daftar emiten BEI terkenal
  const words = text.match(/\b[A-Z]{4}\b/g) || [];
  for (const w of words) {
    if (KNOWN_IDX_TICKERS.has(w) && !NON_TICKER_CAPS.has(w)) {
      found.add(w);
    }
  }

  // Tangkap pola eksplisit "saham XXXX" / "emiten XXXX" dengan kandidat wajib KAPITAL
  const explicitKeywordPattern =
    /(?:[sS][aA][hH][aA][mM]|[eE][mM][iI][tT][eE][nN])\s+([A-Z]{4})(?:\.JK)?(?=\s|\)|,|;|\.|$)/g;
  let match: RegExpExecArray | null;
  while ((match = explicitKeywordPattern.exec(text)) !== null) {
    const candidate = match[1];
    if (/^[A-Z]{4}$/.test(candidate) && !NON_TICKER_CAPS.has(candidate)) {
      found.add(candidate);
    }
  }

  // Tangkap pola kurung berkonteks perusahaan: "PT ... (XXXX)" atau "... Tbk (XXXX)"
  // Mencegah singkatan umum dalam kurung seperti "(RKAP)", "(PMN)", "(TKDN)" terbaca sebagai ticker
  const corporateParenPattern =
    /(?:PT\s+[^()\n]{2,50}|Tbk\.?)\s*\(([A-Z]{4})(?:\.JK)?\)/g;
  while ((match = corporateParenPattern.exec(text)) !== null) {
    const candidate = match[1];
    if (/^[A-Z]{4}$/.test(candidate) && !NON_TICKER_CAPS.has(candidate)) {
      found.add(candidate);
    }
  }

  // Tangkap pola eksplisit berakhiran .JK seperti BBNI.JK
  const jkPattern = /\b([A-Z]{4})\.JK\b/g;
  while ((match = jkPattern.exec(text)) !== null) {
    const candidate = match[1];
    if (/^[A-Z]{4}$/.test(candidate) && !NON_TICKER_CAPS.has(candidate)) {
      found.add(candidate);
    }
  }

  return Array.from(found).slice(0, 5);
}

export function categorizeNewsItem(title: string, summary: string): LiveNewsCategory {
  const txt = `${title} ${summary}`.toLowerCase();

  if (
    /bi-rate|bank indonesia|suku bunga|rupiah|kurs|dolar|\busd\b|inflasi|moneter|\bdpk\b|the fed|obligasi|sbn/.test(
      txt
    )
  ) {
    return "MONETARY_CURRENCY";
  }

  if (
    /minyak|brent|batubara|batu bara|nikel|emas|antam|timah|sawit|\bcpo\b|komoditas|tambang|energi|migas/.test(
      txt
    )
  ) {
    return "COMMODITIES";
  }

  if (
    /apbn|pajak|\bppn\b|danantara|bumn|presiden|menteri|fiskal|pemerintah|regulasi|pengawasan|\bojk\b|suspensi/.test(
      txt
    )
  ) {
    return "DOMESTIC_POLITICS";
  }

  if (/amerika|\bas\b|china|tiongkok|tarif|trump|global|resesi|wall street|s&p|geopolitik/.test(txt)) {
    return "GLOBAL_MACRO";
  }

  if (/likuiditas/.test(txt)) {
    return "MONETARY_CURRENCY";
  }

  return "CORPORATE";
}

const MACRO_ADVERSE_PHRASE_PATTERN =
  /\b(inflasi\s+(?:naik|meningkat|melonjak|meroket|memanas|tinggi)|suku\s+bunga\s+(?:naik|meningkat|dikerek|melonjak|tinggi)|npl\s+(?:naik|meningkat|melonjak|membengkak)|beban\s+(?:naik|meningkat|melonjak|membengkak)|biaya\s+(?:naik|meningkat|melonjak|membengkak)|utang\s+(?:naik|meningkat|melonjak|membengkak)|defisit\s+(?:naik|meningkat|melebar|membengkak)|risiko\s+(?:naik|meningkat|membesar))\b/g;

const NEGATED_POSITIVE_PATTERN =
  /\b(?:tidak|tak|gagal|batal|belum|bukan|sulit)\s+(?:mampu\s+|berhasil\s+|bisa\s+)?(?:menguat|rebound|melesat|melonjak|meroket|menanjak|reli|rally|naik|meningkat|tumbuh|ekspansi|membaik|bullish|positif|cetak laba)\b/g;

const POSITIVE_SENTIMENT_PATTERN =
  /\b(menguat|rebound|melesat|melonjak|meroket|menanjak|reli|rally|naik|meningkat|tumbuh|ekspansi|surplus|cetak laba|laba naik|laba bersih naik|dividen|akumulasi|net buy|beli bersih|rekor|tertinggi|optimis|bullish|positif|menggeliat|membaik|ditopang|mendorong)\b/g;

const NEGATIVE_SENTIMENT_PATTERN =
  /\b(melemah|anjlok|merosot|terkoreksi|ambruk|terperosok|turun|menyusut|tertekan|tekanan|rugi|defisit|suspensi|gagal bayar|pailit|pkpu|net sell|jual bersih|outflow|arus keluar|terendah|pesimis|bearish|negatif|pangkas|memangkas|perlambatan|waspada)\b/g;

function countSentimentHits(text: string, pattern: RegExp): number {
  const matches = text.match(pattern);
  return matches ? matches.length : 0;
}

function scoreSentimentSegment(rawText: string, weight: number): { pos: number; neg: number } {
  const lower = rawText.toLowerCase();
  const adverseHits = countSentimentHits(lower, MACRO_ADVERSE_PHRASE_PATTERN);
  const negatedPosHits = countSentimentHits(lower, NEGATED_POSITIVE_PATTERN);

  // Hapus frasa makro-negatif & negasi positif sebelum menghitung kata positif
  // agar "inflasi naik", "NPL meningkat", atau "gagal rebound" tidak ikut terhitung positif.
  const cleanedForPositive = lower
    .replace(MACRO_ADVERSE_PHRASE_PATTERN, " ")
    .replace(NEGATED_POSITIVE_PATTERN, " ");

  const posHits = countSentimentHits(cleanedForPositive, POSITIVE_SENTIMENT_PATTERN);
  const negHits = countSentimentHits(cleanedForPositive, NEGATIVE_SENTIMENT_PATTERN);

  return {
    pos: posHits * weight,
    neg: (negHits + adverseHits + negatedPosHits) * weight,
  };
}

export function analyzeNewsSentiment(title: string, summary: string): SentimentType {
  const titleScore = scoreSentimentSegment(title, 2);
  const summaryScore = scoreSentimentSegment(summary, 1);

  const posScore = titleScore.pos + summaryScore.pos;
  const negScore = titleScore.neg + summaryScore.neg;

  if (posScore > negScore) return "BULLISH";
  if (negScore > posScore) return "BEARISH";
  return "NEUTRAL";
}

function cleanRssSummary(rawDescTagContent: string, title: string, publisher: string): string {
  // Google News RSS sering membungkus daftar tautan <ol><li><a href="...news.google.com...">Judul</a> <font>Media</font>
  if (
    rawDescTagContent.includes("<ol>") ||
    rawDescTagContent.includes("news.google.com/rss/articles")
  ) {
    return "";
  }

  const decoded = decodeHtmlEntities(rawDescTagContent);
  if (!decoded || decoded.length < 24) return "";

  const normDesc = decoded.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normTitle = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normPub = publisher.toLowerCase().replace(/[^a-z0-9]/g, "");

  if (
    !normDesc ||
    normDesc === normTitle ||
    normDesc === normPub ||
    (normTitle.length >= 20 && normDesc.startsWith(normTitle.slice(0, 24))) ||
    (normDesc.length >= 20 && normTitle.startsWith(normDesc.slice(0, 24)))
  ) {
    return "";
  }

  if (decoded.length <= 240) return decoded;
  const sliced = decoded.slice(0, 237);
  const lastSpace = sliced.lastIndexOf(" ");
  const cleanCut = lastSpace > 160 ? sliced.slice(0, lastSpace) : sliced;
  return `${cleanCut.trim()}...`;
}

function formatWibDateTime(dateObj: Date): string {
  if (isNaN(dateObj.getTime())) return "";
  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    hourCycle: "h23",
  }).format(dateObj);
  return `${formatted} WIB`;
}

function readXmlTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s+[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = block.match(regex);
  return match ? match[1] : "";
}

function normalizeImageUrl(rawUrl: string): string | undefined {
  if (!rawUrl) return undefined;
  const decoded = rawUrl.replace(/&amp;/g, "&").trim();
  if (!decoded.startsWith("https://")) return undefined;
  if (/googleusercontent\.com|gstatic\.com|1x1|pixel/i.test(decoded)) return undefined;
  return decoded;
}

export function extractImageUrlFromRssItem(rawItem: string, rawDescTag: string): string | undefined {
  // 1. Cek <enclosure url="..." type="image/...">
  const enclosureMatch = rawItem.match(/<enclosure\b([^>]*)>/i);
  if (enclosureMatch) {
    const attrs = enclosureMatch[1];
    const urlMatch = attrs.match(/\burl=["']([^"']+)["']/i);
    const typeMatch = attrs.match(/\btype=["']([^"']+)["']/i);
    if (urlMatch && (!typeMatch || /^image\//i.test(typeMatch[1]))) {
      const normalized = normalizeImageUrl(urlMatch[1]);
      if (normalized) return normalized;
    }
  }

  // 2. Cek <media:content url="..."> atau <media:thumbnail url="...">
  const mediaMatch = rawItem.match(
    /<media:(?:content|thumbnail)\b[^>]*\burl=["']([^"']+)["'][^>]*>/i
  );
  if (mediaMatch) {
    const normalized = normalizeImageUrl(mediaMatch[1]);
    if (normalized) return normalized;
  }

  // 3. Cek tag <img src="..."> pada deskripsi atau content:encoded
  const contentEncoded = readXmlTag(rawItem, "content:encoded");
  const imgSource = `${rawDescTag} ${contentEncoded}`;
  const imgMatch = imgSource.match(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/i);
  if (imgMatch) {
    const normalized = normalizeImageUrl(imgMatch[1]);
    if (normalized) return normalized;
  }

  return undefined;
}

function extractSourceDomain(rawItem: string, link: string): string | undefined {
  const sourceAttrMatch = rawItem.match(/<source\b[^>]*\burl=["']([^"']+)["'][^>]*>/i);
  const candidateUrl = sourceAttrMatch ? sourceAttrMatch[1].trim() : link;
  try {
    const host = new URL(candidateUrl).hostname.replace(/^www\./, "");
    if (!host || host === "news.google.com") return undefined;
    return host;
  } catch {
    return undefined;
  }
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function parseRssItems(xml: string, defaultPublisher: string): LiveMarketNewsItem[] {
  const items: LiveMarketNewsItem[] = [];
  const itemMatches = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];

  for (let i = 0; i < itemMatches.length; i++) {
    const rawItem = itemMatches[i];
    let title = decodeHtmlEntities(readXmlTag(rawItem, "title"));
    const link = decodeHtmlEntities(readXmlTag(rawItem, "link"));
    const pubDateStr = decodeHtmlEntities(readXmlTag(rawItem, "pubDate"));
    const rawDescTag = readXmlTag(rawItem, "description");
    const rawSource = decodeHtmlEntities(readXmlTag(rawItem, "source"));

    if (!title || !link || !isSafeHttpUrl(link)) continue;

    // Google News sering menyisipkan " - Nama Media" di akhir judul
    let publisher = rawSource || defaultPublisher;
    if (defaultPublisher === "Google News IDX" && title.includes(" - ")) {
      const lastDash = title.lastIndexOf(" - ");
      const tail = title.slice(lastDash + 3).trim();
      if (tail.length > 0 && tail.length <= 45) {
        publisher = tail;
        title = title.slice(0, lastDash).trim();
      }
    }

    const parsedDate = pubDateStr ? new Date(pubDateStr) : new Date();
    const validDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const summary = cleanRssSummary(rawDescTag, title, publisher);
    const analysisText = summary ? `${title} ${summary}` : title;
    const tickers = extractIdxTickersFromText(analysisText);
    const category = categorizeNewsItem(title, summary);
    const sentiment = analyzeNewsSentiment(title, summary);
    const imageUrl = extractImageUrlFromRssItem(rawItem, rawDescTag);
    const sourceDomain = extractSourceDomain(rawItem, link);

    const linkHash = createHash("sha256").update(link).digest("base64url").slice(0, 16);

    items.push({
      id: `rss-${linkHash}`,
      title,
      link,
      publisher,
      sourceDomain,
      imageUrl,
      publishedAt: validDate.toISOString(),
      publishedWib: formatWibDateTime(validDate),
      summary,
      category,
      sentiment,
      tickers,
    });
  }

  return items;
}

function filterTickerRelevantServer(items: LiveMarketNewsItem[], ticker: string): LiveMarketNewsItem[] {
  const baseMatched = new Set(filterNewsByTicker(items, ticker).map((i) => i.id));
  const matchingCompanyPatterns = COMPANY_NAME_TICKERS.filter(([, code]) => code === ticker).map(
    ([pattern]) => pattern
  );

  return items.filter((item) => {
    if (baseMatched.has(item.id)) return true;
    const text = `${item.title} ${item.summary}`;
    return matchingCompanyPatterns.some((pattern) => pattern.test(text));
  });
}

function normalizeTitleDedupeKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 42);
}

/**
 * Mengurutkan berita terbaru dan menggabungkan duplikat judul sambil menyatukan daftar ticker-nya.
 */
function dedupeAndSortNews(items: LiveMarketNewsItem[], maxItems?: number): LiveMarketNewsItem[] {
  const sorted = [...items].sort((a, b) => (a.publishedAt > b.publishedAt ? -1 : 1));
  const deduped: LiveMarketNewsItem[] = [];
  const byKey = new Map<string, number>();

  for (const item of sorted) {
    const key = normalizeTitleDedupeKey(item.title);
    if (!key) continue;

    const existingIdx = byKey.get(key);
    if (existingIdx !== undefined) {
      const existing = deduped[existingIdx];
      const mergedTickers = Array.from(new Set([...existing.tickers, ...item.tickers])).slice(0, 6);
      deduped[existingIdx] = {
        ...existing,
        imageUrl: existing.imageUrl || item.imageUrl,
        summary: existing.summary || item.summary,
        tickers: mergedTickers,
      };
      continue;
    }

    if (maxItems !== undefined && deduped.length >= maxItems) continue;
    byKey.set(key, deduped.length);
    deduped.push(item);
  }

  return deduped;
}

/**
 * Mengambil berita Google News RSS khusus untuk satu kode emiten IDX tanpa memicu ulang feed utama.
 */
async function fetchSingleTickerFeedServer(
  ticker: string,
  maxItems: number = 5,
  windowDays: "3d" | "30d" = "30d",
  nowMs: number = Date.now()
): Promise<LiveMarketNewsItem[]> {
  const tickerFeedUrl = `https://news.google.com/rss/search?q=saham+${encodeURIComponent(
    ticker
  )}+BEI+when:${windowDays}&hl=id&gl=ID&ceid=ID:id`;

  const xml = await fetchRssTextCached(tickerFeedUrl);
  const parsed = filterTickerRelevantServer(parseRssItems(xml, "Google News IDX"), ticker);
  const ageFiltered =
    windowDays === "3d"
      ? parsed.filter((item) => isWithinMaxNewsAge(item.publishedAt, nowMs))
      : parsed;
  return dedupeAndSortNews(ageFiltered, maxItems).map((item) =>
    item.tickers.includes(ticker)
      ? item
      : { ...item, tickers: [ticker, ...item.tickers].slice(0, 6) }
  );
}

/**
 * Mengambil dan menggabungkan berita pasar modal Indonesia terkini (maksimal 3 hari) dari RSS publik terpercaya.
 */
export async function getLiveMarketNewsServer(
  nowMs: number = Date.now()
): Promise<LiveMarketNewsItem[]> {
  const results = await Promise.allSettled(
    RSS_FEEDS.map(async (feed) => {
      const xml = await fetchRssTextCached(feed.url);
      const parsed = parseRssItems(xml, feed.defaultPublisher);
      const filtered = parsed.filter((item) => {
        if (!isWithinMaxNewsAge(item.publishedAt, nowMs)) return false;
        if (feed.requireMarketRelevance && !isMarketOrMacroRelevant(item)) return false;
        if (
          feed.requireTrustedPublisher &&
          !isTrustedNewsPublisher(item.publisher, item.sourceDomain)
        ) {
          return false;
        }
        return true;
      });
      return dedupeAndSortNews(filtered, feed.maxPerFeed);
    })
  );

  const combined: LiveMarketNewsItem[] = [];
  for (const r of results) {
    if (r.status === "fulfilled") {
      combined.push(...r.value);
    }
  }

  if (combined.length === 0) {
    return [];
  }

  return dedupeAndSortNews(combined, MAIN_MARKET_NEWS_LIMIT);
}

/**
 * Menggabungkan berita pasar utama (maks 3 hari) dengan berita spesifik emiten watchlist (maks 5 ticker, maks 3 hari)
 * sehingga berita watchlist selalu kaya tanpa menghilangkan berita pasar di luar watchlist.
 */
export async function getLiveMarketNewsWithWatchlistServer(
  rawWatchlistTickers: string[] = [],
  nowMs: number = Date.now()
): Promise<LiveMarketNewsItem[]> {
  const watchlist = sanitizeWatchlistTickers(rawWatchlistTickers, MAX_NEWS_WATCHLIST_ENRICHMENT);
  if (watchlist.length === 0) {
    return getLiveMarketNewsServer(nowMs);
  }

  const [mainRes, ...tickerResults] = await Promise.allSettled([
    getLiveMarketNewsServer(nowMs),
    ...watchlist.map((t) => fetchSingleTickerFeedServer(t, 4, "3d", nowMs)),
  ]);

  const generalItems = mainRes.status === "fulfilled" ? mainRes.value : [];
  const generalKeys = new Set(generalItems.map((item) => normalizeTitleDedupeKey(item.title)));

  const extraWatchlistItems: LiveMarketNewsItem[] = [];
  for (const res of tickerResults) {
    if (res.status === "fulfilled") {
      extraWatchlistItems.push(...res.value);
    }
  }

  // Merge ticker tags onto general items if they overlap, and cap purely-extra items so general news stays intact
  const extraOnly = dedupeAndSortNews(
    extraWatchlistItems.filter((item) => !generalKeys.has(normalizeTitleDedupeKey(item.title))),
    16
  );

  return dedupeAndSortNews([
    ...generalItems,
    ...extraWatchlistItems.filter((item) => generalKeys.has(normalizeTitleDedupeKey(item.title))),
    ...extraOnly,
  ]);
}

/**
 * Mengambil berita pasar modal spesifik untuk satu emiten IDX (menggabungkan feed utama & query Google News emiten).
 */
export async function getTickerNewsServer(rawTicker: string): Promise<LiveMarketNewsItem[]> {
  const ticker = rawTicker.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(ticker)) return [];

  const [mainRes, tickerRes] = await Promise.allSettled([
    getLiveMarketNewsServer(),
    fetchSingleTickerFeedServer(ticker, 10, "30d"),
  ]);

  const fromMain =
    mainRes.status === "fulfilled" ? filterTickerRelevantServer(mainRes.value, ticker) : [];
  const fromQuery = tickerRes.status === "fulfilled" ? tickerRes.value : [];

  return dedupeAndSortNews([...fromMain, ...fromQuery], 10).map((item) =>
    item.tickers.includes(ticker) ? item : { ...item, tickers: [ticker, ...item.tickers].slice(0, 6) }
  );
}
