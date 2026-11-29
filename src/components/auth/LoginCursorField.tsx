"use client";

import React, { useEffect, useRef } from "react";
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from "framer-motion";

interface TrailPoint {
  x: number;
  y: number;
  bornAt: number;
  isPressed: boolean;
}

const TRAIL_LIFETIME_MS = 280;
const MAX_TRAIL_POINTS = 22;
const SONAR_POOL_SIZE = 5;

function isFinePointerDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/**
 * Dual-Layer Interactive Orbital Cursor System khusus halaman /login (desktop fine-pointer):
 * 1) Background Coordinate Grid Spotlight (480px teal glow menyorot grid lintang/bujur ruang angkasa)
 * 2) Subtle Orbital Light Trail di Canvas 2D (auto-idle 0% CPU saat kursor berhenti)
 * 3) Precision Orbital Reticle Ring + Contextual Micro-Hint (mempertahankan kursor native OS!)
 * 4) Background Click Dual Sonar Pulse (DOM pool imperatif, 0 React re-render)
 * 5) Live Orbital Coordinate Readout tipis di sudut kanan-bawah
 */
export const LoginCursorField: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();

  const rawX = useMotionValue(-300);
  const rawY = useMotionValue(-300);
  const ringX = useSpring(rawX, { stiffness: 420, damping: 32, mass: 0.45 });
  const ringY = useSpring(rawY, { stiffness: 420, damping: 32, mass: 0.45 });
  const spotX = useSpring(rawX, { stiffness: 180, damping: 30, mass: 0.65 });
  const spotY = useSpring(rawY, { stiffness: 180, damping: 30, mass: 0.65 });
  const fieldOpacity = useMotionValue(0);
  const smoothOpacity = useSpring(fieldOpacity, { stiffness: 200, damping: 28 });

  const spotlightBg = useMotionTemplate`radial-gradient(480px circle at ${spotX}px ${spotY}px, rgba(45, 212, 191, 0.13), rgba(30, 123, 133, 0.05) 38%, transparent 72%)`;
  const gridMask = useMotionTemplate`radial-gradient(360px circle at ${spotX}px ${spotY}px, rgba(0, 0, 0, 0.95) 0%, rgba(0, 0, 0, 0.32) 48%, transparent 82%)`;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ringElRef = useRef<HTMLDivElement | null>(null);
  const hintElRef = useRef<HTMLSpanElement | null>(null);
  const coordElRef = useRef<HTMLDivElement | null>(null);
  const sonarLayerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (shouldReduceMotion || !isFinePointerDevice()) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let isPressed = false;
    let sonarIdx = 0;

    const trail: TrailPoint[] = [];
    const sonarNodes: HTMLSpanElement[] = [];

    if (sonarLayerRef.current) {
      sonarLayerRef.current.innerHTML = "";
      for (let i = 0; i < SONAR_POOL_SIZE; i += 1) {
        const span = document.createElement("span");
        span.className =
          "fixed top-0 left-0 w-9 h-9 rounded-full border border-[#2DD4BF]/80 pointer-events-none opacity-0 will-change-transform";
        span.style.transform = "translate3d(-120px, -120px, 0)";
        sonarLayerRef.current.appendChild(span);
        sonarNodes.push(span);
      }
    }

    const resizeCanvas = () => {
      if (!canvas || !ctx) return;
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();

    const drawTrail = (now: number) => {
      if (!ctx) {
        rafId = 0;
        return;
      }

      ctx.clearRect(0, 0, width, height);

      while (trail.length > 0 && now - trail[0].bornAt > TRAIL_LIFETIME_MS) {
        trail.shift();
      }

      if (trail.length >= 2) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        for (let i = 1; i < trail.length; i += 1) {
          const prev = trail[i - 1];
          const curr = trail[i];
          const age = now - curr.bornAt;
          const life = Math.max(0, 1 - age / TRAIL_LIFETIME_MS);
          const progress = i / trail.length;
          const alpha = life * progress * (curr.isPressed ? 0.56 : 0.34);
          if (alpha <= 0.01) continue;

          const midX = (prev.x + curr.x) * 0.5;
          const midY = (prev.y + curr.y) * 0.5;

          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
          ctx.strokeStyle = curr.isPressed
            ? `rgba(153, 246, 228, ${alpha.toFixed(3)})`
            : `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
          ctx.lineWidth = (curr.isPressed ? 2.1 : 1.35) * (0.35 + progress * 0.65);
          ctx.stroke();
        }
      }

      if (trail.length > 0) {
        rafId = window.requestAnimationFrame(drawTrail);
      } else {
        rafId = 0;
      }
    };

    const ensureLoop = () => {
      if (!rafId && ctx) {
        rafId = window.requestAnimationFrame(drawTrail);
      }
    };

    const spawnSonar = (x: number, y: number) => {
      if (sonarNodes.length === 0) return;
      const node = sonarNodes[sonarIdx % sonarNodes.length];
      sonarIdx += 1;
      node.getAnimations().forEach((a) => a.cancel());
      node.style.left = `${x - 18}px`;
      node.style.top = `${y - 18}px`;
      node.animate(
        [
          { transform: "scale(0.35)", opacity: 0.72 },
          { transform: "scale(2.85)", opacity: 0 },
        ],
        {
          duration: 580,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          fill: "forwards",
        }
      );
    };

    const updateInteractiveRing = (target: HTMLElement | null) => {
      const ringEl = ringElRef.current;
      const hintEl = hintElRef.current;
      if (!ringEl || !hintEl) return;

      const interactiveEl = target?.closest<HTMLElement>(
        "[data-cursor-interactive='true'], button, a"
      );
      const hintCarrier = target?.closest<HTMLElement>("[data-cursor-hint]");
      const hintText = hintCarrier?.getAttribute("data-cursor-hint") || "";

      if (interactiveEl) {
        ringEl.style.width = "38px";
        ringEl.style.height = "38px";
        ringEl.style.borderColor = "rgba(45, 212, 191, 0.85)";
        ringEl.style.backgroundColor = "rgba(45, 212, 191, 0.08)";
      } else {
        ringEl.style.width = "26px";
        ringEl.style.height = "26px";
        ringEl.style.borderColor = "rgba(45, 212, 191, 0.42)";
        ringEl.style.backgroundColor = "transparent";
      }

      if (hintText) {
        hintEl.textContent = hintText;
        hintEl.style.opacity = "1";
      } else {
        hintEl.style.opacity = "0";
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const x = e.clientX;
      const y = e.clientY;
      rawX.set(x);
      rawY.set(y);
      fieldOpacity.set(1);

      const now = performance.now();
      const prev = trail[trail.length - 1];
      if (!prev || Math.hypot(x - prev.x, y - prev.y) >= 3) {
        trail.push({ x, y, bornAt: now, isPressed });
        if (trail.length > MAX_TRAIL_POINTS) trail.shift();
        ensureLoop();
      }

      updateInteractiveRing(e.target as HTMLElement | null);

      // Update live orbital coordinate readout (imperatif, 0 React re-render)
      if (coordElRef.current) {
        const lat = (0.5 - y / Math.max(1, height)) * 120;
        const lon = (x / Math.max(1, width) - 0.5) * 240 + 106.8;
        const wrappedLon = ((((lon + 180) % 360) + 360) % 360) - 180;
        const latStr = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"}`;
        const lonStr = `${Math.abs(wrappedLon).toFixed(1)}°${wrappedLon >= 0 ? "E" : "W"}`;
        coordElRef.current.textContent = `ORBITAL CURSOR · ${latStr} · ${lonStr}`;
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      isPressed = true;
      const target = e.target as HTMLElement | null;
      const onCard = Boolean(target?.closest("[data-login-card='true']"));
      if (!onCard) {
        spawnSonar(e.clientX, e.clientY);
      }
    };

    const handlePointerUp = () => {
      isPressed = false;
    };

    const handlePointerLeave = () => {
      fieldOpacity.set(0);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointerup", handlePointerUp, { passive: true });
    document.addEventListener("mouseleave", handlePointerLeave);
    window.addEventListener("resize", resizeCanvas);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("mouseleave", handlePointerLeave);
      window.removeEventListener("resize", resizeCanvas);
    };
  }, [shouldReduceMotion, rawX, rawY, fieldOpacity]);

  if (shouldReduceMotion) return null;

  return (
    <>
      {/* Layer 1a: Ambient Teal Spotlight di ruang angkasa */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] hidden md:block"
        style={{
          opacity: smoothOpacity,
          backgroundImage: spotlightBg,
        }}
      />

      {/* Layer 1b: Hidden Orbital Coordinate Grid yang menyala di sekitar kursor */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] hidden md:block opacity-70"
        style={{
          opacity: smoothOpacity,
          backgroundImage:
            "linear-gradient(to right, rgba(45, 212, 191, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(45, 212, 191, 0.14) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: gridMask,
          WebkitMaskImage: gridMask,
        }}
      />

      {/* Layer 2: Canvas 2D Subtle Orbital Teal Trail */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[25] hidden md:block"
      />

      {/* Layer 3: Imperative Click Sonar Ripple Pool */}
      <div
        ref={sonarLayerRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[26] hidden md:block overflow-hidden"
      />

      {/* Layer 4: Precision Orbital Reticle Ring + Micro-Hint Pill */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-[45] hidden md:flex items-center"
        style={{
          x: ringX,
          y: ringY,
          opacity: smoothOpacity,
          translateX: "-50%",
          translateY: "-50%",
        }}
      >
        <div
          ref={ringElRef}
          className="w-[26px] h-[26px] rounded-full border border-[#2DD4BF]/45 transition-[width,height,border-color,background-color] duration-150 ease-out"
        />
        <span
          ref={hintElRef}
          className="ml-2.5 px-2 py-0.5 rounded bg-[#080B12]/85 border border-[#2DD4BF]/30 text-[#99F6E4] font-mono text-[10px] tracking-wide whitespace-nowrap opacity-0 transition-opacity duration-150 backdrop-blur-sm"
        />
      </motion.div>

      {/* Layer 5: Ultra-faint Orbital Telemetry Coordinate Readout (tepat di atas footer bar) */}
      <div
        ref={coordElRef}
        aria-hidden="true"
        className="pointer-events-none fixed bottom-14 right-6 z-[15] hidden lg:block font-mono text-[10px] tracking-[0.14em] text-[#2DD4BF]/55 select-none"
      >
        ORBITAL CURSOR · 06.2°S · 106.8°E
      </div>
    </>
  );
};
