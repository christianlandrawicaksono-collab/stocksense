"use client";

import React from "react";
import {
  inferEdgeEvidenceStatus,
  type CanvasEdge,
  type CanvasEdgeTone,
  type CanvasEvidenceStatus,
  type CanvasPoint,
  type CatenaryPathGeometry,
} from "@/lib/research-canvas";
import { EDGE_RELATION_META, EDGE_TONE_META, EVIDENCE_UI_META } from "./canvasConstants";

export interface RenderedCanvasEdge {
  edge: CanvasEdge;
  fromPt: CanvasPoint;
  toPt: CanvasPoint;
  geom: CatenaryPathGeometry;
}

interface CanvasEdgeLayerProps {
  isWarm: boolean;
  renderedEdges: RenderedCanvasEdge[];
  selectedEdgeId: string | null;
  liveWireGeometry: CatenaryPathGeometry | null;
  activeEvidenceFilter?: CanvasEvidenceStatus | "all";
  onSelectEdge: (edgeId: string) => void;
}

export const CanvasEdgeLayer: React.FC<CanvasEdgeLayerProps> = ({
  isWarm,
  renderedEdges,
  selectedEdgeId,
  liveWireGeometry,
  activeEvidenceFilter = "all",
  onSelectEdge,
}) => {
  return (
    <div className="relative z-20">
      <svg
        aria-label="Tali penghubung investigasi"
        className="absolute top-0 left-0 overflow-visible pointer-events-none"
        style={{ width: 1, height: 1 }}
      >
        <defs>
          <filter id="canvas-string-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow
              dx="0"
              dy="5"
              stdDeviation="3"
              floodColor={isWarm ? "#2A241E" : "#000000"}
              floodOpacity={isWarm ? "0.28" : "0.62"}
            />
          </filter>
          {(["red", "teal", "amber"] as CanvasEdgeTone[]).map((tone) => (
            <marker
              key={`arrow-${tone}`}
              id={`canvas-arrow-${tone}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 L 2.2 5 z" fill={EDGE_TONE_META[tone].stroke} />
            </marker>
          ))}
        </defs>

        {renderedEdges.map(({ edge, fromPt, toPt, geom }) => {
          const meta = EDGE_TONE_META[edge.tone];
          const isSelected = selectedEdgeId === edge.id;
          const isDirected = edge.directed !== false;
          const evidenceStatus = inferEdgeEvidenceStatus(edge);
          const isDashed = evidenceStatus === "target" || edge.style === "dashed";
          const isHatch = evidenceStatus === "claim";
          const isDimmed =
            activeEvidenceFilter !== "all" && evidenceStatus !== activeEvidenceFilter;

          return (
            <g
              key={edge.id}
              data-edge-ui="true"
              data-edge-evidence={evidenceStatus}
              style={{
                opacity: isDimmed ? 0.2 : 1,
                transition: "opacity 180ms ease",
              }}
            >
              {/* Hit area lebar supaya mudah diklik */}
              <path
                d={geom.d}
                fill="none"
                stroke="transparent"
                strokeWidth={18}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEdge(edge.id);
                }}
              />
              {/* Halo saat terpilih */}
              {isSelected && (
                <path
                  d={geom.d}
                  fill="none"
                  stroke={meta.glow}
                  strokeWidth={7}
                  strokeLinecap="round"
                />
              )}
              {/* Encoding Klaim/Rumor (////): base halus + arsir silang rapat */}
              {isHatch ? (
                <>
                  <path
                    d={geom.d}
                    fill="none"
                    stroke={meta.stroke}
                    strokeOpacity={0.35}
                    strokeWidth={isSelected ? 3 : 2.2}
                    strokeLinecap="round"
                    markerEnd={isDirected ? `url(#canvas-arrow-${edge.tone})` : undefined}
                    filter="url(#canvas-string-shadow)"
                  />
                  <path
                    d={geom.d}
                    fill="none"
                    stroke={meta.stroke}
                    strokeWidth={isSelected ? 5.2 : 4.4}
                    strokeDasharray="2.5 4.5"
                    strokeLinecap="butt"
                  />
                </>
              ) : (
                /* Tali utama catenary (Solid = Terverifikasi, Dashed = Target/Jadwal) */
                <path
                  d={geom.d}
                  fill="none"
                  stroke={meta.stroke}
                  strokeWidth={isSelected ? 3 : 2.3}
                  strokeDasharray={isDashed ? "7 5" : undefined}
                  strokeLinecap="round"
                  markerEnd={isDirected ? `url(#canvas-arrow-${edge.tone})` : undefined}
                  filter="url(#canvas-string-shadow)"
                />
              )}
              {/* Simpul kecil di pangkal pin (dan ujung pin saat tanpa panah) */}
              <circle cx={fromPt.x} cy={fromPt.y} r={3.2} fill={meta.stroke} />
              {!isDirected && <circle cx={toPt.x} cy={toPt.y} r={3.2} fill={meta.stroke} />}
            </g>
          );
        })}

        {/* Preview tali saat sedang ditarik dari pin */}
        {liveWireGeometry && (
          <path
            d={liveWireGeometry.d}
            fill="none"
            stroke="#FB7185"
            strokeWidth={2.4}
            strokeDasharray="6 5"
            strokeLinecap="round"
          />
        )}
      </svg>

      {/* Midpoint Label Badges pada setiap Tali (clickable HTML pills agar tajam & mudah diklik) */}
      {renderedEdges.map(({ edge, geom }) => {
        const meta = EDGE_TONE_META[edge.tone];
        const isSelected = selectedEdgeId === edge.id;
        const evidenceStatus = inferEdgeEvidenceStatus(edge);
        const evUi = EVIDENCE_UI_META[evidenceStatus];
        const relUi = edge.relation ? EDGE_RELATION_META[edge.relation] : null;
        const isDimmed =
          activeEvidenceFilter !== "all" && evidenceStatus !== activeEvidenceFilter;

        return (
          <button
            key={`label-${edge.id}`}
            type="button"
            data-edge-ui="true"
            data-edge-relation={edge.relation ?? "unclassified"}
            onClick={(e) => {
              e.stopPropagation();
              onSelectEdge(edge.id);
            }}
            style={{
              transform: `translate3d(${geom.midX}px, ${geom.midY}px, 0) translate(-50%, -50%)`,
              zIndex: isSelected ? 2 : 1,
              opacity: isDimmed ? 0.25 : 1,
              backgroundImage:
                evidenceStatus === "claim"
                  ? isWarm
                    ? "repeating-linear-gradient(-45deg, rgba(217,119,6,0.12), rgba(217,119,6,0.12) 4px, transparent 4px, transparent 8px)"
                    : "repeating-linear-gradient(-45deg, rgba(245,158,11,0.16), rgba(245,158,11,0.16) 4px, transparent 4px, transparent 8px)"
                  : undefined,
            }}
            className={`absolute top-0 left-0 px-2.5 py-0.5 rounded-full border text-[10.5px] font-medium whitespace-nowrap shadow-md transition hover:scale-105 inline-flex items-center gap-1 ${
              evidenceStatus === "target" ? "border-dashed" : ""
            } ${isWarm ? meta.badgeWarm : meta.badgeDark} ${
              isSelected ? "ring-2 ring-white/40 scale-105" : ""
            }`}
            title={`${relUi ? `${relUi.label} · ` : ""}${evUi.label} — Klik untuk ubah label, relasi, status bukti, atau warna tali`}
          >
            <span className="font-mono text-[9.5px]" aria-hidden="true">
              {evUi.symbol}
            </span>
            {relUi && (
              <span
                className={`px-1 py-0 rounded-full font-mono text-[9px] font-bold ${
                  isWarm ? relUi.chipWarm : relUi.chipDark
                }`}
              >
                {relUi.symbol} {relUi.shortLabel}
              </span>
            )}
            <span>{edge.label || "Hubungan"}</span>
          </button>
        );
      })}
    </div>
  );
};
