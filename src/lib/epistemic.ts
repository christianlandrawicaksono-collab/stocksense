/**
 * Kontrak Provenance Epistemic Terstandar (StocksSense).
 * Memastikan setiap sinyal, rasio fundamental, kliping berita, ringkasan AI,
 * dan bukti riset di Research Canvas memiliki status verifikasi eksplisit
 * tanpa menyamarkan data fallback atau metrik kosong sebagai data live.
 */

export type EvidenceTier =
  | "verified_live"
  | "open_feed_event"
  | "media_claim"
  | "scheduled_catalyst"
  | "model_estimate"
  | "not_observable";

export interface EpistemicMeta {
  tier: EvidenceTier;
  asOf: string;
  sourceLabel: string;
  methodNote?: string;
  unobservableReason?: string;
}

export type CanvasEvidenceStatus = "verified" | "claim" | "target";

export const EVIDENCE_TIERS: readonly EvidenceTier[] = [
  "verified_live",
  "open_feed_event",
  "media_claim",
  "scheduled_catalyst",
  "model_estimate",
  "not_observable",
] as const;

export const CANVAS_EVIDENCE_STATUSES: readonly CanvasEvidenceStatus[] = [
  "verified",
  "claim",
  "target",
] as const;

export interface EvidenceTierDescriptor {
  label: string;
  shortLabel: string;
  badgeKind: "live" | "fallback" | "claim" | "scheduled" | "unobservable";
}

export const EVIDENCE_TIER_META: Readonly<Record<EvidenceTier, EvidenceTierDescriptor>> = {
  verified_live: {
    label: "Terverifikasi Live",
    shortLabel: "Live",
    badgeKind: "live",
  },
  open_feed_event: {
    label: "Feed Terbuka Resmi",
    shortLabel: "Resmi",
    badgeKind: "live",
  },
  media_claim: {
    label: "Klaim / Liputan Media",
    shortLabel: "Klaim Media",
    badgeKind: "claim",
  },
  scheduled_catalyst: {
    label: "Target / Jadwal Terencana",
    shortLabel: "Jadwal",
    badgeKind: "scheduled",
  },
  model_estimate: {
    label: "Fallback / Estimasi Model",
    shortLabel: "Fallback",
    badgeKind: "fallback",
  },
  not_observable: {
    label: "Tidak Terobservasi",
    shortLabel: "Tidak Terobservasi",
    badgeKind: "unobservable",
  },
};

export interface CanvasEvidenceDescriptor {
  status: CanvasEvidenceStatus;
  symbol: string;
  label: string;
  shortLabel: string;
  strokeHint: string;
  defaultTier: EvidenceTier;
}

export const CANVAS_EVIDENCE_META: Readonly<
  Record<CanvasEvidenceStatus, CanvasEvidenceDescriptor>
> = {
  verified: {
    status: "verified",
    symbol: "●",
    label: "Terverifikasi",
    shortLabel: "Terverifikasi",
    strokeHint: "Solid",
    defaultTier: "verified_live",
  },
  claim: {
    status: "claim",
    symbol: "○",
    label: "Klaim/Rumor",
    shortLabel: "Klaim/Rumor",
    strokeHint: "////",
    defaultTier: "media_claim",
  },
  target: {
    status: "target",
    symbol: "◌",
    label: "Target/Jadwal",
    shortLabel: "Target/Jadwal",
    strokeHint: "Putus-putus",
    defaultTier: "scheduled_catalyst",
  },
};

export function isEvidenceTier(raw: unknown): raw is EvidenceTier {
  return typeof raw === "string" && (EVIDENCE_TIERS as readonly string[]).includes(raw);
}

export function isCanvasEvidenceStatus(raw: unknown): raw is CanvasEvidenceStatus {
  return (
    typeof raw === "string" &&
    (CANVAS_EVIDENCE_STATUSES as readonly string[]).includes(raw)
  );
}

export function toCanvasEvidenceStatus(tier: EvidenceTier): CanvasEvidenceStatus {
  if (tier === "verified_live" || tier === "open_feed_event") return "verified";
  if (tier === "scheduled_catalyst") return "target";
  return "claim";
}

export function toDefaultEvidenceTier(status: CanvasEvidenceStatus): EvidenceTier {
  return CANVAS_EVIDENCE_META[status].defaultTier;
}

export function nextCanvasEvidenceStatus(
  current: CanvasEvidenceStatus
): CanvasEvidenceStatus {
  if (current === "verified") return "claim";
  if (current === "claim") return "target";
  return "verified";
}

export function createEpistemicMeta(params: {
  tier: EvidenceTier;
  asOf?: string;
  sourceLabel: string;
  methodNote?: string;
  unobservableReason?: string;
}): EpistemicMeta {
  const cleanAsOf =
    params.asOf && params.asOf.trim().length > 0
      ? params.asOf.trim()
      : new Date().toISOString();
  const cleanSource = params.sourceLabel.trim() || "StocksSense";
  const cleanMethod = params.methodNote?.trim();
  const cleanReason =
    params.tier === "not_observable"
      ? params.unobservableReason?.trim() || "Data belum tersedia dari sumber aktif."
      : params.unobservableReason?.trim();

  return {
    tier: params.tier,
    asOf: cleanAsOf,
    sourceLabel: cleanSource,
    ...(cleanMethod ? { methodNote: cleanMethod } : {}),
    ...(cleanReason ? { unobservableReason: cleanReason } : {}),
  };
}

export function sanitizeEpistemicMeta(raw: unknown): EpistemicMeta | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  if (!isEvidenceTier(r.tier)) return undefined;

  const asOfRaw = typeof r.asOf === "string" ? r.asOf.trim().slice(0, 48) : "";
  const sourceRaw =
    typeof r.sourceLabel === "string" ? r.sourceLabel.trim().slice(0, 80) : "";
  const methodRaw =
    typeof r.methodNote === "string" ? r.methodNote.trim().slice(0, 200) : "";
  const reasonRaw =
    typeof r.unobservableReason === "string"
      ? r.unobservableReason.trim().slice(0, 200)
      : "";

  return createEpistemicMeta({
    tier: r.tier,
    asOf: asOfRaw || new Date().toISOString(),
    sourceLabel: sourceRaw || "StocksSense",
    methodNote: methodRaw || undefined,
    unobservableReason: reasonRaw || undefined,
  });
}

export function formatEpistemicPromptTag(meta?: EpistemicMeta): string {
  if (!meta) return "";
  const desc = EVIDENCE_TIER_META[meta.tier];
  const parts = [desc.label, meta.sourceLabel];
  if (meta.asOf) {
    parts.push(meta.asOf.slice(0, 19));
  }
  if (meta.tier === "not_observable" && meta.unobservableReason) {
    parts.push(`Alasan: ${meta.unobservableReason}`);
  }
  return `[Bukti: ${parts.join(" | ")}]`;
}
