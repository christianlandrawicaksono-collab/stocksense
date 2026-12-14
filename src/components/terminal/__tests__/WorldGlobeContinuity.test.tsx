import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rendererStats = vi.hoisted(() => ({
  createdCount: 0,
  disposeCount: 0,
  lastCanvas: null as HTMLCanvasElement | null,
}));

vi.mock("three", () => {
  class Vec2 {
    x: number;
    y: number;
    constructor(x = 0, y = 0) {
      this.x = x;
      this.y = y;
    }
    set(x: number, y: number) {
      this.x = x;
      this.y = y;
      return this;
    }
  }
  class Vec3 {
    x: number;
    y: number;
    z: number;
    constructor(x = 0, y = 0, z = 0) {
      this.x = x;
      this.y = y;
      this.z = z;
    }
    set(x: number, y: number, z: number) {
      this.x = x;
      this.y = y;
      this.z = z;
      return this;
    }
    copy(v: Vec3) {
      this.x = v.x;
      this.y = v.y;
      this.z = v.z;
      return this;
    }
    clone() {
      return new Vec3(this.x, this.y, this.z);
    }
    add(v: Vec3) {
      this.x += v.x;
      this.y += v.y;
      this.z += v.z;
      return this;
    }
    sub(v: Vec3) {
      this.x -= v.x;
      this.y -= v.y;
      this.z -= v.z;
      return this;
    }
    addScaledVector(v: Vec3, s: number) {
      this.x += v.x * s;
      this.y += v.y * s;
      this.z += v.z * s;
      return this;
    }
    multiplyScalar(s: number) {
      this.x *= s;
      this.y *= s;
      this.z *= s;
      return this;
    }
    normalize() {
      return this;
    }
    dot() {
      return 0.5;
    }
    lengthSq() {
      return this.x * this.x + this.y * this.y + this.z * this.z;
    }
    angleTo() {
      return 0.5;
    }
    applyMatrix4() {
      return this;
    }
    project() {
      return this;
    }
  }
  class Mat4 {
    clone() {
      return new Mat4();
    }
  }
  class Color {
    constructor() {}
    set() {
      return this;
    }
    setHex() {
      return this;
    }
    copy() {
      return this;
    }
    lerp() {
      return this;
    }
  }
  class DisposableGeo {
    setAttribute() {}
    dispose() {}
  }
  class DisposableMat {
    uniforms: Record<string, { value: unknown }>;
    blending = 1;
    color = new Color();
    opacity = 1;
    needsUpdate = false;
    constructor(opts?: { uniforms?: Record<string, { value: unknown }> }) {
      this.uniforms = opts?.uniforms ?? {
        uDayMap: { value: null },
        uNightMap: { value: null },
        uTopoMap: { value: null },
        uSunDirLocal: { value: new Vec3(1, 0, 0) },
        uSolarMode: { value: 1 },
        uLightEditorial: { value: 0 },
        uCartographyMix: { value: 0 },
        uColorInner: { value: new Color() },
        uColorOuter: { value: new Color() },
        uStrength: { value: 0.85 },
        uTime: { value: 0 },
        uBaseOpacity: { value: 0.4 },
      };
    }
    dispose() {}
  }
  class Obj3D {
    children: Obj3D[] = [];
    position = new Vec3();
    rotation = { order: "XYZ", x: 0, y: 0, z: 0 };
    quaternion = { setFromUnitVectors: () => {} };
    scale = { setScalar: () => {} };
    matrix = new Mat4();
    matrixWorld = new Mat4();
    visible = true;
    userData: Record<string, unknown> = {};
    material: unknown;
    geometry: unknown;
    constructor(geo?: unknown, mat?: unknown) {
      this.geometry = geo ?? new DisposableGeo();
      this.material = mat ?? new DisposableMat();
    }
    add(child: Obj3D) {
      this.children.push(child);
    }
    remove(child: Obj3D) {
      this.children = this.children.filter((c) => c !== child);
    }
    lookAt() {}
    updateMatrix() {}
    updateMatrixWorld() {}
    setMatrixAt() {}
  }
  class Instanced extends Obj3D {
    instanceMatrix = { needsUpdate: false };
  }
  class Tex {
    colorSpace = "";
    anisotropy = 1;
    generateMipmaps = true;
    minFilter = 0;
    magFilter = 0;
    needsUpdate = false;
    dispose() {}
  }

  return {
    Vector2: Vec2,
    Vector3: Vec3,
    Matrix4: Mat4,
    Color,
    BufferGeometry: DisposableGeo,
    SphereGeometry: DisposableGeo,
    PlaneGeometry: DisposableGeo,
    RingGeometry: DisposableGeo,
    CylinderGeometry: DisposableGeo,
    OctahedronGeometry: DisposableGeo,
    CircleGeometry: DisposableGeo,
    TubeGeometry: DisposableGeo,
    Float32BufferAttribute: class {},
    BufferAttribute: class {},
    PointsMaterial: DisposableMat,
    MeshBasicMaterial: DisposableMat,
    LineBasicMaterial: DisposableMat,
    ShaderMaterial: DisposableMat,
    CanvasTexture: Tex,
    TextureLoader: class {
      load() {}
    },
    QuadraticBezierCurve3: class {},
    CatmullRomCurve3: class {},
    Points: Obj3D,
    Mesh: Obj3D,
    Group: Obj3D,
    Scene: Obj3D,
    LineSegments: Obj3D,
    InstancedMesh: Instanced,
    Object3D: Obj3D,
    PerspectiveCamera: class {
      aspect = 1;
      position = new Vec3();
      view: unknown = null;
      setViewOffset() {
        this.view = {};
      }
      clearViewOffset() {
        this.view = null;
      }
      updateProjectionMatrix() {}
      lookAt() {}
    },
    Raycaster: class {
      setFromCamera() {}
      intersectObjects() {
        return [];
      }
    },
    WebGLRenderer: class {
      domElement: HTMLCanvasElement;
      capabilities = { getMaxAnisotropy: () => 4 };
      constructor() {
        rendererStats.createdCount += 1;
        this.domElement = document.createElement("canvas");
        rendererStats.lastCanvas = this.domElement;
      }
      setPixelRatio() {}
      setSize() {}
      render() {}
      dispose() {
        rendererStats.disposeCount += 1;
      }
    },
    NormalBlending: 1,
    AdditiveBlending: 2,
    DoubleSide: 2,
    BackSide: 1,
    SRGBColorSpace: "srgb",
    LinearFilter: 1006,
  };
});

import { WorldGlobe3D } from "../WorldGlobe3D";
import { resetGlobeEngineForTest } from "../globe/globeEngine";

describe("WorldGlobe3D cross-mode WebGL continuity", () => {
  beforeEach(() => {
    rendererStats.createdCount = 0;
    rendererStats.disposeCount = 0;
    rendererStats.lastCanvas = null;
    resetGlobeEngineForTest();

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        ({
          fillStyle: "",
          strokeStyle: "",
          lineWidth: 1,
          fillRect: () => {},
          clearRect: () => {},
          beginPath: () => {},
          moveTo: () => {},
          lineTo: () => {},
          closePath: () => {},
          fill: () => {},
          stroke: () => {},
          createRadialGradient: () => ({ addColorStop: () => {} }),
          getImageData: () => ({ data: new Uint8ClampedArray(720 * 360 * 4) }),
        }) as unknown as CanvasRenderingContext2D
    );
  });

  afterEach(() => {
    resetGlobeEngineForTest();
    vi.restoreAllMocks();
  });

  it("reparents and reuses the single WebGLRenderer across berita <-> terminal switches without disposing GPU resources", () => {
    const beritaMount = render(
      <WorldGlobe3D
        visualTheme="editorial-atlas"
        seamless
        newsPins={[
          {
            id: "ID",
            chapterId: "ID",
            label: "Indonesia",
            city: "Jakarta",
            lat: -6.2,
            lon: 106.8,
            isoNumeric: "360",
            newsCount: 4,
            sentiment: "BULLISH",
            accentHex: "#0D7680",
          },
        ]}
        selectedNewsPinId="ID"
      />
    );

    expect(rendererStats.createdCount).toBe(1);
    expect(rendererStats.disposeCount).toBe(0);
    expect(beritaMount.container.querySelector("canvas")).toBe(rendererStats.lastCanvas);

    beritaMount.unmount();
    expect(rendererStats.disposeCount).toBe(0);

    const terminalMount = render(
      <WorldGlobe3D
        visualTheme="dark-orbital"
        hubs={[
          {
            id: "ID",
            countryName: "Indonesia",
            city: "Jakarta",
            exchange: "IDX",
            region: "Asia-Pasifik",
            lat: -6.2,
            lon: 106.8,
            isoNumeric: "360",
            currency: "IDR",
            primaryIndex: {
              symbol: "^JKSE",
              name: "IHSG",
              value: 7300,
              changePercent: 0.45,
            },
            session: {
              isOpen: true,
              statusLabel: "Buka",
              detailLabel: "Sesi I",
              localTime: "10:00 WIB",
            },
            stocks: [],
          },
        ]}
        selectedHubId="ID"
      />
    );

    expect(rendererStats.createdCount).toBe(1);
    expect(rendererStats.disposeCount).toBe(0);
    expect(terminalMount.container.querySelector("canvas")).toBe(rendererStats.lastCanvas);

    terminalMount.unmount();
    expect(rendererStats.disposeCount).toBe(0);
  });
});
