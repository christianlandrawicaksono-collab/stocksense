import Link from "next/link";
import { Newspaper, Terminal as TerminalIcon } from "lucide-react";
import { StocksSenseLogo } from "@/components/brand/StocksSenseLogo";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#1A1C1E] dark:bg-[#080A0F] dark:text-slate-100 flex flex-col items-center justify-center px-4 py-12 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-65 dark:opacity-45"
        style={{
          background:
            "radial-gradient(circle at 50% 35%, rgba(30, 123, 133, 0.14) 0%, transparent 56%)",
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#E5E5DC] bg-white/95 shadow-[0_20px_54px_rgba(26,28,30,0.08)] dark:border-white/[0.1] dark:bg-[#0D121D]/90 dark:shadow-[0_24px_64px_rgba(0,0,0,0.65)] backdrop-blur-xl p-7 text-center space-y-5">
        <div className="flex flex-col items-center gap-3">
          <span className="inline-flex dark:hidden">
            <StocksSenseLogo theme="light" size={44} />
          </span>
          <span className="hidden dark:inline-flex">
            <StocksSenseLogo theme="dark" size={44} />
          </span>
          <span className="font-mono text-xs tracking-[0.2em] text-[#0D7680] dark:text-[#2DD4BF]">
            ERROR 404 &bull; HALAMAN TIDAK DITEMUKAN
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-serif dark:font-sans font-semibold text-[#1A1C1E] dark:text-white tracking-tight">
            Rute yang Anda tuju tidak tersedia
          </h1>
          <p className="text-xs leading-relaxed text-[#5C626C] dark:text-slate-400">
            Periksa kembali alamat tautan atau langsung pilih ruang kerja StocksSense di bawah ini.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <Link
            href="/"
            className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#1E7B85] hover:bg-[#196770] text-white text-xs font-semibold transition"
          >
            <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mode Berita 3D</span>
          </Link>

          <Link
            href="/?mode=terminal"
            className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#F4F3EE] hover:bg-[#EAE8E0] border border-[#D8D5CC] text-[#1A1C1E] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] dark:border-white/[0.1] dark:text-slate-200 text-xs font-medium transition"
          >
            <TerminalIcon className="w-3.5 h-3.5 text-[#0D7680] dark:text-[#2DD4BF]" aria-hidden="true" />
            <span>Terminal BEI</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
