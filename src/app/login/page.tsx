"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Briefcase,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
  Star,
  Terminal as TerminalIcon,
} from "lucide-react";
import { signIn, useSession } from "@/lib/auth-client";

/**
 * Mencegah Open Redirect Attack: hanya mengizinkan path internal yang diawali tunggal "/".
 */
function sanitizeCallbackPath(raw: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/";
  }
  return trimmed;
}

function GithubMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

function LoginPageContent() {
  const searchParams = useSearchParams();
  const callbackURL = sanitizeCallbackPath(searchParams.get("next"));
  const urlError = searchParams.get("error");

  const { data: sessionData, isPending: isSessionPending } = useSession();
  const [isLoadingGithub, setIsLoadingGithub] = useState(false);
  const [authError, setAuthError] = useState<string | null>(
    urlError ? "Proses autentikasi dibatalkan atau gagal. Silakan coba lagi." : null
  );

  const handleGithubLogin = async () => {
    setIsLoadingGithub(true);
    setAuthError(null);
    try {
      const result = await signIn.social({
        provider: "github",
        callbackURL,
      });
      if (result?.error) {
        setAuthError(
          result.error.message || "Gagal memulai login GitHub. Periksa konfigurasi OAuth."
        );
        setIsLoadingGithub(false);
      }
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "Tidak dapat terhubung ke layanan autentikasi."
      );
      setIsLoadingGithub(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080A0F] text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle Matte Obsidian institutional grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-40"
        style={{
          backgroundImage:
            "radial-gradient(circle at 20% 18%, rgba(30, 123, 133, 0.18), transparent 42%), radial-gradient(circle at 82% 82%, rgba(45, 212, 191, 0.08), transparent 40%), linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)",
          backgroundSize: "100% 100%, 100% 100%, 48px 48px, 48px 48px",
        }}
      />

      {/* Top minimal bar */}
      <header className="relative z-10 w-full border-b border-white/[0.06] bg-[#0A0D14]/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5 group">
            <span className="flex items-center justify-center w-7 h-7 rounded bg-[#1E7B85]/20 border border-[#1E7B85]/45 text-[#2DD4BF]">
              <TerminalIcon className="w-3.5 h-3.5" />
            </span>
            <span className="font-mono font-bold text-sm sm:text-base tracking-tight text-white">
              StocksSense
            </span>
          </Link>

          <Link
            href={callbackURL}
            className="inline-flex items-center gap-1.5 text-xs font-sans text-slate-400 hover:text-slate-100 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Aplikasi</span>
          </Link>
        </div>
      </header>

      {/* Main Centered Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-xl border border-white/[0.09] bg-[#0D111A]/95 shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden">
          <div className="px-6 pt-6 pb-5 border-b border-white/[0.07]">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1E7B85]/15 border border-[#2DD4BF]/30 text-[#2DD4BF] text-[11px] font-mono mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>CLOUD WORKSPACE SYNC</span>
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-white font-sans">
              Masuk ke StocksSense
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Simpan riset emiten BEI, target beli, dan portofolio Paper Trading Anda secara aman di
              cloud lintas perangkat.
            </p>
          </div>

          <div className="p-6 space-y-5">
            {isSessionPending ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin text-[#2DD4BF]" />
                <span>Memeriksa sesi login Anda...</span>
              </div>
            ) : sessionData?.user ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/30 flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <div className="font-semibold text-white">
                      Anda sudah masuk sebagai {sessionData.user.name}
                    </div>
                    <div className="text-slate-400 font-mono text-[11px] mt-0.5">
                      {sessionData.user.email}
                    </div>
                  </div>
                </div>
                <Link
                  href={callbackURL}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E7B85] hover:bg-[#196770] text-white text-sm font-semibold transition"
                >
                  <span>Lanjut ke StocksSense</span>
                </Link>
              </div>
            ) : (
              <>
                {authError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isLoadingGithub}
                  onClick={() => void handleGithubLogin()}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-white hover:bg-slate-100 text-[#0B0F17] text-sm font-semibold transition shadow-sm disabled:opacity-65 disabled:cursor-not-allowed"
                >
                  {isLoadingGithub ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <GithubMark className="w-4 h-4" />
                  )}
                  <span>
                    {isLoadingGithub ? "Menghubungkan ke GitHub..." : "Lanjutkan dengan GitHub"}
                  </span>
                </button>

                {/* Manfaat sinkronisasi */}
                <div className="rounded-lg border border-white/[0.06] bg-[#080B12] p-3.5 space-y-2.5">
                  <div className="text-[10.5px] font-mono uppercase tracking-wider text-slate-400">
                    Yang Tersinkronisasi ke Akun Anda
                  </div>
                  <ul className="space-y-2 text-xs text-slate-300">
                    <li className="flex items-start gap-2">
                      <Star className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0 mt-0.5" />
                      <span>Watchlist kustom BEI, Target Harga Beli &amp; catatan riset emiten.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Briefcase className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0 mt-0.5" />
                      <span>
                        Portofolio Paper Trading (saldo Rp 100 jt, posisi lot, &amp; riwayat order
                        BEI).
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Bookmark className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0 mt-0.5" />
                      <span>Bookmark artikel berita pasar modal &amp; kuota AI lebih tinggi.</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-1 border-t border-white/[0.06] flex flex-col gap-3">
                  <Link
                    href={callbackURL}
                    className="w-full min-h-[40px] inline-flex items-center justify-center px-3 py-2 rounded-lg border border-white/[0.09] hover:border-white/[0.18] bg-[#111622]/70 hover:bg-[#161D2C] text-xs font-medium text-slate-300 hover:text-white transition"
                  >
                    Lanjut sebagai Tamu (Guest Mode via localStorage)
                  </Link>
                  <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5 text-center">
                    <Lock className="w-3 h-3 shrink-0 text-[#1E7B85]" />
                    <span>
                      Sesi dilindungi cookie HttpOnly &amp; isolasi data per akun di Neon PostgreSQL.
                    </span>
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 py-4 text-center text-[11px] font-mono text-slate-500">
        StocksSense &bull; OAuth 2.0 via GitHub &bull; Tidak pernah meminta kata sandi sekuritas
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#080A0F] flex items-center justify-center text-slate-400 text-xs font-mono">
          Memuat halaman masuk...
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
