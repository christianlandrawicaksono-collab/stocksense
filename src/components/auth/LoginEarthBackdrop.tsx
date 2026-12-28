"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import * as THREE from "three";
import { computeSunDirectionLocal, latLonToSphereCoords } from "@/lib/globe-math";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

interface LoginEarthBackdropProps {
  reducedMotion?: boolean;
  isEnteringAuth?: boolean;
}

const EARTH_RADIUS = 1.0;
const DEG2RAD = Math.PI / 180;

const FINANCIAL_HUBS = [
  { id: "IDX", lat: -6.2088, lon: 106.8456, isPrimary: true }, // Jakarta
  { id: "SGX", lat: 1.3521, lon: 103.8198, isPrimary: false }, // Singapore
  { id: "TSE", lat: 35.6762, lon: 139.6503, isPrimary: false }, // Tokyo
  { id: "LSE", lat: 51.5072, lon: -0.1276, isPrimary: false }, // London
  { id: "NYSE", lat: 40.7128, lon: -74.006, isPrimary: false }, // New York
] as const;

function toVec3(lat: number, lon: number, radius: number = EARTH_RADIUS): THREE.Vector3 {
  const c = latLonToSphereCoords(lat, lon, radius);
  return new THREE.Vector3(c.x, c.y, c.z);
}

function createDayNightEarthMaterial(
  dayTex: THREE.Texture,
  nightTex: THREE.Texture,
  topoTex: THREE.Texture,
  sunDirLocal: THREE.Vector3
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: dayTex },
      uNightMap: { value: nightTex },
      uTopoMap: { value: topoTex },
      uSunDirLocal: { value: sunDirLocal.clone().normalize() },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vLocalNormal;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vLocalNormal = normalize(normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uDayMap;
      uniform sampler2D uNightMap;
      uniform sampler2D uTopoMap;
      uniform vec3 uSunDirLocal;

      varying vec2 vUv;
      varying vec3 vLocalNormal;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        vec3 rawDay = texture2D(uDayMap, vUv).rgb;
        vec3 rawNight = texture2D(uNightMap, vUv).rgb;
        float topoC = texture2D(uTopoMap, vUv).r;
        float topoR = texture2D(uTopoMap, vUv + vec2(0.0012, 0.0)).r;
        float topoU = texture2D(uTopoMap, vUv + vec2(0.0, 0.0022)).r;

        float blueDominance = rawDay.b - max(rawDay.r, rawDay.g) * 0.86;
        float oceanMask = smoothstep(0.015, 0.12, blueDominance) * (1.0 - smoothstep(0.08, 0.22, topoC));
        float landMask = 1.0 - oceanMask;

        // Micro-hillshade untuk relief kontinen 3D
        float slopeX = (topoR - topoC) * 4.0;
        float slopeY = (topoU - topoC) * 4.0;
        float reliefShade = clamp(1.0 + (slopeX * 0.65 - slopeY * 0.55) * landMask, 0.74, 1.36);

        // Lampu kota malam NASA Black Marble (core + soft bloom halo)
        vec3 nBlur = (
          texture2D(uNightMap, vUv + vec2(0.0014, 0.0)).rgb +
          texture2D(uNightMap, vUv - vec2(0.0014, 0.0)).rgb +
          texture2D(uNightMap, vUv + vec2(0.0, 0.0022)).rgb +
          texture2D(uNightMap, vUv - vec2(0.0, 0.0022)).rgb
        ) * 0.25;

        float coreWarm = max(0.0, rawNight.r - rawNight.b * 0.66) + max(0.0, rawNight.g - rawNight.b * 0.78) * 0.55;
        float haloWarm = max(0.0, nBlur.r - nBlur.b * 0.66) + max(0.0, nBlur.g - nBlur.b * 0.78) * 0.55;
        float cityCore = smoothstep(0.030, 0.24, coreWarm);
        float cityHalo = smoothstep(0.020, 0.21, haloWarm);

        // Real-Time UTC Solar Day/Night Terminator
        float sunDot = dot(normalize(vLocalNormal), normalize(uSunDirLocal));
        float dayMix = smoothstep(-0.20, 0.24, sunDot);
        float ndotv = clamp(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
        float frontRim = pow(1.0 - ndotv, 3.4);
        float dayLum = dot(rawDay, vec3(0.299, 0.587, 0.114));

        // Sisi Siang (Obsidian Sapphire Ocean + Graded Natural Continents)
        vec3 oceanDay = mix(vec3(0.038, 0.092, 0.168), vec3(0.082, 0.185, 0.295), clamp(dayLum * 2.0, 0.0, 1.0));
        vec3 landBase = mix(vec3(0.125, 0.205, 0.275), vec3(0.265, 0.395, 0.465), clamp(dayLum * 1.45 + topoC * 0.42, 0.0, 1.0));
        vec3 landDay = mix(landBase, rawDay * vec3(0.62, 0.78, 0.86), 0.30) * reliefShade;
        vec3 gradedDay = mix(landDay, oceanDay, oceanMask);

        // Sisi Malam (Deep Midnight Slate + Warm Golden City Lights)
        vec3 oceanNight = vec3(0.012, 0.024, 0.052);
        vec3 landNight = vec3(0.032, 0.052, 0.088) * (0.85 + topoC * 0.35);
        vec3 goldLights = vec3(1.0, 0.87, 0.50) * cityCore * 2.25 + vec3(0.96, 0.56, 0.16) * cityHalo * 0.98;
        vec3 gradedNight = mix(landNight, oceanNight, oceanMask) + goldLights;

        float diffuseLift = mix(0.86, 1.18, smoothstep(-0.1, 0.9, sunDot));
        vec3 surface = mix(gradedNight, gradedDay * diffuseLift, dayMix);

        // Golden Twilight Sunset Band & Cyan Dawn Scatter di sepanjang garis terminator
        float sunsetBand = exp(-pow((sunDot + 0.045) * 6.2, 2.0));
        float dawnScatter = exp(-pow((sunDot - 0.085) * 4.8, 2.0));
        surface += vec3(0.98, 0.52, 0.18) * sunsetBand * (0.36 + 0.15 * landMask);
        surface += vec3(0.16, 0.78, 0.88) * dawnScatter * 0.24;

        // Atmosfer rim StocksSense Teal di tepi bola bumi
        vec3 rimColor = mix(vec3(0.12, 0.68, 0.72), vec3(0.22, 0.82, 0.86), dayMix * 0.6);
        surface += rimColor * frontRim * (0.40 + 0.30 * dayMix);

        gl_FragColor = vec4(surface, 1.0);
      }
    `,
  });
}

function createAtmosphereHaloMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uGlowColor: { value: new THREE.Color("#2DD4BF") },
      uDeepColor: { value: new THREE.Color("#1E7B85") },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uGlowColor;
      uniform vec3 uDeepColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float intensity = pow(clamp(0.62 - dot(vNormal, vViewDir), 0.0, 1.0), 3.2);
        vec3 col = mix(uDeepColor, uGlowColor, intensity);
        gl_FragColor = vec4(col, intensity * 0.55);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

function createOrbitalArcMaterial(phaseOffset: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color("#2DD4BF") },
      uSpark: { value: new THREE.Color("#E6FFFA") },
      uTime: { value: 0 },
      uPhase: { value: phaseOffset },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uSpark;
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;
      void main() {
        float endFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float head = fract(uTime * 0.22 + uPhase);
        float distBehind = head - vUv.x;
        if (distBehind < 0.0) distBehind += 1.0;
        float tail = smoothstep(0.24, 0.0, distBehind) * 0.75;
        float spark = exp(-distBehind * 40.0) * 0.85;
        float alpha = clamp((0.12 + tail * 0.62 + spark * 0.55) * endFade, 0.0, 0.9);
        vec3 col = mix(uColor, uSpark, clamp(spark * 0.8, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

/**
 * Lightweight 3D Real-Time Day/Night Orbital Earth Backdrop khusus halaman /login:
 * - NASA Day/Night/Topology/Clouds dengan real-time UTC Solar Terminator GLSL
 * - Off-center "Orbital Observatory" framing di desktop + Drag-to-Inspect di area langit
 * - Micro-parallax kursor yang melunak saat hover kartu login + auto-pause saat tab hidden
 * - Fallback CSS radial sphere bila WebGL tidak didukung
 */
export const LoginEarthBackdrop: React.FC<LoginEarthBackdropProps> = ({
  reducedMotion = false,
  isEnteringAuth = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const enteringRef = useRef<boolean>(isEnteringAuth);
  const [webglFailed, setWebglFailed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const systemReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );
  const effectiveReducedMotion = reducedMotion || systemReducedMotion;

  useEffect(() => {
    enteringRef.current = isEnteringAuth;
  }, [isEnteringAuth]);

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
      const id = window.setTimeout(() => setWebglFailed(true), 0);
      return () => window.clearTimeout(id);
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0, 2.75);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.className = "w-full h-full block select-none";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const earthGroup = new THREE.Group();
    // Posisi awal menghadap Asia-Pasifik / Indonesia (106.8°E) dengan kemiringan aksial elegan
    earthGroup.rotation.y = -(106.8 + 90) * DEG2RAD;
    earthGroup.rotation.x = 12 * DEG2RAD;
    scene.add(earthGroup);

    const disposables: Array<{ dispose: () => void }> = [];
    const loader = new THREE.TextureLoader();

    const dayTex = loader.load("/textures/earth-day.jpg");
    const nightTex = loader.load("/textures/earth-night.jpg");
    const topoTex = loader.load("/textures/earth-topology.png");
    const cloudTex = loader.load("/textures/earth-clouds.png");
    dayTex.colorSpace = THREE.SRGBColorSpace;
    nightTex.colorSpace = THREE.SRGBColorSpace;
    cloudTex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(dayTex, nightTex, topoTex, cloudTex);

    // 1. Bola Bumi Utama (Real-Time UTC Day/Night GLSL)
    const sunInit = computeSunDirectionLocal(new Date());
    const earthGeom = new THREE.SphereGeometry(EARTH_RADIUS, 64, 64);
    const earthMat = createDayNightEarthMaterial(
      dayTex,
      nightTex,
      topoTex,
      new THREE.Vector3(sunInit.x, sunInit.y, sunInit.z)
    );
    const earthMesh = new THREE.Mesh(earthGeom, earthMat);
    earthGroup.add(earthMesh);
    disposables.push(earthGeom, earthMat);

    // 2. Lapisan Awan Lembut (Differential Drift)
    const cloudGeom = new THREE.SphereGeometry(EARTH_RADIUS * 1.011, 48, 48);
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeom, cloudMat);
    earthGroup.add(cloudMesh);
    disposables.push(cloudGeom, cloudMat);

    // 3. Atmosfer Fresnel Halo
    const atmoGeom = new THREE.SphereGeometry(EARTH_RADIUS * 1.13, 48, 48);
    const atmoMat = createAtmosphereHaloMaterial();
    const atmoMesh = new THREE.Mesh(atmoGeom, atmoMat);
    earthGroup.add(atmoMesh);
    disposables.push(atmoGeom, atmoMat);

    // 4. Financial Hub Beacons + Orbital Data Arcs ke Jakarta (IDX)
    const jakartaHub = FINANCIAL_HUBS[0];
    const arcMaterials: THREE.ShaderMaterial[] = [];

    const beaconGeom = new THREE.SphereGeometry(0.011, 12, 12);
    const primaryBeaconGeom = new THREE.SphereGeometry(0.016, 14, 14);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
    const primaryBeaconMat = new THREE.MeshBasicMaterial({ color: 0x99f6e4 });
    disposables.push(beaconGeom, primaryBeaconGeom, beaconMat, primaryBeaconMat);

    // Cincin radar halus di atas Jakarta
    const jakartaRingGeom = new THREE.RingGeometry(0.022, 0.032, 28);
    const jakartaRingMat = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const jakartaRing = new THREE.Mesh(jakartaRingGeom, jakartaRingMat);
    const jktPos = toVec3(jakartaHub.lat, jakartaHub.lon, EARTH_RADIUS * 1.015);
    jakartaRing.position.copy(jktPos);
    jakartaRing.lookAt(jktPos.clone().multiplyScalar(2));
    earthGroup.add(jakartaRing);
    disposables.push(jakartaRingGeom, jakartaRingMat);

    FINANCIAL_HUBS.forEach((hub, idx) => {
      const pos = toVec3(hub.lat, hub.lon, EARTH_RADIUS * 1.012);
      const dot = new THREE.Mesh(
        hub.isPrimary ? primaryBeaconGeom : beaconGeom,
        hub.isPrimary ? primaryBeaconMat : beaconMat
      );
      dot.position.copy(pos);
      earthGroup.add(dot);

      if (!hub.isPrimary) {
        const start = toVec3(hub.lat, hub.lon, EARTH_RADIUS * 1.008);
        const end = toVec3(jakartaHub.lat, jakartaHub.lon, EARTH_RADIUS * 1.008);
        const angle = start.angleTo(end);
        const mid = start.clone().add(end).multiplyScalar(0.5);
        if (mid.lengthSq() < 0.0001) mid.set(0, 1, 0);
        mid.normalize().multiplyScalar(EARTH_RADIUS + 0.14 + Math.min(0.38, angle * 0.2));
        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const tubeGeom = new THREE.TubeGeometry(curve, 44, 0.0032, 6, false);
        const arcMat = createOrbitalArcMaterial(idx * 0.27);
        const arcMesh = new THREE.Mesh(tubeGeom, arcMat);
        earthGroup.add(arcMesh);
        arcMaterials.push(arcMat);
        disposables.push(tubeGeom, arcMat);
      }
    });

    // 5. Deep Space Starfield Dust
    const starCount = 420;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const r = 4.2 + Math.random() * 5.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xbbe8e4,
      size: 0.022,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const starPoints = new THREE.Points(starGeom, starMat);
    scene.add(starPoints);
    disposables.push(starGeom, starMat);

    // Responsive Framing (Off-center kanan-bawah di desktop ala Orbital Observatory)
    let baseCamZ = 2.68;
    const handleResize = () => {
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      const isDesktop = width >= 1024;
      const dpr = Math.min(window.devicePixelRatio || 1, isDesktop ? 2 : 1.5);

      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);

      baseCamZ = isDesktop ? 2.52 : width >= 640 ? 2.95 : 3.28;
      if (isDesktop) {
        // Geser pusat bumi ke kanan (+20% viewport) & sedikit bawah agar kartu kiri super lega
        camera.setViewOffset(width, height, -width * 0.21, -height * 0.04, width, height);
      } else {
        camera.setViewOffset(width, height, 0, -height * 0.08, width, height);
      }
      camera.updateProjectionMatrix();
    };
    handleResize();

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Update arah matahari real-time tiap 60 detik
    const sunInterval = window.setInterval(() => {
      const nextSun = computeSunDirectionLocal(new Date());
      earthMat.uniforms.uSunDirLocal.value.set(nextSun.x, nextSun.y, nextSun.z).normalize();
    }, 60_000);

    // Interaksi: Micro-Parallax + Drag-to-Inspect di area langit kosong
    let targetPointerX = 0;
    let targetPointerY = 0;
    let smoothPointerX = 0;
    let smoothPointerY = 0;
    let isOverCard = false;

    let isDragging = false;
    let lastDragX = 0;
    let lastDragY = 0;
    let dragVelX = 0;
    let dragVelY = 0;
    let userPitchOffset = 0;

    const handleWindowPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      targetPointerX = nx;
      targetPointerY = ny;

      const target = e.target as HTMLElement | null;
      isOverCard = Boolean(target?.closest("[data-login-card='true']"));

      if (isDragging) {
        const dx = e.clientX - lastDragX;
        const dy = e.clientY - lastDragY;
        lastDragX = e.clientX;
        lastDragY = e.clientY;
        dragVelX = dx * 0.0055;
        dragVelY = dy * 0.004;
        earthGroup.rotation.y += dragVelX;
        userPitchOffset = Math.max(-0.55, Math.min(0.55, userPitchOffset + dragVelY));
      }
    };

    const handleCanvasPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      isDragging = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      dragVelX = 0;
      dragVelY = 0;
      renderer.domElement.style.cursor = "grabbing";
    };

    const handleWindowPointerUp = () => {
      if (!isDragging) return;
      isDragging = false;
      renderer.domElement.style.cursor = "grab";
    };

    renderer.domElement.style.cursor = "grab";
    renderer.domElement.addEventListener("pointerdown", handleCanvasPointerDown);
    window.addEventListener("pointermove", handleWindowPointerMove, { passive: true });
    window.addEventListener("pointerup", handleWindowPointerUp);

    // Render Loop (auto-pause saat tab hidden, keluar viewport, atau GPU context lost)
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let isContextLost = false;
    let isInView = true;

    const renderFrame = (now: number) => {
      rafId = 0;
      if (document.hidden || !isInView || isContextLost) {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      // Micro-parallax lembut (melunak ketika kursor berada di atas kartu login)
      const parallaxGain = effectiveReducedMotion ? 0 : isOverCard ? 0.045 : 0.14;
      smoothPointerX += (targetPointerX * parallaxGain - smoothPointerX) * Math.min(1, dt * 4.5);
      smoothPointerY += (targetPointerY * parallaxGain - smoothPointerY) * Math.min(1, dt * 4.5);

      if (!effectiveReducedMotion && !isDragging) {
        // Rotasi bumi sangat tenang + peluruhan inersia pasca drag
        earthGroup.rotation.y += dt * 0.042 + dragVelX;
        dragVelX *= 0.92;
        dragVelY *= 0.92;
        userPitchOffset = Math.max(-0.55, Math.min(0.55, userPitchOffset + dragVelY));
        cloudMesh.rotation.y += dt * 0.011;
        starPoints.rotation.y -= dt * 0.005;
      }

      const targetPitch = 12 * DEG2RAD + userPitchOffset + smoothPointerY * 0.35;
      earthGroup.rotation.x += (targetPitch - earthGroup.rotation.x) * Math.min(1, dt * 5);
      earthGroup.position.x = -smoothPointerX * 0.12;
      earthGroup.position.y = smoothPointerY * 0.08;

      // Subtle camera zoom-in saat user klik tombol OAuth ("entering orbit")
      const targetZ = enteringRef.current ? baseCamZ - 0.32 : baseCamZ;
      camera.position.z += (targetZ - camera.position.z) * Math.min(1, dt * 3.8);

      // Update animasi pulse Jakarta & komet orbital
      const pulse = 1 + Math.sin(elapsed * 2.2) * 0.18;
      jakartaRing.scale.set(pulse, pulse, 1);
      jakartaRingMat.opacity = 0.42 + (Math.sin(elapsed * 2.2) * 0.5 + 0.5) * 0.35;
      for (const mat of arcMaterials) {
        mat.uniforms.uTime.value = elapsed;
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(renderFrame);
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (effectiveReducedMotion || isContextLost || !isInView || document.hidden || rafId !== 0) {
        return;
      }
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
      stopLoop();
      setContextLost(true);
    };

    const handleContextRestored = () => {
      isContextLost = false;
      setContextLost(false);
      handleResize();
      if (effectiveReducedMotion) {
        renderer.render(scene, camera);
      } else {
        startLoop();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else if (!effectiveReducedMotion) {
        startLoop();
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        isInView = Boolean(entries[0]?.isIntersecting);
        if (!isInView) {
          stopLoop();
        } else if (!effectiveReducedMotion) {
          startLoop();
        }
      },
      { threshold: 0.01 }
    );
    io.observe(container);

    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", handleContextRestored);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (effectiveReducedMotion) {
      // Render sekali saja (tetap tampilkan bumi siang-malam real-time tanpa animasi gerak)
      const checkTexReady = window.setTimeout(() => {
        if (!isContextLost) renderer.render(scene, camera);
      }, 350);
      renderer.render(scene, camera);
      return () => {
        window.clearTimeout(checkTexReady);
        window.clearInterval(sunInterval);
        io.disconnect();
        resizeObserver.disconnect();
        document.removeEventListener("visibilitychange", handleVisibilityChange);
        renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
        renderer.domElement.removeEventListener("webglcontextrestored", handleContextRestored);
        renderer.domElement.removeEventListener("pointerdown", handleCanvasPointerDown);
        window.removeEventListener("pointermove", handleWindowPointerMove);
        window.removeEventListener("pointerup", handleWindowPointerUp);
        for (const d of disposables) d.dispose();
        renderer.dispose();
      };
    }

    startLoop();

    return () => {
      stopLoop();
      window.clearInterval(sunInterval);
      io.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", handleContextRestored);
      renderer.domElement.removeEventListener("pointerdown", handleCanvasPointerDown);
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("pointerup", handleWindowPointerUp);
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [effectiveReducedMotion]);

  return (
    <>
      {(webglFailed || contextLost) && (
        <div
          aria-hidden="true"
          data-testid="login-earth-fallback"
          className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
          style={{
            background:
              "radial-gradient(circle at 74% 56%, rgba(45, 212, 191, 0.22) 0%, rgba(16, 54, 72, 0.42) 24%, rgba(8, 10, 15, 0.96) 56%)",
          }}
        />
      )}
      {!webglFailed && (
        <div
          ref={containerRef}
          data-cursor-hint="Drag · Putar Bumi"
          aria-label="Visualisasi Bumi 3D Siang-Malam Real-Time"
          className={`fixed inset-0 z-0 overflow-hidden ${
            contextLost ? "opacity-0 pointer-events-none" : ""
          }`}
        />
      )}
    </>
  );
};
