"use client";

import React from "react";
import type {
  CanvasEdge,
  CanvasEdgeTone,
  CanvasPoint,
  CatenaryPathGeometry,
} from "@/lib/research-canvas";
import { EDGE_TONE_META } from "./canvasConstants";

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
  onSelectEdge: (edgeId: string) => void;
}

export const CanvasEdgeLayer: React.FC<CanvasEdgeLayerProps> = ({
  isWarm,
  renderedEdges,
  selectedEdgeId,
  liveWireGeometry,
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
          const isDashed = edge.style === "dashed";

          return (
            <g key={edge.id} data-edge-ui="true">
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
              {/* Tali utama catenary dengan bayangan fisik */}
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

        return (
          <button
            key={`label-${edge.id}`}
            type="button"
            data-edge-ui="true"
            onClick={(e) => {
              e.stopPropagation();
              onSelectEdge(edge.id);
            }}
            style={{
              transform: `translate3d(${geom.midX}px, ${geom.midY}px, 0) translate(-50%, -50%)`,
              zIndex: isSelected ? 2 : 1,
            }}
            className={`absolute top-0 left-0 px-2.5 py-0.5 rounded-full border text-[10.5px] font-medium whitespace-nowrap shadow-md transition hover:scale-105 ${
              isWarm ? meta.badgeWarm : meta.badgeDark
            } ${isSelected ? "ring-2 ring-white/40 scale-105" : ""}`}
            title="Klik untuk ubah label atau warna tali"
          >
            {edge.label || "Hubungan"}
          </button>
        );
      })}
    </div>
  );
};
