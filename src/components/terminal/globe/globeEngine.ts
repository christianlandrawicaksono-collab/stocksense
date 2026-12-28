"use client";

import type React from "react";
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

export interface GlobeBinding {
  labelElsRef: React.MutableRefObject<Map<string, HTMLButtonElement>>;
  clusterPoolRef: React.MutableRefObject<(HTMLButtonElement | null)[]>;
  offscreenPoolRef: React.MutableRefObject<(HTMLButtonElement | null)[]>;
  markersRef: React.MutableRefObject<GlobeDisplayMarker[]>;
  corridorsRef: React.MutableRefObject<readonly StrategicCorridor[]>;
  corridorAlertsRef: React.MutableRefObject<Record<string, CorridorAlertStatus>>;
  physicalMarkersRef: React.MutableRefObject<GlobePhysicalOverlayMarker[]>;
  activeCorridorIdRef: React.MutableRefObject<string | null>;
  selectedPhysicalHubIdRef: React.MutableRefObject<string | null>;
  selectedEventIdRef: React.MutableRefObject<string | null>;
  activeMarkerIdRef: React.MutableRefObject<string>;
  reducedMotionRef: React.MutableRefObject<boolean>;
  cameraZoomBiasRef: React.MutableRefObject<number>;
  scrollBehaviorRef: React.MutableRefObject<"pullback" | "scrollytelling">;
  scrollProgressRef?: React.RefObject<number>;
  viewOffsetXRatioRef?: React.RefObject<number>;
  viewOffsetYRatioRef?: React.RefObject<number>;
  visualThemeRef: React.MutableRefObject<GlobeVisualTheme>;
  isEditorialLightRef: React.MutableRefObject<boolean>;
  seamlessRef: React.MutableRefObject<boolean>;
  solarModeRef: React.MutableRefObject<boolean>;
  showCloudsRef: React.MutableRefObject<boolean>;
  showDotsRef: React.MutableRefObject<boolean>;
  showCorridorsRef: React.MutableRefObject<boolean>;
  showPhysicalRisksRef: React.MutableRefObject<boolean>;
  handleSelectMarkerRef: React.MutableRefObject<(id: string) => void>;
  targetRotRef: React.MutableRefObject<{ rotX: number; rotY: number }>;
  targetZoomRef: React.MutableRefObject<number>;
  userInteractedAtRef: React.MutableRefObject<number>;
  onContextLost: () => void;
}

const ATLAS_BORDER_COL = new THREE.Color(0xfbfbfa);
const CARTO_BORDER_COL = new THREE.Color(0x262a33);
const ATLAS_DOT_COL = new THREE.Color(0xeaf6f7);
const CARTO_DOT_COL = new THREE.Color(0x1e5c64);

/**
 * Persistent WebGL Engine untuk WorldGlobe3D:
 * - Mempertahankan 1 WebGLRenderer, 4 tekstur NASA, shader program, & geometri Fibonacci dots
 *   ketika berpindah antara Mode Berita <-> Terminal melalui DOM reparenting (appendChild).
 * - Menghentikan RAF & listener otomatis saat detached (Mode Canvas / Global Deck terlipat).
 */
export class PersistentGlobeEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private globeGroup!: THREE.Group;
  private starField!: THREE.Points;
  private shadowMesh!: THREE.Mesh;
  private shadowMat!: THREE.MeshBasicMaterial;
  private shadowTex!: THREE.CanvasTexture;
  private earthGeo!: THREE.SphereGeometry;
  private earthMat!: THREE.ShaderMaterial;
  private cloudsGeo!: THREE.SphereGeometry;
  private cloudsMesh!: THREE.Mesh;
  private cloudsMat!: THREE.MeshBasicMaterial;
  private dotMatrixMesh!: THREE.InstancedMesh;
  private dotMatRef!: THREE.MeshBasicMaterial;
  private allBordersGeo!: THREE.BufferGeometry;
  private allBordersMat!: THREE.LineBasicMaterial;
  private highlightMat!: THREE.LineBasicMaterial;
  private highlightLines: THREE.LineSegments | null = null;
  private atmosGeo!: THREE.SphereGeometry;
  private atmosMat!: THREE.ShaderMaterial;
  private ringGeo!: THREE.RingGeometry;
  private ringMat!: THREE.MeshBasicMaterial;
  private orbitalRing!: THREE.Mesh;
  private starGeo!: THREE.BufferGeometry;
  private starMat!: THREE.PointsMaterial;
  private shadowGeo!: THREE.PlaneGeometry;

  private fallbacks!: ReturnType<typeof createFallbackTextures>;
  private loadedTextures: THREE.Texture[] = [];
  private hasCloudsTexture = false;
  private countryFeatures = extractCountryFeatures();

  private markersGroup = new THREE.Group();
  private arcsGroup = new THREE.Group();
  private corridorsGroup = new THREE.Group();
  private physicalHubsGroup = new THREE.Group();
  private physicalEventsGroup = new THREE.Group();

  private capGeo!: THREE.SphereGeometry;
  private hitGeo!: THREE.SphereGeometry;
  private pulseRingGeo!: THREE.RingGeometry;
  private physicalDiamondGeo!: THREE.OctahedronGeometry;
  private physicalEventGeo!: THREE.OctahedronGeometry;

  private markerEntries: MarkerEntry[] = [];
  private physicalEntries: PhysicalEntry[] = [];
  private corridorMeshes: CorridorMeshEntry[] = [];
  private arcMaterialEntries: ArcMaterialEntry[] = [];
  private dynamicDisposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  private hitMeshes: THREE.Mesh[] = [];

  private initialized = false;
  private contextLost = false;
  private activeToken = 0;
  private activeContainer: HTMLElement | null = null;
  private activeBinding: GlobeBinding | null = null;
  private cleanupAttachment: (() => void) | null = null;
  private rafId = 0;
  private currentOffsetRatio = 0;
  private currentOffsetYRatio = 0;
  private currentCartoMix = 0;
  private elapsedSec = 0;
  private lastSunSyncMs = 0;

  private worldPosScratch = new THREE.Vector3();
  private camDirScratch = new THREE.Vector3();
  private normalScratch = new THREE.Vector3();
  private projScratch = new THREE.Vector3();

  private ensureInitialized(): boolean {
    if (this.initialized && this.renderer && !this.contextLost) {
      return true;
    }

    if (this.contextLost) {
      this.disposeGpuResources();
      this.contextLost = false;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return false;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.addEventListener("webglcontextlost", this.handleWebglContextLost);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 30);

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
    scene.add(starField);

    // Editorial paper drop shadow disc
    const shadowTex = createPaperShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(2.58, 2.58);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.0,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.set(0.06, -0.14, -0.45);
    shadowMesh.visible = false;
    scene.add(shadowMesh);

    const globeGroup = new THREE.Group();
    globeGroup.rotation.order = "XYZ";
    scene.add(globeGroup);

    const fallbacks = createFallbackTextures(this.countryFeatures);
    const sunInit = computeSunDirectionLocal();
    const sunVec = new THREE.Vector3(sunInit.x, sunInit.y, sunInit.z).normalize();

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 80, 80);
    const earthMat = createOrbitalEarthMaterial(
      fallbacks.dayTex,
      fallbacks.nightTex,
      fallbacks.topoTex,
      sunVec,
      false,
      0.0
    );
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);

    const cloudsGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.012, 64, 64);
    const cloudsMat = new THREE.MeshBasicMaterial({
      color: 0xd8f3ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
    globeGroup.add(cloudsMesh);

    const dotMatrixMesh = buildContinentalDotMatrix(this.countryFeatures, EARTH_RADIUS * 1.0035);
    const dotMatRef = dotMatrixMesh.material as THREE.MeshBasicMaterial;
    globeGroup.add(dotMatrixMesh);

    const allBordersGeo = buildCountryBorderGeometry(this.countryFeatures, EARTH_RADIUS * 1.0025);
    const allBordersMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.11,
    });
    const allBordersLines = new THREE.LineSegments(allBordersGeo, allBordersMat);
    globeGroup.add(allBordersLines);

    const highlightMat = new THREE.LineBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.96,
    });

    const atmosGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.055, 64, 64);
    const atmosMat = createThinAtmosphereMaterial(false);
    const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
    scene.add(atmosMesh);

    const ringGeo = new THREE.RingGeometry(EARTH_RADIUS * 1.19, EARTH_RADIUS * 1.193, 128);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.09,
      side: THREE.DoubleSide,
    });
    const orbitalRing = new THREE.Mesh(ringGeo, ringMat);
    orbitalRing.rotation.x = Math.PI / 2 - 0.2;
    orbitalRing.rotation.y = 0.24;
    scene.add(orbitalRing);

    globeGroup.add(this.corridorsGroup);
    globeGroup.add(this.physicalHubsGroup);
    globeGroup.add(this.physicalEventsGroup);
    globeGroup.add(this.markersGroup);
    globeGroup.add(this.arcsGroup);

    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.globeGroup = globeGroup;
    this.starField = starField;
    this.starGeo = starGeo;
    this.starMat = starMat;
    this.shadowMesh = shadowMesh;
    this.shadowGeo = shadowGeo;
    this.shadowMat = shadowMat;
    this.shadowTex = shadowTex;
    this.earthGeo = earthGeo;
    this.earthMat = earthMat;
    this.cloudsGeo = cloudsGeo;
    this.cloudsMesh = cloudsMesh;
    this.cloudsMat = cloudsMat;
    this.dotMatrixMesh = dotMatrixMesh;
    this.dotMatRef = dotMatRef;
    this.allBordersGeo = allBordersGeo;
    this.allBordersMat = allBordersMat;
    this.highlightMat = highlightMat;
    this.atmosGeo = atmosGeo;
    this.atmosMat = atmosMat;
    this.ringGeo = ringGeo;
    this.ringMat = ringMat;
    this.orbitalRing = orbitalRing;
    this.fallbacks = fallbacks;
    this.hasCloudsTexture = false;
    this.capGeo = new THREE.SphereGeometry(0.011, 14, 14);
    this.hitGeo = new THREE.SphereGeometry(0.072, 12, 12);
    this.pulseRingGeo = new THREE.RingGeometry(0.018, 0.026, 28);
    this.physicalDiamondGeo = new THREE.OctahedronGeometry(0.0115, 0);
    this.physicalEventGeo = new THREE.OctahedronGeometry(0.0145, 0);

    this.loadNasaTextures(renderer);
    this.initialized = true;
    return true;
  }

  private loadNasaTextures(renderer: THREE.WebGLRenderer) {
    const loader = new THREE.TextureLoader();
    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const loadTex = (url: string, isColor: boolean, onReady: (tex: THREE.Texture) => void) => {
      loader.load(
        url,
        (tex) => {
          if (!this.initialized || this.renderer !== renderer) {
            tex.dispose();
            return;
          }
          if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = maxAnisotropy;
          this.loadedTextures.push(tex);
          onReady(tex);
        },
        undefined,
        () => {}
      );
    };

    loadTex("/textures/earth-day.jpg", true, (tex) => {
      this.earthMat.uniforms.uDayMap.value = tex;
    });
    loadTex("/textures/earth-night.jpg", false, (tex) => {
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      this.earthMat.uniforms.uNightMap.value = tex;
    });
    loadTex("/textures/earth-topology.png", false, (tex) => {
      this.earthMat.uniforms.uTopoMap.value = tex;
    });
    loadTex("/textures/earth-clouds.png", false, (tex) => {
      this.hasCloudsTexture = true;
      this.cloudsMat.alphaMap = tex;
      this.cloudsMat.map = tex;
      const isEd = this.activeBinding?.isEditorialLightRef.current ?? false;
      this.cloudsMat.opacity = isEd ? 0.16 * (1 - this.currentCartoMix) : 0.16;
      this.cloudsMat.needsUpdate = true;
    });
  }

  private handleWebglContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    const binding = this.activeBinding;
    this.detach(this.activeToken);
    binding?.onContextLost();
  };

  private clearDynamicVisuals() {
    while (this.markersGroup.children.length > 0) {
      this.markersGroup.remove(this.markersGroup.children[0]);
    }
    while (this.arcsGroup.children.length > 0) {
      this.arcsGroup.remove(this.arcsGroup.children[0]);
    }
    while (this.corridorsGroup.children.length > 0) {
      this.corridorsGroup.remove(this.corridorsGroup.children[0]);
    }
    while (this.physicalHubsGroup.children.length > 0) {
      this.physicalHubsGroup.remove(this.physicalHubsGroup.children[0]);
    }
    while (this.physicalEventsGroup.children.length > 0) {
      this.physicalEventsGroup.remove(this.physicalEventsGroup.children[0]);
    }
    for (const d of this.dynamicDisposables) d.dispose();
    this.dynamicDisposables.length = 0;
    this.markerEntries.length = 0;
    this.physicalEntries.length = 0;
    this.corridorMeshes.length = 0;
    this.arcMaterialEntries.length = 0;
    this.hitMeshes.length = 0;
  }

  public syncTheme(visualTheme: GlobeVisualTheme, isEditorialLight: boolean, snapMix: boolean = false) {
    if (!this.initialized) return;
    const targetCarto = visualTheme === "editorial-cartography" ? 1.0 : 0.0;
    if (snapMix || !isEditorialLight) {
      this.currentCartoMix = targetCarto;
    }

    this.starField.visible = !isEditorialLight;
    this.shadowMesh.visible = isEditorialLight;
    this.shadowMat.opacity = isEditorialLight ? 0.95 : 0.0;

    this.earthMat.uniforms.uLightEditorial.value = isEditorialLight ? 1.0 : 0.0;
    this.earthMat.uniforms.uCartographyMix.value = this.currentCartoMix;

    this.cloudsMat.color.setHex(isEditorialLight ? 0xffffff : 0xd8f3ff);
    if (this.hasCloudsTexture) {
      this.cloudsMat.opacity = isEditorialLight ? 0.16 * (1 - this.currentCartoMix) : 0.16;
    }

    const nextDotBlending = isEditorialLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (this.dotMatRef.blending !== nextDotBlending) {
      this.dotMatRef.blending = nextDotBlending;
      this.dotMatRef.needsUpdate = true;
    }
    if (isEditorialLight) {
      this.dotMatRef.color.copy(ATLAS_DOT_COL).lerp(CARTO_DOT_COL, this.currentCartoMix);
      this.dotMatRef.opacity = 0.22 + this.currentCartoMix * 0.08;
      this.allBordersMat.color.copy(ATLAS_BORDER_COL).lerp(CARTO_BORDER_COL, this.currentCartoMix);
      this.allBordersMat.opacity = 0.22 + this.currentCartoMix * 0.22;
    } else {
      this.dotMatRef.color.setHex(0x5eead4);
      this.dotMatRef.opacity = 0.34;
      this.allBordersMat.color.setHex(0x38bdf8);
      this.allBordersMat.opacity = 0.11;
    }

    this.highlightMat.color.setHex(isEditorialLight ? 0x0d7680 : 0x5eead4);

    const nextAtmosBlending = isEditorialLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (this.atmosMat.blending !== nextAtmosBlending) {
      this.atmosMat.blending = nextAtmosBlending;
      this.atmosMat.needsUpdate = true;
    }
    (this.atmosMat.uniforms.uColorInner.value as THREE.Color).set(
      isEditorialLight ? "#0D7680" : "#2DD4BF"
    );
    (this.atmosMat.uniforms.uColorOuter.value as THREE.Color).set(
      isEditorialLight ? "#7EBAC6" : "#38BDF8"
    );
    this.atmosMat.uniforms.uStrength.value = isEditorialLight
      ? 0.28 - this.currentCartoMix * 0.14
      : 0.85;

    this.ringMat.color.setHex(isEditorialLight ? 0x1d1f23 : 0x2dd4bf);
    this.ringMat.opacity = isEditorialLight ? 0.11 : 0.09;
  }

  public updateHighlightCountry(isoNumeric: string) {
    if (!this.initialized) return;
    if (this.highlightLines) {
      this.globeGroup.remove(this.highlightLines);
      this.highlightLines.geometry.dispose();
      this.highlightLines = null;
    }
    const matched = this.countryFeatures.filter(
      (f) => String(f.id ?? "").padStart(3, "0") === isoNumeric
    );
    if (matched.length === 0) return;
    const geo = buildCountryBorderGeometry(matched, EARTH_RADIUS * 1.006);
    this.highlightLines = new THREE.LineSegments(geo, this.highlightMat);
    this.globeGroup.add(this.highlightLines);
  }

  public rebuildVisuals(
    currentMarkers: GlobeDisplayMarker[],
    activeId: string,
    currentCorridors: readonly StrategicCorridor[],
    currentPhysicalMarkers: GlobePhysicalOverlayMarker[],
    currentAlerts: Record<string, CorridorAlertStatus>
  ) {
    if (!this.initialized) return;
    this.clearDynamicVisuals();

    const isEditorialLight = this.activeBinding?.isEditorialLightRef.current ?? false;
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
      this.dynamicDisposables.push(spikeGeo, spikeMat);

      const spikeMesh = new THREE.Mesh(spikeGeo, spikeMat);
      spikeMesh.position.copy(basePos).addScaledVector(normal, spikeHeight * 0.5);
      spikeMesh.quaternion.setFromUnitVectors(UP_VECTOR, normal);
      this.markersGroup.add(spikeMesh);

      const tipPos = basePos.clone().addScaledVector(normal, spikeHeight + 0.004);
      const capMat = new THREE.MeshBasicMaterial({
        color: isSelected ? (isEditorialLight ? 0x0d7680 : 0x99f6e4) : accentHex,
      });
      this.dynamicDisposables.push(capMat);
      const capMesh = new THREE.Mesh(this.capGeo, capMat);
      capMesh.position.copy(tipPos);
      if (isSelected) capMesh.scale.setScalar(1.35);
      this.markersGroup.add(capMesh);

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
      this.dynamicDisposables.push(rMatA, rMatB);

      const ringMeshA = new THREE.Mesh(this.pulseRingGeo, rMatA);
      ringMeshA.position.copy(basePos.clone().multiplyScalar(1.002));
      ringMeshA.lookAt(basePos.clone().multiplyScalar(2));
      this.markersGroup.add(ringMeshA);

      const ringMeshB = new THREE.Mesh(this.pulseRingGeo, rMatB);
      ringMeshB.position.copy(basePos.clone().multiplyScalar(1.003));
      ringMeshB.lookAt(basePos.clone().multiplyScalar(2));
      this.markersGroup.add(ringMeshB);

      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      this.dynamicDisposables.push(hitMat);
      const hitMesh = new THREE.Mesh(this.hitGeo, hitMat);
      hitMesh.position.copy(tipPos);
      hitMesh.userData = { markerId: marker.id };
      this.markersGroup.add(hitMesh);
      this.hitMeshes.push(hitMesh);

      this.markerEntries.push({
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
          isEditorialLight
        );
        const defaultBaseOpacity = cometMat.uniforms.uBaseOpacity.value as number;
        this.dynamicDisposables.push(tubeGeo, cometMat);
        this.arcMaterialEntries.push({
          markerId: marker.id,
          mat: cometMat,
          defaultBaseOpacity,
        });
        this.arcsGroup.add(new THREE.Mesh(tubeGeo, cometMat));
      }
    });

    for (const corridor of currentCorridors) {
      const pts = interpolateGeoWaypoints(corridor.waypoints, EARTH_RADIUS * 1.0038, 7).map(
        (p) => new THREE.Vector3(p.x, p.y, p.z)
      );
      if (pts.length < 2) continue;

      const alertStatus = currentAlerts[corridor.id] ?? "normal";
      const colorHex = isEditorialLight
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
      this.dynamicDisposables.push(tubeGeo, tubeMat);
      this.corridorMeshes.push({ corridor, mat: tubeMat, baseOpacity });
      this.corridorsGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
    }

    for (const pm of currentPhysicalMarkers) {
      const isEvent = pm.kind === "event";
      const basePos = latLonToVector3(
        pm.lat,
        pm.lon,
        EARTH_RADIUS * (isEvent ? 1.012 : 1.008)
      );
      const targetGroup = isEvent ? this.physicalEventsGroup : this.physicalHubsGroup;

      const beaconMat = new THREE.MeshBasicMaterial({
        color: pm.accentHexNum,
        transparent: true,
        opacity: isEvent ? 0.94 : 0.85,
      });
      this.dynamicDisposables.push(beaconMat);
      const beaconMesh = new THREE.Mesh(
        isEvent ? this.physicalEventGeo : this.physicalDiamondGeo,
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
        this.dynamicDisposables.push(ringMat);
        ringMesh = new THREE.Mesh(this.pulseRingGeo, ringMat);
        ringMesh.position.copy(basePos.clone().multiplyScalar(0.996));
        ringMesh.lookAt(basePos.clone().multiplyScalar(2));
        targetGroup.add(ringMesh);
      }

      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      this.dynamicDisposables.push(hitMat);
      const hitMesh = new THREE.Mesh(this.hitGeo, hitMat);
      hitMesh.position.copy(basePos);
      hitMesh.scale.setScalar(0.75);
      hitMesh.userData = { markerId: pm.id };
      targetGroup.add(hitMesh);
      this.hitMeshes.push(hitMesh);

      this.physicalEntries.push({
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
  }

  public attach(container: HTMLElement, binding: GlobeBinding): number | null {
    if (!this.ensureInitialized() || !this.renderer) {
      return null;
    }

    if (this.cleanupAttachment) {
      this.cleanupAttachment();
      this.cleanupAttachment = null;
    }

    const token = ++this.activeToken;
    this.activeContainer = container;
    this.activeBinding = binding;

    const renderer = this.renderer;
    const initWidth = Math.max(280, container.clientWidth);
    const initHeight = Math.max(320, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initWidth, initHeight);
    if (renderer.domElement.parentNode !== container) {
      container.appendChild(renderer.domElement);
    }

    const initCameraZ = Math.max(
      MIN_CAMERA_Z,
      Math.min(
        MAX_CAMERA_Z,
        (initWidth < 460 ? MOBILE_CAMERA_Z : BASE_CAMERA_Z) + binding.cameraZoomBiasRef.current
      )
    );
    binding.targetZoomRef.current = initCameraZ;
    this.camera.aspect = initWidth / initHeight;
    this.camera.position.set(0, 0, initCameraZ);
    const initOffsetX = initWidth >= 1024 ? (binding.viewOffsetXRatioRef?.current ?? 0) : 0;
    const initOffsetY = initWidth >= 1024 ? (binding.viewOffsetYRatioRef?.current ?? 0) : 0;
    this.currentOffsetRatio = initOffsetX;
    this.currentOffsetYRatio = initOffsetY;
    if (Math.abs(initOffsetX) > 0.0006 || Math.abs(initOffsetY) > 0.0006) {
      this.camera.setViewOffset(
        initWidth,
        initHeight,
        initOffsetX * initWidth,
        initOffsetY * initHeight,
        initWidth,
        initHeight
      );
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();

    this.globeGroup.rotation.x = binding.targetRotRef.current.rotX;
    this.globeGroup.rotation.y = binding.targetRotRef.current.rotY;

    this.syncTheme(binding.visualThemeRef.current, binding.isEditorialLightRef.current, true);
    this.rebuildVisuals(
      binding.markersRef.current,
      binding.activeMarkerIdRef.current,
      binding.corridorsRef.current,
      binding.physicalMarkersRef.current,
      binding.corridorAlertsRef.current
    );
    const initialActive = binding.markersRef.current.find(
      (m) => m.id === binding.activeMarkerIdRef.current
    );
    if (initialActive) {
      this.updateHighlightCountry(initialActive.isoNumeric);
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
      binding.userInteractedAtRef.current = Date.now();
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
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

        binding.targetRotRef.current.rotY += dx * 0.0065;
        binding.targetRotRef.current.rotX = Math.max(
          -1.05,
          Math.min(1.05, binding.targetRotRef.current.rotX + dy * 0.0055)
        );
        binding.userInteractedAtRef.current = Date.now();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && dragDistance < 6) {
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          pointerNdc.set(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          raycaster.setFromCamera(pointerNdc, this.camera);
          const hits = raycaster.intersectObjects(this.hitMeshes, false);
          if (hits.length > 0) {
            const markerId = hits[0].object.userData?.markerId as string | undefined;
            if (markerId) binding.handleSelectMarkerRef.current(markerId);
          }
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
      binding.targetZoomRef.current = Math.max(
        MIN_CAMERA_Z,
        Math.min(MAX_CAMERA_Z, binding.targetZoomRef.current + e.deltaY * 0.002)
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
      this.camera.aspect = rect.width / rect.height;
      if (
        rect.width >= 1024 &&
        (Math.abs(this.currentOffsetRatio) > 0.0006 || Math.abs(this.currentOffsetYRatio) > 0.0006)
      ) {
        this.camera.setViewOffset(
          rect.width,
          rect.height,
          this.currentOffsetRatio * rect.width,
          this.currentOffsetYRatio * rect.height,
          rect.width,
          rect.height
        );
      } else if (this.camera.view) {
        this.camera.clearViewOffset();
      }
      this.camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
      renderer.render(this.scene, this.camera);
    });
    resizeObserver.observe(container);

    let isVisible = true;
    let isTabVisible = !document.hidden;
    let lastFrameMs = performance.now();
    const reducedMotionMq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let osPrefersReducedMotion = Boolean(reducedMotionMq?.matches);
    const onReducedMotionChange = (e: MediaQueryListEvent) => {
      osPrefersReducedMotion = e.matches;
    };
    reducedMotionMq?.addEventListener("change", onReducedMotionChange);

    const animate = () => {
      if (this.activeToken !== token || !isVisible || !isTabVisible || this.contextLost) {
        this.rafId = 0;
        return;
      }

      this.rafId = window.requestAnimationFrame(animate);
      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      this.elapsedSec += dt;
      const elapsed = this.elapsedSec;
      const isReduced = binding.reducedMotionRef.current || osPrefersReducedMotion;

      if (nowMs - this.lastSunSyncMs > 30_000) {
        this.lastSunSyncMs = nowMs;
        const s = computeSunDirectionLocal();
        this.earthMat.uniforms.uSunDirLocal.value.set(s.x, s.y, s.z).normalize();
      }
      const targetSolar = binding.solarModeRef.current ? 1.0 : 0.0;
      this.earthMat.uniforms.uSolarMode.value +=
        (targetSolar - this.earthMat.uniforms.uSolarMode.value) * Math.min(1, dt * 6);

      if (binding.isEditorialLightRef.current) {
        const targetCarto =
          binding.visualThemeRef.current === "editorial-cartography" ? 1.0 : 0.0;
        this.currentCartoMix += (targetCarto - this.currentCartoMix) * Math.min(1, dt * 5.2);
        this.earthMat.uniforms.uCartographyMix.value = this.currentCartoMix;
        this.allBordersMat.color.copy(ATLAS_BORDER_COL).lerp(CARTO_BORDER_COL, this.currentCartoMix);
        this.allBordersMat.opacity = 0.22 + this.currentCartoMix * 0.22;
        this.dotMatRef.color.copy(ATLAS_DOT_COL).lerp(CARTO_DOT_COL, this.currentCartoMix);
        this.dotMatRef.opacity = 0.22 + this.currentCartoMix * 0.08;
        this.atmosMat.uniforms.uStrength.value = 0.28 - this.currentCartoMix * 0.14;
      }

      this.cloudsMesh.visible =
        binding.showCloudsRef.current &&
        (!binding.isEditorialLightRef.current || this.currentCartoMix < 0.88);
      if (binding.isEditorialLightRef.current && this.hasCloudsTexture) {
        this.cloudsMat.opacity = 0.16 * (1 - this.currentCartoMix);
      }
      this.dotMatrixMesh.visible = binding.showDotsRef.current;

      if (!isReduced && this.cloudsMesh.visible) {
        this.cloudsMesh.rotation.y += dt * 0.009;
      }

      const scrollP = isReduced
        ? 0
        : Math.max(0, Math.min(1, binding.scrollProgressRef?.current ?? 0));
      const idleMs = Date.now() - binding.userInteractedAtRef.current;
      if (
        !isDragging &&
        !isReduced &&
        idleMs > 6500 &&
        binding.scrollBehaviorRef.current !== "scrollytelling"
      ) {
        binding.targetRotRef.current.rotY += dt * 0.055;
      }

      const isScrolly = binding.scrollBehaviorRef.current === "scrollytelling";
      const desiredRotX = isScrolly
        ? binding.targetRotRef.current.rotX + (scrollP - 0.5) * 0.14
        : binding.targetRotRef.current.rotX + scrollP * 0.22;
      const desiredRotY = isScrolly
        ? binding.targetRotRef.current.rotY + (scrollP - 0.5) * 0.12
        : binding.targetRotRef.current.rotY + scrollP * 0.18;

      const rotDamping = isScrolly ? 4.8 : 6.5;
      this.globeGroup.rotation.x +=
        (desiredRotX - this.globeGroup.rotation.x) * Math.min(1, dt * rotDamping);
      this.globeGroup.rotation.y +=
        shortestAngleDiff(this.globeGroup.rotation.y, desiredRotY) * Math.min(1, dt * rotDamping);

      pointerParallax.curX +=
        (pointerParallax.targetX - pointerParallax.curX) * Math.min(1, dt * 5);
      pointerParallax.curY +=
        (pointerParallax.targetY - pointerParallax.curY) * Math.min(1, dt * 5);

      const desiredZ = isScrolly
        ? binding.targetZoomRef.current - Math.sin(scrollP * Math.PI) * 0.12
        : binding.targetZoomRef.current + scrollP * 0.34;
      this.camera.position.z +=
        (desiredZ - this.camera.position.z) * Math.min(1, dt * 5.5);
      this.camera.position.x = isReduced ? 0 : pointerParallax.curX;
      this.camera.position.y = isReduced ? 0 : pointerParallax.curY;
      this.camera.lookAt(0, 0, 0);

      const canvasW = renderer.domElement.clientWidth;
      const canvasH = renderer.domElement.clientHeight;
      const rawTargetOffset = canvasW >= 1024 ? (binding.viewOffsetXRatioRef?.current ?? 0) : 0;
      const rawTargetOffsetY = canvasW >= 1024 ? (binding.viewOffsetYRatioRef?.current ?? 0) : 0;
      this.currentOffsetRatio +=
        (rawTargetOffset - this.currentOffsetRatio) * Math.min(1, dt * 4.8);
      this.currentOffsetYRatio +=
        (rawTargetOffsetY - this.currentOffsetYRatio) * Math.min(1, dt * 4.8);
      if (canvasW > 0 && canvasH > 0) {
        if (
          Math.abs(this.currentOffsetRatio) > 0.0006 ||
          Math.abs(this.currentOffsetYRatio) > 0.0006
        ) {
          this.camera.setViewOffset(
            canvasW,
            canvasH,
            this.currentOffsetRatio * canvasW,
            this.currentOffsetYRatio * canvasH,
            canvasW,
            canvasH
          );
        } else if (this.camera.view) {
          this.camera.clearViewOffset();
        }
      }

      if (this.starField.visible) {
        this.starField.rotation.y =
          elapsed * (isReduced ? 0 : 0.007) - pointerParallax.curX * 0.35;
        this.starField.rotation.x = pointerParallax.curY * 0.35;
      }
      this.orbitalRing.rotation.z = elapsed * (isReduced ? 0 : 0.035);

      const corridorsVisible = binding.showCorridorsRef.current;
      const risksVisible = binding.showPhysicalRisksRef.current;
      this.corridorsGroup.visible = corridorsVisible;
      this.physicalHubsGroup.visible = corridorsVisible;
      this.physicalEventsGroup.visible = risksVisible;

      const focusCorridorId = binding.activeCorridorIdRef.current;
      const activeHubOrPin = binding.activeMarkerIdRef.current;

      for (const cm of this.corridorMeshes) {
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
      for (const arc of this.arcMaterialEntries) {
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

      for (const pe of this.physicalEntries) {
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

      for (const m of this.markerEntries) {
        const isSel = m.id === binding.activeMarkerIdRef.current;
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

      renderer.render(this.scene, this.camera);
      this.projectLabels(binding, canvasW, canvasH, corridorsVisible, risksVisible, focusCorridorId);
    };

    const startLoop = () => {
      if (
        this.activeToken === token &&
        isVisible &&
        isTabVisible &&
        this.rafId === 0 &&
        !this.contextLost
      ) {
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

    this.cleanupAttachment = () => {
      if (this.rafId) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      io.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotionMq?.removeEventListener("change", onReducedMotionChange);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      renderer.domElement.removeEventListener("wheel", onWheel);
      if (this.camera.view) {
        this.camera.clearViewOffset();
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };

    return token;
  }

  private projectLabels(
    binding: GlobeBinding,
    canvasW: number,
    canvasH: number,
    corridorsVisible: boolean,
    risksVisible: boolean,
    focusCorridorId: string | null
  ) {
    this.globeGroup.updateMatrixWorld();

    interface ProjectedNode extends ScreenClusterInput {
      el: HTMLButtonElement;
      corridorId?: string;
      lat: number;
      lon: number;
    }

    const projectedNodes: ProjectedNode[] = [];

    for (const m of this.markerEntries) {
      const el = binding.labelElsRef.current.get(m.id);
      if (!el) continue;

      this.worldPosScratch.copy(m.tipPos).applyMatrix4(this.globeGroup.matrixWorld);
      this.camDirScratch.copy(this.camera.position).sub(this.worldPosScratch).normalize();
      this.normalScratch.copy(this.worldPosScratch).normalize();
      const facing = this.normalScratch.dot(this.camDirScratch);

      if (facing > 0.16) {
        this.projScratch.copy(this.worldPosScratch).project(this.camera);
        const sx = (this.projScratch.x * 0.5 + 0.5) * canvasW;
        const sy = (-this.projScratch.y * 0.5 + 0.5) * canvasH;
        const fade = Math.min(1, (facing - 0.16) / 0.24);
        const meta = binding.markersRef.current.find((item) => item.id === m.id);
        projectedNodes.push({
          id: m.id,
          el,
          x: sx,
          y: sy,
          fade,
          priority: m.id === binding.activeMarkerIdRef.current ? 10 : 2 + facing,
          isSelected: m.id === binding.activeMarkerIdRef.current,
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

    for (const pe of this.physicalEntries) {
      const el = binding.labelElsRef.current.get(pe.id);
      if (!el) continue;
      const shouldShowLayer = pe.kind === "event" ? risksVisible : corridorsVisible;
      if (!shouldShowLayer) {
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
        continue;
      }

      this.worldPosScratch.copy(pe.pos).applyMatrix4(this.globeGroup.matrixWorld);
      this.camDirScratch.copy(this.camera.position).sub(this.worldPosScratch).normalize();
      this.normalScratch.copy(this.worldPosScratch).normalize();
      const facing = this.normalScratch.dot(this.camDirScratch);
      const isFocusedCorridor = Boolean(focusCorridorId && pe.corridorId === focusCorridorId);
      const isSelectedHub = Boolean(
        binding.selectedPhysicalHubIdRef.current &&
          pe.hubId === binding.selectedPhysicalHubIdRef.current
      );
      const isSelectedEvent = Boolean(
        binding.selectedEventIdRef.current && pe.eventId === binding.selectedEventIdRef.current
      );

      this.projScratch.copy(this.worldPosScratch).project(this.camera);
      const sx = (this.projScratch.x * 0.5 + 0.5) * canvasW;
      const sy = (-this.projScratch.y * 0.5 + 0.5) * canvasH;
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
          const flip = this.projScratch.z > 1 || facing <= 0 ? -1 : 1;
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
      Math.min(1, (this.camera.position.z - MIN_CAMERA_Z) / (MAX_CAMERA_Z - MIN_CAMERA_Z))
    );
    const minTopY = canvasW < 440 ? 66 : 46;
    const rightColumnReserve =
      binding.seamlessRef.current && this.currentOffsetRatio > 0.05 && canvasW >= 1024;
    const labelMaxX = rightColumnReserve
      ? Math.round(canvasW * 0.525)
      : Math.max(120, canvasW - 16);
    const clusterThresholdPx = (binding.seamlessRef.current ? 46 : 34) + zoomFactor * 52;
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
        const clusterBtn = binding.clusterPoolRef.current[clusterPoolIdx];
        if (clusterBtn) {
          clusterPoolIdx += 1;
          const avgLat = item.members.reduce((sum, m) => sum + m.lat, 0) / item.members.length;
          const avgLon = item.members.reduce((sum, m) => sum + m.lon, 0) / item.members.length;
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
      const btn = binding.clusterPoolRef.current[i];
      if (btn) {
        btn.style.opacity = "0";
        btn.style.pointerEvents = "none";
      }
    }

    offscreenCandidates.sort((a, b) => b.priority - a.priority);
    const maxOffscreen = binding.seamlessRef.current ? 2 : MAX_OFFSCREEN_BADGES;
    let offIdx = 0;
    for (const cand of offscreenCandidates) {
      if (offIdx >= maxOffscreen) break;
      const badgeBtn = binding.offscreenPoolRef.current[offIdx];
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
      const badgeBtn = binding.offscreenPoolRef.current[i];
      if (badgeBtn) {
        badgeBtn.style.opacity = "0";
        badgeBtn.style.pointerEvents = "none";
      }
    }
  }

  public detach(token: number | null) {
    if (token === null || this.activeToken !== token) return;
    if (this.cleanupAttachment) {
      this.cleanupAttachment();
      this.cleanupAttachment = null;
    }
    this.activeContainer = null;
    this.activeBinding = null;
  }

  public isAttachedTo(container: HTMLElement): boolean {
    return this.activeContainer === container;
  }

  public getDomElement(): HTMLCanvasElement | null {
    return this.renderer?.domElement ?? null;
  }

  public disposeGpuResources() {
    if (this.cleanupAttachment) {
      this.cleanupAttachment();
      this.cleanupAttachment = null;
    }
    this.activeContainer = null;
    this.activeBinding = null;
    if (!this.initialized) return;

    this.clearDynamicVisuals();
    this.earthGeo.dispose();
    this.earthMat.dispose();
    this.cloudsGeo.dispose();
    this.cloudsMat.dispose();
    this.fallbacks.dayTex.dispose();
    this.fallbacks.nightTex.dispose();
    this.fallbacks.topoTex.dispose();
    for (const t of this.loadedTextures) t.dispose();
    this.loadedTextures.length = 0;
    this.dotMatrixMesh.geometry.dispose();
    (this.dotMatrixMesh.material as THREE.Material).dispose();
    this.allBordersGeo.dispose();
    this.allBordersMat.dispose();
    this.highlightMat.dispose();
    if (this.highlightLines) {
      this.highlightLines.geometry.dispose();
      this.highlightLines = null;
    }
    this.atmosGeo.dispose();
    this.atmosMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
    this.starGeo.dispose();
    this.starMat.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.shadowTex.dispose();
    this.capGeo.dispose();
    this.hitGeo.dispose();
    this.pulseRingGeo.dispose();
    this.physicalDiamondGeo.dispose();
    this.physicalEventGeo.dispose();

    if (this.renderer) {
      this.renderer.domElement.removeEventListener("webglcontextlost", this.handleWebglContextLost);
      this.renderer.dispose();
      this.renderer = null;
    }
    this.initialized = false;
  }
}

let sharedGlobeEngine: PersistentGlobeEngine | null = null;

export function acquireGlobeEngine(): PersistentGlobeEngine {
  if (!sharedGlobeEngine) {
    sharedGlobeEngine = new PersistentGlobeEngine();
  }
  return sharedGlobeEngine;
}

export function resetGlobeEngineForTest() {
  if (sharedGlobeEngine) {
    sharedGlobeEngine.disposeGpuResources();
    sharedGlobeEngine = null;
  }
}
