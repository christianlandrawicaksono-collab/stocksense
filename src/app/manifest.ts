import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StocksSense — Riset Pasar Modal Indonesia & Makro Global",
    short_name: "StocksSense",
    description:
      "Platform riset saham Indonesia (BEI/IHSG) Tri-Mode: Berita Global 3D, Terminal Valuasi/EMA-BB-MACD/Time Machine 3D/Paper Trading, Research Canvas 2.5D, dan Analis AI Gemini.",
    start_url: "/",
    display: "standalone",
    background_color: "#080A0F",
    theme_color: "#080A0F",
    lang: "id",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/brand/stocksense-logo-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
