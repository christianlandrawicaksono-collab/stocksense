"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  ArrowRight,
  Check,
  Compass,
  Eye,
  EyeOff,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  X,
} from "lucide-react";
import { formatDesimal, formatPersen, formatRupiah } from "@/lib/format";
import type { MarketHistoryPoint, MarketProvider } from "@/lib/market-data";
import {
  TIME_MACHINE_GRID_X,
  TIME_MACHINE_GRID_Z,
  resolveVerticalCanvasLabelPositions,
  runTimeMachineSimulation,
  type TimeMachineRegime,
  type TimeMachineSimulationResult,
  type TimeMachineTradeSetup,
} from "@/lib/time-machine";
import { snapToIdxTick } from "@/lib/trading-tools";
import { SPRING_SNAP } from "./terminalMotion";

interface TimeMachine3DPaneProps {
  ticker: string;
  sector?: string;
  currentPrice: number;
  fairValuePrice?: number;
  historyPoints: MarketHistoryPoint[];
  provider: MarketProvider;
  syncedSetup?: TimeMachineTradeSetup | null;
  onApplySetupToRiskDesk?: (setup: TimeMachineTradeSetup) => void;
}

type CameraPresetId = "perspective" | "side" | "top";

const WORLD_W = 14.0;
const WORLD_D = 11.0;
const MAX_H = 5.2;

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  perspective: {
    label: "Perspektif 3D",
    pos: [13.2, 10.6, 15.8],
    target: [0.0, 1.35, 0.0],
  },
  side: {
    label: "Samping",
    pos: [0.0, 3.6, 18.2],
    target: [0.0, 1.6, 0.0],
  },
  top: {
    label: "Atas (Heatmap)",
    pos: [0.01, 18.5, 2.2],
    target: [0.0, 0.0, 0.0],
  },
};

const STRATEGY_PRESETS = [
  { id: "conservative", label: "Aman 1:1.5", tpPct: 6, slPct: -4 },
  { id: "swing", label: "Swing 1:2", tpPct: 10, slPct: -5 },
  { id: "agressive", label: "Agresif 1:3", tpPct: 18, slPct: -6 },
] as const;

const REGIME_OPTIONS: Array<{ id: TimeMachineRegime; label: string; desc: string }> = [
  { id: "normal", label: "Normal", desc: "Volatilitas historis" },
  { id: "high_vol", label: "Gejolak 1.5×", desc: "Simulasi pasar bergejolak" },
  { id: "bear_stress", label: "Uji Stres", desc: "Volatilitas tinggi + tekanan turun" },
];

function priceToWorldZ(px: number, minP: number, maxP: number): number {
  const t = (px - minP) / Math.max(1, maxP - minP);
  return WORLD_D / 2 - t * WORLD_D;
}

function worldZToPrice(z: number, minP: number, maxP: number): number {
  const t = (WORLD_D / 2 - z) / WORLD_D;
  return minP + t * (maxP - minP);
}

interface ThreeSceneHandles {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  terrainGeo: THREE.PlaneGeometry;
  terrainMat: THREE.ShaderMaterial;
  terrainMesh: THREE.Mesh;
  wireMesh: THREE.Mesh;
  tpPlane: THREE.Mesh;
  tpMat: THREE.ShaderMaterial;
  slPlane: THREE.Mesh;
  slMat: THREE.ShaderMaterial;
  entryRing: THREE.Mesh;
  medianRing: THREE.Mesh;
  hoverPin: THREE.Mesh;
  pathsGroup: THREE.Group;
  pathsLine: THREE.LineSegments | null;
  medianLine: THREE.Line | null;
  totalPathSegments: number;
  cameraLerpTarget: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
}

export const TimeMachine3DPane: React.FC<TimeMachine3DPaneProps> = ({
  ticker,
  sector,
  currentPrice,
  fairValuePrice,
  historyPoints,
  provider,
  syncedSetup,
  onApplySetupToRiskDesk,
}) => {
  const shouldReduceMotion = useReducedMotion() ?? false;

  // --- Controls & Interactive Trade Setup State (derived cleanly without useEffect setState) ---
  const [tpOverride, setTpOverride] = useState<{ scopeKey: string; pct: number } | null>(null);
  const [slOverride, setSlOverride] = useState<{ scopeKey: string; pct: number } | null>(null);
  const [horizonDays, setHorizonDays] = useState<number>(20);
  const [regime, setRegime] = useState<TimeMachineRegime>("normal");
  const [seed, setSeed] = useState<number>(19);

  const matchingExternal =
    syncedSetup && syncedSetup.ticker === ticker && syncedSetup.entryPrice > 0
      ? syncedSetup
      : null;

  const activeScopeKey = matchingExternal
    ? `${ticker}:${matchingExternal.syncId}`
    : `${ticker}:default`;

  const activeEntry = useMemo(() => {
    const base = matchingExternal
      ? matchingExternal.entryPrice
      : currentPrice > 0
      ? currentPrice
      : 1000;
    return snapToIdxTick(base, "nearest");
  }, [matchingExternal, currentPrice]);

  const defaultTpPct = useMemo(() => {
    if (matchingExternal) {
      const pct = ((matchingExternal.takeProfitPrice - matchingExternal.entryPrice) / matchingExternal.entryPrice) * 100;
      return Math.max(2, Math.min(28, Number(pct.toFixed(1))));
    }
    if (fairValuePrice && activeEntry > 0 && fairValuePrice > activeEntry * 1.03) {
      const pct = ((fairValuePrice - activeEntry) / activeEntry) * 100;
      if (pct >= 3 && pct <= 28) return Number(pct.toFixed(1));
    }
    return 10;
  }, [matchingExternal, fairValuePrice, activeEntry]);

  const defaultSlPct = useMemo(() => {
    if (matchingExternal) {
      const pct = ((matchingExternal.stopLossPrice - matchingExternal.entryPrice) / matchingExternal.entryPrice) * 100;
      return Math.min(-1.5, Math.max(-20, Number(pct.toFixed(1))));
    }
    return -5;
  }, [matchingExternal]);

  const tpSliderPct =
    tpOverride && tpOverride.scopeKey === activeScopeKey ? tpOverride.pct : defaultTpPct;
  const slSliderPct =
    slOverride && slOverride.scopeKey === activeScopeKey ? slOverride.pct : defaultSlPct;

  const effectiveTpPrice = useMemo(
    () => snapToIdxTick(activeEntry * (1 + tpSliderPct / 100), "ceil"),
    [activeEntry, tpSliderPct]
  );

  const effectiveSlPrice = useMemo(
    () => snapToIdxTick(activeEntry * (1 + slSliderPct / 100), "floor"),
    [activeEntry, slSliderPct]
  );

  // --- Core Quantitative Simulation ---
  const simulation: TimeMachineSimulationResult = useMemo(
    () =>
      runTimeMachineSimulation({
        ticker,
        sector,
        entryPrice: activeEntry,
        takeProfitPrice: effectiveTpPrice,
        stopLossPrice: effectiveSlPrice,
        horizonDays,
        regime,
        historyPoints,
        numPaths: 2500,
        samplePathCount: 96,
        seed,
      }),
    [ticker, sector, activeEntry, effectiveTpPrice, effectiveSlPrice, horizonDays, regime, historyPoints, seed]
  );

  // --- Stage & HUD Interactive State ---
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>("perspective");
  const [isHudVisible, setIsHudVisible] = useState<boolean>(true);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playProgress, setPlayProgress] = useState<number>(1); // 0..1 horizon scrubber
  const [applyConfirmed, setApplyConfirmed] = useState<boolean>(false);
  const [webglStatus, setWebglStatus] = useState<"webgl" | "fallback">("webgl");
  const [isContextLost, setIsContextLost] = useState<boolean>(false);
  const [renderMetrics, setRenderMetrics] = useState<{ fps: number; calls: number }>({
    fps: 60,
    calls: 8,
  });
  const [hoverReadout, setHoverReadout] = useState<{
    left: number;
    top: number;
    day: number;
    price: number;
    pctFromEntry: number;
    densityScore: number;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const handlesRef = useRef<ThreeSceneHandles | null>(null);
  const simRef = useRef<TimeMachineSimulationResult>(simulation);
  const playProgressRef = useRef<number>(playProgress);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const isVisibleRef = useRef<boolean>(true);
  const contextLostRef = useRef<boolean>(false);

  useEffect(() => {
    simRef.current = simulation;
  }, [simulation]);

  useEffect(() => {
    playProgressRef.current = playProgress;
  }, [playProgress]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // --- Initialize WebGL / Three.js Stage (Mounts only while tab active, disposes cleanly on exit) ---
  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      queueMicrotask(() => setWebglStatus("fallback"));
      return;
    }

    const initW = Math.max(320, host.clientWidth || 720);
    const initH = Math.max(280, host.clientHeight || 440);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    renderer.setClearColor(0x080a0f, 1);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x080a0f, 0.022);

    const camera = new THREE.PerspectiveCamera(45, initW / initH, 0.1, 140);
    camera.position.set(...CAMERA_PRESETS.perspective.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 8.5;
    controls.maxDistance = 32;
    controls.target.set(...CAMERA_PRESETS.perspective.target);
    controls.update();

    // Floor Grid (1 draw call)
    const gridHelper = new THREE.GridHelper(18, 24, 0x1e293b, 0x0f172a);
    gridHelper.position.y = -0.02;
    scene.add(gridHelper);

    // 1. Custom GLSL Terrain Mesh (1 draw call)
    const terrainGeo = new THREE.PlaneGeometry(
      WORLD_W,
      WORLD_D,
      TIME_MACHINE_GRID_X - 1,
      TIME_MACHINE_GRID_Z - 1
    );
    terrainGeo.rotateX(-Math.PI / 2);

    const terrainMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRevealX: { value: 1.0 },
        uTpZ: { value: -2.0 },
        uSlZ: { value: 2.0 },
        uEntryZ: { value: 0.0 },
        uHoverPoint: { value: new THREE.Vector3(999, 0, 999) },
        uHoverActive: { value: 0.0 },
      },
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying float vDensity;

        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vDensity = clamp(position.y / ${MAX_H.toFixed(2)}, 0.0, 1.0);
          vec4 mvPos = viewMatrix * worldPos;
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uRevealX;
        uniform float uTpZ;
        uniform float uSlZ;
        uniform float uEntryZ;
        uniform vec3 uHoverPoint;
        uniform float uHoverActive;

        varying vec3 vWorldPos;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying float vDensity;

        void main() {
          float xNorm = clamp((vWorldPos.x + ${(WORLD_W / 2).toFixed(2)}) / ${WORLD_W.toFixed(2)}, 0.0, 1.0);
          float revealed = 1.0 - smoothstep(uRevealX - 0.03, uRevealX + 0.02, xNorm);

          vec3 lowCol = vec3(0.035, 0.058, 0.102);
          vec3 midCol = vec3(0.118, 0.482, 0.522);   // StocksSense #1E7B85
          vec3 peakCol = vec3(0.176, 0.831, 0.749);  // StocksSense #2DD4BF

          vec3 baseColor = mix(lowCol, midCol, smoothstep(0.05, 0.45, vDensity));
          baseColor = mix(baseColor, peakCol, smoothstep(0.42, 0.95, vDensity));

          // Fresnel atmospheric rim glow along probability ridge peaks
          float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.6);
          baseColor += peakCol * fresnel * (0.16 + vDensity * 0.38);

          // Outcome barrier shading past TP / SL thresholds
          float beyondTp = smoothstep(uTpZ + 0.18, uTpZ - 0.85, vWorldPos.z);
          float beyondSl = smoothstep(uSlZ - 0.18, uSlZ + 0.85, vWorldPos.z);
          baseColor = mix(baseColor, vec3(0.133, 0.773, 0.369), beyondTp * 0.42);
          baseColor = mix(baseColor, vec3(0.937, 0.267, 0.267), beyondSl * 0.42);

          // Topographic contour isolines
          float contour = abs(fract(vDensity * 10.0) - 0.5);
          float lineMask = 1.0 - smoothstep(0.0, 0.075, contour);
          baseColor += vec3(0.14, 0.42, 0.40) * lineMask * smoothstep(0.06, 0.25, vDensity);

          // Crisp laser Entry reference track along Z = uEntryZ
          float entryLaser = 1.0 - smoothstep(0.0, 0.065, abs(vWorldPos.z - uEntryZ));
          baseColor = mix(baseColor, vec3(0.95, 0.98, 1.0), entryLaser * 0.65);

          // Time-Play glowing sweep wave
          float wave = exp(-pow((xNorm - uRevealX) * 18.0, 2.0)) * step(uRevealX, 0.995);
          baseColor += peakCol * wave * 0.65;

          // Gentle ambient pulse
          float scan = exp(-pow((xNorm - fract(uTime * 0.14)) * 9.0, 2.0));
          baseColor += vec3(0.04, 0.16, 0.16) * scan * (0.2 + vDensity);

          // Raycasted hover target ring
          if (uHoverActive > 0.5) {
            float dist = length(vWorldPos.xz - uHoverPoint.xz);
            float ring = exp(-pow((dist - 0.42) * 8.0, 2.0));
            float spot = exp(-dist * dist * 1.4) * 0.25;
            baseColor += peakCol * (ring * 0.95 + spot);
          }

          float alpha = mix(0.10, clamp(0.45 + vDensity * 0.52 + entryLaser * 0.35, 0.45, 0.97), revealed);
          gl_FragColor = vec4(baseColor, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    scene.add(terrainMesh);

    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      wireframe: true,
      transparent: true,
      opacity: 0.09,
    });
    const wireMesh = new THREE.Mesh(terrainGeo, wireMat);
    wireMesh.position.y = 0.015;
    scene.add(wireMesh);

    // 2. Fresnel Glass TP & SL Walls (2 draw calls)
    const makeBarrierShader = (hex: number) =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(hex) },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float topRim = smoothstep(0.65, 1.0, vUv.y);
            float edgeGlow = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
            float baseFade = mix(0.24, 0.06, vUv.y) + topRim * 0.34;
            float alpha = baseFade * mix(0.45, 1.0, edgeGlow);
            gl_FragColor = vec4(uColor * (0.9 + topRim * 0.6), alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      });

    const barrierGeo = new THREE.PlaneGeometry(WORLD_W, 4.2);
    const edgeGeo = new THREE.BoxGeometry(WORLD_W, 0.045, 0.045);

    const tpMat = makeBarrierShader(0x22c55e);
    const tpPlane = new THREE.Mesh(barrierGeo, tpMat);
    tpPlane.position.y = 2.1;
    const tpEdge = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    tpEdge.position.y = 2.1;
    tpPlane.add(tpEdge);

    const slMat = makeBarrierShader(0xef4444);
    const slPlane = new THREE.Mesh(barrierGeo, slMat);
    slPlane.position.y = 2.1;
    const slEdge = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    slEdge.position.y = 2.1;
    slPlane.add(slEdge);

    scene.add(tpPlane, slPlane);

    // 3. Entry Anchor Sphere & Median Outcome Halo Ring
    const ringGeo = new THREE.RingGeometry(0.18, 0.34, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const entryRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
    );
    const medianRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf, side: THREE.DoubleSide })
    );
    scene.add(entryRing, medianRing);

    // 4. Raycasted Vertical Hover Probe
    const hoverPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 1.8, 10),
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf })
    );
    hoverPin.visible = false;
    scene.add(hoverPin);

    const pathsGroup = new THREE.Group();
    scene.add(pathsGroup);

    const handles: ThreeSceneHandles = {
      renderer,
      scene,
      camera,
      controls,
      terrainGeo,
      terrainMat,
      terrainMesh,
      wireMesh,
      tpPlane,
      tpMat,
      slPlane,
      slMat,
      entryRing,
      medianRing,
      hoverPin,
      pathsGroup,
      pathsLine: null,
      medianLine: null,
      totalPathSegments: 0,
      cameraLerpTarget: null,
    };
    handlesRef.current = handles;

    const cancelCameraLerp = () => {
      handles.cameraLerpTarget = null;
    };
    controls.addEventListener("start", cancelCameraLerp);

    // Raycaster Hover Inspection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerMove = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(terrainMesh, false);
      if (hits.length > 0) {
        const pt = hits[0].point;
        terrainMat.uniforms.uHoverPoint.value.copy(pt);
        terrainMat.uniforms.uHoverActive.value = 1.0;

        hoverPin.position.set(pt.x, pt.y + 0.9, pt.z);
        hoverPin.visible = true;

        const activeSim = simRef.current;
        const day = Math.max(
          0,
          Math.min(
            activeSim.horizonDays,
            Math.round(((pt.x + WORLD_W / 2) / WORLD_W) * activeSim.horizonDays)
          )
        );
        const price = snapToIdxTick(
          worldZToPrice(pt.z, activeSim.minGridPrice, activeSim.maxGridPrice),
          "nearest"
        );
        const pctFromEntry = ((price - activeSim.entryPrice) / activeSim.entryPrice) * 100;
        const densityScore = Math.max(0, Math.min(100, Math.round((pt.y / MAX_H) * 100)));

        setHoverReadout({
          left: Math.min(rect.width - 196, Math.max(12, ev.clientX - rect.left + 14)),
          top: Math.min(rect.height - 88, Math.max(52, ev.clientY - rect.top - 72)),
          day,
          price,
          pctFromEntry,
          densityScore,
        });
      } else {
        terrainMat.uniforms.uHoverActive.value = 0.0;
        hoverPin.visible = false;
        setHoverReadout(null);
      }
    };

    const onPointerLeave = () => {
      terrainMat.uniforms.uHoverActive.value = 0.0;
      hoverPin.visible = false;
      setHoverReadout(null);
    };

    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLostRef.current = true;
      setIsContextLost(true);
      setHoverReadout(null);
      renderer.domElement.style.display = "none";
    };

    const onContextRestored = () => {
      contextLostRef.current = false;
      setIsContextLost(false);
      renderer.domElement.style.display = "block";
      const w = Math.max(320, host.clientWidth || 720);
      const h = Math.max(280, host.clientHeight || 440);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      lastTime = performance.now();
      renderer.render(scene, camera);
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    // ResizeObserver keeps stage responsive when sidebars collapse/expand
    const ro = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box) return;
      const w = Math.round(box.width);
      const h = Math.round(box.height);
      if (w > 20 && h > 20) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(host);

    // Pause animation when scrolled offscreen
    const io = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.05 }
    );
    io.observe(host);

    // Render loop
    let animId = 0;
    const startTime = performance.now();
    let lastTime = startTime;
    let frameCount = 0;
    let lastFpsStamp = startTime;

    const tick = (now: number) => {
      animId = requestAnimationFrame(tick);
      if (document.hidden || !isVisibleRef.current || contextLostRef.current) {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      // Time-Play Scrubber progression
      if (isPlayingRef.current) {
        let nextProg = playProgressRef.current + dt * 0.22;
        if (nextProg >= 1) {
          nextProg = 1;
          setIsPlaying(false);
        }
        playProgressRef.current = nextProg;
        setPlayProgress(nextProg);
      }

      const reveal = playProgressRef.current;
      terrainMat.uniforms.uTime.value = shouldReduceMotion ? 0 : elapsed;
      terrainMat.uniforms.uRevealX.value = reveal;

      if (handles.pathsLine && handles.totalPathSegments > 0) {
        const activeVerts = Math.max(
          2,
          Math.floor(handles.totalPathSegments * reveal) * 2
        );
        handles.pathsLine.geometry.setDrawRange(0, activeVerts);
      }
      if (handles.medianLine) {
        const daysCount = simRef.current.horizonDays + 1;
        handles.medianLine.geometry.setDrawRange(
          0,
          Math.max(2, Math.round(daysCount * reveal))
        );
      }

      // Pulse Median Ring
      const pulseScale = shouldReduceMotion ? 1 : 1 + Math.sin(elapsed * 3.0) * 0.14;
      medianRing.scale.set(pulseScale, pulseScale, pulseScale);

      // Smooth Camera Preset Lerp
      if (handles.cameraLerpTarget) {
        const alpha = 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(handles.cameraLerpTarget.pos, alpha);
        controls.target.lerp(handles.cameraLerpTarget.target, alpha);
        if (
          camera.position.distanceTo(handles.cameraLerpTarget.pos) < 0.04 &&
          controls.target.distanceTo(handles.cameraLerpTarget.target) < 0.04
        ) {
          handles.cameraLerpTarget = null;
        }
      }

      controls.autoRotate = !shouldReduceMotion && !handles.cameraLerpTarget && isPlayingRef.current;
      controls.autoRotateSpeed = 0.65;
      controls.update();

      renderer.render(scene, camera);

      frameCount += 1;
      if (now - lastFpsStamp >= 850) {
        const fps = Math.round((frameCount * 1000) / (now - lastFpsStamp));
        const calls = renderer.info.render.calls;
        setRenderMetrics((prev) =>
          prev.fps === fps && prev.calls === calls ? prev : { fps, calls }
        );
        frameCount = 0;
        lastFpsStamp = now;
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden) {
        lastTime = performance.now();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      ro.disconnect();
      io.disconnect();
      controls.removeEventListener("start", cancelCameraLerp);
      controls.dispose();
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);

      if (handles.pathsLine) {
        handles.pathsLine.geometry.dispose();
        (handles.pathsLine.material as THREE.Material).dispose();
      }
      if (handles.medianLine) {
        handles.medianLine.geometry.dispose();
        (handles.medianLine.material as THREE.Material).dispose();
      }
      terrainGeo.dispose();
      terrainMat.dispose();
      wireMat.dispose();
      barrierGeo.dispose();
      edgeGeo.dispose();
      tpMat.dispose();
      slMat.dispose();
      ringGeo.dispose();
      (entryRing.material as THREE.Material).dispose();
      (medianRing.material as THREE.Material).dispose();
      hoverPin.geometry.dispose();
      (hoverPin.material as THREE.Material).dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
      handlesRef.current = null;
    };
  }, [shouldReduceMotion]);

  // --- Update Three.js BufferGeometry whenever Simulation Changes ---
  useEffect(() => {
    const h = handlesRef.current;
    if (!h || webglStatus !== "webgl") return;

    const { gridX, gridZ, minGridPrice, maxGridPrice } = simulation;
    const posAttr = h.terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let gz = 0; gz < gridZ; gz += 1) {
      for (let gx = 0; gx < gridX; gx += 1) {
        const vertIdx = gz * gridX + gx;
        const priceBin = gridZ - 1 - gz;
        const densityVal = simulation.heightField[gx * gridZ + priceBin] ?? 0;
        posAttr.setY(vertIdx, densityVal * MAX_H);
      }
    }
    posAttr.needsUpdate = true;
    h.terrainGeo.computeVertexNormals();

    const tpZ = priceToWorldZ(simulation.takeProfitPrice, minGridPrice, maxGridPrice);
    const slZ = priceToWorldZ(simulation.stopLossPrice, minGridPrice, maxGridPrice);
    const entryZ = priceToWorldZ(simulation.entryPrice, minGridPrice, maxGridPrice);
    const medianZ = priceToWorldZ(simulation.medianFinalPrice, minGridPrice, maxGridPrice);

    h.tpPlane.position.z = tpZ;
    h.slPlane.position.z = slZ;
    h.terrainMat.uniforms.uTpZ.value = tpZ;
    h.terrainMat.uniforms.uSlZ.value = slZ;
    h.terrainMat.uniforms.uEntryZ.value = entryZ;

    // Position Entry & Median Rings on surface
    const entryGz = Math.min(
      gridZ - 1,
      Math.max(0, Math.round(((simulation.entryPrice - minGridPrice) / Math.max(1, maxGridPrice - minGridPrice)) * (gridZ - 1)))
    );
    const entryY = (simulation.heightField[0 * gridZ + entryGz] ?? 0) * MAX_H + 0.08;
    h.entryRing.position.set(-WORLD_W / 2, entryY, entryZ);

    const medGz = Math.min(
      gridZ - 1,
      Math.max(0, Math.round(((simulation.medianFinalPrice - minGridPrice) / Math.max(1, maxGridPrice - minGridPrice)) * (gridZ - 1)))
    );
    const medY = (simulation.heightField[(gridX - 1) * gridZ + medGz] ?? 0) * MAX_H + 0.12;
    h.medianRing.position.set(WORLD_W / 2, medY, medianZ);

    // Rebuild LineSegments for sample Monte Carlo paths (ordered chronologically by day step so setDrawRange reveals left -> right!)
    if (h.pathsLine) {
      h.pathsGroup.remove(h.pathsLine);
      h.pathsLine.geometry.dispose();
      (h.pathsLine.material as THREE.Material).dispose();
      h.pathsLine = null;
    }
    if (h.medianLine) {
      h.pathsGroup.remove(h.medianLine);
      h.medianLine.geometry.dispose();
      (h.medianLine.material as THREE.Material).dispose();
      h.medianLine = null;
    }

    const segPositions: number[] = [];
    const segColors: number[] = [];
    const priceSpan = Math.max(1, maxGridPrice - minGridPrice);

    const sampleHeight = (dayIdx: number, px: number): number => {
      const gx = Math.min(gridX - 1, Math.max(0, Math.round((dayIdx / simulation.horizonDays) * (gridX - 1))));
      const gz = Math.min(gridZ - 1, Math.max(0, Math.round(((px - minGridPrice) / priceSpan) * (gridZ - 1))));
      return (simulation.heightField[gx * gridZ + gz] ?? 0) * MAX_H + 0.14;
    };

    // Order by day column first so progressive drawRange animates cleanly left-to-right!
    let segmentCounter = 0;
    for (let d = 0; d < simulation.horizonDays; d += 1) {
      const x1 = -WORLD_W / 2 + (d / simulation.horizonDays) * WORLD_W;
      const x2 = -WORLD_W / 2 + ((d + 1) / simulation.horizonDays) * WORLD_W;

      for (const sp of simulation.samplePaths) {
        if (d + 1 >= sp.prices.length) continue;
        const c =
          sp.outcome === 1
            ? [0.133, 0.773, 0.369]
            : sp.outcome === -1
            ? [0.937, 0.267, 0.267]
            : [0.39, 0.52, 0.65];
        const p1 = sp.prices[d];
        const p2 = sp.prices[d + 1];
        const z1 = priceToWorldZ(p1, minGridPrice, maxGridPrice);
        const z2 = priceToWorldZ(p2, minGridPrice, maxGridPrice);
        const y1 = sampleHeight(d, p1);
        const y2 = sampleHeight(d + 1, p2);

        segPositions.push(x1, y1, z1, x2, y2, z2);
        segColors.push(c[0], c[1], c[2], c[0], c[1], c[2]);
        segmentCounter += 1;
      }
    }

    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute("position", new THREE.Float32BufferAttribute(segPositions, 3));
    lGeo.setAttribute("color", new THREE.Float32BufferAttribute(segColors, 3));
    const lMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.56,
    });
    const pathsLine = new THREE.LineSegments(lGeo, lMat);
    h.pathsLine = pathsLine;
    h.totalPathSegments = segmentCounter;
    h.pathsGroup.add(pathsLine);

    // Bright Teal/White Median Trajectory Line riding along the ridge
    const medPts: THREE.Vector3[] = [];
    for (let d = 0; d <= simulation.horizonDays; d += 1) {
      const px = simulation.medianCurve[d] ?? simulation.entryPrice;
      const x = -WORLD_W / 2 + (d / simulation.horizonDays) * WORLD_W;
      const z = priceToWorldZ(px, minGridPrice, maxGridPrice);
      const y = sampleHeight(d, px) + 0.08;
      medPts.push(new THREE.Vector3(x, y, z));
    }
    const medGeo = new THREE.BufferGeometry().setFromPoints(medPts);
    const medMat = new THREE.LineBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.92,
    });
    const medianLine = new THREE.Line(medGeo, medMat);
    h.medianLine = medianLine;
    h.pathsGroup.add(medianLine);
  }, [simulation, webglStatus]);

  // --- Canvas 2D Fallback Renderer (runs when WebGL is unavailable or context is lost) ---
  useEffect(() => {
    if (webglStatus !== "fallback" && !isContextLost) return;
    const canvas = fallbackCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 640;
    const h = canvas.clientHeight || 360;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#080A0F";
    ctx.fillRect(0, 0, w, h);

    const padX = 28;
    const padY = 26;
    const plotW = w - padX * 2;
    const plotH = h - padY * 2;
    const priceToY = (p: number) =>
      padY +
      (1 - (p - simulation.minGridPrice) / Math.max(1, simulation.maxGridPrice - simulation.minGridPrice)) *
        plotH;

    // Sample paths
    for (const sp of simulation.samplePaths.slice(0, 60)) {
      ctx.beginPath();
      for (let d = 0; d < sp.prices.length; d += 1) {
        const x = padX + (d / simulation.horizonDays) * plotW;
        const y = priceToY(sp.prices[d]);
        if (d === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle =
        sp.outcome === 1
          ? "rgba(34,197,94,0.28)"
          : sp.outcome === -1
          ? "rgba(239,68,68,0.28)"
          : "rgba(148,163,184,0.18)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Median line
    ctx.beginPath();
    for (let d = 0; d <= simulation.horizonDays; d += 1) {
      const x = padX + (d / simulation.horizonDays) * plotW;
      const y = priceToY(simulation.medianCurve[d]);
      if (d === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#2DD4BF";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // TP & SL lines with vertical label anti-collision
    const tpY = priceToY(simulation.takeProfitPrice);
    const slY = priceToY(simulation.stopLossPrice);
    const labelYs = resolveVerticalCanvasLabelPositions(
      [
        { id: "tp", targetY: tpY - 4 },
        { id: "sl", targetY: slY - 4 },
      ],
      { minY: 14, maxY: h - 6, minGapPx: 14 }
    );

    for (const [key, yLine, col, label] of [
      ["tp", tpY, "#22C55E", `TP ${formatRupiah(simulation.takeProfitPrice)}`],
      ["sl", slY, "#EF4444", `SL ${formatRupiah(simulation.stopLossPrice)}`],
    ] as const) {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, yLine);
      ctx.lineTo(w - padX, yLine);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = "600 10px ui-monospace, monospace";
      ctx.fillText(label, padX + 4, labelYs[key] ?? yLine - 4);
      ctx.restore();
    }
  }, [simulation, webglStatus, isContextLost]);

  const selectCameraPreset = useCallback((id: CameraPresetId) => {
    setCameraPreset(id);
    const h = handlesRef.current;
    if (!h) return;
    const preset = CAMERA_PRESETS[id];
    h.cameraLerpTarget = {
      pos: new THREE.Vector3(...preset.pos),
      target: new THREE.Vector3(...preset.target),
    };
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (playProgress >= 0.98) {
      playProgressRef.current = 0.04;
      setPlayProgress(0.04);
    }
    setIsPlaying(true);
  }, [isPlaying, playProgress]);

  const handleApplyToDesk = () => {
    onApplySetupToRiskDesk?.({
      syncId: Date.now(),
      ticker,
      entryPrice: simulation.entryPrice,
      stopLossPrice: simulation.stopLossPrice,
      takeProfitPrice: simulation.takeProfitPrice,
    });
    setApplyConfirmed(true);
    window.setTimeout(() => setApplyConfirmed(false), 2600);
  };

  const activeDayNumber = Math.max(1, Math.round(playProgress * simulation.horizonDays));
  const tpPctActual = ((simulation.takeProfitPrice - simulation.entryPrice) / simulation.entryPrice) * 100;
  const slPctActual = ((simulation.stopLossPrice - simulation.entryPrice) / simulation.entryPrice) * 100;

  return (
    <div className="p-3 sm:p-4 space-y-3 text-xs font-sans">
      {/* FULL-STAGE 3D IMMERSION VIEWPORT (OPTION B) */}
      <div className="relative rounded-xl overflow-hidden border border-white/[0.09] bg-[var(--term-bg)] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        {/* Specular Glass Top Hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1px] z-20 bg-gradient-to-r from-transparent via-[#2DD4BF]/45 to-transparent"
        />

        {/* 3D Canvas Container */}
        <div
          ref={stageRef}
          className="relative w-full h-[330px] md:h-[465px] select-none"
          aria-label={`Time Machine 3D Probability Terrain untuk ${ticker}`}
        >
          {(webglStatus === "fallback" || isContextLost) && (
            <canvas ref={fallbackCanvasRef} className="w-full h-full block" />
          )}

          {isContextLost && (
            <div
              role="status"
              data-testid="timemachine-context-lost-banner"
              className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-amber-500/35 bg-[#0B1018]/92 px-3 py-1.5 text-[10.5px] font-mono text-amber-200 shadow-lg backdrop-blur-md"
            >
              GPU context terputus — tampilan 2D aktif
            </div>
          )}

          {/* Raycasted Glass Hover Tooltip */}
          {hoverReadout && (
            <div
              style={{ left: hoverReadout.left, top: hoverReadout.top }}
              className="pointer-events-none absolute z-30 rounded-lg bg-[#0B1018]/92 backdrop-blur-md border border-[#2DD4BF]/50 shadow-xl px-2.5 py-2 text-[10.5px] font-mono tnum min-w-[178px]"
            >
              <div className="flex items-center justify-between gap-2 text-[var(--term-teal-bright)] font-bold">
                <span>Hari ke-{hoverReadout.day}</span>
                <span>{ticker}</span>
              </div>
              <div className="text-slate-100 mt-0.5">
                Level:{" "}
                <strong>{formatRupiah(hoverReadout.price)}</strong>{" "}
                <span
                  className={
                    hoverReadout.pctFromEntry >= 0 ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"
                  }
                >
                  ({formatPersen(hoverReadout.pctFromEntry, 1, true)})
                </span>
              </div>
              <div className="text-slate-400 text-[10px] mt-0.5">
                Kepadatan Peluang: <span className="text-[var(--term-teal-bright)] font-semibold">{hoverReadout.densityScore}/100</span>
              </div>
            </div>
          )}

          {/* TOP FLOATING HUD BAR */}
          <div className="pointer-events-none absolute top-2.5 inset-x-2.5 z-20 flex flex-wrap items-center justify-between gap-2">
            {/* Left: Camera Presets & Time-Play Controls */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <div className="inline-flex bg-[#080A0F]/82 backdrop-blur-xl p-0.5 rounded-lg border border-white/[0.09] shadow-lg text-[10px]">
                {(["perspective", "side", "top"] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectCameraPreset(id)}
                    className={`px-2 py-1 rounded-md transition ${
                      cameraPreset === id
                        ? "bg-[var(--term-teal)] text-white font-semibold shadow-sm"
                        : "text-slate-400 hover:text-slate-100"
                    }`}
                  >
                    {CAMERA_PRESETS[id].label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#080A0F]/82 backdrop-blur-xl border border-white/[0.09] shadow-lg">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? "Jeda simulasi Time-Play" : "Putar simulasi Time-Play"}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--term-teal-bright)] hover:text-white transition"
                >
                  {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{isPlaying ? "Jeda" : "Putar"}</span>
                </button>
                <input
                  type="range"
                  aria-label="Scrubber hari simulasi Time-Play"
                  min={0.05}
                  max={1}
                  step={0.02}
                  value={playProgress}
                  onChange={(e) => {
                    setIsPlaying(false);
                    const v = parseFloat(e.target.value);
                    playProgressRef.current = v;
                    setPlayProgress(v);
                  }}
                  className="w-16 sm:w-20 accent-[#2DD4BF] cursor-pointer h-1"
                />
                <span className="font-mono text-[9.5px] text-slate-300 tnum">
                  H{activeDayNumber}/{simulation.horizonDays}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSeed((s) => s + 37)}
                title="Acak ulang 2.500 jalur Monte Carlo"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#080A0F]/82 hover:bg-[var(--term-hover)] backdrop-blur-xl border border-white/[0.09] text-[10px] text-slate-300 hover:text-white transition"
              >
                <Shuffle className="w-3 h-3 text-[var(--term-teal-bright)]" aria-hidden="true" />
                <span className="hidden sm:inline">Acak</span>
              </button>
            </div>

            {/* Right: FPS Badge, HUD Visibility Toggle & (?) Interactive Help */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#080A0F]/82 backdrop-blur-xl border border-white/[0.09] font-mono text-[9.5px] text-slate-400 tnum">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    webglStatus === "webgl" && !isContextLost ? "bg-[var(--term-bull)]" : "bg-amber-400"
                  }`}
                />
                {webglStatus === "webgl" && !isContextLost
                  ? `${renderMetrics.fps} FPS · ${renderMetrics.calls} calls`
                  : isContextLost
                  ? "Canvas 2D Fallback (GPU Lost)"
                  : "Canvas 2D Fallback"}
              </span>

              <button
                type="button"
                onClick={() => setIsHudVisible((v) => !v)}
                title={isHudVisible ? "Sembunyikan panel HUD mengambang" : "Tampilkan panel HUD"}
                className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#080A0F]/82 hover:bg-[var(--term-hover)] backdrop-blur-xl border border-white/[0.09] text-[10px] text-slate-300 hover:text-white transition"
              >
                {isHudVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                <span>{isHudVisible ? "Fokus 3D" : "Buka HUD"}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsHelpOpen((o) => !o)}
                aria-expanded={isHelpOpen}
                aria-label="Panduan cara membaca Time Machine 3D"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg backdrop-blur-xl border text-[10.5px] font-semibold transition ${
                  isHelpOpen
                    ? "bg-[var(--term-teal)] border-[var(--term-teal-bright)] text-white"
                    : "bg-[#080A0F]/88 hover:bg-[var(--term-hover)] border-[#2DD4BF]/40 text-[var(--term-teal-bright)]"
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Panduan</span>
              </button>
            </div>
          </div>

          {/* DESKTOP FLOATING GLASS HUD — BOTTOM LEFT (TP/SL/Horizon/Regime Controls) */}
          {isHudVisible && (
            <div className="hidden md:flex flex-col gap-2 absolute bottom-3 left-3 z-20 w-[264px] rounded-xl bg-[#080A0F]/82 backdrop-blur-xl border border-white/[0.09] shadow-[0_12px_36px_rgba(0,0,0,0.55)] p-3">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span className="font-semibold text-slate-200 uppercase tracking-wider">
                  Skenario {ticker}
                </span>
                <span className="font-mono text-[var(--term-teal-bright)] tnum">
                  R:R 1 : {formatDesimal(simulation.rrRatio, 2)}
                </span>
              </div>

              {/* Strategy Quick Chips */}
              <div className="grid grid-cols-3 gap-1">
                {STRATEGY_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setTpOverride({ scopeKey: activeScopeKey, pct: p.tpPct });
                      setSlOverride({ scopeKey: activeScopeKey, pct: p.slPct });
                    }}
                    className="py-1 px-1 rounded bg-[#0F1521]/90 hover:bg-[#1E7B85]/30 border border-[var(--term-border)] hover:border-[#2DD4BF]/40 text-[9.5px] text-slate-300 hover:text-white transition truncate"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* TP & SL Sliders */}
              <div className="space-y-1.5">
                <div>
                  <div className="flex items-center justify-between text-[10px] font-mono tnum">
                    <span className="font-sans text-[var(--term-bull)] font-medium">Take Profit</span>
                    <span className="text-[var(--term-bull)] font-bold">
                      {formatRupiah(simulation.takeProfitPrice)} ({formatPersen(tpPctActual, 1, true)})
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Atur Take Profit Time Machine"
                    min={2}
                    max={28}
                    step={0.5}
                    value={tpSliderPct}
                    onChange={(e) => {
                      setTpOverride({ scopeKey: activeScopeKey, pct: parseFloat(e.target.value) });
                    }}
                    className="w-full accent-[#22C55E] cursor-pointer h-1.5"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] font-mono tnum">
                    <span className="font-sans text-[var(--term-bear)] font-medium">Stop Loss</span>
                    <span className="text-[var(--term-bear)] font-bold">
                      {formatRupiah(simulation.stopLossPrice)} ({formatPersen(slPctActual, 1, true)})
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Atur Stop Loss Time Machine"
                    min={-20}
                    max={-1.5}
                    step={0.5}
                    value={slSliderPct}
                    onChange={(e) => {
                      setSlOverride({ scopeKey: activeScopeKey, pct: parseFloat(e.target.value) });
                    }}
                    className="w-full accent-[#EF4444] cursor-pointer h-1.5"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[10px] text-slate-400 shrink-0">Horizon</span>
                  <input
                    type="range"
                    aria-label="Horizon hari bursa Time Machine"
                    min={10}
                    max={40}
                    step={5}
                    value={horizonDays}
                    onChange={(e) => setHorizonDays(parseInt(e.target.value, 10))}
                    className="flex-1 accent-[#2DD4BF] cursor-pointer h-1.5"
                  />
                  <span className="font-mono text-[10px] text-[var(--term-teal-bright)] font-semibold tnum w-11 text-right">
                    {horizonDays}H
                  </span>
                </div>
              </div>

              {/* Regime Toggle */}
              <div className="grid grid-cols-3 gap-1 pt-0.5">
                {REGIME_OPTIONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    title={r.desc}
                    onClick={() => setRegime(r.id)}
                    className={`py-1 px-1 rounded border text-[9.5px] transition ${
                      regime === r.id
                        ? "bg-[#1E7B85]/25 border-[#2DD4BF]/50 text-[var(--term-teal-bright)] font-semibold"
                        : "bg-[#0B0E15]/80 border-[var(--term-border)] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DESKTOP FLOATING GLASS HUD — BOTTOM RIGHT (Monte Carlo Odds & Apply CTA) */}
          {isHudVisible && (
            <div className="hidden md:flex flex-col gap-2 absolute bottom-3 right-3 z-20 w-[262px] rounded-xl bg-[#080A0F]/82 backdrop-blur-xl border border-white/[0.09] shadow-[0_12px_36px_rgba(0,0,0,0.55)] p-3">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold text-slate-200 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[var(--term-teal-bright)]" aria-hidden="true" />
                  <span>Peluang 2.500 Jalur</span>
                </span>
                <span
                  title="Rata-rata imbal hasil per 1 unit risiko (Stop Loss = -1R)"
                  className={`font-mono font-bold tnum px-1.5 py-0.2 rounded border ${
                    simulation.expectedR >= 0.2
                      ? "bg-[#22C55E]/15 border-[#22C55E]/35 text-[var(--term-bull)]"
                      : simulation.expectedR >= 0
                      ? "bg-[#1E7B85]/20 border-[#2DD4BF]/35 text-[var(--term-teal-bright)]"
                      : "bg-[#EF4444]/15 border-[#EF4444]/35 text-[#F87171]"
                  }`}
                >
                  Exp {simulation.expectedR >= 0 ? `+${simulation.expectedR.toFixed(2)}` : simulation.expectedR.toFixed(2)}R
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono tnum">
                <div className="p-2 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/30">
                  <span className="font-sans text-[9.5px] text-slate-300 block">Kena TP Duluan</span>
                  <span className="text-base font-bold text-[var(--term-bull)] block leading-tight mt-0.5">
                    {formatPersen(simulation.tpProbPct, 1)}
                  </span>
                  <span className="font-sans text-[9px] text-slate-400">
                    {simulation.avgTpDay ? `Rata-rata H-${simulation.avgTpDay}` : "Jarang tersentuh"}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30">
                  <span className="font-sans text-[9.5px] text-slate-300 block">Kena SL Duluan</span>
                  <span className="text-base font-bold text-[#F87171] block leading-tight mt-0.5">
                    {formatPersen(simulation.slProbPct, 1)}
                  </span>
                  <span className="font-sans text-[9px] text-slate-400">
                    {simulation.avgSlDay ? `Rata-rata H-${simulation.avgSlDay}` : "Jarang tersentuh"}
                  </span>
                </div>
              </div>

              {/* Balance Strip (GPU compositor scaleX) */}
              {(() => {
                const tpRatio = Math.max(0, Math.min(1, simulation.tpProbPct / 100));
                const openRatio = Math.max(0, Math.min(1 - tpRatio, simulation.openProbPct / 100));
                const slRatio = Math.max(0, Math.min(1 - tpRatio - openRatio, simulation.slProbPct / 100));
                return (
                  <div className="relative h-1.5 w-full rounded-full overflow-hidden bg-slate-800">
                    <div
                      className="absolute inset-y-0 left-0 w-full origin-left bg-[var(--term-bull)] transition-transform duration-300"
                      style={{ transform: `scaleX(${tpRatio})` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 w-full origin-left bg-slate-600 transition-transform duration-300"
                      style={{ transform: `translateX(${tpRatio * 100}%) scaleX(${openRatio})` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 w-full origin-left bg-[var(--term-bear)] transition-transform duration-300"
                      style={{ transform: `translateX(${(tpRatio + openRatio) * 100}%) scaleX(${slRatio})` }}
                    />
                  </div>
                );
              })()}

              <div className="flex items-center justify-between text-[9.5px] font-mono tnum text-slate-400">
                <span>Median: <strong className="text-slate-100">{formatRupiah(simulation.medianFinalPrice)}</strong></span>
                <span>Vol {formatDesimal(simulation.annualizedVolPct, 0)}%/th</span>
              </div>

              {onApplySetupToRiskDesk && (
                <button
                  type="button"
                  onClick={handleApplyToDesk}
                  className={`w-full py-1.5 px-2.5 rounded-lg font-semibold text-[10.5px] transition flex items-center justify-center gap-1.5 border ${
                    applyConfirmed
                      ? "bg-[#22C55E]/20 border-[#22C55E]/50 text-[var(--term-bull)]"
                      : "bg-[var(--term-teal)] hover:bg-[#238e99] border-[#2DD4BF]/50 text-white shadow-[0_0_20px_rgba(30,123,133,0.4)]"
                  }`}
                >
                  {applyConfirmed ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tersinkron ke Risk &amp; Order Desk</span>
                    </>
                  ) : (
                    <>
                      <span>Terapkan ke Risk &amp; Order Desk</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Bottom-Center Subtle Legend */}
          <div className="pointer-events-none hidden lg:flex items-center gap-3 absolute bottom-3 left-1/2 -translate-x-1/2 z-10 px-2.5 py-1 rounded-full bg-[#080A0F]/75 backdrop-blur-md border border-[var(--term-border)] text-[9.5px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--term-teal-bright)]" />Puncak Peluang
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--term-bull)]" />TP
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--term-bear)]" />SL
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-white" />Median
            </span>
          </div>

          {/* (?) INTERACTIVE VISUAL GUIDE POPOVER */}
          <AnimatePresence>
            {isHelpOpen && (
              <motion.div
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6 }}
                transition={SPRING_SNAP}
                role="dialog"
                aria-label="Panduan membaca Time Machine 3D"
                className="absolute inset-0 z-40 bg-[#080A0F]/78 backdrop-blur-md flex items-center justify-center p-3"
              >
                <div className="w-full max-w-lg rounded-xl bg-[#0D131D] border border-[#2DD4BF]/40 shadow-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[var(--term-border)] bg-[#0B0F18] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="w-4 h-4 text-[var(--term-teal-bright)]" aria-hidden="true" />
                      <h3 className="text-xs sm:text-sm font-bold text-white">
                        Cara Membaca Time Machine 3D Probability Terrain
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsHelpOpen(false)}
                      aria-label="Tutup panduan"
                      className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.06] transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 space-y-3 text-[11px] text-slate-300 leading-relaxed max-h-[340px] overflow-y-auto terminal-scroll">
                    <p>
                      <strong className="text-white">Fungsi Utama:</strong> Menguji rencana
                      tradingmu (<span className="text-white">Entry</span>,{" "}
                      <span className="text-[var(--term-bull)]">Take Profit</span>, dan{" "}
                      <span className="text-[#F87171]">Stop Loss</span>) terhadap{" "}
                      <strong className="text-[var(--term-teal-bright)]">2.500 simulasi jalur harga</strong>{" "}
                      berbasis volatilitas historis saham {ticker} sebelum kamu memasukkan order.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-lg bg-[var(--term-bg)] border border-[var(--term-border)]">
                        <div className="font-semibold text-[var(--term-teal-bright)] mb-1">1. Arah Ruang 3D</div>
                        <ul className="space-y-1 text-[10.5px] text-slate-400">
                          <li>• <strong className="text-slate-200">Kiri → Kanan:</strong> Hari bursa ke depan (Horizon).</li>
                          <li>• <strong className="text-slate-200">Depan ↔ Belakang:</strong> Level harga Rp (otomatis fraksi tick BEI).</li>
                          <li>• <strong className="text-slate-200">Tinggi Gunung:</strong> Jalur harga yang paling sering dilewati simulasi.</li>
                        </ul>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[var(--term-bg)] border border-[var(--term-border)]">
                        <div className="font-semibold text-[var(--term-bull)] mb-1">2. Membaca Angka Peluang</div>
                        <ul className="space-y-1 text-[10.5px] text-slate-400">
                          <li>• <strong className="text-[var(--term-bull)]">Kena TP Duluan:</strong> % skenario menyentuh dinding hijau lebih dulu.</li>
                          <li>• <strong className="text-[#F87171]">Kena SL Duluan:</strong> % skenario terkena cut loss lebih dulu.</li>
                          <li>• <strong className="text-[var(--term-teal-bright)]">Exp R:</strong> Ekspektasi rata-rata per 1 risiko (<span className="text-slate-200">&gt; +0,15R</span> unggul secara statistik).</li>
                        </ul>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#1E7B85]/12 border border-[#2DD4BF]/25 text-[10.5px] text-slate-300">
                      <strong className="text-[var(--term-teal-bright)]">Sumber Kalibrasi Aktif:</strong>{" "}
                      {simulation.dataSourceKind === "daily_bootstrap"
                        ? `Bootstrap empiris dari ${simulation.sampleReturnCount} return harian nyata Yahoo Finance ${ticker}.`
                        : simulation.dataSourceKind === "quarterly_calibrated"
                        ? `Kalibrasi volatilitas historis data acuan ${ticker} (${provider === "yahoo" ? "histori harian belum cukup panjang" : "mode ilustrasi"}).`
                        : `Prior volatilitas sektor BEI untuk ${ticker}.`}{" "}
                      Hasil bersifat probabilistik, bukan jaminan harga masa depan.
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* MOBILE / COMPACT FALLBACK CONTROLS & SUMMARY (< md viewports where floating HUD hides) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:hidden">
        <div className="p-3 rounded-xl bg-[var(--term-elevated)] border border-[var(--term-border)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200">Atur Target TP / SL</span>
            <span className="font-mono text-[var(--term-teal-bright)] tnum">R:R 1 : {formatDesimal(simulation.rrRatio, 2)}</span>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between text-[10.5px] font-mono tnum">
              <span className="text-[var(--term-bull)]">TP: {formatRupiah(simulation.takeProfitPrice)}</span>
              <span className="text-[var(--term-bear)]">SL: {formatRupiah(simulation.stopLossPrice)}</span>
            </div>
            <input
              type="range"
              aria-label="Atur Take Profit mobile"
              min={2}
              max={28}
              step={0.5}
              value={tpSliderPct}
              onChange={(e) => {
                setTpOverride({ scopeKey: activeScopeKey, pct: parseFloat(e.target.value) });
              }}
              className="w-full accent-[#22C55E]"
            />
            <input
              type="range"
              aria-label="Atur Stop Loss mobile"
              min={-20}
              max={-1.5}
              step={0.5}
              value={slSliderPct}
              onChange={(e) => {
                setSlOverride({ scopeKey: activeScopeKey, pct: parseFloat(e.target.value) });
              }}
              className="w-full accent-[#EF4444]"
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[var(--term-elevated)] border border-[var(--term-border)] space-y-2">
          <div className="flex items-center justify-between font-mono tnum">
            <span className="text-[var(--term-bull)] font-bold">TP {formatPersen(simulation.tpProbPct, 1)}</span>
            <span className="text-[var(--term-teal-bright)] font-bold">Exp {simulation.expectedR >= 0 ? `+${simulation.expectedR.toFixed(2)}` : simulation.expectedR.toFixed(2)}R</span>
            <span className="text-[#F87171] font-bold">SL {formatPersen(simulation.slProbPct, 1)}</span>
          </div>
          {onApplySetupToRiskDesk && (
            <button
              type="button"
              onClick={handleApplyToDesk}
              className="w-full py-2 rounded-lg bg-[var(--term-teal)] hover:bg-[#238e99] text-white font-semibold text-xs transition flex items-center justify-center gap-1.5"
            >
              <span>{applyConfirmed ? "Tersinkron ✓" : "Terapkan ke Risk & Order Desk"}</span>
            </button>
          )}
        </div>
      </div>

      {/* COMPACT QUANT FOOTER STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--term-elevated)] border border-[var(--term-border)] text-[10.5px] text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <Compass className="w-3.5 h-3.5 text-[var(--term-teal-bright)] shrink-0" aria-hidden="true" />
          <span>
            <strong className="text-slate-200">{ticker}</strong> &middot; Entry{" "}
            <strong className="font-mono text-white tnum">{formatRupiah(simulation.entryPrice)}</strong>{" "}
            &middot; Rentang P80 Akhir:{" "}
            <span className="font-mono text-slate-200 tnum">
              {formatRupiah(simulation.q10FinalPrice)} – {formatRupiah(simulation.q90FinalPrice)}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setTpOverride(null);
            setSlOverride(null);
            setHorizonDays(20);
            setRegime("normal");
            setSeed(19);
            selectCameraPreset("perspective");
          }}
          className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-[var(--term-teal-bright)] transition"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>Reset Simulasi</span>
        </button>
      </div>
    </div>
  );
};
