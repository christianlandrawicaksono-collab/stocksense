/**
 * Custom Price & Volume Alert Rules Engine (Guest localStorage + Cloud Sync ready).
 * Mendukung aturan harga (snap fraksi BEI), perubahan harian (%), dan lonjakan volume (N× rata-rata 3B).
 */

import { STOCKS_DATA } from "@/data/stocksData";
import { formatCompactVolume, formatDesimal, formatPersen, formatRupiah } from "@/lib/format";
import { buildIllustrativeVolumeSnapshot, type MarketProvider, type MarketQuote } from "@/lib/market-data";
import { IDX_REGULAR_MIN_PRICE, snapToIdxTick } from "@/lib/trading-tools";
import { normalizeIdxTicker } from "@/lib/watchlist";

export const PRICE_ALERTS_STORAGE_KEY = "stocksense:price-alerts:v1";
export const MAX_PRICE_ALERTS = 30;
export const MAX_ALERT_NOTE_LENGTH = 80;
const PRICE_ALERTS_EVENT = "stocksense:price-alerts-updated";

export type AlertRuleCondition =
  | "PRICE_ABOVE"
  | "PRICE_BELOW"
  | "CHANGE_PCT_UP"
  | "CHANGE_PCT_DOWN"
  | "VOLUME_SPIKE";

export interface PriceAlertRule {
  id: string;
  ticker: string;
  condition: AlertRuleCondition;
  threshold: number;
  note?: string;
  enabled: boolean;
  createdAt: string;
}

export interface TriggeredPriceAlert {
  rule: PriceAlertRule;
  currentPrice: number;
  changePercent: number;
  volume?: number;
  avgVolume3M?: number;
  volumeRatio?: number;
  metricSummary: string;
  thresholdSummary: string;
}

export interface EvaluatedPriceAlertsResult {
  triggered: TriggeredPriceAlert[];
  armed: PriceAlertRule[];
  paused: PriceAlertRule[];
  triggeredIds: ReadonlySet<string>;
}

export interface AlertConditionMeta {
  id: AlertRuleCondition;
  label: string;
  shortLabel: string;
  unitLabel: string;
  placeholder: string;
}

export const ALERT_CONDITION_OPTIONS: readonly AlertConditionMeta[] = [
  {
    id: "PRICE_ABOVE",
    label: "Harga ≥ Target (Breakout)",
    shortLabel: "Harga ≥",
    unitLabel: "Rp",
    placeholder: "mis. 10.500",
  },
  {
    id: "PRICE_BELOW",
    label: "Harga ≤ Target (Support)",
    shortLabel: "Harga ≤",
    unitLabel: "Rp",
    placeholder: "mis. 9.800",
  },
  {
    id: "CHANGE_PCT_UP",
    label: "Naik Harian ≥ +%",
    shortLabel: "Naik ≥",
    unitLabel: "%",
    placeholder: "mis. 3",
  },
  {
    id: "CHANGE_PCT_DOWN",
    label: "Turun Harian ≤ -%",
    shortLabel: "Turun ≥",
    unitLabel: "%",
    placeholder: "mis. 3",
  },
  {
    id: "VOLUME_SPIKE",
    label: "Lonjakan Volume ≥ × Rata-rata 3B",
    shortLabel: "Vol ≥",
    unitLabel: "×",
    placeholder: "mis. 2",
  },
] as const;

const CONDITION_META_MAP = new Map(ALERT_CONDITION_OPTIONS.map((c) => [c.id, c]));
const CURATED_BY_TICKER = new Map(STOCKS_DATA.map((s) => [s.ticker, s]));

export function isAlertCondition(raw: unknown): raw is AlertRuleCondition {
  return (
    raw === "PRICE_ABOVE" ||
    raw === "PRICE_BELOW" ||
    raw === "CHANGE_PCT_UP" ||
    raw === "CHANGE_PCT_DOWN" ||
    raw === "VOLUME_SPIKE"
  );
}

export function getAlertConditionMeta(condition: AlertRuleCondition): AlertConditionMeta {
  return CONDITION_META_MAP.get(condition) ?? ALERT_CONDITION_OPTIONS[0];
}

export function normalizeAlertThreshold(
  condition: AlertRuleCondition,
  rawThreshold: number
): number | null {
  if (!Number.isFinite(rawThreshold) || rawThreshold <= 0) return null;

  if (condition === "PRICE_ABOVE" || condition === "PRICE_BELOW") {
    if (rawThreshold < IDX_REGULAR_MIN_PRICE || rawThreshold > 10_000_000) return null;
    return snapToIdxTick(rawThreshold, "nearest");
  }

  if (condition === "CHANGE_PCT_UP" || condition === "CHANGE_PCT_DOWN") {
    const absVal = Math.abs(rawThreshold);
    if (absVal < 0.1 || absVal > 50) return null;
    return Number(absVal.toFixed(1));
  }

  // VOLUME_SPIKE
  if (rawThreshold < 1.1 || rawThreshold > 50) return null;
  return Number(rawThreshold.toFixed(1));
}

export function formatAlertThresholdLabel(
  condition: AlertRuleCondition,
  threshold: number
): string {
  switch (condition) {
    case "PRICE_ABOVE":
      return `Harga ≥ ${formatRupiah(threshold)}`;
    case "PRICE_BELOW":
      return `Harga ≤ ${formatRupiah(threshold)}`;
    case "CHANGE_PCT_UP":
      return `Naik ≥ +${formatDesimal(threshold, 1)}%`;
    case "CHANGE_PCT_DOWN":
      return `Turun ≤ -${formatDesimal(threshold, 1)}%`;
    case "VOLUME_SPIKE":
      return `Vol ≥ ${formatDesimal(threshold, 1)}× Avg 3B`;
  }
}

export interface BuildPriceAlertOutcome {
  ok: boolean;
  rule?: PriceAlertRule;
  wasTickSnapped?: boolean;
  error?: string;
}

export function validateAndBuildPriceAlert(params: {
  ticker: string;
  condition: AlertRuleCondition;
  rawThreshold: number;
  note?: string;
  existingRules?: readonly PriceAlertRule[];
  nowIso?: string;
}): BuildPriceAlertOutcome {
  const ticker = normalizeIdxTicker(params.ticker);
  if (!ticker) {
    return { ok: false, error: "Kode saham IDX harus 4 huruf kapital (mis. BBCA)." };
  }

  const existing = params.existingRules ?? [];
  if (existing.length >= MAX_PRICE_ALERTS) {
    return {
      ok: false,
      error: `Maksimal ${MAX_PRICE_ALERTS} aturan alert aktif/tersimpan.`,
    };
  }

  const threshold = normalizeAlertThreshold(params.condition, params.rawThreshold);
  if (threshold === null) {
    if (params.condition === "PRICE_ABOVE" || params.condition === "PRICE_BELOW") {
      return { ok: false, error: "Target harga harus antara Rp 50 hingga Rp 10.000.000." };
    }
    if (params.condition === "VOLUME_SPIKE") {
      return { ok: false, error: "Rasio lonjakan volume harus antara 1,1× hingga 50×." };
    }
    return { ok: false, error: "Persentase perubahan harian harus antara 0,1% hingga 50%." };
  }

  const isDuplicate = existing.some(
    (r) =>
      r.ticker === ticker &&
      r.condition === params.condition &&
      r.threshold === threshold
  );
  if (isDuplicate) {
    return { ok: false, error: `Aturan alert serupa untuk ${ticker} sudah ada.` };
  }

  const wasTickSnapped =
    (params.condition === "PRICE_ABOVE" || params.condition === "PRICE_BELOW") &&
    threshold !== Math.round(params.rawThreshold);

  const cleanNote = params.note?.trim().slice(0, MAX_ALERT_NOTE_LENGTH);
  const createdAt = params.nowIso || new Date().toISOString();
  const id = `al-${ticker}-${params.condition.toLowerCase()}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  return {
    ok: true,
    wasTickSnapped,
    rule: {
      id,
      ticker,
      condition: params.condition,
      threshold,
      ...(cleanNote ? { note: cleanNote } : {}),
      enabled: true,
      createdAt,
    },
  };
}

function resolveQuoteForAlert(
  ticker: string,
  quotes: Record<string, MarketQuote>,
  provider: MarketProvider
): {
  price: number;
  changePercent: number;
  volume?: number;
  avgVolume3M?: number;
} | null {
  const q = quotes[ticker];
  if (q && q.price > 0 && (provider === "yahoo" || q.isFallback)) {
    return {
      price: q.price,
      changePercent: q.changePercent,
      volume: q.volume,
      avgVolume3M: q.avgVolume3M,
    };
  }
  if (provider !== "yahoo") {
    const curated = CURATED_BY_TICKER.get(ticker);
    if (curated) {
      const volSnap = buildIllustrativeVolumeSnapshot(curated.marketCapTrillion, curated.change1D);
      return {
        price: curated.currentPrice,
        changePercent: curated.change1D,
        volume: volSnap.volume,
        avgVolume3M: volSnap.avgVolume3M,
      };
    }
  }
  return null;
}

/**
 * Mengevaluasi aturan alert kustom terhadap quote harga/volume terkini secara deterministik.
 */
export function evaluatePriceAlerts(
  rules: readonly PriceAlertRule[],
  quotes: Record<string, MarketQuote>,
  provider: MarketProvider = "yahoo"
): EvaluatedPriceAlertsResult {
  const triggered: TriggeredPriceAlert[] = [];
  const armed: PriceAlertRule[] = [];
  const paused: PriceAlertRule[] = [];
  const triggeredIds = new Set<string>();

  for (const rule of rules) {
    if (!rule.enabled) {
      paused.push(rule);
      continue;
    }

    const q = resolveQuoteForAlert(rule.ticker, quotes, provider);
    if (!q) {
      armed.push(rule);
      continue;
    }

    const volumeRatio =
      q.volume && q.avgVolume3M && q.avgVolume3M > 0 ? q.volume / q.avgVolume3M : undefined;

    let matched = false;
    let metricSummary = "";

    switch (rule.condition) {
      case "PRICE_ABOVE":
        if (q.price >= rule.threshold) {
          matched = true;
          metricSummary = `${formatRupiah(q.price)} (${formatPersen(q.changePercent, 1, true)})`;
        }
        break;
      case "PRICE_BELOW":
        if (q.price <= rule.threshold) {
          matched = true;
          metricSummary = `${formatRupiah(q.price)} (${formatPersen(q.changePercent, 1, true)})`;
        }
        break;
      case "CHANGE_PCT_UP":
        if (q.changePercent >= rule.threshold) {
          matched = true;
          metricSummary = `${formatPersen(q.changePercent, 2, true)} @ ${formatRupiah(q.price)}`;
        }
        break;
      case "CHANGE_PCT_DOWN":
        if (q.changePercent <= -Math.abs(rule.threshold)) {
          matched = true;
          metricSummary = `${formatPersen(q.changePercent, 2, true)} @ ${formatRupiah(q.price)}`;
        }
        break;
      case "VOLUME_SPIKE":
        if (volumeRatio !== undefined && volumeRatio >= rule.threshold) {
          matched = true;
          metricSummary = `${formatDesimal(volumeRatio, 1)}× Avg (${formatCompactVolume(q.volume)})`;
        }
        break;
    }

    if (matched) {
      triggeredIds.add(rule.id);
      triggered.push({
        rule,
        currentPrice: q.price,
        changePercent: q.changePercent,
        volume: q.volume,
        avgVolume3M: q.avgVolume3M,
        volumeRatio,
        metricSummary,
        thresholdSummary: formatAlertThresholdLabel(rule.condition, rule.threshold),
      });
    } else {
      armed.push(rule);
    }
  }

  return {
    triggered,
    armed,
    paused,
    triggeredIds,
  };
}

export function sanitizePriceAlertRules(raw: unknown): PriceAlertRule[] {
  if (!Array.isArray(raw)) return [];
  const clean: PriceAlertRule[] = [];
  const seenIds = new Set<string>();
  const seenSignatures = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const ticker = normalizeIdxTicker(String(obj.ticker || ""));
    const condition = obj.condition;
    if (!ticker || !isAlertCondition(condition)) continue;

    const threshold = normalizeAlertThreshold(condition, Number(obj.threshold));
    if (threshold === null) continue;

    const signature = `${ticker}:${condition}:${threshold}`;
    if (seenSignatures.has(signature)) continue;
    seenSignatures.add(signature);

    const rawId = typeof obj.id === "string" ? obj.id.trim().slice(0, 120) : "";
    const id = rawId && !seenIds.has(rawId) ? rawId : `al-${ticker}-${clean.length}`;
    seenIds.add(id);

    const rawNote =
      typeof obj.note === "string" ? obj.note.trim().slice(0, MAX_ALERT_NOTE_LENGTH) : "";

    clean.push({
      id,
      ticker,
      condition,
      threshold,
      ...(rawNote ? { note: rawNote } : {}),
      enabled: obj.enabled !== false,
      createdAt: typeof obj.createdAt === "string" ? obj.createdAt : "",
    });

    if (clean.length >= MAX_PRICE_ALERTS) break;
  }

  return clean;
}

// --- Client-Side Reactive localStorage Store (useSyncExternalStore) ---

export function parsePriceAlertsJson(raw: string | null | undefined): PriceAlertRule[] {
  if (!raw) return [];
  try {
    return sanitizePriceAlertRules(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function readPriceAlertsSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(PRICE_ALERTS_STORAGE_KEY) || "[]";
  } catch {
    return "[]";
  }
}

export function getPriceAlertsServerSnapshot(): string {
  return "[]";
}

export function subscribePriceAlerts(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === PRICE_ALERTS_STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(PRICE_ALERTS_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PRICE_ALERTS_EVENT, callback);
  };
}

export function savePriceAlertsStorage(rules: readonly PriceAlertRule[]): PriceAlertRule[] {
  const sanitized = sanitizePriceAlertRules(rules);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PRICE_ALERTS_STORAGE_KEY, JSON.stringify(sanitized));
      window.dispatchEvent(new Event(PRICE_ALERTS_EVENT));
    } catch {
      // Abaikan quota error
    }
  }
  return sanitized;
}
