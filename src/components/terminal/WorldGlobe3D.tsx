"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { formatPersen } from "@/lib/format";
import { computeMarketSpikeHeight, computeSubsolarPoint } from "@/lib/globe-math";
import {
  PHYSICAL_ASSET_HUBS,
  STRATEGIC_CORRIDORS,
  formatPhysicalEventPinLabel,
  type CorridorAlertStatus,
  type StrategicCorridor,
} from "@/lib/corridor-trackers";
import type { GlobalMarketId } from "@/lib/global-markets";
import { GlobeHudOverlays, GlobeWebglFallback } from "./globe/GlobeHudOverlays";
import {
  type GlobeDisplayMarker,
  type GlobePhysicalOverlayMarker,
  type GlobeVisualTheme,
  type WorldGlobe3DProps,
} from "./globe/globeTypes";
import { useWorldGlobeScene } from "./globe/useWorldGlobeScene";

export type { GlobeVisualTheme };

const emptyClientSubscribe = () => () => {};

/**
 * Hybrid Dark Orbital Earth 3D Globe:
 * - NASA Blue Marble + Black Marble Night Lights + Topology Relief + Drifting Clouds
 * - Custom GLSL Real-Time UTC Day/Night Terminator + Golden Twilight Band
 * - ~5.400 Fibonacci Instanced Micro-Dots benua (1 draw call)
 * - Glowing 3D Tube Arcs dengan Animated Comet Trail ke Jakarta (IDX)
 * - 3D Vertical Market Spikes + Radar Ripples + Anti-Overlap Telemetry Labels
 */
export const WorldGlobe3D: React.FC<WorldGlobe3DProps> = ({
  hubs = [],
  selectedHubId = "ID",
  onSelectHub,
  newsPins,
  selectedNewsPinId = "US",
  onSelectNewsPin,
  corridors = STRATEGIC_CORRIDORS,
  physicalHubs = PHYSICAL_ASSET_HUBS,
  physicalEvents = [],
  corridorAlerts,
  selectedCorridorId: controlledCorridorId,
  onSelectCorridor,
  onSelectBeiStock,
  cameraZoomBias = 0,
  scrollBehavior = "pullback",
  scrollProgressRef,
  viewOffsetXRatioRef,
  viewOffsetYRatioRef,
  visualTheme = "dark-orbital",
  seamless = false,
  onToggleEditorialStyle,
  isExploreMode = false,
  onToggleExploreMode,
  showFixedDock = true,
  avoidLeftRail = false,
  reducedMotion = false,
}) => {
  const isClient = useSyncExternalStore(
    emptyClientSubscribe,
    () => true,
    () => false
  );
  const isNewsMode = Boolean(newsPins && newsPins.length > 0);
  const isEditorialLight = visualTheme !== "dark-orbital";
  const isCartography = visualTheme === "editorial-cartography";
  const activeMarkerId: string = isNewsMode ? selectedNewsPinId : selectedHubId;

  const [internalCorridorId, setInternalCorridorId] = useState<string | null>(null);
  const [selectedPhysicalHubId, setSelectedPhysicalHubId] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const activeCorridorId =
    controlledCorridorId !== undefined ? controlledCorridorId : internalCorridorId;

  const setActiveCorridor = useCallback(
    (corridor: StrategicCorridor | null) => {
      if (controlledCorridorId === undefined) {
        setInternalCorridorId(corridor?.id ?? null);
      }
      onSelectCorridor?.(corridor);
    },
    [controlledCorridorId, onSelectCorridor]
  );

  const effectiveCorridorAlerts = useMemo<Record<string, CorridorAlertStatus>>(() => {
    if (corridorAlerts) return corridorAlerts;
    const map: Record<string, CorridorAlertStatus> = {};
    for (const c of corridors) map[c.id] = "normal";
    for (const ev of physicalEvents) {
      if (!ev.corridorId) continue;
      if (ev.severity === "critical") map[ev.corridorId] = "disrupted";
      else if (ev.severity === "elevated" && map[ev.corridorId] !== "disrupted") {
        map[ev.corridorId] = "elevated";
      }
    }
    return map;
  }, [corridorAlerts, corridors, physicalEvents]);

  const displayMarkers = useMemo<GlobeDisplayMarker[]>(() => {
    if (newsPins && newsPins.length > 0) {
      return newsPins.map((pin) => {
        const isSelected = pin.id === selectedNewsPinId;
        const accentHexNum = isEditorialLight
          ? isSelected
            ? 0x0d7680
            : pin.sentiment === "BULLISH"
              ? 0x0d6343
              : pin.sentiment === "BEARISH"
                ? 0x990f3d
                : 0x0f5499
          : isSelected
            ? 0x2dd4bf
            : pin.sentiment === "BULLISH"
              ? 0x22c55e
              : pin.sentiment === "BEARISH"
                ? 0xef4444
                : 0x38bdf8;
        const dotClass = isEditorialLight
          ? pin.sentiment === "BULLISH"
            ? "bg-[#0D6343]"
            : pin.sentiment === "BEARISH"
              ? "bg-[#990F3D]"
              : "bg-[#0F5499]"
          : pin.sentiment === "BULLISH"
            ? "bg-[var(--term-bull)]"
            : pin.sentiment === "BEARISH"
              ? "bg-[var(--term-bear)]"
              : "bg-[#38BDF8]";
        const secondaryClass = isEditorialLight
          ? pin.sentiment === "BULLISH"
            ? "text-[#0D6343]"
            : pin.sentiment === "BEARISH"
              ? "text-[#990F3D]"
              : "text-[#0F5499]"
          : pin.sentiment === "BULLISH"
            ? "text-[#4ADE80]"
            : pin.sentiment === "BEARISH"
              ? "text-[#F87171]"
              : "text-sky-300";
        const spikeHeight = isSelected
          ? 0.145 + Math.min(0.075, pin.newsCount * 0.014)
          : 0.055 + Math.min(0.08, pin.newsCount * 0.013);
        return {
          id: pin.id,
          label: pin.id,
          secondaryText: `${pin.newsCount} berita`,
          tooltip: `${pin.city} (${pin.label}) • ${pin.newsCount} berita kawasan`,
          lat: pin.lat,
          lon: pin.lon,
          isoNumeric: pin.isoNumeric,
          isSelected,
          isPulsing: isSelected || pin.newsCount > 0,
          accentHexNum,
          dotClass,
          secondaryClass,
          spikeHeight,
          isJakartaOrigin: pin.id === "ID",
        };
      });
    }

    return hubs.map((hub) => {
      const isSelected = hub.id === selectedHubId;
      const isUp = hub.primaryIndex.changePercent >= 0;
      const accentHexNum = isSelected ? 0x2dd4bf : isUp ? 0x22c55e : 0xef4444;
      return {
        id: hub.id,
        label: hub.id,
        secondaryText: formatPersen(hub.primaryIndex.changePercent, 1, true),
        tooltip: `${hub.countryName} (${hub.exchange}) • ${hub.primaryIndex.name} ${formatPersen(
          hub.primaryIndex.changePercent,
          2,
          true
        )}`,
        lat: hub.lat,
        lon: hub.lon,
        isoNumeric: hub.isoNumeric,
        isSelected,
        isPulsing: hub.session.isOpen || isSelected,
        accentHexNum,
        dotClass: hub.session.isOpen
          ? isUp
            ? "bg-[var(--term-bull)]"
            : "bg-[var(--term-bear)]"
          : "bg-slate-500",
        secondaryClass: isUp ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]",
        spikeHeight: computeMarketSpikeHeight(hub.primaryIndex.changePercent, isSelected),
        isJakartaOrigin: hub.id === "ID",
      };
    });
  }, [hubs, selectedHubId, newsPins, selectedNewsPinId, isEditorialLight]);

  const physicalOverlayMarkers = useMemo<GlobePhysicalOverlayMarker[]>(() => {
    const hubMarkers: GlobePhysicalOverlayMarker[] = physicalHubs.map((hub) => {
      const alertStatus = effectiveCorridorAlerts[hub.corridorId] ?? "normal";
      const severity: GlobePhysicalOverlayMarker["severity"] =
        alertStatus === "disrupted"
          ? "critical"
          : alertStatus === "elevated"
            ? "elevated"
            : "normal";
      const accentHexNum = isEditorialLight
        ? severity === "critical"
          ? 0x990f3d
          : severity === "elevated"
            ? 0xb45309
            : hub.kind === "digital_ai"
              ? 0x0d7680
              : hub.kind === "chokepoint"
                ? 0x0f5499
                : 0x0d6343
        : severity === "critical"
          ? 0xef4444
          : severity === "elevated"
            ? 0xf59e0b
            : hub.kind === "digital_ai"
              ? 0x2dd4bf
              : hub.kind === "chokepoint"
                ? 0x38bdf8
                : 0x22c55e;

      const dotClass =
        severity === "critical"
          ? isEditorialLight
            ? "bg-[#990F3D]"
            : "bg-[var(--term-bear)]"
          : severity === "elevated"
            ? isEditorialLight
              ? "bg-[#B45309]"
              : "bg-[var(--term-amber)]"
            : hub.kind === "digital_ai"
              ? isEditorialLight
                ? "bg-[#0D7680]"
                : "bg-[var(--term-teal-bright)]"
              : hub.kind === "chokepoint"
                ? isEditorialLight
                  ? "bg-[#0F5499]"
                  : "bg-[#38BDF8]"
                : isEditorialLight
                  ? "bg-[#0D6343]"
                  : "bg-[var(--term-bull)]";

      return {
        id: `hub:${hub.id}`,
        kind: "hub",
        label: hub.shortLabel,
        secondaryText: hub.tickers.slice(0, 2).join("/"),
        tooltip: `${hub.name} (${hub.regionLabel}) · ${hub.tickers.join(", ")} [Registri Hub Tetap]`,
        lat: hub.lat,
        lon: hub.lon,
        corridorId: hub.corridorId,
        hubId: hub.id,
        severity,
        accentHexNum,
        dotClass,
        secondaryClass: isEditorialLight ? "text-[#5A6068]" : "text-slate-400",
      };
    });

    const eventMarkers: GlobePhysicalOverlayMarker[] = physicalEvents.map((ev) => {
      const severity: GlobePhysicalOverlayMarker["severity"] =
        ev.severity === "critical"
          ? "critical"
          : ev.severity === "elevated"
            ? "elevated"
            : "normal";
      const accentHexNum = isEditorialLight
        ? severity === "critical"
          ? 0x990f3d
          : 0xb45309
        : severity === "critical"
          ? 0xef4444
          : 0xf59e0b;

      return {
        id: `ev:${ev.id}`,
        kind: "event",
        label: formatPhysicalEventPinLabel(ev),
        secondaryText: ev.metricLabel,
        tooltip: `${ev.title} [Feed Live · ${ev.observedWib}]`,
        lat: ev.lat,
        lon: ev.lon,
        corridorId: ev.corridorId,
        eventId: ev.id,
        severity,
        accentHexNum,
        dotClass:
          severity === "critical"
            ? isEditorialLight
              ? "bg-[#990F3D]"
              : "bg-[var(--term-bear)]"
            : isEditorialLight
              ? "bg-[#B45309]"
              : "bg-[var(--term-amber)]",
        secondaryClass:
          severity === "critical"
            ? isEditorialLight
              ? "text-[#990F3D]"
              : "text-[#F87171]"
            : isEditorialLight
              ? "text-[#B45309]"
              : "text-amber-300",
      };
    });

    return [...hubMarkers, ...eventMarkers];
  }, [physicalHubs, physicalEvents, effectiveCorridorAlerts, isEditorialLight]);

  const [solarMode, setSolarMode] = useState(true);
  const [showClouds, setShowClouds] = useState(true);
  const [showDots, setShowDots] = useState(true);
  const [showCorridors, setShowCorridors] = useState(true);
  const [showPhysicalRisks, setShowPhysicalRisks] = useState(true);

  const [solarUtcLabel, setSolarUtcLabel] = useState<string>(
    () => computeSubsolarPoint().utcTimeLabel
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setSolarUtcLabel(computeSubsolarPoint().utcTimeLabel);
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!activeCorridorId && !selectedEventId && !selectedPhysicalHubId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedPhysicalHubId(null);
        setSelectedEventId(null);
        setActiveCorridor(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCorridorId, selectedEventId, selectedPhysicalHubId, setActiveCorridor]);

  const focusLatLonRef = useRef<((lat: number, lon: number) => void) | null>(null);

  const handleSelectMarker = useCallback(
    (id: string) => {
      if (id.startsWith("hub:")) {
        const hubId = id.slice(4);
        const hub = physicalHubs.find((h) => h.id === hubId);
        if (hub) {
          setSelectedEventId(null);
          setSelectedPhysicalHubId(hub.id);
          const corridor = corridors.find((c) => c.id === hub.corridorId) ?? null;
          setActiveCorridor(corridor);
          focusLatLonRef.current?.(hub.lat, hub.lon);
        }
        return;
      }
      if (id.startsWith("ev:")) {
        const evId = id.slice(3);
        const ev = physicalEvents.find((e) => e.id === evId);
        if (ev) {
          setSelectedPhysicalHubId(null);
          setSelectedEventId(ev.id);
          const corridor = ev.corridorId
            ? corridors.find((c) => c.id === ev.corridorId) ?? null
            : null;
          if (corridor) setActiveCorridor(corridor);
          focusLatLonRef.current?.(ev.lat, ev.lon);
        }
        return;
      }

      setSelectedPhysicalHubId(null);
      setSelectedEventId(null);
      if (newsPins && newsPins.length > 0) {
        const pin = newsPins.find((p) => p.id === id);
        if (pin) onSelectNewsPin?.(pin);
        return;
      }
      onSelectHub?.(id as GlobalMarketId);
    },
    [newsPins, onSelectNewsPin, onSelectHub, physicalHubs, physicalEvents, corridors, setActiveCorridor]
  );

  const {
    containerRef,
    labelElsRef,
    clusterPoolRef,
    offscreenPoolRef,
    webglFailed,
    focusLatLon,
    handleZoomIn,
    handleZoomOut,
    handleResetView,
    handleClusterClick,
    handleOffscreenBadgeClick,
  } = useWorldGlobeScene({
    displayMarkers,
    physicalOverlayMarkers,
    corridors,
    effectiveCorridorAlerts,
    activeMarkerId,
    activeCorridorId,
    selectedPhysicalHubId,
    selectedEventId,
    reducedMotion,
    cameraZoomBias,
    scrollBehavior,
    scrollProgressRef,
    viewOffsetXRatioRef,
    viewOffsetYRatioRef,
    visualTheme,
    isEditorialLight,
    seamless,
    solarMode,
    showClouds,
    showDots,
    showCorridors,
    showPhysicalRisks,
    handleSelectMarker,
    setSelectedPhysicalHubId,
    setSelectedEventId,
    setActiveCorridor,
  });

  useEffect(() => {
    focusLatLonRef.current = focusLatLon;
  }, [focusLatLon]);

  const selectedMarker = useMemo(
    () => displayMarkers.find((m) => m.id === activeMarkerId) ?? displayMarkers[0],
    [displayMarkers, activeMarkerId]
  );
  const selectedNewsPin = useMemo(
    () =>
      newsPins && newsPins.length > 0
        ? newsPins.find((p) => p.id === selectedNewsPinId) ?? newsPins[0]
        : null,
    [newsPins, selectedNewsPinId]
  );
  const activeCorridor = useMemo(
    () => (activeCorridorId ? corridors.find((c) => c.id === activeCorridorId) ?? null : null),
    [activeCorridorId, corridors]
  );
  const activePhysicalEvent = useMemo(
    () => (selectedEventId ? physicalEvents.find((e) => e.id === selectedEventId) ?? null : null),
    [selectedEventId, physicalEvents]
  );

  if (webglFailed) {
    return (
      <GlobeWebglFallback
        isEditorialLight={isEditorialLight}
        displayMarkers={displayMarkers}
        onSelectMarker={handleSelectMarker}
      />
    );
  }

  const wrapperClass = seamless
    ? "relative w-full h-full min-h-[340px] select-none overflow-hidden bg-transparent"
    : isEditorialLight
      ? "relative w-full h-full min-h-[340px] sm:min-h-[405px] select-none overflow-hidden rounded-lg bg-[#F6F4EE]"
      : "relative w-full h-full min-h-[340px] sm:min-h-[405px] select-none overflow-hidden rounded-lg bg-[radial-gradient(circle_at_50%_48%,rgba(14,42,66,0.34),rgba(7,10,16,0.98)_72%)]";

  return (
    <div className={wrapperClass}>
      {/* Kanvas WebGL Three.js */}
      <div
        ref={containerRef}
        data-cursor-hint="Drag · Putar"
        aria-label={
          isNewsMode
            ? "Peta Bola Dunia 3D Berita Global Interaktif"
            : "Peta Bola Dunia 3D Pasar Saham Global Interaktif"
        }
        className="absolute inset-0 z-0 cursor-grab active:cursor-grabbing"
      />

      <GlobeHudOverlays
        seamless={seamless}
        isClient={isClient}
        isEditorialLight={isEditorialLight}
        isCartography={isCartography}
        showFixedDock={showFixedDock}
        avoidLeftRail={avoidLeftRail}
        isExploreMode={isExploreMode}
        onToggleExploreMode={onToggleExploreMode}
        onToggleEditorialStyle={onToggleEditorialStyle}
        selectedMarker={selectedMarker}
        selectedNewsPin={selectedNewsPin}
        solarUtcLabel={solarUtcLabel}
        solarMode={solarMode}
        onToggleSolarMode={() => setSolarMode((v) => !v)}
        showClouds={showClouds}
        onToggleClouds={() => setShowClouds((v) => !v)}
        showDots={showDots}
        onToggleDots={() => setShowDots((v) => !v)}
        showCorridors={showCorridors}
        onToggleCorridors={() => setShowCorridors((v) => !v)}
        showPhysicalRisks={showPhysicalRisks}
        onTogglePhysicalRisks={() => setShowPhysicalRisks((v) => !v)}
        physicalEvents={physicalEvents}
        displayMarkers={displayMarkers}
        physicalOverlayMarkers={physicalOverlayMarkers}
        selectedPhysicalHubId={selectedPhysicalHubId}
        selectedEventId={selectedEventId}
        activeCorridor={activeCorridor}
        activePhysicalEvent={activePhysicalEvent}
        onClearActivePhysical={() => {
          setSelectedPhysicalHubId(null);
          setSelectedEventId(null);
          setActiveCorridor(null);
        }}
        onSelectMarker={handleSelectMarker}
        onSelectBeiStock={onSelectBeiStock}
        labelElsRef={labelElsRef}
        clusterPoolRef={clusterPoolRef}
        offscreenPoolRef={offscreenPoolRef}
        onClusterClick={handleClusterClick}
        onOffscreenBadgeClick={handleOffscreenBadgeClick}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onResetView={handleResetView}
      />
    </div>
  );
};
