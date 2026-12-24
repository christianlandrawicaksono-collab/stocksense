import React from "react";

export interface StocksSenseLogoProps {
  /**
   * "light" = FT Warm Ivory surface (Teal #1E7B85 diamond + Editorial Ink #1A1C1E S)
   * "dark"  = Matte Obsidian surface (Bright Teal #2DD4BF diamond + Warm Ivory #F5F2EB S)
   */
  theme?: "light" | "dark";
  size?: number;
  className?: string;
  /** Optional subtle ivory medallion fill behind the diamond (great for favicons / standalone seals) */
  withPlate?: boolean;
}

/**
 * Logo resmi StocksSense — "The Diamond Seal" (#11):
 * - Bingkai belah ketupat ganda presisi (StocksSense Teal + Hairline Ink)
 * - Titik permata kompas Utara–Selatan
 * - Monogram serif italic "S" pure-vector (identik di semua OS & ukuran 16px–512px)
 */
export const StocksSenseLogo: React.FC<StocksSenseLogoProps> = ({
  theme = "light",
  size = 28,
  className,
  withPlate = false,
}) => {
  const isLight = theme === "light";
  const accent = isLight ? "#1E7B85" : "#2DD4BF";
  const ink = isLight ? "#1A1C1E" : "#F5F2EB";
  const plateFill = isLight ? "#FBFBFA" : "#0B1019";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {withPlate && (
        <polygon className="canvas-logo-plate" points="24,3 45,24 24,45 3,24" fill={plateFill} />
      )}
      {/* Outer Diamond Seal */}
      <polygon
        className="canvas-logo-accent-stroke"
        points="24,3 45,24 24,45 3,24"
        stroke={accent}
        strokeWidth="1.9"
        strokeLinejoin="miter"
      />
      {/* Inner Precision Hairline Diamond */}
      <polygon
        className="canvas-logo-ink-stroke"
        points="24,7.4 40.6,24 24,40.6 7.4,24"
        stroke={ink}
        strokeOpacity={isLight ? 0.28 : 0.3}
        strokeWidth="1"
      />
      {/* North & South Compass Jewel Accents */}
      <circle className="canvas-logo-accent-fill" cx="24" cy="3" r="2" fill={accent} />
      <circle className="canvas-logo-accent-fill" cx="24" cy="45" r="2" fill={accent} />
      {/* Pure-Vector Classical High-Contrast Italic Serif "S" Monogram */}
      <path
        className="canvas-logo-ink-fill"
        d="M29.6 15.2L28.7 18.8C28.2 16.5 26.6 15.1 24.4 15.1C22.1 15.1 20.6 16.4 20.6 18.2C20.6 19.8 21.8 20.8 24.5 22.1C27.9 23.8 29.8 25.4 29.8 28.4C29.8 32.1 26.7 34.8 22.4 34.8C20.1 34.8 18.0 34.1 16.4 33.1L17.4 29.2C18.2 31.8 20.1 33.4 22.7 33.4C25.3 33.4 26.9 31.9 26.9 29.8C26.9 28.0 25.6 26.9 22.8 25.5C19.5 23.9 17.8 22.2 17.8 19.4C17.8 15.9 20.7 13.6 24.7 13.6C26.8 13.6 28.5 14.2 29.6 15.2Z"
        fill={ink}
      />
    </svg>
  );
};
