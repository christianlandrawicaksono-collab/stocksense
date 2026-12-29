"use client";

import React, { useEffect, useRef } from "react";
import {
  AnimatePresence,
  motion,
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
 * Latar belakang ambient tenang khusus mode Terminal (Opsi 3A):
 * 1) Dot-matrix & sparse crosshair statis (SVG pattern 0 FPS saat idle, zero cursor-chasing overhead)
 * 2) Market-Pulse Adaptive Horizon Glow (transisi CSS pelan 1.2s mengikuti jam bursa BEI & arah emiten)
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
  const pulseTone: "bullish" | "bearish" | "teal" =
    activeChangePercent >= 1.2
      ? "bullish"
      : activeChangePercent <= -1.2
      ? "bearish"
      : "teal";

  const topGlowGradient =
    pulseTone === "bullish"
      ? "radial-gradient(ellipse at center, rgba(34, 197, 94, 0.22) 0%, rgba(45, 212, 191, 0.14) 46%, transparent 74%)"
      : pulseTone === "bearish"
      ? "radial-gradient(ellipse at center, rgba(239, 68, 68, 0.18) 0%, rgba(30, 123, 133, 0.12) 46%, transparent 74%)"
      : "radial-gradient(ellipse at center, rgba(45, 212, 191, 0.24) 0%, rgba(30, 123, 133, 0.13) 45%, transparent 74%)";

  const secondaryGlowGradient =
    pulseTone === "bullish"
      ? "radial-gradient(circle at center, rgba(34, 197, 94, 0.14) 0%, transparent 68%)"
      : pulseTone === "bearish"
      ? "radial-gradient(circle at center, rgba(239, 68, 68, 0.12) 0%, transparent 68%)"
      : "radial-gradient(circle at center, rgba(30, 123, 133, 0.16) 0%, transparent 68%)";

  return (
    <div
      aria-hidden="true"
      data-testid="terminal-ambient-backdrop"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      {/* Horizon Market-Pulse Adaptive Glow (Top) */}
      <div
        className={`absolute -top-44 left-1/2 -translate-x-1/2 w-[1120px] h-[420px] rounded-full blur-3xl transition-[opacity,background] duration-[1200ms] ease-out ${
          isMarketOpen ? "opacity-[0.18]" : "opacity-[0.10]"
        }`}
        style={{ background: topGlowGradient }}
      />

      {/* Secondary Bottom-Right Depth Counter-Glow */}
      <div
        className={`absolute -bottom-48 -right-32 w-[680px] h-[480px] rounded-full blur-3xl transition-[opacity,background] duration-[1200ms] ease-out ${
          isMarketOpen ? "opacity-[0.14]" : "opacity-[0.08]"
        }`}
        style={{ background: secondaryGlowGradient }}
      />

      {/* Static Telemetry Dot-Matrix + Sparse Crosshair Anchors (0 FPS idle cost) */}
      <svg
        className="absolute inset-0 w-full h-full opacity-[0.06]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="terminal-static-dots"
            width="38"
            height="38"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="18" cy="18" r="1" fill="#94A3B8" />
          </pattern>
          <pattern
            id="terminal-static-cross"
            width="152"
            height="152"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M52.5 56 H59.5 M56 52.5 V59.5"
              stroke="#2DD4BF"
              strokeOpacity="0.45"
              strokeWidth="0.8"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#terminal-static-dots)" />
        <rect width="100%" height="100%" fill="url(#terminal-static-cross)" />
      </svg>

      {/* Subtle Anti-Banding Film Grain */}
      <div
        className="absolute inset-0 opacity-[0.02]"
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
/**
 * Precision Cursor Field dinonaktifkan pada layout terminal pro institusional
 * untuk menjaga kanvas chart & angka tetap bebas gangguan visual.
 */
export const TerminalCursorField: React.FC = () => {
  return null;
};

/**
 * Permukaan panel Matte Obsidian pro institusional dengan hairline border presisi (--term-border).
 * Efek border-trace spotlight bersifat opt-in (`interactive={true}`) khusus 1–2 panel fokus Zona 1
 * agar dock sekunder tetap tenang. Pointer tracking menulis CSS custom props langsung ke DOM
 * tanpa React re-render per frame dan tanpa overflow-hidden agar popover/dropdown tidak terpotong.
 */
interface TerminalSpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  spotlightSize?: number;
  interactive?: boolean;
}

export const TerminalSpotlightCard: React.FC<TerminalSpotlightCardProps> = ({
  children,
  className = "",
  spotlightSize,
  interactive = false,
}) => {
  void spotlightSize;
  const cardRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion() ?? false;
  const enableSpotlight = interactive && !shouldReduceMotion;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enableSpotlight || !isFinePointer() || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty("--mx", `${(e.clientX - rect.left).toFixed(1)}px`);
    cardRef.current.style.setProperty("--my", `${(e.clientY - rect.top).toFixed(1)}px`);
    cardRef.current.style.setProperty("--sp-opacity", "1");
  };

  const handlePointerLeave = () => {
    if (!cardRef.current) return;
    cardRef.current.style.setProperty("--sp-opacity", "0");
  };

  if (!enableSpotlight) {
    return (
      <div
        data-spotlight={interactive ? "reduced" : "matte"}
        className={`relative bg-[var(--term-surface)] border border-[var(--term-border)] transition-colors duration-150 ${className}`}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      data-spotlight="interactive"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`term-spotlight-card transition-colors duration-150 ${className}`}
    >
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
          opacity: 0.72,
          y: isPositive ? 2 : -2,
          textShadow: isPositive
            ? "0 0 10px rgba(34, 197, 94, 0.42)"
            : "0 0 10px rgba(239, 68, 68, 0.42)",
        }}
        animate={{
          opacity: 1,
          y: 0,
          textShadow: "0 0 0px rgba(0, 0, 0, 0)",
        }}
        transition={{ duration: 0.28, ease: EASE_TERMINAL }}
        className={`inline-block ${className}`}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
};
