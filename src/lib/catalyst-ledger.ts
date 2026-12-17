/**
 * IDX Corporate Action, Dividend, RUPS & Earnings Catalyst Ledger.
 * Menggabungkan jadwal kalender Yahoo Finance (terverifikasi), ekstraksi aksi korporasi
 * dari RSS berita pasar modal, dan fixture acuan mode ilustrasi dengan kontrak EpistemicMeta.
 */

import { IDX_UNIVERSE_BY_TICKER } from "@/lib/idx-universe";
import { getJakartaDateKey } from "@/lib/format";
import type { EpistemicMeta, EvidenceTier } from "@/lib/epistemic";
import type { LiveMarketNewsItem } from "@/types/market";

export type { EpistemicMeta, EvidenceTier };

export type IdxCatalystKind =
  | "DIVIDEND"
  | "EARNINGS"
  | "RUPS"
  | "RIGHT_ISSUE"
  | "CORPORATE_ACTION";

export interface IdxCalendarInput {
  nextEarningsDate?: string;
  exDividendDate?: string;
  dividendDate?: string;
}

export interface IdxCatalystEvent {
  id: string;
  ticker: string;
  companyName: string;
  kind: IdxCatalystKind;
  title: string;
  dateIso: string;
  dateLabel: string;
  summary: string;
  sourceUrl?: string;
  epistemic: EpistemicMeta;
}

export interface CatalystKindMeta {
  label: string;
  shortLabel: string;
  tone: "emerald" | "teal" | "amber" | "crimson";
}

const KIND_META_MAP: Record<IdxCatalystKind, CatalystKindMeta> = {
  DIVIDEND: { label: "Dividen Tunai", shortLabel: "Dividen", tone: "emerald" },
  EARNINGS: { label: "Rilis Laba", shortLabel: "Laba", tone: "teal" },
  RUPS: { label: "Agenda RUPS", shortLabel: "RUPS", tone: "amber" },
  RIGHT_ISSUE: { label: "Right Issue / HMETD", shortLabel: "HMETD", tone: "crimson" },
  CORPORATE_ACTION: { label: "Aksi Korporasi", shortLabel: "Korporasi", tone: "teal" },
};

const TIER_PRIORITY: Record<EvidenceTier, number> = {
  verified_live: 5,
  open_feed_event: 4,
  scheduled_catalyst: 3,
  media_claim: 2,
  model_estimate: 1,
  not_observable: 0,
};

const ID_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

/**
 * Hanya mengizinkan URL http/https agar tautan eksternal aman dari XSS (`javascript:`, `data:`).
 */
export function sanitizeHttpUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function getCatalystKindMeta(kind: IdxCatalystKind): CatalystKindMeta {
  return KIND_META_MAP[kind];
}

export type CatalystRecency = "upcoming" | "today" | "past";

export function isValidIsoDateOnly(dateStr: string | undefined): dateStr is string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dateStr;
}

/**
 * Mengklasifikasikan apakah tanggal katalis sudah berlalu, jatuh hari ini, atau masih mendatang (WIB).
 */
export function classifyCatalystRecency(
  dateIso: string,
  todayWibKey?: string
): CatalystRecency {
  if (!isValidIsoDateOnly(dateIso)) return "upcoming";
  const effectiveToday = isValidIsoDateOnly(todayWibKey)
    ? todayWibKey
    : getJakartaDateKey(new Date());
  if (!isValidIsoDateOnly(effectiveToday)) return "upcoming";
  if (dateIso < effectiveToday) return "past";
  if (dateIso === effectiveToday) return "today";
  return "upcoming";
}

export function formatCatalystDateId(isoDate: string): string {
  if (!isValidIsoDateOnly(isoDate)) return isoDate || "Jadwal menyusul";
  const [y, m, d] = isoDate.split("-").map((v) => Number(v));
  const monthLabel = ID_MONTHS_SHORT[m - 1] ?? String(m);
  return `${d} ${monthLabel} ${y}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const safeBase = isValidIsoDateOnly(baseIso) ? baseIso : "2026-12-11";
  const dt = new Date(`${safeBase}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Mengubah calendarEvents dari Yahoo Finance menjadi daftar katalis terverifikasi.
 */
export function buildYahooCalendarCatalysts(
  rawTicker: string,
  companyName: string,
  calendar: IdxCalendarInput | undefined,
  asOfIso: string
): IdxCatalystEvent[] {
  if (!calendar) return [];
  const ticker = rawTicker.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(ticker)) return [];
  const safeName = companyName.trim() || IDX_UNIVERSE_BY_TICKER.get(ticker)?.name || ticker;
  const events: IdxCatalystEvent[] = [];

  if (isValidIsoDateOnly(calendar.exDividendDate)) {
    events.push({
      id: `yf-exdiv-${ticker}-${calendar.exDividendDate}`,
      ticker,
      companyName: safeName,
      kind: "DIVIDEND",
      title: `Ex-Date Dividen ${ticker}`,
      dateIso: calendar.exDividendDate,
      dateLabel: formatCatalystDateId(calendar.exDividendDate),
      summary: `Tanggal ex-dividen tercatat pada feed pasar untuk ${safeName}.`,
      epistemic: {
        tier: "verified_live",
        asOf: asOfIso,
        sourceLabel: "Yahoo Finance Calendar",
      },
    });
  }

  if (isValidIsoDateOnly(calendar.dividendDate) && calendar.dividendDate !== calendar.exDividendDate) {
    events.push({
      id: `yf-paydiv-${ticker}-${calendar.dividendDate}`,
      ticker,
      companyName: safeName,
      kind: "DIVIDEND",
      title: `Pembayaran Dividen ${ticker}`,
      dateIso: calendar.dividendDate,
      dateLabel: formatCatalystDateId(calendar.dividendDate),
      summary: `Estimasi tanggal distribusi dividen tunai ke rekening pemegang saham.`,
      epistemic: {
        tier: "verified_live",
        asOf: asOfIso,
        sourceLabel: "Yahoo Finance Calendar",
      },
    });
  }

  if (isValidIsoDateOnly(calendar.nextEarningsDate)) {
    events.push({
      id: `yf-earn-${ticker}-${calendar.nextEarningsDate}`,
      ticker,
      companyName: safeName,
      kind: "EARNINGS",
      title: `Estimasi Rilis Laba ${ticker}`,
      dateIso: calendar.nextEarningsDate,
      dateLabel: formatCatalystDateId(calendar.nextEarningsDate),
      summary: `Jendela estimasi publikasi laporan keuangan kuartalan berikutnya.`,
      epistemic: {
        tier: "scheduled_catalyst",
        asOf: asOfIso,
        sourceLabel: "Yahoo Finance Calendar",
        methodNote: "Estimasi tanggal kalender rilis laporan keuangan dari Yahoo Finance.",
      },
    });
  }

  return events;
}

const CATALYST_PATTERNS: readonly {
  kind: IdxCatalystKind;
  pattern: RegExp;
  labelPrefix: string;
}[] = [
  {
    kind: "DIVIDEND",
    pattern: /\b(dividen|cum[\s-]?date|ex[\s-]?date|payout)\b/i,
    labelPrefix: "Sinyal Dividen",
  },
  {
    kind: "RUPS",
    pattern: /\b(rups|rupst|rupslb|rapat umum pemegang saham)\b/i,
    labelPrefix: "Agenda RUPS",
  },
  {
    kind: "RIGHT_ISSUE",
    pattern: /\b(right issue|rights issue|hmetd|private placement|pmthmetd)\b/i,
    labelPrefix: "Aksi Modal / HMETD",
  },
  {
    kind: "EARNINGS",
    pattern: /\b(laporan keuangan|laba bersih|kuartal|pendapatan naik|kinerja q[1-4]|pendapatan q[1-4])\b/i,
    labelPrefix: "Rilis Kinerja",
  },
  {
    kind: "CORPORATE_ACTION",
    pattern: /\b(stock split|buyback|akuisisi|merger|ekspansi capex|capex)\b/i,
    labelPrefix: "Aksi Korporasi",
  },
];

/**
 * Mengekstrak indikasi aksi korporasi dan agenda emiten secara deterministik dari feed berita RSS.
 * Seluruh hasil ekstraksi berita ditandai `media_claim` sesuai kontrak epistemik.
 */
export function extractCatalystsFromNews(
  items: readonly LiveMarketNewsItem[],
  fallbackAsOfIso?: string
): IdxCatalystEvent[] {
  const results: IdxCatalystEvent[] = [];
  const defaultAsOf = fallbackAsOfIso || new Date().toISOString();

  for (const item of items) {
    if (!item.tickers || item.tickers.length === 0) continue;
    const corpus = `${item.title} ${item.summary}`;

    const matchedRule = CATALYST_PATTERNS.find((rule) => rule.pattern.test(corpus));
    if (!matchedRule) continue;

    const parsedDate = item.publishedAt ? new Date(item.publishedAt) : null;
    const validParsed = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;
    const dateIso = validParsed ? getJakartaDateKey(validParsed) : defaultAsOf.slice(0, 10);
    const asOfIso = validParsed ? validParsed.toISOString() : defaultAsOf;
    const safeUrl = sanitizeHttpUrl(item.link);

    for (const rawTicker of item.tickers.slice(0, 3)) {
      const ticker = rawTicker.trim().toUpperCase();
      if (!/^[A-Z]{4}$/.test(ticker)) continue;
      const companyName = IDX_UNIVERSE_BY_TICKER.get(ticker)?.name || ticker;
      const snippet = item.title.length > 92 ? `${item.title.slice(0, 89)}...` : item.title;

      results.push({
        id: `rss-${matchedRule.kind.toLowerCase()}-${ticker}-${item.id}`,
        ticker,
        companyName,
        kind: matchedRule.kind,
        title: `${matchedRule.labelPrefix} · ${snippet}`,
        dateIso,
        dateLabel: formatCatalystDateId(dateIso),
        summary: item.summary || item.title,
        ...(safeUrl ? { sourceUrl: safeUrl } : {}),
        epistemic: {
          tier: "media_claim",
          asOf: asOfIso,
          sourceLabel: item.publisher || "Berita Pasar Modal",
          methodNote: "Diekstrak otomatis dari headline/ringkasan berita; verifikasi ulang di Keterbukaan BEI.",
        },
      });
    }
  }

  return results;
}

/**
 * Fixture acuan mode ilustrasi agar kalender katalis tetap informatif saat penyedia live offline.
 * Ditandai eksplisit sebagai `model_estimate` (acuan ilustrasi).
 */
export function getIllustrativeCatalystFixtures(referenceDateIso?: string): IdxCatalystEvent[] {
  const baseDate =
    referenceDateIso && isValidIsoDateOnly(referenceDateIso.slice(0, 10))
      ? referenceDateIso.slice(0, 10)
      : getJakartaDateKey(new Date()) || "2026-12-11";
  const asOfIso = `${baseDate}T02:00:00.000Z`;

  const specs: Array<{
    ticker: string;
    kind: IdxCatalystKind;
    offsetDays: number;
    title: string;
    summary: string;
  }> = [
    {
      ticker: "BBCA",
      kind: "DIVIDEND",
      offsetDays: 4,
      title: "Cum-Date Dividen Interim Tunai BBCA",
      summary: "Jadwal acuan ilustrasi pencatatan hak dividen interim perbankan big-cap.",
    },
    {
      ticker: "BBRI",
      kind: "EARNINGS",
      offsetDays: 7,
      title: "Prakiraan Paparan Kinerja Kuartalan BBRI",
      summary: "Agenda acuan ilustrasi rilis kinerja kredit mikro & kualitas aset kuartalan.",
    },
    {
      ticker: "ADRO",
      kind: "RUPS",
      offsetDays: 10,
      title: "Agenda RUPSLB & Rencana Dividen ADRO",
      summary: "Simulasi jadwal rapat pemegang saham terkait penggunaan kas & transisi energi.",
    },
    {
      ticker: "TLKM",
      kind: "CORPORATE_ACTION",
      offsetDays: 13,
      title: "Update Ekspansi Infrastruktur Data Centre TLKM",
      summary: "Acuan katalis serapan belanja modal segmen konektivitas dan pusat data.",
    },
    {
      ticker: "BMRI",
      kind: "DIVIDEND",
      offsetDays: 16,
      title: "Proyeksi Rasio Payout Dividen Tahunan BMRI",
      summary: "Agenda acuan ilustrasi evaluasi pembagian dividen tahun buku berjalan.",
    },
    {
      ticker: "ASII",
      kind: "EARNINGS",
      offsetDays: 19,
      title: "Publikasi Penjualan Ritel & Kinerja Konsolidasi ASII",
      summary: "Rilis berkala kontribusi segmen otomotif, alat berat, dan jasa keuangan.",
    },
    {
      ticker: "BRIS",
      kind: "RIGHT_ISSUE",
      offsetDays: 24,
      title: "Kajian Penguatan Permodalan & Ekspansi Pembiayaan BRIS",
      summary: "Pemantauan rencana aksi permodalan dan pertumbuhan pembiayaan syariah.",
    },
  ];

  return specs.map((item) => {
    const dateIso = addDaysIso(baseDate, item.offsetDays);
    const companyName = IDX_UNIVERSE_BY_TICKER.get(item.ticker)?.name || item.ticker;
    return {
      id: `illus-${item.kind.toLowerCase()}-${item.ticker}-${dateIso}`,
      ticker: item.ticker,
      companyName,
      kind: item.kind,
      title: item.title,
      dateIso,
      dateLabel: formatCatalystDateId(dateIso),
      summary: item.summary,
      epistemic: {
        tier: "model_estimate",
        asOf: asOfIso,
        sourceLabel: "Kalender Acuan Ilustrasi",
        methodNote: "Jadwal ilustratif untuk mode offline; aktifkan Yahoo Live untuk kalender nyata.",
      },
    };
  });
}

/**
 * Menggabungkan beberapa sumber katalis, melakukan deduplikasi dengan prioritas bukti tertinggi,
 * lalu mengurutkan berdasarkan tanggal terdekat.
 */
export function mergeAndSortCatalysts(
  sources: readonly (readonly IdxCatalystEvent[])[],
  options?: {
    tickersFilter?: readonly string[];
    kindFilter?: IdxCatalystKind | "ALL";
    limit?: number;
  }
): IdxCatalystEvent[] {
  const tickerSet =
    options?.tickersFilter && options.tickersFilter.length > 0
      ? new Set(options.tickersFilter.map((t) => t.trim().toUpperCase()).filter(Boolean))
      : null;
  const kindFilter = options?.kindFilter ?? "ALL";

  const deduped = new Map<string, IdxCatalystEvent>();

  for (const list of sources) {
    for (const ev of list) {
      if (tickerSet && !tickerSet.has(ev.ticker)) continue;
      if (kindFilter !== "ALL" && ev.kind !== kindFilter) continue;

      const dedupeKey =
        ev.epistemic.tier === "media_claim"
          ? `${ev.ticker}:${ev.kind}:${ev.id}`
          : `${ev.ticker}:${ev.kind}:${ev.dateIso}`;

      const existing = deduped.get(dedupeKey);
      if (
        !existing ||
        TIER_PRIORITY[ev.epistemic.tier] > TIER_PRIORITY[existing.epistemic.tier]
      ) {
        deduped.set(dedupeKey, ev);
      }
    }
  }

  const sorted = Array.from(deduped.values()).sort((a, b) => {
    if (a.dateIso !== b.dateIso) {
      return a.dateIso < b.dateIso ? -1 : 1;
    }
    const prioDiff = TIER_PRIORITY[b.epistemic.tier] - TIER_PRIORITY[a.epistemic.tier];
    if (prioDiff !== 0) return prioDiff;
    return a.ticker.localeCompare(b.ticker);
  });

  if (options?.limit && options.limit > 0) {
    return sorted.slice(0, options.limit);
  }
  return sorted;
}
