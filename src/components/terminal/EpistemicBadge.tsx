"use client";

import React from "react";
import { EVIDENCE_TIER_META, type EpistemicMeta } from "@/lib/epistemic";

interface EpistemicBadgeProps {
  meta: EpistemicMeta;
  labelOverride?: string;
  compact?: boolean;
}

/**
 * Lencana provenance transparan untuk metrik & panel Terminal:
 * membedakan tegas data Live, Fallback/Acuan, Jadwal, dan Tidak Terobservasi.
 */
export const EpistemicBadge: React.FC<EpistemicBadgeProps> = ({
  meta,
  labelOverride,
  compact = false,
}) => {
  const desc = EVIDENCE_TIER_META[meta.tier];
  const tooltip =
    meta.tier === "not_observable"
      ? `${meta.sourceLabel}: ${meta.unobservableReason || "Belum tersedia."}`
      : `${meta.sourceLabel}${meta.methodNote ? ` — ${meta.methodNote}` : ""}`;

  let styleClass =
    "bg-white/[0.03] border-white/[0.15] border-dashed text-slate-400";
  let symbol = "◌";

  if (desc.badgeKind === "live") {
    styleClass = "bg-[#1E7B85]/20 border-[#2DD4BF]/35 text-[#2DD4BF]";
    symbol = "●";
  } else if (desc.badgeKind === "scheduled") {
    styleClass =
      "bg-[#1E7B85]/15 border-[#2DD4BF]/35 border-dashed text-[#5EEAD4]";
    symbol = "◌";
  } else if (desc.badgeKind === "fallback") {
    styleClass = "bg-amber-500/12 border-amber-500/35 text-amber-300";
    symbol = "◇";
  } else if (desc.badgeKind === "claim") {
    styleClass = "bg-amber-500/12 border-amber-500/35 text-amber-300";
    symbol = "○";
  }

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1 rounded border font-mono font-semibold whitespace-nowrap ${
        compact ? "px-1 py-0 text-[9px] leading-4" : "px-1.5 py-0.5 text-[9.5px]"
      } ${styleClass}`}
    >
      <span aria-hidden="true">{symbol}</span>
      <span>{labelOverride ?? desc.shortLabel}</span>
    </span>
  );
};
