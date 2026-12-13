import * as THREE from "three";

/**
 * Custom GLSL Dark Orbital Earth Shader:
 * - Color-grades NASA Blue Marble ke palet Obsidian Sapphire + Steel Slate (tanpa pantulan plastik)
 * - Real-time topographic micro-hillshading dari earth-topology.png
 * - Real-time UTC Day/Night Terminator dengan golden twilight band & NASA Black Marble city lights
 * - Built-in front atmospheric rim scattering
 */
export function createOrbitalEarthMaterial(
  dayTex: THREE.Texture,
  nightTex: THREE.Texture,
  topoTex: THREE.Texture,
  sunDirLocal: THREE.Vector3,
  isEditorialLight: boolean,
  initialCartographyMix: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: dayTex },
      uNightMap: { value: nightTex },
      uTopoMap: { value: topoTex },
      uSunDirLocal: { value: sunDirLocal.clone().normalize() },
      uSolarMode: { value: 1.0 },
      uLightEditorial: { value: isEditorialLight ? 1.0 : 0.0 },
      uCartographyMix: { value: initialCartographyMix },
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
      uniform float uSolarMode;
      uniform float uLightEditorial;
      uniform float uCartographyMix;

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

        // Deteksi lautan vs kontinen dari NASA Blue Marble + elevasi topografi
        float blueDominance = rawDay.b - max(rawDay.r, rawDay.g) * 0.86;
        float oceanMask = smoothstep(0.015, 0.12, blueDominance) * (1.0 - smoothstep(0.08, 0.22, topoC));
        float landMask = 1.0 - oceanMask;

        // Micro-hillshade dari gradien topografi untuk relief pegunungan 3D halus
        float slopeX = (topoR - topoC) * 4.2;
        float slopeY = (topoU - topoC) * 4.2;
        float reliefShade = clamp(1.0 + (slopeX * 0.65 - slopeY * 0.55) * landMask, 0.72, 1.38);

        // Lampu kota NASA Black Marble (core + soft bloom halo)
        vec3 nBlur = (
          texture2D(uNightMap, vUv + vec2(0.0014, 0.0)).rgb +
          texture2D(uNightMap, vUv - vec2(0.0014, 0.0)).rgb +
          texture2D(uNightMap, vUv + vec2(0.0, 0.0022)).rgb +
          texture2D(uNightMap, vUv - vec2(0.0, 0.0022)).rgb
        ) * 0.25;

        float coreWarm = max(0.0, rawNight.r - rawNight.b * 0.66) + max(0.0, rawNight.g - rawNight.b * 0.78) * 0.55;
        float haloWarm = max(0.0, nBlur.r - nBlur.b * 0.66) + max(0.0, nBlur.g - nBlur.b * 0.78) * 0.55;
        float cityCore = smoothstep(0.032, 0.25, coreWarm);
        float cityHalo = smoothstep(0.022, 0.22, haloWarm);

        // Real-time Solar Day/Night Terminator & Studio Spherical Shading
        float sunDot = dot(normalize(vLocalNormal), normalize(uSunDirLocal));
        float realDayMix = smoothstep(-0.20, 0.24, sunDot);
        float dayMix = mix(0.84, realDayMix, uSolarMode);
        float ndotv = clamp(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
        float frontRim = pow(1.0 - ndotv, 3.6);
        float dayLum = dot(rawDay, vec3(0.299, 0.587, 0.114));

        // === PATH 0: DARK ORBITAL EARTH (MODE TERMINAL) ===
        vec3 oceanDayDark = mix(vec3(0.032, 0.078, 0.145), vec3(0.068, 0.155, 0.255), clamp(dayLum * 2.1, 0.0, 1.0));
        vec3 landBaseDark = mix(vec3(0.115, 0.185, 0.255), vec3(0.235, 0.355, 0.435), clamp(dayLum * 1.45 + topoC * 0.45, 0.0, 1.0));
        vec3 landDayDark = mix(landBaseDark, rawDay * vec3(0.55, 0.72, 0.82), 0.24) * reliefShade;
        vec3 gradedDayDark = mix(landDayDark, oceanDayDark, oceanMask);

        vec3 oceanNightDark = vec3(0.014, 0.028, 0.058);
        vec3 landNightDark = vec3(0.036, 0.058, 0.095) * (0.85 + topoC * 0.35);
        vec3 goldLightsDark = vec3(1.0, 0.87, 0.48) * cityCore * 2.05 + vec3(0.96, 0.56, 0.14) * cityHalo * 0.92;
        vec3 gradedNightDark = mix(landNightDark, oceanNightDark, oceanMask) + goldLightsDark;

        float diffuseLiftDark = mix(0.86, 1.16, smoothstep(-0.1, 0.9, sunDot));
        vec3 darkSurface = mix(gradedNightDark, gradedDayDark * diffuseLiftDark, dayMix);

        float sunsetBand = exp(-pow((sunDot + 0.05) * 6.4, 2.0)) * uSolarMode;
        float dawnScatter = exp(-pow((sunDot - 0.085) * 5.0, 2.0)) * uSolarMode;
        darkSurface += vec3(0.98, 0.50, 0.15) * sunsetBand * (0.34 + 0.16 * landMask);
        darkSurface += vec3(0.14, 0.74, 0.92) * dawnScatter * 0.24;
        vec3 rimColorDark = mix(vec3(0.11, 0.68, 0.72), vec3(0.24, 0.72, 0.96), dayMix * 0.55);
        darkSurface += rimColorDark * frontRim * (0.34 + 0.28 * dayMix);

        // === PATH 1: EDITORIAL DAYLIGHT SATELIT ATLAS (KERTAS TERANG FT) ===
        float studioKey = clamp(dot(normalize(vViewNormal), normalize(vec3(-0.35, 0.45, 0.82))), 0.0, 1.0);
        float studioShade = mix(0.76, 1.08, studioKey);

        vec3 oceanAtlasDay = mix(vec3(0.115, 0.265, 0.355), vec3(0.205, 0.425, 0.525), clamp(dayLum * 1.9 + studioKey * 0.22, 0.0, 1.0));
        vec3 warmSageLand = mix(vec3(0.45, 0.54, 0.48), vec3(0.84, 0.80, 0.72), clamp(dayLum * 1.15 + topoC * 0.38, 0.0, 1.0));
        vec3 landAtlasDay = mix(rawDay * vec3(1.02, 1.02, 0.96), warmSageLand, 0.30) * clamp(reliefShade, 0.80, 1.24);
        vec3 atlasDay = mix(landAtlasDay, oceanAtlasDay, oceanMask) * studioShade;

        // Sisi malam lembut bergaya twilight indigo (tidak hitam legam di atas kertas terang)
        vec3 oceanAtlasNight = vec3(0.085, 0.155, 0.235);
        vec3 landAtlasNight = vec3(0.155, 0.225, 0.295) * (0.88 + topoC * 0.28);
        vec3 goldLightsAtlas = vec3(1.0, 0.87, 0.52) * cityCore * 1.45 + vec3(0.95, 0.60, 0.22) * cityHalo * 0.55;
        vec3 atlasNight = mix(landAtlasNight, oceanAtlasNight, oceanMask) + goldLightsAtlas;

        float atlasDayMix = mix(0.92, smoothstep(-0.28, 0.24, sunDot), uSolarMode);
        vec3 atlasSurface = mix(atlasNight, atlasDay, atlasDayMix);
        atlasSurface += vec3(0.96, 0.62, 0.28) * sunsetBand * 0.20;
        atlasSurface = mix(atlasSurface, vec3(0.74, 0.88, 0.92), frontRim * 0.38);

        // === PATH 2: FT CARTOGRAPHIC INK GLOBE (INFOGRAFIS KORAN FT 3D) ===
        float cartoVolume = mix(0.84, 1.05, studioKey);
        vec3 oceanCarto = mix(vec3(0.79, 0.855, 0.89), vec3(0.885, 0.92, 0.94), clamp(studioKey * 0.72 + dayLum * 0.25, 0.0, 1.0));
        vec3 landCarto = mix(vec3(0.975, 0.965, 0.945), vec3(0.915, 0.895, 0.855), clamp(topoC * 0.68, 0.0, 1.0)) * clamp(reliefShade, 0.86, 1.12);
        vec3 cartoBase = mix(landCarto, oceanCarto, oceanMask) * cartoVolume;
        // Terminator sangat halus di mode Kartografi agar tetap jernih seperti infografis cetak FT
        float cartoShadow = mix(1.0, mix(0.86, 1.0, smoothstep(-0.24, 0.22, sunDot)), uSolarMode * 0.65);
        vec3 cartoSurface = cartoBase * cartoShadow;
        cartoSurface = mix(cartoSurface, vec3(0.11, 0.44, 0.48), frontRim * 0.24);

        vec3 editorialSurface = mix(atlasSurface, cartoSurface, uCartographyMix);
        vec3 finalSurface = mix(darkSurface, editorialSurface, uLightEditorial);

        gl_FragColor = vec4(finalSurface, 1.0);
      }
    `,
  });
}

/**
 * Ultra-thin realistic outer atmosphere halo (adaptif Dark Orbital vs FT Light Editorial).
 */
export function createThinAtmosphereMaterial(isEditorialLight: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColorInner: { value: new THREE.Color(isEditorialLight ? "#0D7680" : "#2DD4BF") },
      uColorOuter: { value: new THREE.Color(isEditorialLight ? "#7EBAC6" : "#38BDF8") },
      uStrength: { value: isEditorialLight ? 0.28 : 0.85 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorInner;
      uniform vec3 uColorOuter;
      uniform float uStrength;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float rim = clamp(0.56 - dot(vNormal, vViewDir), 0.0, 1.0);
        float intensity = pow(rim, 3.6) * uStrength;
        vec3 col = mix(uColorOuter, uColorInner, clamp(rim * 1.8, 0.0, 1.0));
        gl_FragColor = vec4(col, intensity);
      }
    `,
    side: THREE.BackSide,
    blending: isEditorialLight ? THREE.NormalBlending : THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Soft editorial paper drop shadow disc sitting directly behind/under the 3D sphere
 * so it tracks camera.setViewOffset() automatically with zero CSS desync.
 */
export function createPaperShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.14,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, "rgba(29, 31, 35, 0.20)");
  grad.addColorStop(0.52, "rgba(29, 31, 35, 0.08)");
  grad.addColorStop(1, "rgba(29, 31, 35, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Custom GLSL Animated Comet Trail Material untuk 3D Tube Arcs menuju Jakarta.
 */
export function createCometArcMaterial(
  colorHex: number,
  isSelected: boolean,
  phaseOffset: number,
  isEditorialLight: boolean
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uSparkColor: { value: new THREE.Color(isEditorialLight ? "#FFFFFF" : "#E0FFFA") },
      uTime: { value: 0 },
      uPhase: { value: phaseOffset },
      uBaseOpacity: {
        value: isEditorialLight ? (isSelected ? 0.56 : 0.26) : isSelected ? 0.42 : 0.16,
      },
      uCometBoost: { value: isSelected ? 1.0 : 0.72 },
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
      uniform vec3 uSparkColor;
      uniform float uTime;
      uniform float uPhase;
      uniform float uBaseOpacity;
      uniform float uCometBoost;
      varying vec2 vUv;

      void main() {
        // Memudar lembut di kedua ujung arc
        float endFade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);

        // Komet cahaya berjalan dari bursa asal (0.0) menuju Jakarta (1.0)
        float head = fract(uTime * 0.32 + uPhase);
        float distBehind = head - vUv.x;
        if (distBehind < 0.0) distBehind += 1.0;

        float cometTail = smoothstep(0.26, 0.0, distBehind) * uCometBoost;
        float headSpark = exp(-distBehind * 42.0) * uCometBoost;

        float alpha = clamp((uBaseOpacity + cometTail * 0.78 + headSpark * 0.6) * endFade, 0.0, 1.0);
        vec3 finalCol = mix(uColor, uSparkColor, clamp(headSpark * 0.85, 0.0, 1.0));
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
    transparent: true,
    blending: isEditorialLight ? THREE.NormalBlending : THREE.AdditiveBlending,
    depthWrite: false,
  });
}
