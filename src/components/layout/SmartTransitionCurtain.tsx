"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { StocksSenseLogo } from "@/components/brand/StocksSenseLogo";
import { AUTH_WELCOME_PARAM, AUTH_WELCOME_SESSION_KEY } from "@/lib/auth-ui";
import { globalLoadingGate, type LoadingGateSnapshot } from "@/lib/loading-gate";
import {
  getCanvasThemeServerSnapshot,
  readCanvasThemeSnapshot,
  subscribeCanvasStorage,
} from "@/lib/research-canvas";

const SERVER_IDLE_SNAPSHOT: LoadingGateSnapshot = {
  phase: "idle",
  targetMode: "berita",
  source: "initial",
  shownAt: null,
};

const getServerIdleSnapshot = () => SERVER_IDLE_SNAPSHOT;

const EASE_CURTAIN: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Thresholded Smart Loading Curtain:
 * - Phase "arming" (< 200ms): hanya menampilkan hairline progress bar 2px non-blocking di tepi atas.
 * - Phase "visible" (>= 200ms): menampilkan curtain adaptif sesuai tema tujuan (Matte Obsidian <-> FT Warm Ivory)
 *   dengan minimal tayang 450ms agar bebas kedipan visual, dan otomatis mengalah saat PostLoginTransitionOverlay aktif.
 */
export const SmartTransitionCurtain: React.FC = () => {
  const searchParams = useSearchParams();
  const shouldReduceMotion = useReducedMotion() ?? false;
  const snapshot = useSyncExternalStore(
    globalLoadingGate.subscribe,
    globalLoadingGate.getSnapshot,
    getServerIdleSnapshot
  );
  const storedCanvasTheme = useSyncExternalStore(
    subscribeCanvasStorage,
    readCanvasThemeSnapshot,
    getCanvasThemeServerSnapshot
  );

  const hasWelcomeParam = searchParams.get(AUTH_WELCOME_PARAM) === "1";

  useEffect(() => {
    if (hasWelcomeParam) {
      globalLoadingGate.dismissNow();
      return;
    }
    try {
      if (window.sessionStorage.getItem(AUTH_WELCOME_SESSION_KEY) === "1") {
        globalLoadingGate.dismissNow();
      }
    } catch {
      // Abaikan pembatasan sessionStorage
    }
  }, [hasWelcomeParam, snapshot.phase]);

  useEffect(() => {
    if (hasWelcomeParam || snapshot.phase !== "visible") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        globalLoadingGate.dismissNow();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasWelcomeParam, snapshot.phase]);

  if (hasWelcomeParam) return null;

  const isCanvasTarget = snapshot.targetMode === "canvas";
  const isDarkTarget =
    snapshot.targetMode === "terminal" ||
    (isCanvasTarget && storedCanvasTheme === "obsidian");
  const isInitial = snapshot.source === "initial";
  const curtainSurfaceClass = isDarkTarget
    ? "bg-[#080A0F]/[0.96] text-slate-100"
    : isCanvasTarget
      ? "bg-[#F2EFE7]/[0.97] text-[#1D1F23]"
      : "bg-[#FBFBFA]/[0.97] text-[#1A1C1E]";

  const headline = isCanvasTarget
    ? isInitial
      ? "Menyiapkan Canvas Riset"
      : "Membuka Canvas Investigasi"
    : snapshot.targetMode === "terminal"
      ? isInitial
        ? "Menyiapkan Workstation BEI"
        : "Membuka Terminal Riset"
      : isInitial
        ? "Menyiapkan Ruang Redaksi"
        : "Membuka Edisi Berita";

  const subline = isCanvasTarget
    ? "Memuat meja investigasi 2.5D, mini-chart BEI & tali penghubung..."
    : snapshot.targetMode === "terminal"
      ? "Memuat kanvas grafik, watchlist & komponen analitik pasar..."
      : "Memuat kurasi berita pasar modal & 3D Global Market Pulse...";

  return (
    <>
      {/* 1. Ultra-tipis 2px progress bar saat fase arming (< 200ms) agar fast-path tetap sat-set tanpa kedip */}
      <AnimatePresence>
        {snapshot.phase === "arming" && !shouldReduceMotion && (
          <motion.div
            key="smart-top-progress"
            aria-hidden="true"
            data-testid="smart-loading-progress"
            initial={{ opacity: 0, scaleX: 0.15 }}
            animate={{ opacity: 0.9, scaleX: 0.65 }}
            exit={{ opacity: 0, scaleX: 1 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className={`fixed top-0 left-0 right-0 h-[2px] z-[95] origin-left pointer-events-none ${isDarkTarget ? "bg-[#2DD4BF]" : "bg-[#1E7B85]"
              }`}
          />
        )}
      </AnimatePresence>

      {/* 2. Adaptive Full Curtain hanya jika unduhan/mount melewati threshold (>= 200ms) */}
      <AnimatePresence>
        {snapshot.phase === "visible" && (
          <motion.div
            key="smart-transition-curtain"
            role="status"
            aria-live="polite"
            aria-label={headline}
            data-testid="smart-transition-curtain"
            onClick={() => globalLoadingGate.dismissNow()}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: shouldReduceMotion ? 0.12 : 0.22,
              ease: EASE_CURTAIN,
            }}
            className={`fixed inset-0 z-[95] flex flex-col items-center justify-center px-6 cursor-pointer select-none ${curtainSurfaceClass}`}
          >
            <div className="flex flex-col items-center text-center max-w-sm space-y-4">
              <div className="flex items-center space-x-2.5">
                <StocksSenseLogo
                  theme={isDarkTarget ? "dark" : "light"}
                  size={36}
                  withPlate
                />
                <span className="font-mono text-base font-bold tracking-tight">
                  StocksSense
                </span>
              </div>

              <div className="space-y-1">
                <p
                  className={`text-sm font-semibold tracking-tight ${isDarkTarget ? "text-slate-100 font-mono" : "text-[#1A1C1E] font-serif text-base"
                    }`}
                >
                  {headline}
                </p>
                <p
                  className={`text-xs ${isDarkTarget ? "text-slate-400" : "text-[#5A6068]"
                    }`}
                >
                  {subline}
                </p>
              </div>

              {/* Indikator sweep presisi */}
              <div
                aria-hidden="true"
                className={`w-48 h-[2px] overflow-hidden rounded-full ${isDarkTarget ? "bg-[#1B2230]" : "bg-[#E3DFD5]"
                  }`}
              >
                {shouldReduceMotion ? (
                  <div
                    className={`h-full w-2/3 ${isDarkTarget ? "bg-[#2DD4BF]" : "bg-[#1E7B85]"
                      }`}
                  />
                ) : (
                  <motion.div
                    initial={{ x: "-65%" }}
                    animate={{ x: "145%" }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.05,
                      ease: "easeInOut",
                    }}
                    className={`h-full w-1/2 rounded-full ${isDarkTarget ? "bg-[#2DD4BF]" : "bg-[#1E7B85]"
                      }`}
                  />
                )}
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  globalLoadingGate.dismissNow();
                }}
                className={`text-[10.5px] font-mono underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 ${isDarkTarget
                  ? "text-slate-400 hover:text-slate-200 focus-visible:outline-[#2DD4BF]"
                  : "text-[#676E7E] hover:text-[#1D1F23] focus-visible:outline-[#1E7B85]"
                  }`}
              >
                Ketuk di mana saja atau tekan Esc untuk lewati
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
