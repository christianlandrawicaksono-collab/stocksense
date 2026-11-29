"use client";

import React, { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Briefcase,
  CheckCircle2,
  Compass,
  Globe2,
  Loader2,
  Lock,
  ShieldCheck,
  Star,
  Terminal as TerminalIcon,
} from "lucide-react";
import { LoginCursorField } from "@/components/auth/LoginCursorField";
import { EASE_TERMINAL, MagneticHover } from "@/components/terminal/terminalMotion";
import { signIn, useSession } from "@/lib/auth-client";
import {
  AUTH_WELCOME_SESSION_KEY,
  appendWelcomeFlag,
  formatAuthErrorMessage,
  getGlobalMarketClockStatuses,
  sanitizeCallbackPath,
  type GlobalExchangeClockItem,
} from "@/lib/auth-ui";
import { computeSubsolarPoint } from "@/lib/globe-math";

const LoginEarthBackdrop = dynamic(
  () =>
    import("@/components/auth/LoginEarthBackdrop").then((m) => m.LoginEarthBackdrop),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 74% 55%, rgba(45, 212, 191, 0.16) 0%, rgba(16, 44, 60, 0.34) 24%, rgba(8, 10, 15, 0.98) 58%)",
        }}
      />
    ),
  }
);

function GithubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29A11.98 11.98 0 000 12c0 1.92.46 3.74 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

interface AuthProvidersAvailability {
  loaded: boolean;
  github: boolean;
  google: boolean;
}

function LoginPageContent() {
  const searchParams = useSearchParams();
  const shouldReduceMotion = useReducedMotion();
  const rawCallback = sanitizeCallbackPath(searchParams.get("next"));
  const welcomeCallback = appendWelcomeFlag(rawCallback);
  const urlErrorCode = searchParams.get("error");

  const { data: sessionData, isPending: isSessionPending } = useSession();

  const [activeProvider, setActiveProvider] = useState<"github" | "google" | null>(null);
  const [customError, setCustomError] = useState<string | null>(null);
  const [providers, setProviders] = useState<AuthProvidersAvailability>({
    loaded: false,
    github: true,
    google: false,
  });
  const [clockItems, setClockItems] = useState<GlobalExchangeClockItem[]>([]);
  const [utcLabel, setUtcLabel] = useState<string>("");

  const urlErrorInfo = formatAuthErrorMessage(urlErrorCode);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/providers", { signal: controller.signal, cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { github?: boolean; google?: boolean } | null) => {
        if (!data || controller.signal.aborted) return;
        setProviders({
          loaded: true,
          github: Boolean(data.github),
          google: Boolean(data.google),
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setProviders((prev) => ({ ...prev, loaded: true }));
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const syncClocks = () => {
      const now = new Date();
      setClockItems(getGlobalMarketClockStatuses(now));
      setUtcLabel(computeSubsolarPoint(now).utcTimeLabel);
    };
    const initTimer = window.setTimeout(syncClocks, 0);
    const interval = window.setInterval(syncClocks, 30_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  const handleSocialLogin = async (provider: "github" | "google") => {
    setActiveProvider(provider);
    setCustomError(null);

    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(AUTH_WELCOME_SESSION_KEY, "1");
      } catch {
        // Ignore sessionStorage restrictions
      }
    }

    // Micro-anticipation singkat (~140ms) agar bumi terasa masuk orbit sebelum redirect
    if (!shouldReduceMotion) {
      await new Promise((r) => window.setTimeout(r, 140));
    }

    try {
      const result = await signIn.social({
        provider,
        callbackURL: welcomeCallback,
      });
      if (result?.error) {
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.removeItem(AUTH_WELCOME_SESSION_KEY);
          } catch {}
        }
        setCustomError(
          result.error.message ||
            `Gagal memulai autentikasi ${provider === "google" ? "Google" : "GitHub"}.`
        );
        setActiveProvider(null);
      }
    } catch (err: unknown) {
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.removeItem(AUTH_WELCOME_SESSION_KEY);
        } catch {}
      }
      setCustomError(
        err instanceof Error ? err.message : "Tidak dapat terhubung ke layanan autentikasi."
      );
      setActiveProvider(null);
    }
  };

  const isEnteringAuth = activeProvider !== null;

  return (
    <div className="min-h-screen bg-[#080A0F] text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* LAYER 0: Real-Time Day/Night 3D Orbital Earth Canvas (Off-center kanan-bawah, bisa di-drag!) */}
      <LoginEarthBackdrop
        reducedMotion={Boolean(shouldReduceMotion)}
        isEnteringAuth={isEnteringAuth}
      />

      {/* LAYER 1: Measured Left-to-Right Contrast Scrim (kontras teks >= 4.5:1 tanpa menutup bumi kanan) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[2]"
        style={{
          background:
            "linear-gradient(105deg, rgba(8, 10, 15, 0.90) 0%, rgba(8, 10, 15, 0.72) 38%, rgba(8, 10, 15, 0.18) 68%, rgba(8, 10, 15, 0.36) 100%)",
        }}
      />

      {/* LAYER 2: Interactive Orbital Cursor Field (Spotlight + Coordinate Grid + Teal Trail + Click Sonar) */}
      <LoginCursorField />

      {/* Top Minimal Observatory Navigation */}
      <header className="relative z-20 w-full pointer-events-none">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between">
          <Link
            href="/"
            data-cursor-interactive="true"
            className="pointer-events-auto inline-flex items-center gap-2.5 group"
          >
            <span className="flex items-center justify-center w-7 h-7 rounded-md bg-[#1E7B85]/22 border border-[#2DD4BF]/40 text-[#2DD4BF] group-hover:bg-[#1E7B85]/35 transition">
              <TerminalIcon className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            <span className="font-mono font-bold text-sm sm:text-base tracking-tight text-white">
              StocksSense
            </span>
          </Link>

          <div className="flex items-center gap-3 pointer-events-auto">
            {utcLabel && (
              <div className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0B1019]/75 border border-white/[0.08] backdrop-blur-md text-[10.5px] font-mono text-slate-300">
                <Globe2 className="w-3 h-3 text-[#2DD4BF]" aria-hidden="true" />
                <span>SIANG–MALAM REAL-TIME</span>
                <span className="text-slate-500">&bull;</span>
                <span className="text-[#99F6E4] tnum">{utcLabel}</span>
              </div>
            )}

            <Link
              href={rawCallback}
              data-cursor-interactive="true"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0B1019]/70 hover:bg-[#131C2B] border border-white/[0.09] hover:border-[#2DD4BF]/45 backdrop-blur-md text-xs font-sans text-slate-300 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Kembali</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Split-Asymmetric Stage (Kartu Kiri, Ruang Angkasa + Bumi 3D Terbuka di Kanan) */}
      <main className="relative z-20 flex-1 flex items-center pointer-events-none px-4 sm:px-6 lg:px-10 py-6">
        <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 items-center gap-8">
          {/* Kolom Kiri: Institutional Glass Auth Card */}
          <motion.div
            data-login-card="true"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_TERMINAL }}
            className="lg:col-span-5 xl:col-span-4 w-full max-w-md mx-auto lg:mx-0 pointer-events-auto relative rounded-2xl border border-white/[0.11] bg-[#0B1019]/78 backdrop-blur-xl shadow-[0_28px_80px_rgba(0,0,0,0.72)] overflow-hidden"
          >
            {/* Specular Teal Top Hairline */}
            <div
              aria-hidden="true"
              className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-[#2DD4BF]/65 to-transparent"
            />

            <div className="px-6 pt-6 pb-5 border-b border-white/[0.07]">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1E7B85]/18 border border-[#2DD4BF]/30 text-[#2DD4BF] text-[10.5px] font-mono tracking-wider mb-3">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ORBITAL OBSERVATORY &bull; CLOUD SYNC</span>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-white font-sans">
                Masuk ke StocksSense
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300/85">
                Sinkronkan Watchlist BEI, Target Harga Beli, dan portofolio Paper Trading Anda
                lintas perangkat di cloud.
              </p>
            </div>

            <div className="p-6 space-y-4">
              {isSessionPending ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-[#2DD4BF]" />
                  <span>Memeriksa sesi akun Anda...</span>
                </div>
              ) : sessionData?.user ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/30 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
                    <div className="text-xs min-w-0">
                      <div className="font-semibold text-white truncate">
                        Sudah masuk sebagai {sessionData.user.name}
                      </div>
                      <div className="text-slate-400 font-mono text-[11px] mt-0.5 truncate">
                        {sessionData.user.email}
                      </div>
                    </div>
                  </div>
                  <Link
                    href={welcomeCallback}
                    data-cursor-interactive="true"
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E7B85] hover:bg-[#196770] text-white text-sm font-semibold transition"
                  >
                    <span>Masuk ke Ruang Kerja</span>
                  </Link>
                </div>
              ) : (
                <>
                  {(customError || urlErrorInfo) && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-red-500/12 border border-red-500/35 text-red-200 text-xs flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 min-w-0">
                        <div className="font-semibold text-red-100">
                          {customError ? "Gagal menghubungkan akun" : urlErrorInfo?.title}
                        </div>
                        <p className="text-[11px] leading-relaxed text-red-200/85">
                          {customError || urlErrorInfo?.detail}
                        </p>
                        {urlErrorInfo?.code && (
                          <div className="font-mono text-[10px] text-red-300/70 pt-0.5">
                            Kode: {urlErrorInfo.code}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* OAuth CTA Stack: Provider aktif tampil dominan di atas */}
                  <div className="space-y-2.5">
                    {providers.google ? (
                      <>
                        <MagneticHover strength={3.5}>
                          <button
                            type="button"
                            data-cursor-interactive="true"
                            data-cursor-hint="OAuth Google"
                            disabled={isEnteringAuth}
                            onClick={() => void handleSocialLogin("google")}
                            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-[#0B0F17] text-sm font-semibold transition shadow-sm disabled:opacity-55 disabled:cursor-not-allowed"
                          >
                            {activeProvider === "google" ? (
                              <Loader2 className="w-4 h-4 animate-spin text-[#1E7B85]" />
                            ) : (
                              <GoogleMark className="w-4 h-4 shrink-0" />
                            )}
                            <span>
                              {activeProvider === "google"
                                ? "Menghubungkan ke Google..."
                                : "Lanjutkan dengan Google"}
                            </span>
                          </button>
                        </MagneticHover>

                        <MagneticHover strength={3.5}>
                          <button
                            type="button"
                            data-cursor-interactive="true"
                            data-cursor-hint="OAuth GitHub"
                            disabled={isEnteringAuth || (providers.loaded && !providers.github)}
                            onClick={() => void handleSocialLogin("github")}
                            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#151D2B]/95 hover:bg-[#1C2638] border border-white/[0.14] hover:border-[#2DD4BF]/55 text-white text-sm font-semibold transition shadow-sm disabled:opacity-55 disabled:cursor-not-allowed"
                          >
                            {activeProvider === "github" ? (
                              <Loader2 className="w-4 h-4 animate-spin text-[#2DD4BF]" />
                            ) : (
                              <GithubMark className="w-4 h-4 shrink-0" />
                            )}
                            <span>
                              {activeProvider === "github"
                                ? "Menghubungkan ke GitHub..."
                                : "Lanjutkan dengan GitHub"}
                            </span>
                          </button>
                        </MagneticHover>
                      </>
                    ) : (
                      <>
                        <MagneticHover strength={3.5}>
                          <button
                            type="button"
                            data-cursor-interactive="true"
                            data-cursor-hint="OAuth GitHub"
                            disabled={isEnteringAuth || (providers.loaded && !providers.github)}
                            onClick={() => void handleSocialLogin("github")}
                            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-[#0B0F17] text-sm font-semibold transition shadow-sm disabled:opacity-55 disabled:cursor-not-allowed"
                          >
                            {activeProvider === "github" ? (
                              <Loader2 className="w-4 h-4 animate-spin text-[#1E7B85]" />
                            ) : (
                              <GithubMark className="w-4 h-4 shrink-0" />
                            )}
                            <span>
                              {activeProvider === "github"
                                ? "Menghubungkan ke GitHub..."
                                : "Lanjutkan dengan GitHub"}
                            </span>
                          </button>
                        </MagneticHover>

                        <button
                          type="button"
                          disabled
                          title="Tambahkan GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di env untuk mengaktifkan Google Login"
                          className="w-full min-h-[44px] inline-flex items-center justify-between gap-2.5 px-4 py-2.5 rounded-xl bg-[#131A27]/75 border border-white/[0.08] text-slate-400 text-xs font-medium opacity-75 cursor-not-allowed"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <GoogleMark className="w-4 h-4 shrink-0 opacity-80" />
                            <span>Lanjutkan dengan Google</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-slate-400 font-mono text-[9.5px] uppercase tracking-wide">
                            Siap Aktif
                          </span>
                        </button>
                      </>
                    )}
                  </div>

                  {/* Ringkasan Manfaat Sinkronisasi */}
                  <div className="rounded-xl border border-white/[0.07] bg-[#070A11]/70 p-3.5 space-y-2">
                    <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-slate-400">
                      Tersinkronisasi Otomatis
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      <li className="flex items-start gap-2">
                        <Star className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0 mt-0.5" />
                        <span>Watchlist kustom BEI, Target Beli &amp; catatan riset.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Briefcase className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0 mt-0.5" />
                        <span>Portofolio Paper Trading (saldo Rp 100 jt &amp; riwayat order).</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Bookmark className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0 mt-0.5" />
                        <span>Bookmark berita pasar &amp; kuota AI Analis lebih tinggi.</span>
                      </li>
                    </ul>
                  </div>

                  {/* Guest Mode + Security Footnote */}
                  <div className="pt-2 border-t border-white/[0.07] space-y-3">
                    <Link
                      href={rawCallback}
                      data-cursor-interactive="true"
                      data-cursor-hint="Guest Mode"
                      className="w-full min-h-[40px] inline-flex items-center justify-center px-3 py-2 rounded-xl border border-white/[0.09] hover:border-white/[0.2] bg-white/[0.03] hover:bg-white/[0.07] text-xs font-medium text-slate-300 hover:text-white transition"
                    >
                      Lanjut sebagai Tamu (Guest Mode via localStorage)
                    </Link>

                    <p className="text-[11px] text-slate-400/85 flex items-center justify-center gap-1.5 text-center">
                      <Lock className="w-3 h-3 shrink-0 text-[#2DD4BF]" aria-hidden="true" />
                      <span>Cookie HttpOnly &bull; Isolasi per akun di Neon PostgreSQL</span>
                    </p>
                  </div>
                </>
              )}
            </div>
          </motion.div>

          {/* Kolom Kanan (Desktop): Ruang Terbuka untuk Bumi 3D + Hint Interaksi Halus */}
          <div className="hidden lg:flex lg:col-span-7 xl:col-span-8 flex-col items-end justify-end self-end pb-2 pointer-events-none select-none">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0B1019]/65 border border-white/[0.08] backdrop-blur-md text-[11px] font-mono text-slate-300/90">
              <Compass className="w-3.5 h-3.5 text-[#2DD4BF]" aria-hidden="true" />
              <span>Geser area langit untuk memutar bumi</span>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Live Global Market Clock Strip (Selaras dengan Bumi Siang-Malam Real-Time) */}
      <footer className="relative z-20 w-full border-t border-white/[0.06] bg-[#080A0F]/72 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {clockItems.map((ex) => (
              <div key={ex.id} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    ex.isOpen ? "bg-[#22C55E] animate-pulse" : "bg-slate-600"
                  }`}
                />
                <span className="text-slate-200 font-semibold">{ex.city}</span>
                <span className="text-slate-500">{ex.exchange}</span>
                <span className="text-slate-400 tnum">{ex.localTime}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded ${
                    ex.isOpen
                      ? "bg-[#22C55E]/15 text-[#22C55E]"
                      : "bg-white/[0.05] text-slate-500"
                  }`}
                >
                  {ex.statusLabel}
                </span>
              </div>
            ))}
          </div>

          <div className="text-slate-500 hidden sm:block">
            OAuth 2.0 &bull; Tidak pernah meminta kata sandi sekuritas
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#080A0F] flex items-center justify-center text-slate-400 text-xs font-mono">
          Menyiapkan Orbital Observatory...
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
