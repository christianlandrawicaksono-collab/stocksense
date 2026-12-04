"use client";

import React, { useEffect, useRef } from "react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";

/**
 * Kurva & spring fisika cepat ala trading terminal modern (Rax Trade / Fey / Koyfin):
 * respons instan, damping tinggi, tanpa pantulan berlebih.
 */
export const EASE_TERMINAL = [0.16, 1, 0.3, 1] as const;

export const SPRING_SNAP = {
  type: "spring" as const,
  stiffness: 440,
  damping: 34,
  mass: 0.65,
};

export const SPRING_GAUGE = {
  type: "spring" as const,
  stiffness: 180,
  damping: 22,
  mass: 0.85,
};

function isFinePointer(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/**
 * Latar belakang ambient khusus mode Terminal (Opsi B + C):
 * 1) Canvas 2D Telemetry Dot-Matrix interaktif (bereaksi terhadap kursor & berdenyut halus, auto-pause saat hidden)
 * 2) Market-Pulse Adaptive Glow (nuansa horizon bergeser halus mengikuti status jam bursa BEI & gerak emiten aktif)
 * 3) Subtle anti-banding film grain overlay
 */
interface TerminalAmbientBackdropProps {
  isMarketOpen?: boolean;
  activeChangePercent?: number;
}

export const TerminalAmbientBackdrop: React.FC<TerminalAmbientBackdropProps> = ({
  isMarketOpen = true,
  activeChangePercent = 0,
}) => {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean; lastMove: number }>({
    x: -999,
    y: -999,
    active: false,
    lastMove: 0,
  });

  const pulseTone: "bullish" | "bearish" | "teal" =
    activeChangePercent >= 1.2
      ? "bullish"
      : activeChangePercent <= -1.2
      ? "bearish"
      : "teal";

  const pulseToneRef = useRef(pulseTone);
  const marketOpenRef = useRef(isMarketOpen);

  useEffect(() => {
    pulseToneRef.current = pulseTone;
  }, [pulseTone]);

  useEffect(() => {
    marketOpenRef.current = isMarketOpen;
  }, [isMarketOpen]);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const finePointer = isFinePointer();
    const onMove = (e: PointerEvent) => {
      if (!finePointer) return;
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      pointerRef.current.active = true;
      pointerRef.current.lastMove = performance.now();
    };
    const onLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener("resize", resize);
    if (finePointer) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("mouseleave", onLeave, { passive: true });
    }

    let animId = 0;
    let lastDraw = 0;
    const spacing = 38;
    const influenceRadius = 175;

    const drawFrame = (now: number) => {
      animId = requestAnimationFrame(drawFrame);
      if (document.hidden) return;

      // Run 60 FPS while pointer recently moved, throttle to ~28 FPS when idle to save battery
      const recentlyMoved = pointerRef.current.active && now - pointerRef.current.lastMove < 1200;
      const minInterval = recentlyMoved ? 16 : 36;
      if (now - lastDraw < minInterval) return;
      lastDraw = now;

      ctx.clearRect(0, 0, width, height);

      const tone = pulseToneRef.current;
      const openFactor = marketOpenRef.current ? 1.0 : 0.72;
      const accentRgb =
        tone === "bullish"
          ? "34, 197, 94"
          : tone === "bearish"
          ? "239, 68, 68"
          : "45, 212, 191";

      const px = pointerRef.current.x;
      const py = pointerRef.current.y;
      const ptrActive = pointerRef.current.active;
      const waveTime = now * 0.00055;

      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;

      for (let r = 0; r < rows; r += 1) {
        const y = r * spacing + 18;
        for (let c = 0; c < cols; c += 1) {
          const x = c * spacing + 18;

          // Subtle diagonal wave breathing
          const wave = Math.sin(x * 0.0045 + y * 0.0035 - waveTime) * 0.5 + 0.5;
          let alpha = (0.055 + wave * 0.045) * openFactor;
          let radius = 1.05;
          let isLit = false;

          if (ptrActive) {
            const dx = x - px;
            const dy = y - py;
            const distSq = dx * dx + dy * dy;
            if (distSq < influenceRadius * influenceRadius) {
              const dist = Math.sqrt(distSq);
              const strength = 1 - dist / influenceRadius;
              const eased = strength * strength;
              alpha = Math.min(0.65, alpha + eased * 0.48);
              radius = 1.05 + eased * 1.15;
              isLit = eased > 0.14;

              // Micro telemetry link toward pointer on very close nodes
              if (dist < 62) {
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(px, py);
                ctx.strokeStyle = `rgba(${accentRgb}, ${(eased * 0.16).toFixed(3)})`;
                ctx.lineWidth = 0.8;
                ctx.stroke();
              }
            }
          }

          ctx.fillStyle = isLit
            ? `rgba(${accentRgb}, ${alpha.toFixed(3)})`
            : `rgba(148, 163, 184, ${alpha.toFixed(3)})`;

          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();

          // Sparse precision crosshair anchors every 4x4 grid intersection
          if (r % 4 === 1 && c % 4 === 1) {
            ctx.strokeStyle = isLit
              ? `rgba(${accentRgb}, ${(alpha * 0.65).toFixed(3)})`
              : `rgba(148, 163, 184, ${(alpha * 0.65).toFixed(3)})`;
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.moveTo(x - 3.5, y);
            ctx.lineTo(x + 3.5, y);
            ctx.moveTo(x, y - 3.5);
            ctx.lineTo(x, y + 3.5);
            ctx.stroke();
          }
        }
      }
    };

    animId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      if (finePointer) {
        window.removeEventListener("pointermove", onMove);
        document.removeEventListener("mouseleave", onLeave);
      }
    };
  }, [shouldReduceMotion]);

  const topGlowGradient =
    pulseTone === "bullish"
      ? "radial-gradient(ellipse at center, rgba(34, 197, 94, 0.24) 0%, rgba(45, 212, 191, 0.16) 46%, transparent 74%)"
      : pulseTone === "bearish"
      ? "radial-gradient(ellipse at center, rgba(239, 68, 68, 0.20) 0%, rgba(30, 123, 133, 0.14) 46%, transparent 74%)"
      : "radial-gradient(ellipse at center, rgba(45, 212, 191, 0.26) 0%, rgba(30, 123, 133, 0.14) 45%, transparent 74%)";

  const secondaryGlowGradient =
    pulseTone === "bullish"
      ? "radial-gradient(circle at center, rgba(34, 197, 94, 0.16) 0%, transparent 68%)"
      : pulseTone === "bearish"
      ? "radial-gradient(circle at center, rgba(239, 68, 68, 0.14) 0%, transparent 68%)"
      : "radial-gradient(circle at center, rgba(30, 123, 133, 0.18) 0%, transparent 68%)";

  return (
    <div
      aria-hidden="true"
      data-testid="terminal-ambient-backdrop"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      {/* Horizon Market-Pulse Adaptive Glow (Top) */}
      <div
        className={`absolute -top-40 left-1/2 -translate-x-1/2 w-[1160px] h-[440px] rounded-full blur-3xl transition-all duration-1000 ease-out ${
          isMarketOpen ? "opacity-[0.22]" : "opacity-[0.14]"
        }`}
        style={{ background: topGlowGradient }}
      />

      {/* Secondary Bottom-Right Depth Counter-Glow */}
      <div
        className={`absolute -bottom-48 -right-32 w-[720px] h-[520px] rounded-full blur-3xl transition-all duration-1000 ease-out ${
          isMarketOpen ? "opacity-[0.18]" : "opacity-[0.11]"
        }`}
        style={{ background: secondaryGlowGradient }}
      />

      {/* Interactive Canvas 2D Telemetry Dot-Matrix */}
      {!shouldReduceMotion ? (
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />
      ) : (
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(148, 163, 184, 0.7) 1px, transparent 1px)",
            backgroundSize: "38px 38px",
          }}
        />
      )}

      {/* Subtle Anti-Banding Film Grain */}
      <div
        className="absolute inset-0 opacity-[0.022]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 128 128' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />
    </div>
  );
};

/**
 * Dual-Layer Cursor Telemetry System khusus mode Terminal (desktop fine-pointer):
 * 1) Ambient background spotlight 420px yang menyalakan grid di sekitar pointer
 * 2) Precision orbital reticle ring (tetap mempertahankan kursor native OS agar klik trading presisi!)
 * 0 React re-render per pointer move (murni GPU MotionValue + spring).
 */
export const TerminalCursorField: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const rawX = useMotionValue(-200);
  const rawY = useMotionValue(-200);
  const ringX = useSpring(rawX, { stiffness: 460, damping: 34, mass: 0.45 });
  const ringY = useSpring(rawY, { stiffness: 460, damping: 34, mass: 0.45 });
  const fieldOpacity = useMotionValue(0);
  const smoothOpacity = useSpring(fieldOpacity, { stiffness: 220, damping: 28 });

  const ringElRef = useRef<HTMLDivElement | null>(null);
  const hintElRef = useRef<HTMLSpanElement | null>(null);

  const ambientSpot = useMotionTemplate`radial-gradient(440px circle at ${ringX}px ${ringY}px, rgba(45, 212, 191, 0.068), transparent 72%)`;

  useEffect(() => {
    if (shouldReduceMotion || !isFinePointer()) return;

    const handleMove = (e: PointerEvent) => {
      rawX.set(e.clientX);
      rawY.set(e.clientY);
      fieldOpacity.set(1);

      const target = e.target as HTMLElement | null;
      const interactive = target?.closest(
        'button, a, input, select, [role="button"], [data-cursor-hint]'
      ) as HTMLElement | null;
      const hint = interactive?.getAttribute("data-cursor-hint") || "";

      if (ringElRef.current) {
        if (interactive) {
          ringElRef.current.dataset.state = "interactive";
        } else {
          ringElRef.current.dataset.state = "idle";
        }
      }

      if (hintElRef.current) {
        if (hint) {
          hintElRef.current.textContent = hint;
          hintElRef.current.style.opacity = "1";
        } else {
          hintElRef.current.style.opacity = "0";
        }
      }
    };

    const handleDown = () => {
      if (ringElRef.current) ringElRef.current.dataset.pressed = "true";
    };

    const handleUp = () => {
      if (ringElRef.current) ringElRef.current.dataset.pressed = "false";
    };

    const handleLeave = () => {
      fieldOpacity.set(0);
      if (hintElRef.current) hintElRef.current.style.opacity = "0";
    };

    window.addEventListener("pointermove", handleMove, { passive: true });
    window.addEventListener("pointerdown", handleDown, { passive: true });
    window.addEventListener("pointerup", handleUp, { passive: true });
    document.addEventListener("mouseleave", handleLeave, { passive: true });

    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerdown", handleDown);
      window.removeEventListener("pointerup", handleUp);
      document.removeEventListener("mouseleave", handleLeave);
    };
  }, [shouldReduceMotion, rawX, rawY, fieldOpacity]);

  if (shouldReduceMotion) return null;

  return (
    <>
      {/* Layer 1: Ambient background cursor glow */}
      <motion.div
        aria-hidden="true"
        data-testid="terminal-cursor-glow"
        style={{ background: ambientSpot, opacity: smoothOpacity }}
        className="pointer-events-none fixed inset-0 z-[1] hidden lg:block"
      />

      {/* Layer 2: Precision Orbital Reticle Ring (non-blocking, kursor asli tetap utuh) */}
      <motion.div
        aria-hidden="true"
        data-testid="terminal-cursor-reticle"
        style={{ x: ringX, y: ringY, opacity: smoothOpacity }}
        className="pointer-events-none fixed top-0 left-0 z-[60] hidden lg:block"
      >
        <div
          ref={ringElRef}
          data-state="idle"
          data-pressed="false"
          className="-translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full border border-[#2DD4BF]/30 transition-[width,height,border-color,background-color,transform] duration-150 ease-out data-[state=interactive]:w-8 data-[state=interactive]:h-8 data-[state=interactive]:border-[#2DD4BF]/70 data-[state=interactive]:bg-[#2DD4BF]/[0.06] data-[pressed=true]:scale-75"
        />
        <span
          ref={hintElRef}
          style={{ opacity: 0 }}
          className="absolute left-4 top-3 px-1.5 py-0.5 rounded bg-[#0B0E15]/92 border border-[#2DD4BF]/45 text-[9.5px] font-mono text-[#5EEAD4] whitespace-nowrap shadow-lg transition-opacity duration-150"
        />
      </motion.div>
    </>
  );
};

/**
 * Permukaan kartu Matte Obsidian v2 dengan:
 * 1) Pointer-tracking interior teal spotlight
 * 2) Glowing 1px Border-Beam mengikuti kursor di pinggir kartu (ala Raycast / Linear)
 */
interface TerminalSpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  spotlightSize?: number;
}

export const TerminalSpotlightCard: React.FC<TerminalSpotlightCardProps> = ({
  children,
  className = "",
  spotlightSize = 300,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const mouseX = useMotionValue(-400);
  const mouseY = useMotionValue(-400);
  const glowOpacity = useMotionValue(0);
  const smoothOpacity = useSpring(glowOpacity, { stiffness: 240, damping: 28 });

  const spotlightBg = useMotionTemplate`radial-gradient(${spotlightSize}px circle at ${mouseX}px ${mouseY}px, rgba(45, 212, 191, 0.085), transparent 74%)`;
  const borderBeamBg = useMotionTemplate`radial-gradient(220px circle at ${mouseX}px ${mouseY}px, rgba(45, 212, 191, 0.55), transparent 70%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (shouldReduceMotion || !isFinePointer() || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
    glowOpacity.set(1);
  };

  const handlePointerLeave = () => {
    glowOpacity.set(0);
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative bg-[#0C1018]/84 backdrop-blur-md border border-white/[0.08] hover:border-[#1E7B85]/50 transition-colors duration-200 shadow-[0_8px_30px_rgba(0,0,0,0.35)] ${className}`}
    >
      {/* 1px specular top glass hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/[0.09] to-transparent z-[1]"
      />
      {!shouldReduceMotion && (
        <>
          {/* Interior cursor spotlight */}
          <motion.div
            aria-hidden="true"
            style={{
              background: spotlightBg,
              opacity: smoothOpacity,
            }}
            className="pointer-events-none absolute inset-0 z-[1]"
          />
          {/* 1px Border-Beam following cursor along edges */}
          <motion.div
            aria-hidden="true"
            style={{
              background: borderBeamBg,
              opacity: smoothOpacity,
              padding: "1px",
              WebkitMask:
                "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
            }}
            className="pointer-events-none absolute -inset-px rounded-[inherit] z-[2]"
          />
        </>
      )}
      {children}
    </div>
  );
};

/**
 * Efek tarikan magnetik halus (±3.5px) ala Fey / Raycast untuk tombol aksi utama.
 */
interface MagneticHoverProps {
  children: React.ReactNode;
  className?: string;
  strength?: number;
}

export const MagneticHover: React.FC<MagneticHoverProps> = ({
  children,
  className = "",
  strength = 4,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 360, damping: 24, mass: 0.45 });
  const springY = useSpring(y, { stiffness: 360, damping: 24, mass: 0.45 });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (shouldReduceMotion || !isFinePointer() || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    x.set(Math.max(-1, Math.min(1, relX)) * strength);
    y.set(Math.max(-1, Math.min(1, relY)) * strength);
  };

  const handleLeave = () => {
    x.set(0);
    y.set(0);
  };

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={{ x: springX, y: springY }}
      whileTap={{ scale: 0.97 }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * Angka telemetri bergulir halus berbasis spring (0 React re-render per frame).
 */
interface AnimatedNumberProps {
  value: number;
  format: (n: number) => string;
  className?: string;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  format,
  className = "",
}) => {
  const shouldReduceMotion = useReducedMotion();
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const formatRef = useRef(format);
  const motionVal = useMotionValue(Number.isFinite(value) ? value : 0);
  const springVal = useSpring(motionVal, { stiffness: 210, damping: 26, mass: 0.7 });

  useEffect(() => {
    formatRef.current = format;
  }, [format]);

  useEffect(() => {
    const safe = Number.isFinite(value) ? value : 0;
    if (shouldReduceMotion) {
      if (spanRef.current) spanRef.current.textContent = formatRef.current(safe);
      return;
    }
    motionVal.set(safe);
  }, [value, shouldReduceMotion, motionVal]);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const unsubscribe = springVal.on("change", (latest) => {
      if (spanRef.current) {
        spanRef.current.textContent = formatRef.current(latest);
      }
    });
    return unsubscribe;
  }, [springVal, shouldReduceMotion]);

  return (
    <span ref={spanRef} className={className}>
      {format(Number.isFinite(value) ? value : 0)}
    </span>
  );
};

/**
 * Transisi mikro untuk angka harga / KPI saat ganti emiten atau harga ter-update
 * dengan flash tipis semantik Emerald/Coral ala Fey/Koyfin.
 */
interface PriceTickFlashProps {
  valueKey: string | number;
  isPositive?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const PriceTickFlash: React.FC<PriceTickFlashProps> = ({
  valueKey,
  isPositive = true,
  children,
  className = "",
}) => {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <span className={className}>{children}</span>;
  }

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={String(valueKey)}
        initial={{
          opacity: 0.65,
          y: isPositive ? 4 : -4,
          textShadow: isPositive
            ? "0 0 14px rgba(34, 197, 94, 0.55)"
            : "0 0 14px rgba(239, 68, 68, 0.55)",
        }}
        animate={{
          opacity: 1,
          y: 0,
          textShadow: "0 0 0px rgba(0, 0, 0, 0)",
        }}
        transition={{ duration: 0.35, ease: EASE_TERMINAL }}
        className={`inline-block ${className}`}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
};
