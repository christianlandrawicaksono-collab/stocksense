"use client";

import React, { useState } from "react";
import { CheckCircle2, Loader2, UploadCloud, X } from "lucide-react";
import { useUserCloudData } from "./UserDataProvider";

interface GuestSyncBannerProps {
  isLight: boolean;
}

export const GuestSyncBanner: React.FC<GuestSyncBannerProps> = ({ isLight }) => {
  const {
    showGuestSyncBanner,
    guestDataPresence,
    isSyncingGuest,
    syncGuestDataToCloud,
    dismissGuestSyncBanner,
  } = useUserCloudData();

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (!showGuestSyncBanner && !feedback) return null;

  const summaryParts: string[] = [];
  if (guestDataPresence.watchlistCount > 0) {
    summaryParts.push(`${guestDataPresence.watchlistCount} saham Watchlist`);
  }
  if (guestDataPresence.hasPaperActivity) {
    summaryParts.push("portofolio Paper Trading");
  }
  if (guestDataPresence.pendingOrdersCount > 0) {
    summaryParts.push(`${guestDataPresence.pendingOrdersCount} pending order`);
  }
  if (guestDataPresence.bookmarksCount > 0) {
    summaryParts.push(`${guestDataPresence.bookmarksCount} bookmark berita`);
  }
  if (guestDataPresence.hasCanvasWorkspace) {
    summaryParts.push("papan Research Canvas");
  }
  if (guestDataPresence.chartDrawingsCount > 0) {
    summaryParts.push(`${guestDataPresence.chartDrawingsCount} garis S/R chart`);
  }
  if (guestDataPresence.tradeJournalCount > 0) {
    summaryParts.push(`${guestDataPresence.tradeJournalCount} catatan jurnal`);
  }
  if (guestDataPresence.priceAlertsCount > 0) {
    summaryParts.push(`${guestDataPresence.priceAlertsCount} aturan alert`);
  }

  const handleSync = async () => {
    const res = await syncGuestDataToCloud();
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      window.setTimeout(() => setFeedback(null), 4000);
    }
  };

  return (
    <div
      className={`w-full border-b text-xs font-sans ${
        isLight
          ? "bg-[#F2F7F7] border-[#CBE3E5] text-[#1A2B2E]"
          : "bg-[#0D1A21] border-[#1E7B85]/40 text-slate-200"
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2">
        {feedback ? (
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                feedback.ok
                  ? isLight
                    ? "text-[#1E7B85]"
                    : "text-[#2DD4BF]"
                  : "text-red-500"
              }`}
            />
            <span>{feedback.text}</span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 min-w-0">
              <UploadCloud
                className={`w-4 h-4 shrink-0 ${
                  isLight ? "text-[#1E7B85]" : "text-[#2DD4BF]"
                }`}
              />
              <p className="truncate sm:whitespace-normal">
                Data tamu lokal ditemukan ({summaryParts.join(", ")}). Mau digabungkan ke akun
                cloud Anda?
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isSyncingGuest}
                onClick={() => void handleSync()}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#1E7B85] hover:bg-[#17646D] text-white font-semibold transition disabled:opacity-60"
              >
                {isSyncingGuest && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSyncingGuest ? "Menyinkronkan..." : "Sinkronkan ke Cloud"}</span>
              </button>
              <button
                type="button"
                disabled={isSyncingGuest}
                onClick={dismissGuestSyncBanner}
                aria-label="Tutup pemberitahuan sinkronisasi"
                className={`p-1 rounded transition ${
                  isLight
                    ? "text-[#5A6068] hover:bg-black/5"
                    : "text-slate-400 hover:bg-white/10"
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
