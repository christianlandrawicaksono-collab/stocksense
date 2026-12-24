import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono, Literata } from "next/font/google";
import { UserDataProvider } from "@/components/auth/UserDataProvider";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const literata = Literata({
  variable: "--font-literata",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

function resolveSiteUrl(): URL | undefined {
  const rawEnv =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();

  const candidate = rawEnv
    ? /^https?:\/\//i.test(rawEnv)
      ? rawEnv
      : `https://${rawEnv}`
    : process.env.NODE_ENV !== "production"
      ? `http://localhost:${process.env.PORT || 3000}`
      : undefined;

  if (!candidate) return undefined;
  try {
    return new URL(candidate);
  } catch {
    return undefined;
  }
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBFBFA" },
    { media: "(prefers-color-scheme: dark)", color: "#080A0F" },
  ],
};

export const metadata: Metadata = {
  metadataBase: resolveSiteUrl(),
  title: {
    default: "StocksSense — Riset Transmisi Makro & Analisis Saham IDX",
    template: "%s | StocksSense",
  },
  description:
    "Platform intelijen pasar saham Indonesia (BEI/IHSG) Tri-Mode: Berita Global 3D & Video Spotlight, Terminal Valuasi/EMA-BB-MACD/Time Machine 3D/Paper Trading BEI, Research Canvas 2.5D, serta Analis AI Gemini.",
  applicationName: "StocksSense",
  keywords: [
    "StocksSense",
    "IHSG",
    "BEI",
    "IDX",
    "saham Indonesia",
    "analisis saham",
    "valuasi P/E band",
    "paper trading BEI",
    "research canvas",
    "time machine 3D",
    "makroekonomi global",
  ],
  authors: [
    {
      name: "Christian Landra W",
      url: "https://github.com/christianlandrawicaksono-collab",
    },
  ],
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "StocksSense",
    title: "StocksSense — Riset Transmisi Makro & Analisis Saham IDX",
    description:
      "Platform riset saham Indonesia (BEI/IHSG) Tri-Mode: 3D Global News & Spotlight Video, Terminal Valuasi/Time Machine 3D/Paper Trading, Investigation Research Canvas 2.5D, serta Asisten AI Gemini.",
    images: [
      {
        url: "/brand/og-stocksense.png",
        width: 1200,
        height: 630,
        alt: "StocksSense — Indonesian Stock & Global Macro Intelligence",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "StocksSense — Riset Transmisi Makro & Analisis Saham IDX",
    description:
      "Terminal intelijen saham BEI (IHSG) Tri-Mode: Berita 3D, Terminal Chart EMA/BB/MACD & Paper Trading, Research Canvas 2.5D, serta Analis AI Gemini.",
    images: ["/brand/og-stocksense.png"],
  },
  appleWebApp: {
    capable: true,
    title: "StocksSense",
    statusBarStyle: "black-translucent",
  },
};

const CANVAS_PREPAINT_THEME_SCRIPT = `(function(){try{var p=new URLSearchParams(location.search);if(p.get("mode")!=="canvas")return;var r=localStorage.getItem("stocksense_research_canvas_v1");if(!r)return;var d=JSON.parse(r);var b=d&&Array.isArray(d.boards)&&d.boards;if(!b||!b.length)return;var a=b.find(function(x){return x&&x.id===d.activeBoardId})||b[0];if(a&&a.theme==="obsidian"){document.documentElement.setAttribute("data-canvas-theme","obsidian");}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plexSans.variable} ${plexMono.variable} ${literata.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: CANVAS_PREPAINT_THEME_SCRIPT }}
        />
      </head>
      <body className="min-h-full flex flex-col font-sans selection:bg-[#1E7B85]/20">
        <UserDataProvider>{children}</UserDataProvider>
      </body>
    </html>
  );
}
