"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  clusterScreenMarkers,
  computeOffscreenBadgeDirection,
  computeSunDirectionLocal,
  interpolateGeoWaypoints,
  type ScreenClusterInput,
} from "@/lib/globe-math";
import type { CorridorAlertStatus, StrategicCorridor } from "@/lib/corridor-trackers";
import type { GlobalMarketId } from "@/lib/global-markets";
import type { GlobalNewsPinId } from "@/lib/global-news";
import {
  BASE_CAMERA_Z,
  buildContinentalDotMatrix,
  buildCountryBorderGeometry,
  createFallbackTextures,
  createGreatCircleArcCurve,
  EARTH_RADIUS,
  extractCountryFeatures,
  getTargetRotationForLatLon,
  latLonToVector3,
  MAX_CAMERA_Z,
  MIN_CAMERA_Z,
  MOBILE_CAMERA_Z,
  shortestAngleDiff,
  UP_VECTOR,
} from "./globeGeometry";
import {
  createCometArcMaterial,
  createOrbitalEarthMaterial,
  createPaperShadowTexture,
  createThinAtmosphereMaterial,
} from "./globeShaders";
import {
  MAX_CLUSTER_PILLS,
  MAX_OFFSCREEN_BADGES,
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

  const countryFeatures = useMemo(() => extractCountryFeatures(), []);
  const highlightUpdaterRef = useRef<((isoNumeric: string) => void) | null>(null);
  const dynamicDataUpdaterRef = useRef<
    ((
      nextMarkers: GlobeDisplayMarker[],
      nextSelectedId: string,
      nextCorridors: readonly StrategicCorridor[],
      nextPhysicalMarkers: GlobePhysicalOverlayMarker[],
      nextAlerts: Record<string, CorridorAlertStatus>
    ) => void) | null
  >(null);

  useEffect(() => {
    const active = displayMarkers.find((m) => m.id === activeMarkerId);
    if (active && highlightUpdaterRef.current) {
      highlightUpdaterRef.current(active.isoNumeric);
    }
    if (dynamicDataUpdaterRef.current) {
      dynamicDataUpdaterRef.current(
        displayMarkers,
        activeMarkerId,
        corridors,
        physicalOverlayMarkers,
        effectiveCorridorAlerts
      );
    }
  }, [displayMarkers, activeMarkerId, corridors, physicalOverlayMarkers, effectiveCorridorAlerts]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => setWebglFailed(true));
      return;
    }

    const initWidth = Math.max(280, container.clientWidth);
    const initHeight = Math.max(320, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initWidth, initHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initCameraZ = Math.max(
      MIN_CAMERA_Z,
      Math.min(
        MAX_CAMERA_Z,
        (initWidth < 460 ? MOBILE_CAMERA_Z : BASE_CAMERA_Z) + cameraZoomBiasRef.current
      )
    );
    targetZoomRef.current = initCameraZ;
    const camera = new THREE.PerspectiveCamera(40, initWidth / initHeight, 0.1, 30);
    camera.position.set(0, 0, initCameraZ);

    const initialEditorialLight = isEditorialLightRef.current;
    const initialCartographyMix =
      visualThemeRef.current === "editorial-cartography" ? 1.0 : 0.0;

    // Starfield depth parallax layer
    const starCount = 460;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const r = 4.6 + ((i * 7919) % 1000) / 300;
      const theta = (((i * 104729) % 1000) / 1000) * Math.PI * 2;
      const phi = Math.acos(2 * (((i * 3571) % 1000) / 1000) - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xcffafe,
      size: 0.02,
      transparent: true,
      opacity: 0.42,
      sizeAttenuation: true,
    });
    const starField = new THREE.Points(starGeo, starMat);
    starField.visible = !initialEditorialLight;
    scene.add(starField);

    // Editorial paper drop shadow disc
    const shadowTex = createPaperShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(2.58, 2.58);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: initialEditorialLight ? 0.95 : 0.0,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.set(0.06, -0.14, -0.45);
    shadowMesh.visible = initialEditorialLight;
    scene.add(shadowMesh);

    const globeGroup = new THREE.Group();
    globeGroup.rotation.order = "XYZ";
    globeGroup.rotation.x = targetRotRef.current.rotX;
    globeGroup.rotation.y = targetRotRef.current.rotY;
    scene.add(globeGroup);

    const fallbacks = createFallbackTextures(countryFeatures);
    const sunInit = computeSunDirectionLocal();
    const sunVec = new THREE.Vector3(sunInit.x, sunInit.y, sunInit.z).normalize();

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 80, 80);
    const earthMat = createOrbitalEarthMaterial(
      fallbacks.dayTex,
      fallbacks.nightTex,
      fallbacks.topoTex,
      sunVec,
      initialEditorialLight,
      initialCartographyMix
    );
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);

    const cloudsGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.012, 64, 64);
    const cloudsMat = new THREE.MeshBasicMaterial({
      color: initialEditorialLight ? 0xffffff : 0xd8f3ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
    globeGroup.add(cloudsMesh);

    const loader = new THREE.TextureLoader();
    const loadedTextures: THREE.Texture[] = [];
    let disposed = false;

    const loadTex = (url: string, isColor: boolean, onReady: (tex: THREE.Texture) => void) => {
      loader.load(
        url,
        (tex) => {
          if (disposed) {
            tex.dispose();
            return;
          }
          if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          loadedTextures.push(tex);
          onReady(tex);
        },
        undefined,
        () => {}
      );
    };

    loadTex("/textures/earth-day.jpg", true, (tex) => {
      earthMat.uniforms.uDayMap.value = tex;
    });
    loadTex("/textures/earth-night.jpg", false, (tex) => {
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      earthMat.uniforms.uNightMap.value = tex;
    });
    loadTex("/textures/earth-topology.png", false, (tex) => {
      earthMat.uniforms.uTopoMap.value = tex;
    });
    loadTex("/textures/earth-clouds.png", false, (tex) => {
      cloudsMat.alphaMap = tex;
      cloudsMat.map = tex;
      cloudsMat.opacity = 0.16;
      cloudsMat.needsUpdate = true;
    });

    const dotMatrixMesh = buildContinentalDotMatrix(countryFeatures, EARTH_RADIUS * 1.0035);
    const dotMatRef = dotMatrixMesh.material as THREE.MeshBasicMaterial;
    if (initialEditorialLight) {
      dotMatRef.blending = THREE.NormalBlending;
      dotMatRef.color.setHex(initialCartographyMix > 0.5 ? 0x1e5c64 : 0xeaf6f7);
      dotMatRef.opacity = initialCartographyMix > 0.5 ? 0.28 : 0.24;
    }
    globeGroup.add(dotMatrixMesh);

    const allBordersGeo = buildCountryBorderGeometry(countryFeatures, EARTH_RADIUS * 1.0025);
    const allBordersMat = new THREE.LineBasicMaterial({
      color: initialEditorialLight
        ? initialCartographyMix > 0.5
          ? 0x262a33
          : 0xfbfbfa
        : 0x38bdf8,
      transparent: true,
      opacity: initialEditorialLight ? (initialCartographyMix > 0.5 ? 0.42 : 0.22) : 0.11,
    });
    const allBordersLines = new THREE.LineSegments(allBordersGeo, allBordersMat);
    globeGroup.add(allBordersLines);

    let highlightLines: THREE.LineSegments | null = null;
    const highlightMat = new THREE.LineBasicMaterial({
      color: initialEditorialLight ? 0x0d7680 : 0x5eead4,
      transparent: true,
      opacity: 0.96,
    });

    const updateHighlightCountry = (isoNumeric: string) => {
      if (highlightLines) {
        globeGroup.remove(highlightLines);
        highlightLines.geometry.dispose();
        highlightLines = null;
      }
      const matched = countryFeatures.filter(
        (f) => String(f.id ?? "").padStart(3, "0") === isoNumeric
      );
      if (matched.length === 0) return;
      const geo = buildCountryBorderGeometry(matched, EARTH_RADIUS * 1.006);
      highlightLines = new THREE.LineSegments(geo, highlightMat);
      globeGroup.add(highlightLines);
    };
    highlightUpdaterRef.current = updateHighlightCountry;

    const atmosGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.055, 64, 64);
    const atmosMat = createThinAtmosphereMaterial(initialEditorialLight);
    const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
    scene.add(atmosMesh);

    const ringGeo = new THREE.RingGeometry(EARTH_RADIUS * 1.19, EARTH_RADIUS * 1.193, 128);
    const ringMat = new THREE.MeshBasicMaterial({
      color: initialEditorialLight ? 0x1d1f23 : 0x2dd4bf,
      transparent: true,
      opacity: initialEditorialLight ? 0.11 : 0.09,
      side: THREE.DoubleSide,
    });
    const orbitalRing = new THREE.Mesh(ringGeo, ringMat);
    orbitalRing.rotation.x = Math.PI / 2 - 0.2;
    orbitalRing.rotation.y = 0.24;
    scene.add(orbitalRing);

    interface MarkerEntry {
      id: string;
      tipPos: THREE.Vector3;
      basePos: THREE.Vector3;
      ringMeshA: THREE.Mesh;
      ringMeshB: THREE.Mesh;
      isPulsing: boolean;
    }

    interface PhysicalEntry {
      id: string;
      kind: "hub" | "event";
      label: string;
      secondaryText: string;
      lat: number;
      lon: number;
      corridorId?: string;
      hubId?: string;
      eventId?: string;
      severity: "normal" | "elevated" | "critical";
      pos: THREE.Vector3;
      ringMesh?: THREE.Mesh;
    }

    interface CorridorMeshEntry {
      corridor: StrategicCorridor;
      mat: THREE.MeshBasicMaterial;
      baseOpacity: number;
    }

    interface ArcMaterialEntry {
      markerId: string;
      mat: THREE.ShaderMaterial;
      defaultBaseOpacity: number;
    }

    const markersGroup = new THREE.Group();
    const arcsGroup = new THREE.Group();
    const corridorsGroup = new THREE.Group();
    const physicalHubsGroup = new THREE.Group();
    const physicalEventsGroup = new THREE.Group();
    globeGroup.add(corridorsGroup);
    globeGroup.add(physicalHubsGroup);
    globeGroup.add(physicalEventsGroup);
    globeGroup.add(markersGroup);
    globeGroup.add(arcsGroup);

    const markerEntries: MarkerEntry[] = [];
    const physicalEntries: PhysicalEntry[] = [];
    const corridorMeshes: CorridorMeshEntry[] = [];
    const arcMaterialEntries: ArcMaterialEntry[] = [];
    const dynamicDisposables: (THREE.BufferGeometry | THREE.Material)[] = [];
    const hitMeshes: THREE.Mesh[] = [];

    const capGeo = new THREE.SphereGeometry(0.011, 14, 14);
    const hitGeo = new THREE.SphereGeometry(0.072, 12, 12);
    const pulseRingGeo = new THREE.RingGeometry(0.018, 0.026, 28);
    const physicalDiamondGeo = new THREE.OctahedronGeometry(0.0115, 0);
    const physicalEventGeo = new THREE.OctahedronGeometry(0.0145, 0);

    const clearDynamicVisuals = () => {
      while (markersGroup.children.length > 0) markersGroup.remove(markersGroup.children[0]);
      while (arcsGroup.children.length > 0) arcsGroup.remove(arcsGroup.children[0]);
      while (corridorsGroup.children.length > 0) corridorsGroup.remove(corridorsGroup.children[0]);
      while (physicalHubsGroup.children.length > 0) {
        physicalHubsGroup.remove(physicalHubsGroup.children[0]);
      }
      while (physicalEventsGroup.children.length > 0) {
        physicalEventsGroup.remove(physicalEventsGroup.children[0]);
      }
      for (const d of dynamicDisposables) d.dispose();
      dynamicDisposables.length = 0;
      markerEntries.length = 0;
      physicalEntries.length = 0;
      corridorMeshes.length = 0;
      arcMaterialEntries.length = 0;
      hitMeshes.length = 0;
    };

    const rebuildVisuals = (
      currentMarkers: GlobeDisplayMarker[],
      activeId: string,
      currentCorridors: readonly StrategicCorridor[],
      currentPhysicalMarkers: GlobePhysicalOverlayMarker[],
      currentAlerts: Record<string, CorridorAlertStatus>
    ) => {
      clearDynamicVisuals();

      const jakartaMarker = currentMarkers.find((m) => m.isJakartaOrigin);
      const jktLat = jakartaMarker?.lat ?? -6.2088;
      const jktLon = jakartaMarker?.lon ?? 106.8456;

      currentMarkers.forEach((marker, index) => {
        const basePos = latLonToVector3(marker.lat, marker.lon, EARTH_RADIUS * 1.006);
        const normal = basePos.clone().normalize();
        const isSelected = marker.id === activeId;
        const accentHex = marker.accentHexNum;

        const spikeHeight = marker.spikeHeight;
        const spikeGeo = new THREE.CylinderGeometry(
          isSelected ? 0.0042 : 0.0026,
          isSelected ? 0.0085 : 0.0058,
          spikeHeight,
          10
        );
        const spikeMat = new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: isSelected ? 0.95 : 0.78,
        });
        dynamicDisposables.push(spikeGeo, spikeMat);

        const spikeMesh = new THREE.Mesh(spikeGeo, spikeMat);
        spikeMesh.position.copy(basePos).addScaledVector(normal, spikeHeight * 0.5);
        spikeMesh.quaternion.setFromUnitVectors(UP_VECTOR, normal);
        markersGroup.add(spikeMesh);

        const tipPos = basePos.clone().addScaledVector(normal, spikeHeight + 0.004);
        const capMat = new THREE.MeshBasicMaterial({
          color: isSelected
            ? isEditorialLightRef.current
              ? 0x0d7680
              : 0x99f6e4
            : accentHex,
        });
        dynamicDisposables.push(capMat);
        const capMesh = new THREE.Mesh(capGeo, capMat);
        capMesh.position.copy(tipPos);
        if (isSelected) capMesh.scale.setScalar(1.35);
        markersGroup.add(capMesh);

        const rMatA = new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: isSelected ? 0.8 : marker.isPulsing ? 0.6 : 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const rMatB = new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        dynamicDisposables.push(rMatA, rMatB);

        const ringMeshA = new THREE.Mesh(pulseRingGeo, rMatA);
        ringMeshA.position.copy(basePos.clone().multiplyScalar(1.002));
        ringMeshA.lookAt(basePos.clone().multiplyScalar(2));
        markersGroup.add(ringMeshA);

        const ringMeshB = new THREE.Mesh(pulseRingGeo, rMatB);
        ringMeshB.position.copy(basePos.clone().multiplyScalar(1.003));
        ringMeshB.lookAt(basePos.clone().multiplyScalar(2));
        markersGroup.add(ringMeshB);

        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        dynamicDisposables.push(hitMat);
        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.copy(tipPos);
        hitMesh.userData = { markerId: marker.id };
        markersGroup.add(hitMesh);
        hitMeshes.push(hitMesh);

        markerEntries.push({
          id: marker.id,
          tipPos,
          basePos,
          ringMeshA,
          ringMeshB,
          isPulsing: marker.isPulsing,
        });

        if (!marker.isJakartaOrigin) {
          const curve = createGreatCircleArcCurve(marker.lat, marker.lon, jktLat, jktLon);
          const tubeRadius = isSelected ? 0.0052 : 0.003;
          const tubeGeo = new THREE.TubeGeometry(curve, 52, tubeRadius, 7, false);
          const cometMat = createCometArcMaterial(
            accentHex,
            isSelected,
            (index * 0.13) % 1,
            isEditorialLightRef.current
          );
          const defaultBaseOpacity = cometMat.uniforms.uBaseOpacity.value as number;
          dynamicDisposables.push(tubeGeo, cometMat);
          arcMaterialEntries.push({
            markerId: marker.id,
            mat: cometMat,
            defaultBaseOpacity,
          });
          arcsGroup.add(new THREE.Mesh(tubeGeo, cometMat));
        }
      });

      for (const corridor of currentCorridors) {
        const pts = interpolateGeoWaypoints(corridor.waypoints, EARTH_RADIUS * 1.0038, 7).map(
          (p) => new THREE.Vector3(p.x, p.y, p.z)
        );
        if (pts.length < 2) continue;

        const alertStatus = currentAlerts[corridor.id] ?? "normal";
        const colorHex = isEditorialLightRef.current
          ? alertStatus === "disrupted"
            ? 0x990f3d
            : alertStatus === "elevated"
              ? 0xb45309
              : corridor.kind === "digital_ai"
                ? 0x0d7680
                : corridor.kind === "commodity"
                  ? 0x0d6343
                  : 0x0f5499
          : alertStatus === "disrupted"
            ? 0xef4444
            : alertStatus === "elevated"
              ? 0xf59e0b
              : corridor.kind === "digital_ai"
                ? 0x2dd4bf
                : corridor.kind === "commodity"
                  ? 0x22c55e
                  : 0x38bdf8;

        const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.35);
        const tubeGeo = new THREE.TubeGeometry(
          curve,
          Math.max(24, pts.length * 2),
          alertStatus === "normal" ? 0.0029 : 0.0041,
          5,
          false
        );
        const baseOpacity =
          alertStatus === "disrupted" ? 0.78 : alertStatus === "elevated" ? 0.68 : 0.48;
        const tubeMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: baseOpacity,
          depthWrite: false,
        });
        dynamicDisposables.push(tubeGeo, tubeMat);
        corridorMeshes.push({ corridor, mat: tubeMat, baseOpacity });
        corridorsGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
      }

      for (const pm of currentPhysicalMarkers) {
        const isEvent = pm.kind === "event";
        const basePos = latLonToVector3(
          pm.lat,
          pm.lon,
          EARTH_RADIUS * (isEvent ? 1.012 : 1.008)
        );
        const targetGroup = isEvent ? physicalEventsGroup : physicalHubsGroup;

        const beaconMat = new THREE.MeshBasicMaterial({
          color: pm.accentHexNum,
          transparent: true,
          opacity: isEvent ? 0.94 : 0.85,
        });
        dynamicDisposables.push(beaconMat);
        const beaconMesh = new THREE.Mesh(
          isEvent ? physicalEventGeo : physicalDiamondGeo,
          beaconMat
        );
        beaconMesh.position.copy(basePos);
        beaconMesh.lookAt(basePos.clone().multiplyScalar(2));
        targetGroup.add(beaconMesh);

        let ringMesh: THREE.Mesh | undefined;
        if (isEvent || pm.severity !== "normal") {
          const ringMat = new THREE.MeshBasicMaterial({
            color: pm.accentHexNum,
            transparent: true,
            opacity: isEvent ? 0.7 : 0.42,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          dynamicDisposables.push(ringMat);
          ringMesh = new THREE.Mesh(pulseRingGeo, ringMat);
          ringMesh.position.copy(basePos.clone().multiplyScalar(0.996));
          ringMesh.lookAt(basePos.clone().multiplyScalar(2));
          targetGroup.add(ringMesh);
        }

        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        dynamicDisposables.push(hitMat);
        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.copy(basePos);
        hitMesh.scale.setScalar(0.75);
        hitMesh.userData = { markerId: pm.id };
        targetGroup.add(hitMesh);
        hitMeshes.push(hitMesh);

        physicalEntries.push({
          id: pm.id,
          kind: pm.kind,
          label: pm.label,
          secondaryText: pm.secondaryText,
          lat: pm.lat,
          lon: pm.lon,
          corridorId: pm.corridorId,
          hubId: pm.hubId,
          eventId: pm.eventId,
          severity: pm.severity,
          pos: basePos,
          ringMesh,
        });
      }
    };

    dynamicDataUpdaterRef.current = rebuildVisuals;
    rebuildVisuals(
      markersRef.current,
      activeMarkerIdRef.current,
      corridorsRef.current,
      physicalMarkersRef.current,
      corridorAlertsRef.current
    );
    const initialActive = markersRef.current.find((m) => m.id === activeMarkerIdRef.current);
    if (initialActive) {
      updateHighlightCountry(initialActive.isoNumeric);
    }

    let isDragging = false;
    let dragDistance = 0;
    let prevX = 0;
    let prevY = 0;
    const pointerNdc = new THREE.Vector2(0, 0);
    const pointerParallax = { targetX: 0, targetY: 0, curX: 0, curY: 0 };
    const raycaster = new THREE.Raycaster();

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      prevX = e.clientX;
      prevY = e.clientY;
      userInteractedAtRef.current = Date.now();
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerNdc.set(nx, ny);
      pointerParallax.targetX = nx * 0.11;
      pointerParallax.targetY = ny * 0.075;

      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        dragDistance += Math.hypot(dx, dy);
        prevX = e.clientX;
        prevY = e.clientY;

        targetRotRef.current.rotY += dx * 0.0065;
        targetRotRef.current.rotX = Math.max(
          -1.05,
          Math.min(1.05, targetRotRef.current.rotX + dy * 0.0055)
        );
        userInteractedAtRef.current = Date.now();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && dragDistance < 6) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.set(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        if (hits.length > 0) {
          const markerId = hits[0].object.userData?.markerId as string | undefined;
          if (markerId) handleSelectMarkerRef.current(markerId);
        }
      }
      isDragging = false;
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
    };

    const onPointerLeave = () => {
      pointerParallax.targetX = 0;
      pointerParallax.targetY = 0;
    };

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      targetZoomRef.current = Math.max(
        MIN_CAMERA_Z,
        Math.min(MAX_CAMERA_Z, targetZoomRef.current + e.deltaY * 0.002)
      );
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
      renderer.render(scene, camera);
    });
    resizeObserver.observe(container);

    let isVisible = true;
    let isTabVisible = !document.hidden;
    let rafId = 0;
    let lastFrameMs = performance.now();
    let elapsedSec = 0;
    let lastSunSyncMs = 0;
    let currentOffsetRatio = 0;
    let currentCartoMix = initialCartographyMix;

    const worldPosScratch = new THREE.Vector3();
    const camDirScratch = new THREE.Vector3();
    const normalScratch = new THREE.Vector3();
    const projScratch = new THREE.Vector3();
    const atlasBorderCol = new THREE.Color(0xfbfbfa);
    const cartoBorderCol = new THREE.Color(0x262a33);
    const atlasDotCol = new THREE.Color(0xeaf6f7);
    const cartoDotCol = new THREE.Color(0x1e5c64);

    const animate = () => {
      if (disposed || !isVisible || !isTabVisible) {
        rafId = 0;
        return;
      }

      rafId = window.requestAnimationFrame(animate);
      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      elapsedSec += dt;
      const elapsed = elapsedSec;
      const isReduced = reducedMotionRef.current;

      if (nowMs - lastSunSyncMs > 30_000) {
        lastSunSyncMs = nowMs;
        const s = computeSunDirectionLocal();
        earthMat.uniforms.uSunDirLocal.value.set(s.x, s.y, s.z).normalize();
      }
      const targetSolar = solarModeRef.current ? 1.0 : 0.0;
      earthMat.uniforms.uSolarMode.value +=
        (targetSolar - earthMat.uniforms.uSolarMode.value) * Math.min(1, dt * 6);

      if (isEditorialLightRef.current) {
        const targetCarto = visualThemeRef.current === "editorial-cartography" ? 1.0 : 0.0;
        currentCartoMix += (targetCarto - currentCartoMix) * Math.min(1, dt * 5.2);
        earthMat.uniforms.uCartographyMix.value = currentCartoMix;
        allBordersMat.color.copy(atlasBorderCol).lerp(cartoBorderCol, currentCartoMix);
        allBordersMat.opacity = 0.22 + currentCartoMix * 0.22;
        dotMatRef.color.copy(atlasDotCol).lerp(cartoDotCol, currentCartoMix);
        dotMatRef.opacity = 0.22 + currentCartoMix * 0.08;
        atmosMat.uniforms.uStrength.value = 0.28 - currentCartoMix * 0.14;
      }

      cloudsMesh.visible =
        showCloudsRef.current && (!isEditorialLightRef.current || currentCartoMix < 0.88);
      if (isEditorialLightRef.current && cloudsMat.map) {
        cloudsMat.opacity = 0.16 * (1 - currentCartoMix);
      }
      dotMatrixMesh.visible = showDotsRef.current;

      if (!isReduced && cloudsMesh.visible) {
        cloudsMesh.rotation.y += dt * 0.009;
      }

      const scrollP = isReduced ? 0 : Math.max(0, Math.min(1, scrollProgressRef?.current ?? 0));
      const idleMs = Date.now() - userInteractedAtRef.current;
      if (
        !isDragging &&
        !isReduced &&
        idleMs > 6500 &&
        scrollBehaviorRef.current !== "scrollytelling"
      ) {
        targetRotRef.current.rotY += dt * 0.055;
      }

      const isScrolly = scrollBehaviorRef.current === "scrollytelling";
      const desiredRotX = isScrolly
        ? targetRotRef.current.rotX + (scrollP - 0.5) * 0.14
        : targetRotRef.current.rotX + scrollP * 0.22;
      const desiredRotY = isScrolly
        ? targetRotRef.current.rotY + (scrollP - 0.5) * 0.12
        : targetRotRef.current.rotY + scrollP * 0.18;

      const rotDamping = isScrolly ? 4.8 : 6.5;
      globeGroup.rotation.x += (desiredRotX - globeGroup.rotation.x) * Math.min(1, dt * rotDamping);
      globeGroup.rotation.y +=
        shortestAngleDiff(globeGroup.rotation.y, desiredRotY) * Math.min(1, dt * rotDamping);

      pointerParallax.curX +=
        (pointerParallax.targetX - pointerParallax.curX) * Math.min(1, dt * 5);
      pointerParallax.curY +=
        (pointerParallax.targetY - pointerParallax.curY) * Math.min(1, dt * 5);

      const desiredZ = isScrolly
        ? targetZoomRef.current - Math.sin(scrollP * Math.PI) * 0.12
        : targetZoomRef.current + scrollP * 0.34;
      camera.position.z += (desiredZ - camera.position.z) * Math.min(1, dt * 5.5);
      camera.position.x = isReduced ? 0 : pointerParallax.curX;
      camera.position.y = isReduced ? 0 : pointerParallax.curY;
      camera.lookAt(0, 0, 0);

      const canvasW = renderer.domElement.clientWidth;
      const canvasH = renderer.domElement.clientHeight;
      const rawTargetOffset = canvasW >= 1024 ? (viewOffsetXRatioRef?.current ?? 0) : 0;
      currentOffsetRatio += (rawTargetOffset - currentOffsetRatio) * Math.min(1, dt * 4.8);
      if (canvasW > 0 && canvasH > 0) {
        if (Math.abs(currentOffsetRatio) > 0.0006) {
          camera.setViewOffset(
            canvasW,
            canvasH,
            currentOffsetRatio * canvasW,
            0,
            canvasW,
            canvasH
          );
        } else if (camera.view) {
          camera.clearViewOffset();
        }
      }

      if (starField.visible) {
        starField.rotation.y = elapsed * (isReduced ? 0 : 0.007) - pointerParallax.curX * 0.35;
        starField.rotation.x = pointerParallax.curY * 0.35;
      }
      orbitalRing.rotation.z = elapsed * (isReduced ? 0 : 0.035);

      const corridorsVisible = showCorridorsRef.current;
      const risksVisible = showPhysicalRisksRef.current;
      corridorsGroup.visible = corridorsVisible;
      physicalHubsGroup.visible = corridorsVisible;
      physicalEventsGroup.visible = risksVisible;

      const focusCorridorId = activeCorridorIdRef.current;
      const activeHubOrPin = activeMarkerIdRef.current;

      for (const cm of corridorMeshes) {
        let targetOpacity = cm.baseOpacity;
        if (focusCorridorId) {
          targetOpacity = cm.corridor.id === focusCorridorId ? 0.9 : 0.12;
        } else if (activeHubOrPin && activeHubOrPin !== "ID") {
          const isLinked =
            cm.corridor.linkedMarketHubIds.includes(activeHubOrPin as GlobalMarketId) ||
            cm.corridor.linkedNewsPinIds.includes(activeHubOrPin as GlobalNewsPinId);
          targetOpacity = isLinked ? Math.max(0.68, cm.baseOpacity) : 0.16;
        }
        cm.mat.opacity += (targetOpacity - cm.mat.opacity) * Math.min(1, dt * 8);
      }

      const shaderTime = isReduced ? 0.5 : elapsed;
      for (const arc of arcMaterialEntries) {
        arc.mat.uniforms.uTime.value = shaderTime;
        const targetBase = focusCorridorId
          ? 0.08
          : arc.markerId === activeHubOrPin
            ? arc.defaultBaseOpacity
            : activeHubOrPin && activeHubOrPin !== "ID"
              ? 0.11
              : arc.defaultBaseOpacity;
        arc.mat.uniforms.uBaseOpacity.value +=
          (targetBase - (arc.mat.uniforms.uBaseOpacity.value as number)) * Math.min(1, dt * 8);
      }

      for (const pe of physicalEntries) {
        if (!pe.ringMesh) continue;
        if (!isReduced) {
          const speed = pe.severity === "critical" ? 1.35 : 0.9;
          const wave = (((elapsed * speed + pe.pos.x) % 1) + 1) % 1;
          pe.ringMesh.scale.setScalar(1 + wave * 2.5);
          (pe.ringMesh.material as THREE.MeshBasicMaterial).opacity = (1 - wave) * 0.72;
        } else {
          pe.ringMesh.scale.setScalar(1.25);
          (pe.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.45;
        }
      }

      for (const m of markerEntries) {
        const isSel = m.id === activeMarkerIdRef.current;
        if (!isReduced && (m.isPulsing || isSel)) {
          const speed = isSel ? 1.15 : 0.85;
          const wA = (((elapsed * speed + m.basePos.x) % 1) + 1) % 1;
          const wB = (wA + 0.5) % 1;
          const maxScale = isSel ? 2.8 : 2.1;

          m.ringMeshA.scale.setScalar(1 + wA * maxScale);
          (m.ringMeshA.material as THREE.MeshBasicMaterial).opacity =
            (1 - wA) * (isSel ? 0.85 : 0.58);

          m.ringMeshB.scale.setScalar(1 + wB * maxScale);
          (m.ringMeshB.material as THREE.MeshBasicMaterial).opacity =
            (1 - wB) * (isSel ? 0.65 : 0.42);
        } else {
          m.ringMeshA.scale.setScalar(1.1);
          (m.ringMeshA.material as THREE.MeshBasicMaterial).opacity = 0.22;
          (m.ringMeshB.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      }

      renderer.render(scene, camera);

      globeGroup.updateMatrixWorld();

      interface ProjectedNode extends ScreenClusterInput {
        el: HTMLButtonElement;
        corridorId?: string;
        lat: number;
        lon: number;
      }

      const projectedNodes: ProjectedNode[] = [];

      for (const m of markerEntries) {
        const el = labelElsRef.current.get(m.id);
        if (!el) continue;

        worldPosScratch.copy(m.tipPos).applyMatrix4(globeGroup.matrixWorld);
        camDirScratch.copy(camera.position).sub(worldPosScratch).normalize();
        normalScratch.copy(worldPosScratch).normalize();
        const facing = normalScratch.dot(camDirScratch);

        if (facing > 0.16) {
          projScratch.copy(worldPosScratch).project(camera);
          const sx = (projScratch.x * 0.5 + 0.5) * canvasW;
          const sy = (-projScratch.y * 0.5 + 0.5) * canvasH;
          const fade = Math.min(1, (facing - 0.16) / 0.24);
          const meta = markersRef.current.find((item) => item.id === m.id);
          projectedNodes.push({
            id: m.id,
            el,
            x: sx,
            y: sy,
            fade,
            priority: m.id === activeMarkerIdRef.current ? 10 : 2 + facing,
            isSelected: m.id === activeMarkerIdRef.current,
            label: meta?.label ?? m.id,
            secondaryText: meta?.secondaryText ?? "",
            clusterCategory: "market",
            lat: meta?.lat ?? 0,
            lon: meta?.lon ?? 0,
          });
        } else {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
        }
      }

      interface OffscreenCandidate {
        id: string;
        label: string;
        lat: number;
        lon: number;
        corridorId?: string;
        eventId?: string;
        dx: number;
        dy: number;
        priority: number;
      }
      const offscreenCandidates: OffscreenCandidate[] = [];

      for (const pe of physicalEntries) {
        const el = labelElsRef.current.get(pe.id);
        if (!el) continue;
        const shouldShowLayer = pe.kind === "event" ? risksVisible : corridorsVisible;
        if (!shouldShowLayer) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          continue;
        }

        worldPosScratch.copy(pe.pos).applyMatrix4(globeGroup.matrixWorld);
        camDirScratch.copy(camera.position).sub(worldPosScratch).normalize();
        normalScratch.copy(worldPosScratch).normalize();
        const facing = normalScratch.dot(camDirScratch);
        const isFocusedCorridor = Boolean(focusCorridorId && pe.corridorId === focusCorridorId);
        const isSelectedHub = Boolean(
          selectedPhysicalHubIdRef.current && pe.hubId === selectedPhysicalHubIdRef.current
        );
        const isSelectedEvent = Boolean(
          selectedEventIdRef.current && pe.eventId === selectedEventIdRef.current
        );

        projScratch.copy(worldPosScratch).project(camera);
        const sx = (projScratch.x * 0.5 + 0.5) * canvasW;
        const sy = (-projScratch.y * 0.5 + 0.5) * canvasH;
        const inCanvas = sx >= 24 && sx <= canvasW - 24 && sy >= 24 && sy <= canvasH - 24;

        if (facing > 0.16 && inCanvas) {
          const fade = Math.min(1, (facing - 0.16) / 0.24);
          projectedNodes.push({
            id: pe.id,
            el,
            x: sx,
            y: sy,
            fade,
            priority:
              isSelectedEvent || isSelectedHub
                ? 9
                : isFocusedCorridor
                  ? 7.2
                  : pe.kind === "event"
                    ? pe.severity === "critical"
                      ? 7
                      : 5.5
                    : 1 + facing,
            isSelected: isSelectedEvent || isSelectedHub,
            label: pe.label,
            secondaryText: pe.secondaryText,
            clusterCategory: pe.kind === "event" ? "event" : "physical",
            corridorId: pe.corridorId,
            lat: pe.lat,
            lon: pe.lon,
          });
        } else {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          const isImportantOffscreen =
            isSelectedEvent ||
            isFocusedCorridor ||
            (pe.kind === "event" && pe.severity !== "normal") ||
            pe.id === "hub:selat_hormuz_choke" ||
            pe.id === "hub:selat_malaka_choke";
          if (isImportantOffscreen) {
            const rawDx = sx - canvasW * 0.5;
            const rawDy = sy - canvasH * 0.5;
            const flip = projScratch.z > 1 || facing <= 0 ? -1 : 1;
            offscreenCandidates.push({
              id: pe.id,
              label: pe.label,
              lat: pe.lat,
              lon: pe.lon,
              corridorId: pe.corridorId,
              eventId: pe.eventId,
              dx: rawDx * flip,
              dy: rawDy * flip,
              priority: isSelectedEvent || isFocusedCorridor ? 10 : pe.kind === "event" ? 8 : 4,
            });
          }
        }
      }

      const zoomFactor = Math.max(
        0,
        Math.min(1, (camera.position.z - MIN_CAMERA_Z) / (MAX_CAMERA_Z - MIN_CAMERA_Z))
      );
      const minTopY = canvasW < 440 ? 66 : 46;
      const rightColumnReserve =
        seamlessRef.current && currentOffsetRatio > 0.05 && canvasW >= 1024;
      const labelMaxX = rightColumnReserve
        ? Math.round(canvasW * 0.525)
        : Math.max(120, canvasW - 16);
      const clusterThresholdPx = (seamlessRef.current ? 46 : 34) + zoomFactor * 52;
      const clustered = clusterScreenMarkers(projectedNodes, {
        thresholdPx: clusterThresholdPx,
        minDx: 88,
        minDy: 26,
        separationPasses: 8,
        useEstimatedWidths: true,
        bounds: {
          minX: 16,
          maxX: labelMaxX,
          minY: minTopY,
          maxY: Math.max(minTopY + 40, canvasH - 46),
        },
      });
      let clusterPoolIdx = 0;

      for (const item of clustered) {
        const halfPill = (item.estimatedWidth ?? 88) * 0.5;
        const cx = Math.max(
          16 + halfPill,
          Math.min(Math.max(16 + halfPill, labelMaxX - halfPill), item.x)
        );
        const cy = Math.max(minTopY, Math.min(canvasH - 48, item.y));

        if (!item.isCluster) {
          const node = item.primary;
          node.el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(
            1
          )}px, 0) translate(-50%, -118%)`;
          node.el.style.opacity = item.fade.toFixed(2);
          node.el.style.pointerEvents = "auto";
        } else {
          for (const member of item.members) {
            member.el.style.opacity = "0";
            member.el.style.pointerEvents = "none";
          }
          const clusterBtn = clusterPoolRef.current[clusterPoolIdx];
          if (clusterBtn) {
            clusterPoolIdx += 1;
            const avgLat =
              item.members.reduce((sum, m) => sum + m.lat, 0) / item.members.length;
            const avgLon =
              item.members.reduce((sum, m) => sum + m.lon, 0) / item.members.length;
            clusterBtn.dataset.lat = avgLat.toFixed(4);
            clusterBtn.dataset.lon = avgLon.toFixed(4);
            const titleEl = clusterBtn.querySelector<HTMLElement>("[data-cluster-title]");
            const countEl = clusterBtn.querySelector<HTMLElement>("[data-cluster-count]");
            if (titleEl) titleEl.textContent = item.label;
            if (countEl) countEl.textContent = item.secondaryText;
            clusterBtn.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(
              1
            )}px, 0) translate(-50%, -118%)`;
            clusterBtn.style.opacity = item.fade.toFixed(2);
            clusterBtn.style.pointerEvents = "auto";
          }
        }
      }

      for (let i = clusterPoolIdx; i < MAX_CLUSTER_PILLS; i += 1) {
        const btn = clusterPoolRef.current[i];
        if (btn) {
          btn.style.opacity = "0";
          btn.style.pointerEvents = "none";
        }
      }

      offscreenCandidates.sort((a, b) => b.priority - a.priority);
      const maxOffscreen = seamlessRef.current ? 2 : MAX_OFFSCREEN_BADGES;
      let offIdx = 0;
      for (const cand of offscreenCandidates) {
        if (offIdx >= maxOffscreen) break;
        const badgeBtn = offscreenPoolRef.current[offIdx];
        if (!badgeBtn) continue;
        offIdx += 1;

        const norm = Math.hypot(cand.dx, cand.dy) || 1;
        const ux = cand.dx / norm;
        const uy = cand.dy / norm;
        const halfW = Math.max(80, canvasW * 0.5 - 64);
        const halfH = Math.max(70, canvasH * 0.5 - 58);
        const tX = Math.abs(ux) > 0.001 ? halfW / Math.abs(ux) : 1e6;
        const tY = Math.abs(uy) > 0.001 ? halfH / Math.abs(uy) : 1e6;
        const edgeDist = Math.min(tX, tY);
        const bx = Math.max(64, Math.min(canvasW - 64, canvasW * 0.5 + ux * edgeDist));
        const by = Math.max(minTopY + 8, Math.min(canvasH - 54, canvasH * 0.5 + uy * edgeDist));
        const dirGlyph = computeOffscreenBadgeDirection(ux, uy);

        badgeBtn.dataset.lat = cand.lat.toFixed(4);
        badgeBtn.dataset.lon = cand.lon.toFixed(4);
        badgeBtn.dataset.corridorId = cand.corridorId ?? "";
        badgeBtn.dataset.eventId = cand.eventId ?? "";
        const arrowEl = badgeBtn.querySelector<HTMLElement>("[data-offscreen-arrow]");
        const textEl = badgeBtn.querySelector<HTMLElement>("[data-offscreen-label]");
        if (arrowEl) arrowEl.textContent = dirGlyph;
        if (textEl) textEl.textContent = cand.label;
        badgeBtn.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(
          1
        )}px, 0) translate(-50%, -50%)`;
        badgeBtn.style.opacity = "0.92";
        badgeBtn.style.pointerEvents = "auto";
      }

      for (let i = offIdx; i < MAX_OFFSCREEN_BADGES; i += 1) {
        const badgeBtn = offscreenPoolRef.current[i];
        if (badgeBtn) {
          badgeBtn.style.opacity = "0";
          badgeBtn.style.pointerEvents = "none";
        }
      }
    };

    const startLoop = () => {
      if (!disposed && isVisible && isTabVisible && rafId === 0) {
        lastFrameMs = performance.now();
        animate();
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
        if (isVisible) startLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
      if (isTabVisible) startLoop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    startLoop();

    return () => {
      disposed = true;
      highlightUpdaterRef.current = null;
      dynamicDataUpdaterRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      io.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      renderer.domElement.removeEventListener("wheel", onWheel);

      clearDynamicVisuals();
      earthGeo.dispose();
      earthMat.dispose();
      cloudsGeo.dispose();
      cloudsMat.dispose();
      fallbacks.dayTex.dispose();
      fallbacks.nightTex.dispose();
      fallbacks.topoTex.dispose();
      for (const t of loadedTextures) t.dispose();
      dotMatrixMesh.geometry.dispose();
      (dotMatrixMesh.material as THREE.Material).dispose();
      allBordersGeo.dispose();
      allBordersMat.dispose();
      highlightMat.dispose();
      if (highlightLines) highlightLines.geometry.dispose();
      atmosGeo.dispose();
      atmosMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      capGeo.dispose();
      hitGeo.dispose();
      pulseRingGeo.dispose();
      physicalDiamondGeo.dispose();
      physicalEventGeo.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [countryFeatures, scrollProgressRef, viewOffsetXRatioRef]);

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
