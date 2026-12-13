"use client";

import React from "react";
import { AlertTriangle, CloudOff, RefreshCw } from "lucide-react";

interface TerminalSyncBannerProps {
  syncError: string | null;
  marketError: string | null;
  isRetryingMarket?: boolean;
  isRetryingCloud?: boolean;
  onRetryCloud: () => void;
  onRetryMarket: () => void;
}

export const TerminalSyncBanner: React.FC<TerminalSyncBannerProps> = ({
  syncError,
  marketError,
  isRetryingMarket = false,
  isRetryingCloud = false,
  onRetryCloud,
  onRetryMarket,
}) => {
  if (!syncError && !marketError) return null;

  return (
    <div className="relative z-10 flex flex-col gap-1.5">
      {syncError && (
        <div
          role="alert"
          className="w-full rounded-[4px] border border-[#EF4444]/40 bg-[#1B1014]/95 px-3 py-2 text-xs text-rose-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CloudOff className="w-3.5 h-3.5 text-[#EF4444] shrink-0" aria-hidden="true" />
            <span className="truncate font-sans">
              <strong className="font-semibold text-rose-200">Sinkronisasi Cloud:</strong>{" "}
              {syncError}
            </span>
          </div>
          <button
            type="button"
            disabled={isRetryingCloud}
            onClick={onRetryCloud}
            className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 sm:py-1 rounded-[3px] bg-[#EF4444]/15 hover:bg-[#EF4444]/25 border border-[#EF4444]/40 text-rose-100 font-semibold transition disabled:opacity-50 shrink-0"
          >
            <RefreshCw
              className={`w-3 h-3 ${isRetryingCloud ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Ulangi Sync</span>
          </button>
        </div>
      )}

      {marketError && (
        <div
          role="status"
          className="w-full rounded-[4px] border border-amber-500/40 bg-[#1A160B]/95 px-3 py-2 text-xs text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="truncate font-sans">
              <strong className="font-semibold text-amber-200">Data Pasar:</strong>{" "}
              {marketError}
            </span>
          </div>
          <button
            type="button"
            disabled={isRetryingMarket}
            onClick={onRetryMarket}
            className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 sm:py-1 rounded-[3px] bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-100 font-semibold transition disabled:opacity-50 shrink-0"
          >
            <RefreshCw
              className={`w-3 h-3 ${isRetryingMarket ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Muat Ulang Data</span>
          </button>
        </div>
      )}
    </div>
  );
};
