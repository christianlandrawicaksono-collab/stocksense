"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Bookmark,
  Briefcase,
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Star,
  UploadCloud,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { useUserCloudData } from "./UserDataProvider";

interface UserAccountMenuProps {
  isLight: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const UserAccountMenu: React.FC<UserAccountMenuProps> = ({ isLight }) => {
  const {
    user,
    isAuthenticated,
    isSessionPending,
    syncStatus,
    syncError,
    isSyncingGuest,
    guestDataPresence,
    customWatchlist,
    paperPortfolio,
    bookmarkedItems,
    syncGuestDataToCloud,
    refreshCloudData,
    signOutAccount,
  } = useUserCloudData();

  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isOpen, setIsOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const cleanParams = new URLSearchParams(searchParams.toString());
  cleanParams.delete("auth_welcome");
  const cleanQuery = cleanParams.toString();
  const currentUrl = cleanQuery ? `${pathname}?${cleanQuery}` : pathname || "/";
  const loginHref = `/login?next=${encodeURIComponent(currentUrl)}`;

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  if (isSessionPending) {
    return (
      <div
        aria-label="Memeriksa sesi akun"
        className={`h-[38px] sm:h-[40px] w-[76px] sm:w-[92px] rounded border animate-pulse ${
          isLight
            ? "bg-[#EFEFEA] border-[#D8D8CF]"
            : "bg-[#111622] border-[#1E2736]"
        }`}
      />
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <Link
        href={loginHref}
        className={`min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded text-xs font-sans font-semibold border transition ${
          isLight
            ? "bg-[#1A1C1E] hover:bg-[#2C3036] text-[#FBFBFA] border-[#1A1C1E]"
            : "bg-[#111622] hover:bg-[#1E7B85]/20 text-slate-100 border-[#2DD4BF]/35 hover:border-[#2DD4BF]/70"
        }`}
        title="Masuk dengan GitHub untuk sinkronisasi Watchlist, Paper Trading & Bookmark"
      >
        <LogIn className={`w-3.5 h-3.5 ${isLight ? "text-[#2DD4BF]" : "text-[#2DD4BF]"}`} />
        <span>Masuk</span>
      </Link>
    );
  }

  const handleManualSync = async () => {
    const res = await syncGuestDataToCloud();
    setSyncNotice(res.message);
    window.setTimeout(() => setSyncNotice(null), 3500);
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOutAccount();
      setIsOpen(false);
    } finally {
      setIsSigningOut(false);
    }
  };

  const statusDotClass =
    syncStatus === "error"
      ? "bg-[#EF4444]"
      : syncStatus === "saving" || syncStatus === "loading"
      ? "bg-amber-400 animate-pulse"
      : "bg-[#22C55E]";

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title={`${user.name} — Akun Cloud StocksSense`}
        className={`min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded border text-xs font-sans transition ${
          isLight
            ? "bg-[#EFEFEA] hover:bg-[#E5E5DC] border-[#D5D5CA] text-[#1A1C1E]"
            : "bg-[#111622] hover:bg-[#1A2230] border-[#1E2736] hover:border-[#2DD4BF]/45 text-slate-100"
        }`}
      >
        <span className="relative shrink-0">
          {user.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.image}
              alt={user.name}
              className="w-6 h-6 rounded-full object-cover border border-black/15"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="w-6 h-6 rounded-full bg-[#1E7B85] text-white font-mono font-bold text-[10px] inline-flex items-center justify-center">
              {getInitials(user.name)}
            </span>
          )}
          <span
            aria-hidden="true"
            className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ${
              isLight ? "ring-[#EFEFEA]" : "ring-[#111622]"
            } ${statusDotClass}`}
          />
        </span>
        <span className="hidden md:inline max-w-[100px] truncate font-medium">
          {user.name}
        </span>
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Menu Akun StocksSense"
          className={`absolute right-0 mt-2 w-72 z-50 rounded-lg border shadow-xl overflow-hidden text-xs font-sans ${
            isLight
              ? "bg-[#FBFBFA] border-[#D5D7DC] text-[#1D1F23]"
              : "bg-[#0F141F] border-[#232F42] text-slate-100"
          }`}
        >
          {/* Header profil */}
          <div
            className={`px-3.5 py-3 border-b ${
              isLight
                ? "bg-[#F4F3EE] border-[#E5E5DC]"
                : "bg-[#0A0E16] border-[#1E2736]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold truncate">{user.name}</div>
                <div
                  className={`text-[11px] truncate font-mono ${
                    isLight ? "text-[#5A6068]" : "text-slate-400"
                  }`}
                >
                  {user.email}
                </div>
              </div>
              <span
                className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${
                  syncStatus === "error"
                    ? "bg-red-500/10 text-red-500 border-red-500/30"
                    : syncStatus === "saving" || syncStatus === "loading"
                    ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                    : isLight
                    ? "bg-[#1E7B85]/10 text-[#1E7B85] border-[#1E7B85]/30"
                    : "bg-[#2DD4BF]/10 text-[#2DD4BF] border-[#2DD4BF]/30"
                }`}
              >
                {syncStatus === "error" ? (
                  <CloudOff className="w-3 h-3" />
                ) : syncStatus === "saving" || syncStatus === "loading" ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Cloud className="w-3 h-3" />
                )}
                <span>
                  {syncStatus === "error"
                    ? "Sync Error"
                    : syncStatus === "saving"
                    ? "Menyimpan"
                    : syncStatus === "loading"
                    ? "Memuat"
                    : "Neon Sync"}
                </span>
              </span>
            </div>
          </div>

          {/* Ringkasan data tersinkron */}
          <div
            className={`px-3.5 py-2.5 grid grid-cols-3 gap-2 border-b text-center ${
              isLight ? "border-[#E5E5DC]" : "border-[#1E2736]"
            }`}
          >
            <div>
              <div
                className={`text-[10px] flex items-center justify-center gap-1 ${
                  isLight ? "text-[#5A6068]" : "text-slate-400"
                }`}
              >
                <Star className="w-3 h-3 text-[#1E7B85]" />
                <span>Pantau</span>
              </div>
              <div className="font-mono font-bold mt-0.5 tnum">{customWatchlist.length}</div>
            </div>
            <div>
              <div
                className={`text-[10px] flex items-center justify-center gap-1 ${
                  isLight ? "text-[#5A6068]" : "text-slate-400"
                }`}
              >
                <Bookmark className="w-3 h-3 text-[#1E7B85]" />
                <span>Berita</span>
              </div>
              <div className="font-mono font-bold mt-0.5 tnum">{bookmarkedItems.length}</div>
            </div>
            <div>
              <div
                className={`text-[10px] flex items-center justify-center gap-1 ${
                  isLight ? "text-[#5A6068]" : "text-slate-400"
                }`}
              >
                <Briefcase className="w-3 h-3 text-[#1E7B85]" />
                <span>Posisi</span>
              </div>
              <div className="font-mono font-bold mt-0.5 tnum">
                {Object.keys(paperPortfolio.positions).length}
              </div>
            </div>
          </div>

          <div
            className={`px-3.5 py-2 border-b flex items-center justify-between text-[11px] ${
              isLight ? "border-[#E5E5DC] text-[#5A6068]" : "border-[#1E2736] text-slate-400"
            }`}
          >
            <span>Kas Paper Trading</span>
            <span
              className={`font-mono font-semibold tnum ${
                isLight ? "text-[#1A1C1E]" : "text-slate-100"
              }`}
            >
              {formatRupiah(paperPortfolio.cashRp)}
            </span>
          </div>

          {syncError && (
            <div className="px-3.5 py-2 bg-red-500/10 text-red-400 text-[11px] flex items-center justify-between gap-2">
              <span className="truncate">{syncError}</span>
              <button
                type="button"
                onClick={() => void refreshCloudData()}
                className="shrink-0 inline-flex items-center gap-1 underline font-semibold"
              >
                <RefreshCw className="w-3 h-3" />
                Ulangi
              </button>
            </div>
          )}

          {syncNotice && (
            <div className="px-3.5 py-2 bg-[#1E7B85]/15 text-[#2DD4BF] text-[11px] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{syncNotice}</span>
            </div>
          )}

          {/* Actions */}
          <div className="p-1.5 flex flex-col gap-1">
            {guestDataPresence.hasAny && (
              <button
                type="button"
                role="menuitem"
                disabled={isSyncingGuest}
                onClick={() => void handleManualSync()}
                className={`w-full px-2.5 py-2 rounded text-left flex items-center gap-2 transition disabled:opacity-60 ${
                  isLight
                    ? "hover:bg-[#EFEFEA] text-[#1E7B85] font-medium"
                    : "hover:bg-[#172030] text-[#2DD4BF] font-medium"
                }`}
              >
                {isSyncingGuest ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Impor Data Tamu Lokal ke Cloud</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              disabled={isSigningOut}
              onClick={() => void handleSignOut()}
              className={`w-full px-2.5 py-2 rounded text-left flex items-center gap-2 transition disabled:opacity-60 ${
                isLight
                  ? "hover:bg-red-50 text-red-700"
                  : "hover:bg-red-500/15 text-red-400"
              }`}
            >
              {isSigningOut ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <LogOut className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isSigningOut ? "Keluar..." : "Keluar dari Akun"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
