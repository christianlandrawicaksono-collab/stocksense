"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Cloud, Newspaper, Terminal as TerminalIcon } from "lucide-react";
import type { AppMode } from "@/components/layout/Navbar";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { StocksSenseLogo } from "@/components/brand/StocksSenseLogo";
import { AUTH_WELCOME_PARAM, AUTH_WELCOME_SESSION_KEY } from "@/lib/auth-ui";

interface PostLoginTransitionOverlayProps {
  targetMode: AppMode;
}

const EASE_DAWN: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Animasi transisi pasca-OAuth yang menyambungkan /login (Dark Obsidian Earth)
 * ke tujuan akhir pengguna:
 * - Mode Berita: "Editorial Dawn Curtain" (Obsidian -> garis cahaya Teal -> Warm Ivory FT)
 * - Mode Terminal: "Telemetry Lock-In Sweep" (Obsidian -> scanline Teal -> Workstation BEI)
 *
 * Aktif HANYA sekali saat kembali dari OAuth (`?auth_welcome=1`) dan langsung membersihkan
 * parameter URL via `history.replaceState` agar refresh halaman tidak memutar ulang animasi.
 */
export const PostLoginTransitionOverlay: React.FC<PostLoginTransitionOverlayProps> = ({
  targetMode,
}) => {
  const searchParams = useSearchParams();
  const shouldReduceMotion = useReducedMotion();
  const { user } = useUserCloudData();

  const hasWelcomeParam = searchParams.get(AUTH_WELCOME_PARAM) === "1";

  // Frame-0 mount jika `?auth_welcome=1` hadir di URL agar nol kilatan (zero FOUC)
  const [phase, setPhase] = useState<"idle" | "greet" | "reveal" | "done">(() =>
    hasWelcomeParam ? "greet" : "idle"
  );

  const dismissNow = useCallback(() => {
    setPhase("done");
  }, []);

  useEffect(() => {
    let shouldTrigger = hasWelcomeParam;

    if (typeof window !== "undefined") {
      try {
        if (window.sessionStorage.getItem(AUTH_WELCOME_SESSION_KEY) === "1") {
          shouldTrigger = true;
          window.sessionStorage.removeItem(AUTH_WELCOME_SESSION_KEY);
        }
      } catch {
        // Ignore sessionStorage restriction
      }

      // Bersihkan `?auth_welcome=1` dari URL agar refresh tidak memicu ulang transisi
      if (hasWelcomeParam) {
        const url = new URL(window.location.href);
        url.searchParams.delete(AUTH_WELCOME_PARAM);
        const cleanSearch = url.searchParams.toString();
        const cleanUrl = `${url.pathname}${cleanSearch ? `?${cleanSearch}` : ""}${url.hash}`;
        window.history.replaceState(window.history.state, "", cleanUrl);
      }
    }

    if (!shouldTrigger) return;

    const startId = window.setTimeout(() => {
      setPhase((cur) => (cur === "idle" ? "greet" : cur));
    }, 0);

    if (shouldReduceMotion) {
      const doneTimer = window.setTimeout(() => setPhase("done"), 260);
      return () => {
        window.clearTimeout(startId);
        window.clearTimeout(doneTimer);
      };
    }

    const revealDelay = targetMode === "berita" ? 560 : 480;
    const totalDuration = targetMode === "berita" ? 1240 : 1100;

    const revealTimer = window.setTimeout(() => setPhase("reveal"), revealDelay);
    const doneTimer = window.setTimeout(() => setPhase("done"), totalDuration);

    return () => {
      window.clearTimeout(startId);
      window.clearTimeout(revealTimer);
      window.clearTimeout(doneTimer);
    };
  }, [hasWelcomeParam, shouldReduceMotion, targetMode]);

  const isVisible = phase === "greet" || phase === "reveal";
  const isBerita = targetMode === "berita";
  const firstName = user?.name ? user.name.trim().split(/\s+/)[0] : null;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="post-login-transition"
          role="status"
          aria-live="polite"
          aria-label="Memasuki ruang kerja StocksSense"
          onClick={dismissNow}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.2 : 0.35, ease: EASE_DAWN }}
          className="fixed inset-0 z-[120] overflow-hidden cursor-pointer select-none"
        >
          {/* Lapisan Fajar Kertas FT Warm Ivory (khusus transisi ke Berita) */}
          {isBerita && !shouldReduceMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0.92 }}
              animate={{ opacity: phase === "reveal" ? 0 : 0.92 }}
              transition={{ duration: 0.58, delay: 0.14, ease: EASE_DAWN }}
              className="absolute inset-0 bg-[#FBFBFA]"
            />
          )}

          {/* Tirai Utama Matte Obsidian (menyapu ke atas saat reveal) */}
          <motion.div
            initial={{ y: "0%" }}
            animate={
              shouldReduceMotion
                ? { opacity: phase === "reveal" ? 0 : 1 }
                : phase === "reveal"
                ? { y: "-102%" }
                : { y: "0%" }
            }
            transition={{ duration: shouldReduceMotion ? 0.22 : 0.64, ease: EASE_DAWN }}
            className="absolute inset-0 bg-[#080A0F] flex flex-col items-center justify-center px-6"
          >
            {/* Ambient Teal Horizon Arc di latar tirai */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 68% 42% at 50% 62%, rgba(45, 212, 191, 0.16) 0%, rgba(30, 123, 133, 0.08) 42%, transparent 74%)",
              }}
            />

            {/* Konten Sapaan Ringkas */}
            <motion.div
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.98 }}
              animate={
                phase === "reveal"
                  ? { opacity: 0, y: -14, scale: 0.98 }
                  : { opacity: 1, y: 0, scale: 1 }
              }
              transition={{ duration: 0.38, ease: EASE_DAWN }}
              className="relative z-10 flex flex-col items-center text-center max-w-sm"
            >
              {/* Avatar / Emblem */}
              <div className="relative mb-4">
                <div className="w-14 h-14 rounded-2xl bg-[#0F1622] border border-[#2DD4BF]/40 shadow-[0_0_40px_rgba(45,212,191,0.25)] flex items-center justify-center overflow-hidden">
                  {user?.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.image}
                      alt={user.name}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <StocksSenseLogo theme="dark" size={36} />
                  )}
                </div>
                <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#080A0F] border border-[#22C55E]/60 flex items-center justify-center">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" />
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1E7B85]/18 border border-[#2DD4BF]/30 text-[#2DD4BF] font-mono text-[10.5px] tracking-wider uppercase mb-2.5">
                <Cloud className="w-3 h-3" />
                <span>Akses Terverifikasi &bull; Neon Sync</span>
              </div>

              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-white font-sans">
                {firstName ? `Selamat datang, ${firstName}` : "Selamat datang di StocksSense"}
              </h2>

              <p className="mt-1.5 text-xs text-slate-400 inline-flex items-center gap-1.5 font-sans">
                {isBerita ? (
                  <>
                    <Newspaper className="w-3.5 h-3.5 text-[#2DD4BF]" />
                    <span>Membuka Edisi Berita Global &amp; 3D Atlas...</span>
                  </>
                ) : (
                  <>
                    <TerminalIcon className="w-3.5 h-3.5 text-[#2DD4BF]" />
                    <span>Membuka Workstation Terminal BEI...</span>
                  </>
                )}
              </p>
            </motion.div>

            {/* Garis Rambut Cahaya Teal di tepi bawah tirai saat menyapu naik */}
            <div
              aria-hidden="true"
              className="absolute bottom-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#2DD4BF] to-transparent opacity-85"
            />

            {/* Tombol Lewati halus */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dismissNow();
              }}
              className="absolute bottom-6 right-6 text-[11px] font-mono text-slate-500 hover:text-slate-200 transition"
            >
              Lewati
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
