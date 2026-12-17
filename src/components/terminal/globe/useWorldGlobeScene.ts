"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CorridorAlertStatus, StrategicCorridor } from "@/lib/corridor-trackers";
import { getTargetRotationForLatLon, BASE_CAMERA_Z, MAX_CAMERA_Z, MIN_CAMERA_Z, MOBILE_CAMERA_Z } from "./globeGeometry";
import { acquireGlobeEngine, type GlobeBinding, type PersistentGlobeEngine } from "./globeEngine";
import {
  type GlobeDisplayMarker,
  type GlobePhysicalOverlayMarker,
  type GlobeVisualTheme,
} from "./globeTypes";

interface UseWorldGlobeSceneParams {
  displayMarkers: GlobeDisplayMarker[];
  physicalOverlayMarkers: GlobePhysicalOverlayMarker[];
  corridors: readonly StrategicCorridor[];
  effectiveCorridorAlerts: Record<string, CorridorAlertStatus>;
  activeMarkerId: string;
  activeCorridorId: string | null;
  selectedPhysicalHubId: string | null;
  selectedEventId: string | null;
  reducedMotion: boolean;
  cameraZoomBias: number;
  scrollBehavior: "pullback" | "scrollytelling";
  scrollProgressRef?: React.RefObject<number>;
  viewOffsetXRatioRef?: React.RefObject<number>;
  viewOffsetYRatioRef?: React.RefObject<number>;
  visualTheme: GlobeVisualTheme;
  isEditorialLight: boolean;
  seamless: boolean;
  solarMode: boolean;
  showClouds: boolean;
  showDots: boolean;
  showCorridors: boolean;
  showPhysicalRisks: boolean;
  handleSelectMarker: (id: string) => void;
  setSelectedPhysicalHubId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedEventId: React.Dispatch<React.SetStateAction<string | null>>;
  setActiveCorridor: (corridor: StrategicCorridor | null) => void;
}

export function useWorldGlobeScene({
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
}: UseWorldGlobeSceneParams) {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const clusterPoolRef = useRef<(HTMLButtonElement | null)[]>([]);
  const offscreenPoolRef = useRef<(HTMLButtonElement | null)[]>([]);
  const engineRef = useRef<PersistentGlobeEngine | null>(null);

  const markersRef = useRef<GlobeDisplayMarker[]>(displayMarkers);
  const physicalMarkersRef = useRef<GlobePhysicalOverlayMarker[]>(physicalOverlayMarkers);
  const corridorsRef = useRef<readonly StrategicCorridor[]>(corridors);
  const corridorAlertsRef = useRef<Record<string, CorridorAlertStatus>>(effectiveCorridorAlerts);
  const activeCorridorIdRef = useRef<string | null>(activeCorridorId);
  const selectedPhysicalHubIdRef = useRef<string | null>(selectedPhysicalHubId);
  const selectedEventIdRef = useRef<string | null>(selectedEventId);
  const activeMarkerIdRef = useRef<string>(activeMarkerId);
  const reducedMotionRef = useRef(reducedMotion);
  const cameraZoomBiasRef = useRef(cameraZoomBias);
  const scrollBehaviorRef = useRef(scrollBehavior);
  const visualThemeRef = useRef<GlobeVisualTheme>(visualTheme);
  const isEditorialLightRef = useRef<boolean>(isEditorialLight);
  const seamlessRef = useRef<boolean>(seamless);
  const handleSelectMarkerRef = useRef(handleSelectMarker);

  const solarModeRef = useRef(solarMode);
  const showCloudsRef = useRef(showClouds);
  const showDotsRef = useRef(showDots);
  const showCorridorsRef = useRef(showCorridors);
  const showPhysicalRisksRef = useRef(showPhysicalRisks);

  const initialMarker = displayMarkers.find((m) => m.id === activeMarkerId) ?? displayMarkers[0];
  const targetRotRef = useRef<{ rotX: number; rotY: number }>(
    initialMarker
      ? getTargetRotationForLatLon(initialMarker.lat, initialMarker.lon)
      : getTargetRotationForLatLon(-6.2088, 106.8456)
  );
  const targetZoomRef = useRef<number>(
    Math.max(MIN_CAMERA_Z, Math.min(MAX_CAMERA_Z, BASE_CAMERA_Z + cameraZoomBias))
  );
  const userInteractedAtRef = useRef<number>(0);

  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    handleSelectMarkerRef.current = handleSelectMarker;
  }, [handleSelectMarker]);
  useEffect(() => {
    markersRef.current = displayMarkers;
  }, [displayMarkers]);
  useEffect(() => {
    physicalMarkersRef.current = physicalOverlayMarkers;
  }, [physicalOverlayMarkers]);
  useEffect(() => {
    corridorsRef.current = corridors;
  }, [corridors]);
  useEffect(() => {
    corridorAlertsRef.current = effectiveCorridorAlerts;
  }, [effectiveCorridorAlerts]);
  useEffect(() => {
    activeCorridorIdRef.current = activeCorridorId;
  }, [activeCorridorId]);
  useEffect(() => {
    selectedPhysicalHubIdRef.current = selectedPhysicalHubId;
  }, [selectedPhysicalHubId]);
  useEffect(() => {
    selectedEventIdRef.current = selectedEventId;
  }, [selectedEventId]);
  useEffect(() => {
    activeMarkerIdRef.current = activeMarkerId;
  }, [activeMarkerId]);
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);
  useEffect(() => {
    cameraZoomBiasRef.current = cameraZoomBias;
  }, [cameraZoomBias]);
  useEffect(() => {
    scrollBehaviorRef.current = scrollBehavior;
  }, [scrollBehavior]);
  useEffect(() => {
    visualThemeRef.current = visualTheme;
    isEditorialLightRef.current = visualTheme !== "dark-orbital";
    engineRef.current?.syncTheme(visualTheme, visualTheme !== "dark-orbital", false);
  }, [visualTheme]);
  useEffect(() => {
    seamlessRef.current = seamless;
  }, [seamless]);
  useEffect(() => {
    solarModeRef.current = solarMode;
  }, [solarMode]);
  useEffect(() => {
    showCloudsRef.current = showClouds;
  }, [showClouds]);
  useEffect(() => {
    showDotsRef.current = showDots;
  }, [showDots]);
  useEffect(() => {
    showCorridorsRef.current = showCorridors;
  }, [showCorridors]);
  useEffect(() => {
    showPhysicalRisksRef.current = showPhysicalRisks;
  }, [showPhysicalRisks]);

  useEffect(() => {
    const active = displayMarkers.find((m) => m.id === activeMarkerId);
    if (!active) return;
    targetRotRef.current = getTargetRotationForLatLon(active.lat, active.lon);
    userInteractedAtRef.current = Date.now();
  }, [activeMarkerId, displayMarkers]);

  const focusLatLon = useCallback((lat: number, lon: number) => {
    targetRotRef.current = getTargetRotationForLatLon(lat, lon);
    userInteractedAtRef.current = Date.now();
  }, []);

  const handleZoomIn = useCallback(() => {
    targetZoomRef.current = Math.max(MIN_CAMERA_Z, targetZoomRef.current - 0.35);
  }, []);

  const handleZoomOut = useCallback(() => {
    targetZoomRef.current = Math.min(MAX_CAMERA_Z, targetZoomRef.current + 0.35);
  }, []);

  const handleResetView = useCallback(() => {
    const w = containerRef.current?.clientWidth ?? 640;
    const baseZ = (w < 460 ? MOBILE_CAMERA_Z : BASE_CAMERA_Z) + cameraZoomBiasRef.current;
    targetZoomRef.current = Math.max(MIN_CAMERA_Z, Math.min(MAX_CAMERA_Z, baseZ));
    setSelectedPhysicalHubId(null);
    setSelectedEventId(null);
    setActiveCorridor(null);
    const active = markersRef.current.find((m) => m.id === activeMarkerIdRef.current);
    targetRotRef.current = active
      ? getTargetRotationForLatLon(active.lat, active.lon)
      : getTargetRotationForLatLon(-6.2088, 106.8456);
  }, [setActiveCorridor, setSelectedEventId, setSelectedPhysicalHubId]);

  const handleClusterClick = useCallback((el: HTMLButtonElement) => {
    const lat = Number(el.dataset.lat);
    const lon = Number(el.dataset.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      targetRotRef.current = getTargetRotationForLatLon(lat, lon);
      targetZoomRef.current = Math.max(MIN_CAMERA_Z, targetZoomRef.current - 0.65);
      userInteractedAtRef.current = Date.now();
    }
  }, []);

  const handleOffscreenBadgeClick = useCallback(
    (el: HTMLButtonElement) => {
      const lat = Number(el.dataset.lat);
      const lon = Number(el.dataset.lon);
      const corridorId = el.dataset.corridorId || "";
      const eventId = el.dataset.eventId || "";
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        targetRotRef.current = getTargetRotationForLatLon(lat, lon);
        userInteractedAtRef.current = Date.now();
      }
      if (eventId) setSelectedEventId(eventId);
      if (corridorId) {
        const matched = corridors.find((c) => c.id === corridorId) ?? null;
        if (matched) setActiveCorridor(matched);
      }
    },
    [corridors, setActiveCorridor, setSelectedEventId]
  );

  useEffect(() => {
    const engine = engineRef.current;
    const container = containerRef.current;
    if (!engine || !container || !engine.isAttachedTo(container)) return;
    const active = displayMarkers.find((m) => m.id === activeMarkerId);
    if (active) {
      engine.updateHighlightCountry(active.isoNumeric);
    }
    engine.rebuildVisuals(
      displayMarkers,
      activeMarkerId,
      corridors,
      physicalOverlayMarkers,
      effectiveCorridorAlerts
    );
  }, [displayMarkers, activeMarkerId, corridors, physicalOverlayMarkers, effectiveCorridorAlerts]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = acquireGlobeEngine();
    engineRef.current = engine;

    const binding: GlobeBinding = {
      labelElsRef,
      clusterPoolRef,
      offscreenPoolRef,
      markersRef,
      corridorsRef,
      corridorAlertsRef,
      physicalMarkersRef,
      activeCorridorIdRef,
      selectedPhysicalHubIdRef,
      selectedEventIdRef,
      activeMarkerIdRef,
      reducedMotionRef,
      cameraZoomBiasRef,
      scrollBehaviorRef,
      scrollProgressRef,
      viewOffsetXRatioRef,
      viewOffsetYRatioRef,
      visualThemeRef,
      isEditorialLightRef,
      seamlessRef,
      solarModeRef,
      showCloudsRef,
      showDotsRef,
      showCorridorsRef,
      showPhysicalRisksRef,
      handleSelectMarkerRef,
      targetRotRef,
      targetZoomRef,
      userInteractedAtRef,
      onContextLost: () => setWebglFailed(true),
    };

    const token = engine.attach(container, binding);
    if (token === null) {
      queueMicrotask(() => setWebglFailed(true));
      return;
    }

    return () => {
      engine.detach(token);
      if (engineRef.current === engine) {
        engineRef.current = null;
      }
    };
  }, [scrollProgressRef, viewOffsetXRatioRef, viewOffsetYRatioRef]);

  return {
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
  };
}
