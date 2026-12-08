import type { CanvasEdgeTone } from "@/lib/research-canvas";

export const EDGE_TONE_META: Record<
  CanvasEdgeTone,
  { stroke: string; glow: string; label: string; badgeDark: string; badgeWarm: string }
> = {
  red: {
    stroke: "#E11D48",
    glow: "rgba(225,29,72,0.45)",
    label: "Kausal",
    badgeDark: "bg-[#2A0E16]/95 border-[#E11D48]/55 text-[#FDA4AF]",
    badgeWarm: "bg-[#FFF1F2]/95 border-[#E11D48]/50 text-[#9F1239]",
  },
  teal: {
    stroke: "#14B8A6",
    glow: "rgba(20,184,166,0.4)",
    label: "Konfirmasi",
    badgeDark: "bg-[#0B2528]/95 border-[#14B8A6]/55 text-[#5EEAD4]",
    badgeWarm: "bg-[#F0FDFA]/95 border-[#0D9488]/50 text-[#115E59]",
  },
  amber: {
    stroke: "#F59E0B",
    glow: "rgba(245,158,11,0.4)",
    label: "Risiko",
    badgeDark: "bg-[#281E0B]/95 border-[#F59E0B]/55 text-[#FCD34D]",
    badgeWarm: "bg-[#FFFBEB]/95 border-[#D97706]/50 text-[#92400E]",
  },
};

export const RAIL_SPRING = {
  type: "spring" as const,
  stiffness: 400,
  damping: 32,
  mass: 0.75,
};

export const FLYOUT_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 30,
  mass: 0.7,
};

export const REDUCED_TRANSITION = { duration: 0.08 };

export const FLYOUT_VARIANTS = {
  hidden: { opacity: 0, x: -10, scale: 0.97 },
  visible: { opacity: 1, x: 0, scale: 1 },
  exit: { opacity: 0, x: -8, scale: 0.97 },
};

export const LABEL_VARIANTS = {
  hidden: { opacity: 0, x: -6 },
  visible: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -4 },
};

export const TOAST_VARIANTS = {
  hidden: { opacity: 0, y: -8, scale: 0.98 },
  visible: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -6, scale: 0.98 },
};

export const RAIL_FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E7B85] focus-visible:ring-offset-1";

export interface CanvasToastState {
  message: string;
  canUndo?: boolean;
}

export function clampTilt(val: number): number {
  return Math.max(-4, Math.min(4, val));
}
