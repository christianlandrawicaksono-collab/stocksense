import { createEpistemicMeta, type EpistemicMeta } from "@/lib/epistemic";
import type { IdxBoardRegime } from "@/lib/trading-tools";
import type { LiveMarketNewsItem } from "@/types/market";

export type IdxSpecialNotationCode = "X" | "B" | "M" | "E" | "L" | "Y" | "S" | "D" | "A";

export interface IdxSpecialNotationDef {
  code: IdxSpecialNotationCode;
  title: string;
  description: string;
  severity: "high" | "warning";
}

export const IDX_SPECIAL_NOTATIONS: Readonly<Record<IdxSpecialNotationCode, IdxSpecialNotationDef>> = {
  X: {
    code: "X",
    title: "Papan Pemantauan Khusus (FCA)",
    description:
      "Efek memenuhi kriteria Pemantauan Khusus BEI; mekanisme perdagangan dapat masuk skema Full Call Auction (batas auto rejection 10%).",
    severity: "high",
  },
  B: {
    code: "B",
    title: "Permohonan Pernyataan Pailit",
    description: "Terdapat permohonan pernyataan pailit yang diajukan terhadap emiten.",
    severity: "high",
  },
  M: {
    code: "M",
    title: "Permohonan PKPU",
    description: "Terdapat permohonan Penundaan Kewajiban Pembayaran Utang (PKPU).",
    severity: "high",
  },
  E: {
    code: "E",
    title: "Ekuitas Negatif",
    description: "Laporan keuangan terakhir emiten membukukan ekuitas negatif.",
    severity: "warning",
  },
  L: {
    code: "L",
    title: "Terlambat Laporan Keuangan",
    description: "Perusahaan tercatat belum menyampaikan laporan keuangan tepat waktu.",
    severity: "warning",
  },
  Y: {
    code: "Y",
    title: "Belum RUPS Tahunan",
    description: "Perusahaan tercatat belum menyelenggarakan RUPS Tahunan sesuai tenggat waktu.",
    severity: "warning",
  },
  S: {
    code: "S",
    title: "Tanpa Pendapatan Usaha",
    description: "Laporan keuangan terakhir menunjukkan tidak ada pendapatan usaha.",
    severity: "warning",
  },
  D: {
    code: "D",
    title: "Opini Disclaimer",
    description: "Laporan keuangan diaudit mendapat opini Tidak Menyatakan Pendapat.",
    severity: "high",
  },
  A: {
    code: "A",
    title: "Opini Tidak Wajar (Adverse)",
    description: "Laporan keuangan diaudit mendapat opini Tidak Wajar dari akuntan publik.",
    severity: "high",
  },
};

export type IdxNotationSignalKind =
  | "FCA"
  | "UMA"
  | "SUSPENSI"
  | "NOTATION"
  | "FCA_PRICE_WATCH";

export interface IdxNotationSignal {
  id: string;
  ticker: string;
  kind: IdxNotationSignalKind;
  notationCode?: IdxSpecialNotationCode;
  severity: "high" | "warning";
  badgeLabel: string;
  summary: string;
  sourceTitle?: string;
  publishedWib?: string;
  sourceUrl?: string;
  epistemic: EpistemicMeta;
}

export interface IdxNotationDetectionResult {
  ticker: string;
  hasWarning: boolean;
  isLikelyFca: boolean;
  suggestedRegime: IdxBoardRegime;
  signals: IdxNotationSignal[];
  primaryLabel: string | null;
}

function safeExternalUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

interface NewsNotationRule {
  kind: IdxNotationSignalKind;
  notationCode?: IdxSpecialNotationCode;
  severity: "high" | "warning";
  badgeLabel: string;
  pattern: RegExp;
  summary: string;
}

const NEWS_NOTATION_RULES: readonly NewsNotationRule[] = [
  {
    kind: "FCA",
    notationCode: "X",
    severity: "high",
    badgeLabel: "Sinyal Berita FCA / Notasi X",
    pattern: /\b(pemantauan\s+khusus|full\s+call\s+auction|fca|notasi\s+(khusus\s+)?x)\b/i,
    summary: "Pemberitaan menyebut status Papan Pemantauan Khusus / Full Call Auction (Notasi X).",
  },
  {
    kind: "SUSPENSI",
    severity: "high",
    badgeLabel: "Sinyal Berita Suspensi",
    pattern: /\b(suspensi|penghentian\s+sementara\s+perdagangan|disuspensi)\b/i,
    summary: "Pemberitaan menyebut penghentian sementara perdagangan (suspensi) oleh bursa.",
  },
  {
    kind: "UMA",
    severity: "warning",
    badgeLabel: "Sinyal Berita UMA",
    pattern: /\b(unusual\s+market\s+activity|uma)\b/i,
    summary: "Pemberitaan menyebut pengawasan Unusual Market Activity (UMA) oleh BEI.",
  },
  {
    kind: "NOTATION",
    notationCode: "M",
    severity: "high",
    badgeLabel: "Sinyal Berita Notasi M (PKPU)",
    pattern: /\b(pkpu|penundaan\s+kewajiban\s+pembayaran\s+utang)\b/i,
    summary: "Pemberitaan menyebut permohonan PKPU terhadap emiten (terkait Notasi M).",
  },
  {
    kind: "NOTATION",
    notationCode: "B",
    severity: "high",
    badgeLabel: "Sinyal Berita Notasi B (Pailit)",
    pattern: /\b(permohonan\s+pailit|dinyatakan\s+pailit|pailit)\b/i,
    summary: "Pemberitaan menyebut perkara permohonan pailit (terkait Notasi B).",
  },
  {
    kind: "NOTATION",
    notationCode: "E",
    severity: "warning",
    badgeLabel: "Sinyal Berita Notasi E",
    pattern: /\bekuitas\s+negatif\b/i,
    summary: "Pemberitaan menyebut ekuitas negatif (terkait Notasi E).",
  },
  {
    kind: "NOTATION",
    notationCode: "L",
    severity: "warning",
    badgeLabel: "Sinyal Berita Notasi L",
    pattern: /\b(belum\s+menyampaikan\s+laporan\s+keuangan|terlambat\s+laporan\s+keuangan)\b/i,
    summary: "Pemberitaan menyebut keterlambatan penyampaian laporan keuangan (terkait Notasi L).",
  },
];

/**
 * Mendeteksi potensi Notasi Khusus BEI, FCA (10%), Suspensi, atau UMA secara deterministik
 * dari feed berita RSS (media_claim) serta observasi harga pemantauan <= Rp50 (model_estimate).
 * Tidak menyamarkan sinyal berita/kuotasi lokal sebagai rilis XML resmi KSEI/BEI.
 */
export function detectIdxNotationAndFca(params: {
  ticker: string;
  price?: number;
  liveNews?: readonly LiveMarketNewsItem[];
  sector?: string;
}): IdxNotationDetectionResult {
  const ticker = params.ticker.trim().toUpperCase();
  const signals: IdxNotationSignal[] = [];
  const seenKeys = new Set<string>();
  const nowIso = new Date().toISOString();

  // 1. Sinyal heuristik harga <= Rp50 (ambang pemantauan harga rendah / FCA BEI)
  if (typeof params.price === "number" && Number.isFinite(params.price) && params.price > 0 && params.price <= 50) {
    signals.push({
      id: `${ticker}-price-watch-sub50`,
      ticker,
      kind: "FCA_PRICE_WATCH",
      notationCode: "X",
      severity: "warning",
      badgeLabel: "Indikasi Harga ≤Rp50 (Potensi FCA 10%)",
      summary:
        "Harga berada di area ≤ Rp50 yang secara historis rentan kriteria Pemantauan Khusus (FCA 10%). Verifikasi status papan resmi melalui pengumuman BEI.",
      epistemic: createEpistemicMeta({
        tier: "model_estimate",
        asOf: nowIso,
        sourceLabel: "Observasi Kuotasi Harga StocksSense",
        methodNote:
          "Heuristik level harga ≤ Rp50 (bukan feed XML Notasi Khusus resmi BEI/KSEI).",
      }),
    });
    seenKeys.add("FCA_PRICE_WATCH");
  }

  // 2. Ekstraksi sinyal berita RSS spesifik emiten (cegah false-positive roundup IHSG multi-saham)
  const tickerRegex = new RegExp(`\\b${ticker}\\b`, "i");
  for (const item of params.liveNews ?? []) {
    const inTitle = tickerRegex.test(item.title || "");
    const narrowTickers =
      Array.isArray(item.tickers) && item.tickers.length <= 2 && item.tickers.includes(ticker);
    if (!inTitle && !narrowTickers) continue;

    const corpus = `${item.title || ""} ${item.summary || ""}`;
    for (const rule of NEWS_NOTATION_RULES) {
      const dedupeKey = `${rule.kind}:${rule.notationCode ?? ""}`;
      if (seenKeys.has(dedupeKey)) continue;
      if (!rule.pattern.test(corpus)) continue;

      seenKeys.add(dedupeKey);
      signals.push({
        id: `${ticker}-${rule.kind.toLowerCase()}-${item.id}`,
        ticker,
        kind: rule.kind,
        notationCode: rule.notationCode,
        severity: rule.severity,
        badgeLabel: rule.badgeLabel,
        summary: rule.summary,
        sourceTitle: item.title,
        publishedWib: item.publishedWib,
        sourceUrl: safeExternalUrl(item.link),
        epistemic: createEpistemicMeta({
          tier: "media_claim",
          asOf: item.publishedAt || nowIso,
          sourceLabel: `RSS ${item.publisher || "Berita Pasar"}`,
          methodNote:
            "Terdeteksi dari kata kunci berita RSS terkait emiten ini (bukan feed notasi XML langsung BEI).",
        }),
      });
    }
  }

  const isLikelyFca = signals.some(
    (s) => s.kind === "FCA" || s.kind === "FCA_PRICE_WATCH" || s.notationCode === "X"
  );
  const hasWarning = signals.length > 0;
  const highPriority =
    signals.find((s) => s.severity === "high") ?? signals[0] ?? null;

  return {
    ticker,
    hasWarning,
    isLikelyFca,
    suggestedRegime: isLikelyFca ? "fca_10" : "regular_asymmetric_7",
    signals,
    primaryLabel: highPriority ? highPriority.badgeLabel : null,
  };
}
