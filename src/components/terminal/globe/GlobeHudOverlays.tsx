"use client";

import React from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  Cloud,
  Compass,
  Eye,
  EyeOff,
  Grid3X3,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  Route,
  SunMoon,
  X,
} from "lucide-react";
import { formatGeoCoordinates } from "@/lib/globe-math";
import type { PhysicalRiskEvent, StrategicCorridor } from "@/lib/corridor-trackers";
import type { GlobeNewsPin } from "@/lib/global-news";
import { EpistemicBadge } from "../EpistemicBadge";
import {
  MAX_CLUSTER_PILLS,
  MAX_OFFSCREEN_BADGES,
  type GlobeDisplayMarker,
  type GlobePhysicalOverlayMarker,
} from "./globeTypes";

interface GlobeWebglFallbackProps {
  isEditorialLight: boolean;
  displayMarkers: GlobeDisplayMarker[];
  onSelectMarker: (id: string) => void;
}

export const GlobeWebglFallback: React.FC<GlobeWebglFallbackProps> = ({
  isEditorialLight,
  displayMarkers,
  onSelectMarker,
}) => (
  <div
    className={`w-full h-full min-h-[340px] flex flex-col items-center justify-center p-5 text-center space-y-3 ${
      isEditorialLight
        ? "bg-[#F6F4EE] text-[#1D1F23] border border-[#E5E5DC]"
        : "bg-[#080B12] rounded-lg border border-white/[0.06] text-slate-300"
    }`}
  >
    <Compass className={`w-7 h-7 ${isEditorialLight ? "text-[#0D7680]" : "text-[#2DD4BF]"}`} />
    <p className="text-xs font-medium">
      WebGL tidak tersedia di perangkat ini — pilih kawasan langsung:
    </p>
    <div className="flex flex-wrap justify-center gap-1.5 max-w-md">
      {displayMarkers.map((marker) => (
        <button
          key={marker.id}
          type="button"
          onClick={() => onSelectMarker(marker.id)}
          className={`px-2.5 py-1.5 rounded-md border text-[11px] font-mono transition ${
            marker.isSelected
              ? isEditorialLight
                ? "bg-[#0D7680] border-[#0D7680] text-white font-semibold"
                : "bg-[#1E7B85] border-[#2DD4BF] text-white font-semibold"
              : isEditorialLight
                ? "bg-[#FBFBFA] border-[#D5D7DC] text-[#1D1F23] hover:border-[#0D7680]"
                : "bg-[#0F131C] border-white/[0.08] text-slate-300 hover:border-white/[0.2]"
          }`}
        >
          {marker.label} {marker.secondaryText}
        </button>
      ))}
    </div>
  </div>
);

interface GlobeHudOverlaysProps {
  seamless: boolean;
  isClient: boolean;
  isEditorialLight: boolean;
  isCartography: boolean;
  showFixedDock: boolean;
  avoidLeftRail: boolean;
  isExploreMode: boolean;
  onToggleExploreMode?: () => void;
  onToggleEditorialStyle?: () => void;
  selectedMarker: GlobeDisplayMarker | undefined;
  selectedNewsPin: GlobeNewsPin | null;
  solarUtcLabel: string;
  solarMode: boolean;
  onToggleSolarMode: () => void;
  showClouds: boolean;
  onToggleClouds: () => void;
  showDots: boolean;
  onToggleDots: () => void;
  showCorridors: boolean;
  onToggleCorridors: () => void;
  showPhysicalRisks: boolean;
  onTogglePhysicalRisks: () => void;
  physicalEvents: readonly PhysicalRiskEvent[];
  displayMarkers: GlobeDisplayMarker[];
  physicalOverlayMarkers: GlobePhysicalOverlayMarker[];
  selectedPhysicalHubId: string | null;
  selectedEventId: string | null;
  activeCorridor: StrategicCorridor | null;
  activePhysicalEvent: PhysicalRiskEvent | null;
  onClearActivePhysical: () => void;
  onSelectMarker: (id: string) => void;
  onSelectBeiStock?: (ticker: string) => void;
  labelElsRef: React.MutableRefObject<Map<string, HTMLButtonElement>>;
  clusterPoolRef: React.MutableRefObject<(HTMLButtonElement | null)[]>;
  offscreenPoolRef: React.MutableRefObject<(HTMLButtonElement | null)[]>;
  onClusterClick: (el: HTMLButtonElement) => void;
  onOffscreenBadgeClick: (el: HTMLButtonElement) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
}

export const GlobeHudOverlays: React.FC<GlobeHudOverlaysProps> = ({
  seamless,
  isClient,
  isEditorialLight,
  isCartography,
  showFixedDock,
  avoidLeftRail,
  isExploreMode,
  onToggleExploreMode,
  onToggleEditorialStyle,
  selectedMarker,
  selectedNewsPin,
  solarUtcLabel,
  solarMode,
  onToggleSolarMode,
  showClouds,
  onToggleClouds,
  showDots,
  onToggleDots,
  showCorridors,
  onToggleCorridors,
  showPhysicalRisks,
  onTogglePhysicalRisks,
  physicalEvents,
  displayMarkers,
  physicalOverlayMarkers,
  selectedPhysicalHubId,
  selectedEventId,
  activeCorridor,
  activePhysicalEvent,
  onClearActivePhysical,
  onSelectMarker,
  onSelectBeiStock,
  labelElsRef,
  clusterPoolRef,
  offscreenPoolRef,
  onClusterClick,
  onOffscreenBadgeClick,
  onZoomIn,
  onZoomOut,
  onResetView,
}) => {
  const hudSurfaceClass = isEditorialLight
    ? "bg-[#FBFBFA]/88 backdrop-blur-md border border-[#DCD7CC] text-[#1D1F23] shadow-sm"
    : "bg-[#0B0E15]/82 backdrop-blur-md border border-white/[0.08] text-slate-300";

  const hudActiveBtnClass = isEditorialLight
    ? "bg-[#0D7680]/14 text-[#0D7680] border border-[#0D7680]/35 font-medium"
    : "bg-[#1E7B85]/35 text-[#5EEAD4] border border-[#2DD4BF]/40";

  const hudIdleBtnClass = isEditorialLight
    ? "text-[#5A6068] hover:text-[#1D1F23] border border-transparent"
    : "text-slate-400 hover:text-slate-200 border border-transparent";

  return (
    <>
      {!seamless && (
        <>
          <div
            className={`pointer-events-none absolute top-2.5 left-2.5 z-20 flex items-center gap-2 px-2.5 py-1 rounded-md text-[10px] font-mono tnum ${hudSurfaceClass}`}
          >
            {selectedMarker && (
              <>
                <span
                  className={
                    isEditorialLight
                      ? "text-[#0D7680] font-semibold"
                      : "text-[#2DD4BF] font-semibold"
                  }
                >
                  {selectedNewsPin
                    ? `${selectedNewsPin.id} • ${selectedNewsPin.city}`
                    : selectedMarker.label}
                </span>
                <span>{formatGeoCoordinates(selectedMarker.lat, selectedMarker.lon)}</span>
              </>
            )}
            <span className="hidden sm:inline opacity-40">&bull;</span>
            <span className="hidden sm:inline opacity-75">{solarUtcLabel}</span>
          </div>

          <div
            className={`absolute top-2.5 right-2.5 z-20 flex items-center gap-1 p-1 rounded-md text-[10px] font-sans ${hudSurfaceClass}`}
          >
            <button
              type="button"
              onClick={onToggleSolarMode}
              aria-pressed={solarMode}
              title="Toggle pencahayaan Siang/Malam UTC real-time"
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded transition ${
                solarMode ? hudActiveBtnClass : hudIdleBtnClass
              }`}
            >
              <SunMoon className="w-3 h-3" aria-hidden="true" />
              <span className="hidden sm:inline">Siang/Malam</span>
            </button>
            <button
              type="button"
              onClick={onToggleClouds}
              aria-pressed={showClouds}
              title="Tampilkan / sembunyikan lapisan awan orbital"
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded transition ${
                showClouds ? hudActiveBtnClass : hudIdleBtnClass
              }`}
            >
              <Cloud className="w-3 h-3" aria-hidden="true" />
              <span className="hidden md:inline">Awan</span>
            </button>
            <button
              type="button"
              onClick={onToggleDots}
              aria-pressed={showDots}
              title="Tampilkan / sembunyikan matriks titik benua"
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded transition ${
                showDots ? hudActiveBtnClass : hudIdleBtnClass
              }`}
            >
              <Grid3X3 className="w-3 h-3" aria-hidden="true" />
              <span className="hidden md:inline">Titik</span>
            </button>
            <button
              type="button"
              onClick={onToggleCorridors}
              aria-pressed={showCorridors}
              title="Tampilkan / sembunyikan jalur koridor maritim & hub komoditas/AI RI"
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded transition ${
                showCorridors ? hudActiveBtnClass : hudIdleBtnClass
              }`}
            >
              <Route className="w-3 h-3" aria-hidden="true" />
              <span className="hidden lg:inline">Koridor</span>
            </button>
            <button
              type="button"
              onClick={onTogglePhysicalRisks}
              aria-pressed={showPhysicalRisks}
              title="Tampilkan / sembunyikan beacon risiko fisik BMKG, GDACS & laut"
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded transition ${
                showPhysicalRisks ? hudActiveBtnClass : hudIdleBtnClass
              }`}
            >
              <Activity className="w-3 h-3" aria-hidden="true" />
              <span className="hidden lg:inline">Risiko</span>
              {physicalEvents.length > 0 && (
                <span className="px-1 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[9px] tnum">
                  {physicalEvents.length}
                </span>
              )}
            </button>
          </div>
        </>
      )}

      {/* Screen-Projected Interactive Hub, Corridor & Risk Hotspot Badges */}
      <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
        {displayMarkers.map((marker) => (
          <button
            key={marker.id}
            type="button"
            data-cursor-hint="Klik Hotspot"
            ref={(el) => {
              if (el) labelElsRef.current.set(marker.id, el);
              else labelElsRef.current.delete(marker.id);
            }}
            onClick={() => onSelectMarker(marker.id)}
            style={{ opacity: 0 }}
            title={marker.tooltip}
            className={`absolute top-0 left-0 px-2 py-0.5 rounded border backdrop-blur-md transition-colors text-[10px] font-mono tnum flex items-center gap-1.5 ${
              isEditorialLight
                ? marker.isSelected
                  ? "z-20 bg-[#1D1F23] border-[#1D1F23] text-[#FBFBFA] shadow-md"
                  : "z-10 bg-[#FBFBFA]/92 border-[#D5D1C8] text-[#1D1F23] hover:border-[#0D7680] hover:bg-white shadow-sm"
                : marker.isSelected
                  ? "z-20 bg-[#0F131C]/95 border-[#2DD4BF] text-white shadow-lg shadow-[#2DD4BF]/25"
                  : "z-10 bg-[#0B0E15]/82 border-white/[0.12] text-slate-200 hover:border-[#2DD4BF]/70 hover:bg-[#161C29]/95 shadow-lg"
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${marker.dotClass}`}
            />
            <span className="font-bold">{marker.label}</span>
            <span
              className={
                isEditorialLight && marker.isSelected ? "text-[#5EEAD4]" : marker.secondaryClass
              }
            >
              {marker.secondaryText}
            </span>
          </button>
        ))}

        {physicalOverlayMarkers.map((pm) => {
          const isSelectedPhysical =
            (pm.eventId && pm.eventId === selectedEventId) ||
            (pm.hubId && pm.hubId === selectedPhysicalHubId);
          const isLiveEvent = pm.kind === "event";
          const pillToneClass = isEditorialLight
            ? isSelectedPhysical
              ? "z-20 bg-[#0D7680] border-[#0D7680] text-white shadow-md"
              : isLiveEvent
                ? pm.severity === "critical"
                  ? "z-[12] bg-[#FFF1F2]/94 border-[#990F3D]/55 text-[#881337] hover:border-[#990F3D] shadow-sm"
                  : "z-[11] bg-[#FFFBEB]/94 border-[#B45309]/55 text-[#92400E] hover:border-[#B45309] shadow-sm"
                : "z-[8] bg-[#FBFBFA]/88 border-[#D5D1C8] text-[#1D1F23] hover:border-[#0D7680] shadow-sm"
            : isSelectedPhysical
              ? "z-20 bg-[#1E7B85] border-[#2DD4BF] text-white shadow-lg"
              : isLiveEvent
                ? pm.severity === "critical"
                  ? "z-[12] bg-[#241016]/90 border-[#EF4444]/55 text-rose-100 hover:border-[#EF4444] shadow-lg"
                  : "z-[11] bg-[#21190B]/90 border-[#F59E0B]/55 text-amber-100 hover:border-[#F59E0B] shadow-lg"
                : "z-[8] bg-[#0B0E15]/78 border-white/[0.1] text-slate-300 hover:border-[#2DD4BF]/60 shadow";

          return (
            <button
              key={pm.id}
              type="button"
              data-cursor-hint={isLiveEvent ? "Cek Risiko Live" : "Cek Hub Tetap"}
              ref={(el) => {
                if (el) labelElsRef.current.set(pm.id, el);
                else labelElsRef.current.delete(pm.id);
              }}
              onClick={() => onSelectMarker(pm.id)}
              style={{ opacity: 0 }}
              title={pm.tooltip}
              className={`absolute top-0 left-0 px-1.5 py-0.5 rounded border backdrop-blur-md transition-colors text-[9.5px] font-mono tnum flex items-center gap-1 ${pillToneClass}`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 shrink-0 ${
                  isLiveEvent ? "rounded-full animate-pulse" : "rotate-45"
                } ${pm.dotClass}`}
              />
              {isLiveEvent && (
                <span
                  className={`px-1 rounded-[2px] text-[8px] font-bold tracking-wider uppercase ${
                    isSelectedPhysical
                      ? "bg-white/20 text-white"
                      : isEditorialLight
                        ? pm.severity === "critical"
                          ? "bg-[#990F3D]/12 text-[#990F3D]"
                          : "bg-[#B45309]/14 text-[#92400E]"
                        : pm.severity === "critical"
                          ? "bg-red-500/20 text-red-300"
                          : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  LIVE
                </span>
              )}
              <span className="font-semibold">{pm.label}</span>
              <span className={isSelectedPhysical ? "text-[#CCFBF1]" : pm.secondaryClass}>
                {pm.secondaryText}
              </span>
            </button>
          );
        })}

        {/* Auto-Clustered DOM Pill Pool (0 React re-render per frame) */}
        {Array.from({ length: MAX_CLUSTER_PILLS }, (_, idx) => (
          <button
            key={`cluster-pool-${idx}`}
            type="button"
            data-cursor-hint="Zoom Klaster"
            ref={(el) => {
              clusterPoolRef.current[idx] = el;
            }}
            onClick={(e) => onClusterClick(e.currentTarget)}
            style={{ opacity: 0, pointerEvents: "none" }}
            title="Klik untuk zoom & buka detail titik di area ini"
            className={`absolute top-0 left-0 z-[15] px-2 py-0.5 rounded-full border backdrop-blur-md transition-colors text-[9.5px] font-mono tnum flex items-center gap-1.5 ${
              isEditorialLight
                ? "bg-[#1D1F23]/90 border-[#1D1F23] text-[#FBFBFA] hover:bg-[#0D7680] hover:border-[#0D7680] shadow-sm"
                : "bg-[#111927]/92 border-[#2DD4BF]/45 text-[#5EEAD4] hover:bg-[#1E7B85] hover:text-white shadow-lg"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current opacity-85" aria-hidden="true" />
            <span data-cluster-title className="font-semibold" />
            <span
              data-cluster-count
              className="px-1 rounded bg-white/15 text-[8.5px] font-bold"
            />
          </button>
        ))}

        {/* Off-Screen Directional Edge Badges */}
        {Array.from({ length: MAX_OFFSCREEN_BADGES }, (_, idx) => (
          <button
            key={`offscreen-pool-${idx}`}
            type="button"
            data-cursor-hint="Terbang ke Koridor"
            ref={(el) => {
              offscreenPoolRef.current[idx] = el;
            }}
            onClick={(e) => onOffscreenBadgeClick(e.currentTarget)}
            style={{ opacity: 0, pointerEvents: "none" }}
            title="Klik untuk mengarahkan globe ke koridor/risiko terkait"
            className={`absolute top-0 left-0 z-[18] px-2 py-0.5 rounded-full border backdrop-blur-md transition-colors text-[9.5px] font-mono flex items-center gap-1 ${
              isEditorialLight
                ? "bg-[#FBFBFA]/92 border-[#0D7680]/45 text-[#0D7680] hover:bg-[#0D7680] hover:text-white shadow-sm"
                : "bg-[#0B0E15]/88 border-[#2DD4BF]/40 text-[#5EEAD4] hover:bg-[#1E7B85] hover:text-white shadow-lg"
            }`}
          >
            <span data-offscreen-arrow className="font-bold" aria-hidden="true" />
            <span data-offscreen-label className="font-semibold whitespace-nowrap" />
          </button>
        ))}
      </div>

      {/* Active Physical Corridor / Event Inspector Strip */}
      {(activeCorridor || activePhysicalEvent) && (!seamless || showFixedDock) && (
        <div
          className={`absolute z-[25] rounded-lg border backdrop-blur-md p-2.5 space-y-1.5 max-w-[345px] ${
            seamless
              ? avoidLeftRail
                ? "bottom-16 left-3 sm:left-5 lg:left-[216px]"
                : "bottom-16 left-3 sm:left-5"
              : "bottom-12 left-2.5"
          } ${
            isEditorialLight
              ? "bg-[#FBFBFA]/95 border-[#D5D1C8] text-[#1D1F23] shadow-lg"
              : "bg-[#0B0E15]/94 border-[#2DD4BF]/40 text-slate-200 shadow-xl"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] font-mono">
                <span
                  className={`font-bold uppercase tracking-wider ${
                    isEditorialLight ? "text-[#0D7680]" : "text-[#2DD4BF]"
                  }`}
                >
                  {activePhysicalEvent
                    ? activePhysicalEvent.metricLabel
                    : activeCorridor?.shortLabel}
                </span>
                {activePhysicalEvent ? (
                  <EpistemicBadge meta={activePhysicalEvent.epistemic} compact />
                ) : (
                  <span
                    className={`px-1 py-0 rounded border text-[9px] ${
                      isEditorialLight
                        ? "border-[#D5D1C8] text-[#5A6068]"
                        : "border-white/10 text-slate-400"
                    }`}
                  >
                    Hub Tetap · Status Terpantau
                  </span>
                )}
              </div>
              <p className="text-[11px] font-semibold leading-snug">
                {activePhysicalEvent ? activePhysicalEvent.title : activeCorridor?.name}
              </p>
            </div>
            <button
              type="button"
              onClick={onClearActivePhysical}
              aria-label="Tutup detail koridor"
              className={`p-0.5 rounded transition ${
                isEditorialLight
                  ? "text-[#676E7E] hover:text-[#1D1F23] hover:bg-black/5"
                  : "text-slate-400 hover:text-white hover:bg-white/10"
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p
            className={`text-[10.5px] leading-relaxed ${
              isEditorialLight ? "text-[#4E5563]" : "text-slate-400"
            }`}
          >
            {activePhysicalEvent
              ? `${activePhysicalEvent.regionLabel} · ${activePhysicalEvent.observedWib}${
                  activePhysicalEvent.distanceKm !== undefined &&
                  activePhysicalEvent.nearestHubName
                    ? ` (${activePhysicalEvent.distanceKm} km dari ${activePhysicalEvent.nearestHubName})`
                    : ""
                }`
              : activeCorridor?.causalSummary}
          </p>

          {((activePhysicalEvent?.affectedTickers.length ?? 0) > 0 ||
            (activeCorridor?.affectedTickers.length ?? 0) > 0) && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {(activePhysicalEvent
                ? activePhysicalEvent.affectedTickers
                : activeCorridor!.affectedTickers.map((t) => t.ticker)
              )
                .slice(0, 5)
                .map((ticker) => (
                  <button
                    key={ticker}
                    type="button"
                    onClick={() => onSelectBeiStock?.(ticker)}
                    className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-bold transition ${
                      isEditorialLight
                        ? "bg-[#F3F0E9] border-[#D5D1C8] text-[#1D1F23] hover:bg-[#0D7680] hover:text-white hover:border-[#0D7680]"
                        : "bg-[#141B27] border-white/10 text-[#2DD4BF] hover:bg-[#1E7B85] hover:text-white"
                    }`}
                  >
                    {ticker}
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {/* HUD BAWAH */}
      {seamless ? (
        isClient
          ? createPortal(
              <div
                aria-label="Panel Kontrol 3D Globe"
                className={`fixed bottom-3.5 left-3 sm:left-5 z-30 max-w-[calc(100vw-1.5rem)] flex flex-wrap items-center gap-1 px-2 py-1.5 text-[10.5px] font-sans transition-all duration-200 ${hudSurfaceClass} ${
                  showFixedDock
                    ? "opacity-100 translate-y-0 pointer-events-auto"
                    : "opacity-0 translate-y-4 pointer-events-none"
                }`}
              >
                {selectedMarker && (
                  <div className="hidden sm:flex items-center gap-1.5 pr-2 mr-0.5 border-r border-[#DCD7CC] font-mono text-[10px]">
                    <span className="font-bold text-[#0D7680]">
                      {selectedNewsPin
                        ? `${selectedNewsPin.id} · ${selectedNewsPin.city}`
                        : selectedMarker.label}
                    </span>
                    <span className="hidden xl:inline text-[#676E7E]">
                      {formatGeoCoordinates(selectedMarker.lat, selectedMarker.lon)}
                    </span>
                  </div>
                )}

                {isEditorialLight && onToggleEditorialStyle && (
                  <button
                    type="button"
                    onClick={onToggleEditorialStyle}
                    aria-pressed={isCartography}
                    data-cursor-hint="Ganti Gaya"
                    title="Ganti gaya Globe 3D: Satelit Atlas ↔ Kartografi FT"
                    className={`inline-flex items-center gap-1 px-2 py-1 transition font-semibold ${
                      isCartography
                        ? "bg-[#990F3D]/12 text-[#990F3D] border border-[#990F3D]/35"
                        : "bg-[#0D7680]/14 text-[#0D7680] border border-[#0D7680]/35"
                    }`}
                  >
                    <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{isCartography ? "Kartografi FT" : "Satelit Atlas"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleSolarMode}
                  aria-pressed={solarMode}
                  data-cursor-hint="Siang/Malam"
                  title="Toggle pencahayaan Siang/Malam UTC real-time"
                  className={`inline-flex items-center gap-1 px-1.5 py-1 transition ${
                    solarMode ? hudActiveBtnClass : hudIdleBtnClass
                  }`}
                >
                  <SunMoon className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="hidden md:inline">Siang/Malam</span>
                </button>

                {!isCartography && (
                  <button
                    type="button"
                    onClick={onToggleClouds}
                    aria-pressed={showClouds}
                    data-cursor-hint="Lapisan Awan"
                    title="Tampilkan / sembunyikan lapisan awan"
                    className={`inline-flex items-center gap-1 px-1.5 py-1 transition ${
                      showClouds ? hudActiveBtnClass : hudIdleBtnClass
                    }`}
                  >
                    <Cloud className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="hidden xl:inline">Awan</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleDots}
                  aria-pressed={showDots}
                  data-cursor-hint="Dot Matrix"
                  title="Tampilkan / sembunyikan dot-matrix benua"
                  className={`inline-flex items-center gap-1 px-1.5 py-1 transition ${
                    showDots ? hudActiveBtnClass : hudIdleBtnClass
                  }`}
                >
                  <Grid3X3 className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="hidden xl:inline">Titik</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleCorridors}
                  aria-pressed={showCorridors}
                  data-cursor-hint="Koridor RI"
                  title="Tampilkan / sembunyikan jalur koridor maritim & hub komoditas/AI RI"
                  className={`inline-flex items-center gap-1 px-1.5 py-1 transition ${
                    showCorridors ? hudActiveBtnClass : hudIdleBtnClass
                  }`}
                >
                  <Route className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="hidden xl:inline">Koridor</span>
                </button>

                <button
                  type="button"
                  onClick={onTogglePhysicalRisks}
                  aria-pressed={showPhysicalRisks}
                  data-cursor-hint="Risiko Fisik"
                  title="Tampilkan / sembunyikan beacon risiko fisik BMKG, GDACS & laut"
                  className={`inline-flex items-center gap-1 px-1.5 py-1 transition ${
                    showPhysicalRisks ? hudActiveBtnClass : hudIdleBtnClass
                  }`}
                >
                  <Activity className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="hidden xl:inline">Risiko</span>
                </button>

                <div className="flex items-center gap-0.5 pl-1.5 ml-0.5 border-l border-[#DCD7CC]">
                  <button
                    type="button"
                    onClick={onZoomIn}
                    aria-label="Perbesar globe"
                    title="Perbesar globe"
                    className="w-6 h-6 flex items-center justify-center text-[#4E5563] hover:text-[#1D1F23] hover:bg-black/[0.06] transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onZoomOut}
                    aria-label="Perkecil globe"
                    title="Perkecil globe"
                    className="w-6 h-6 flex items-center justify-center text-[#4E5563] hover:text-[#1D1F23] hover:bg-black/[0.06] transition"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onResetView}
                    aria-label="Reset sudut pandang globe"
                    title="Reset sudut pandang"
                    className="w-6 h-6 flex items-center justify-center text-[#4E5563] hover:text-[#0D7680] hover:bg-black/[0.06] transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>

                {onToggleExploreMode && (
                  <div className="pl-1.5 ml-0.5 border-l border-[#DCD7CC]">
                    <button
                      type="button"
                      onClick={onToggleExploreMode}
                      aria-pressed={isExploreMode}
                      data-cursor-hint={isExploreMode ? "Tampilkan Berita" : "Explore Bebas"}
                      title="Sembunyikan / tampilkan kartu berita untuk jelajah Bumi bebas (shortcut H)"
                      className={`inline-flex items-center gap-1 px-2 py-1 font-medium transition ${
                        isExploreMode
                          ? "bg-[#1D1F23] text-[#FBFBFA] border border-[#1D1F23]"
                          : "text-[#4E5563] hover:text-[#1D1F23] hover:bg-black/[0.05] border border-transparent"
                      }`}
                    >
                      {isExploreMode ? (
                        <>
                          <Eye className="w-3 h-3 text-[#5EEAD4]" aria-hidden="true" />
                          <span>Berita (H)</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3" aria-hidden="true" />
                          <span className="hidden sm:inline">Explore (H)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>,
              document.body
            )
          : null
      ) : (
        <>
          <div
            className={`pointer-events-none absolute bottom-2.5 left-2.5 z-20 flex items-center gap-2 px-2.5 py-1 rounded-md text-[10px] font-sans ${hudSurfaceClass}`}
          >
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
              <span>Buka</span>
            </span>
            <span className="text-slate-600">&bull;</span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
              <span>Tutup</span>
            </span>
            <span className="hidden sm:inline text-slate-600">&bull;</span>
            <span className="hidden sm:inline text-slate-300">
              Drag putar &bull; Klik pin negara
            </span>
          </div>

          <div
            className={`absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1 p-1 rounded-md ${hudSurfaceClass}`}
          >
            <button
              type="button"
              onClick={onZoomIn}
              aria-label="Perbesar globe"
              title="Perbesar globe"
              className="w-6 h-6 rounded flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.08] transition"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onZoomOut}
              aria-label="Perkecil globe"
              title="Perkecil globe"
              className="w-6 h-6 rounded flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.08] transition"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onResetView}
              aria-label="Reset sudut pandang globe"
              title="Reset sudut pandang"
              className="w-6 h-6 rounded flex items-center justify-center text-slate-300 hover:text-[#2DD4BF] hover:bg-white/[0.08] transition"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </>
      )}
    </>
  );
};
