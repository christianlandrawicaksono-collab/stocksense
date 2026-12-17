import type {
  CanvasEdgeRelation,
  CanvasEdgeTone,
  CanvasEvidenceStatus,
} from "@/lib/research-canvas";

export const EVIDENCE_UI_META: Record<
  CanvasEvidenceStatus,
  {
    symbol: string;
    label: string;
    shortLabel: string;
    hint: string;
    pillWarm: string;
    pillDark: string;
    filterActiveWarm: string;
    filterActiveDark: string;
    accentColorWarm: string;
    accentColorDark: string;
  }
> = {
  verified: {
    symbol: "●",
    label: "Terverifikasi",
    shortLabel: "Terverifikasi",
    hint: "Data langsung / bukti terkonfirmasi (garis solid)",
    pillWarm: "bg-[#ECFDF5] border-[#0D6343]/35 text-[#0D6343]",
    pillDark: "bg-[#0B241E] border-[#22C55E]/40 text-[#4ADE80]",
    filterActiveWarm: "bg-[#0D6343] border-[#0D6343] text-white",
    filterActiveDark: "bg-[#22C55E]/20 border-[#22C55E]/60 text-[#4ADE80]",
    accentColorWarm: "#0D6343",
    accentColorDark: "#22C55E",
  },
  claim: {
    symbol: "○",
    label: "Klaim/Rumor",
    shortLabel: "Klaim",
    hint: "Liputan media, klaim, atau rumor pasar (pola arsir ////)",
    pillWarm: "bg-[#FFFBEB] border-[#D97706]/45 text-[#92400E]",
    pillDark: "bg-[#261B0A] border-[#F59E0B]/45 text-[#FCD34D]",
    filterActiveWarm: "bg-[#B45309] border-[#B45309] text-white",
    filterActiveDark: "bg-[#F59E0B]/20 border-[#F59E0B]/60 text-[#FCD34D]",
    accentColorWarm: "#D97706",
    accentColorDark: "#F59E0B",
  },
  target: {
    symbol: "◌",
    label: "Target/Jadwal",
    shortLabel: "Target",
    hint: "Target tesis, skenario, atau katalis terjadwal (garis putus-putus)",
    pillWarm: "bg-[#F0FDFA] border-[#1E7B85]/45 border-dashed text-[#0D7680]",
    pillDark: "bg-[#0B2126] border-[#2DD4BF]/45 border-dashed text-[#5EEAD4]",
    filterActiveWarm: "bg-[#1E7B85] border-[#1E7B85] text-white",
    filterActiveDark: "bg-[#1E7B85]/35 border-[#2DD4BF]/70 text-[#5EEAD4]",
    accentColorWarm: "#1E7B85",
    accentColorDark: "#2DD4BF",
  },
};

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

export const EDGE_RELATION_META: Record<
  CanvasEdgeRelation,
  {
    symbol: string;
    label: string;
    shortLabel: string;
    hint: string;
    pillWarm: string;
    pillDark: string;
    chipWarm: string;
    chipDark: string;
  }
> = {
  supports: {
    symbol: "+",
    label: "Mendukung",
    shortLabel: "Dukung",
    hint: "Bukti atau argumen yang mendukung tesis utama",
    pillWarm: "bg-[#ECFDF5] border-[#0D6343]/45 text-[#0D6343]",
    pillDark: "bg-[#0B241E] border-[#22C55E]/45 text-[#4ADE80]",
    chipWarm: "bg-[#DCFCE7] text-[#0D6343]",
    chipDark: "bg-[#22C55E]/20 text-[#4ADE80]",
  },
  contradicts: {
    symbol: "≠",
    label: "Membantah",
    shortLabel: "Bantah",
    hint: "Risiko, kontra-argumen, atau bukti yang membantah tesis",
    pillWarm: "bg-[#FFF1F2] border-[#990F3D]/45 text-[#990F3D]",
    pillDark: "bg-[#2A0E16] border-[#FB7185]/45 text-[#FDA4AF]",
    chipWarm: "bg-[#FFE4E6] text-[#990F3D]",
    chipDark: "bg-[#E11D48]/20 text-[#FDA4AF]",
  },
  catalyst: {
    symbol: "⚡",
    label: "Katalis",
    shortLabel: "Katalis",
    hint: "Jadwal atau pemicu peristiwa penggerak harga",
    pillWarm: "bg-[#FFFBEB] border-[#D97706]/45 text-[#92400E]",
    pillDark: "bg-[#261B0A] border-[#F59E0B]/45 text-[#FCD34D]",
    chipWarm: "bg-[#FEF3C7] text-[#92400E]",
    chipDark: "bg-[#F59E0B]/20 text-[#FCD34D]",
  },
  hedges: {
    symbol: "◈",
    label: "Lindung Nilai",
    shortLabel: "Hedge",
    hint: "Posisi penyeimbang atau lindung nilai terhadap risiko",
    pillWarm: "bg-[#EFF6FF] border-[#1D4ED8]/40 text-[#1E40AF]",
    pillDark: "bg-[#0F1E33] border-[#60A5FA]/45 text-[#93C5FD]",
    chipWarm: "bg-[#DBEAFE] text-[#1E40AF]",
    chipDark: "bg-[#3B82F6]/20 text-[#93C5FD]",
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

export type CanvasToolMode = "select" | "marquee" | "connect";

export interface CanvasToastState {
  message: string;
  canUndo?: boolean;
}

export function clampTilt(val: number): number {
  return Math.max(-4, Math.min(4, val));
}
