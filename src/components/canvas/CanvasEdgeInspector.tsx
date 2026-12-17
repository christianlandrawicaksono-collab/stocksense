"use client";

import React from "react";
import { ArrowLeftRight, ArrowRight, Trash2, X } from "lucide-react";
import { CANVAS_EVIDENCE_STATUSES } from "@/lib/epistemic";
import {
  CANVAS_EDGE_RELATIONS,
  inferEdgeEvidenceStatus,
  type CanvasEdge,
  type CanvasEdgeRelation,
  type CanvasEdgeStyle,
  type CanvasEdgeTone,
  type CanvasEvidenceStatus,
} from "@/lib/research-canvas";
import { EDGE_RELATION_META, EDGE_TONE_META, EVIDENCE_UI_META } from "./canvasConstants";

interface CanvasEdgeInspectorProps {
  isWarm: boolean;
  edge: CanvasEdge;
  onChangeLabel: (label: string) => void;
  onChangeTone: (tone: CanvasEdgeTone) => void;
  onChangeRelation?: (relation: CanvasEdgeRelation | undefined) => void;
  onChangeEvidenceStatus: (status: CanvasEvidenceStatus) => void;
  onToggleDirected: () => void;
  onFlipDirection: () => void;
  onToggleStyle: (nextStyle: CanvasEdgeStyle) => void;
  onDelete: () => void;
  onClose: () => void;
}

export const CanvasEdgeInspector: React.FC<CanvasEdgeInspectorProps> = ({
  isWarm,
  edge,
  onChangeLabel,
  onChangeTone,
  onChangeRelation,
  onChangeEvidenceStatus,
  onToggleDirected,
  onFlipDirection,
  onToggleStyle,
  onDelete,
  onClose,
}) => {
  const isDirected = edge.directed !== false;
  const isDashed = edge.style === "dashed";
  const evidenceStatus = inferEdgeEvidenceStatus(edge);

  return (
    <div
      data-edge-ui="true"
      className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-40 w-fit max-w-[94vw] rounded-[6px] border p-2 shadow-2xl flex flex-col gap-1.5 ${
        isWarm
          ? "bg-[#FCFBF7]/98 border-[#D8D1C2] text-[#1D1B18]"
          : "bg-[#111622]/98 border-[#253349] text-slate-100"
      }`}
    >
      {/* Baris 1: Label Kausal, Warna Tali, Arah Panah, Gaya Garis, Hapus & Tutup */}
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          id="canvas-edge-label-input"
          name="canvas-edge-label"
          type="text"
          value={edge.label}
          maxLength={80}
          onChange={(e) => onChangeLabel(e.target.value)}
          placeholder="Label kausal (cth: Suku bunga ↑ → NIM)"
          className={`flex-1 min-w-[160px] sm:w-[210px] sm:flex-none h-8 px-2.5 rounded-[3px] border text-xs outline-none ${
            isWarm
              ? "bg-white border-[#D8D1C2] focus:border-[#1E7B85]"
              : "bg-[#0B0F17] border-[#223045] focus:border-[#2DD4BF]"
          }`}
        />

        {/* Tone Switcher */}
        <div className="flex items-center gap-1">
          {(["red", "teal", "amber"] as CanvasEdgeTone[]).map((tone) => {
            const meta = EDGE_TONE_META[tone];
            const active = edge.tone === tone;
            return (
              <button
                key={tone}
                type="button"
                onClick={() => onChangeTone(tone)}
                className={`h-8 px-2 rounded-[3px] border text-[11px] font-medium flex items-center gap-1.5 transition ${
                  active
                    ? isWarm
                      ? "bg-[#EFECE3] border-[#1D1B18]/40"
                      : "bg-[#1C2638] border-slate-400/50"
                    : "border-transparent opacity-70 hover:opacity-100"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: meta.stroke }}
                />
                <span className="hidden sm:inline">{meta.label}</span>
              </button>
            );
          })}
        </div>

        {/* Arrow & Line Style Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleDirected}
            aria-pressed={isDirected}
            title={isDirected ? "Matikan ujung panah" : "Aktifkan panah arah sebab → akibat"}
            className={`h-8 px-2 rounded-[3px] border text-[11px] font-medium flex items-center gap-1 transition ${
              isDirected
                ? isWarm
                  ? "bg-[#EFECE3] border-[#1D1B18]/40 text-[#1D1B18]"
                  : "bg-[#1C2638] border-slate-400/50 text-slate-100"
                : "border-transparent opacity-70 hover:opacity-100"
            }`}
          >
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Panah</span>
          </button>

          {isDirected && (
            <button
              type="button"
              onClick={onFlipDirection}
              title="Balik arah panah (A ⇄ B)"
              aria-label="Balik arah panah"
              className={`h-8 px-2 rounded-[3px] border text-[11px] font-medium flex items-center gap-1 transition ${
                isWarm
                  ? "border-[#D8D1C2] hover:bg-[#EFECE3]"
                  : "border-[#253349] hover:bg-[#1C2638]"
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleStyle(isDashed ? "solid" : "dashed")}
            aria-pressed={isDashed}
            title={
              isDashed
                ? "Ubah ke garis Solid (Kausal)"
                : "Ubah ke garis Putus-putus (Hipotesis/Korelasi)"
            }
            className={`h-8 px-2 rounded-[3px] border text-[11px] font-medium flex items-center gap-1 transition ${
              isDashed
                ? isWarm
                  ? "bg-[#EFECE3] border-[#1D1B18]/40 text-[#1D1B18]"
                  : "bg-[#1C2638] border-slate-400/50 text-slate-100"
                : isWarm
                  ? "border-[#D8D1C2] hover:bg-[#EFECE3]"
                  : "border-[#253349] hover:bg-[#1C2638]"
            }`}
          >
            <span className="font-mono text-[10px]">{isDashed ? "- - -" : "───"}</span>
            <span className="hidden md:inline">{isDashed ? "Putus" : "Solid"}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 ml-auto">
          <button
            type="button"
            onClick={onDelete}
            className="h-8 px-2 rounded-[3px] text-rose-500 hover:bg-rose-500/15 transition flex items-center gap-1 text-xs"
            title="Hapus tali ini"
            aria-label="Hapus tali"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-[3px] opacity-65 hover:opacity-100 flex items-center justify-center"
            aria-label="Tutup editor tali"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Baris 2: Pemilih Relasi Semantik + Status Bukti Epistemic */}
      <div
        className={`pt-1.5 border-t flex flex-wrap items-center justify-between gap-2 ${
          isWarm ? "border-[#E4DEC9]" : "border-[#223045]"
        }`}
      >
        {onChangeRelation && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Relasi semantik tali">
            <span
              className={`font-mono text-[9.5px] uppercase tracking-wider mr-0.5 ${
                isWarm ? "text-[#676E7E]" : "text-slate-400"
              }`}
            >
              Relasi:
            </span>
            {CANVAS_EDGE_RELATIONS.map((rel) => {
              const relUi = EDGE_RELATION_META[rel];
              const active = edge.relation === rel;
              return (
                <button
                  key={rel}
                  type="button"
                  onClick={() => onChangeRelation(active ? undefined : rel)}
                  title={`${relUi.label} — ${relUi.hint}`}
                  aria-pressed={active}
                  className={`h-7 px-2 rounded-[3px] border text-[10.5px] font-medium flex items-center gap-1 transition ${
                    active
                      ? isWarm
                        ? relUi.pillWarm
                        : relUi.pillDark
                      : isWarm
                        ? "border-transparent text-[#5C564C] hover:bg-[#EFECE3]"
                        : "border-transparent text-slate-400 hover:bg-[#1C2638] hover:text-slate-200"
                  }`}
                >
                  <span className="font-mono font-bold" aria-hidden="true">
                    {relUi.symbol}
                  </span>
                  <span>{relUi.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Status bukti tali"
        >
          <span
            className={`font-mono text-[9.5px] uppercase tracking-wider mr-0.5 ${
              isWarm ? "text-[#676E7E]" : "text-slate-400"
            }`}
          >
            Bukti:
          </span>
          {CANVAS_EVIDENCE_STATUSES.map((status) => {
            const ui = EVIDENCE_UI_META[status];
            const active = evidenceStatus === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => onChangeEvidenceStatus(status)}
                title={ui.hint}
                aria-pressed={active}
                className={`h-7 px-2 rounded-[3px] border text-[10.5px] font-mono font-semibold flex items-center gap-1 transition ${
                  active
                    ? isWarm
                      ? ui.pillWarm
                      : ui.pillDark
                    : "border-transparent opacity-65 hover:opacity-100"
                }`}
              >
                <span aria-hidden="true">{ui.symbol}</span>
                <span className="hidden sm:inline">{ui.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
