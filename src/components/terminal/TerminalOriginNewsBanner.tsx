"use client";

import React from "react";
import { ArrowLeft, ExternalLink, X } from "lucide-react";

interface TerminalOriginNewsBannerProps {
  label: string;
  title: string;
  meta: string;
  externalLink?: string;
  otherSupportedTickers: string[];
  onBack?: () => void;
  onClose?: () => void;
  onSelectTicker?: (ticker: string) => void;
}

export const TerminalOriginNewsBanner: React.FC<TerminalOriginNewsBannerProps> = ({
  label,
  title,
  meta,
  externalLink,
  otherSupportedTickers,
  onBack,
  onClose,
  onSelectTicker,
}) => {
  return (
    <div className="bg-[#0E1622] border border-[#1E7B85]/60 rounded-xl p-3 sm:p-3.5 space-y-2.5 text-xs text-slate-200 shadow-md">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5 overflow-hidden">
          <div className="flex items-center space-x-2 min-w-0">
            <span className="text-[#2DD4BF] font-semibold whitespace-nowrap shrink-0">
              {label}
            </span>
            <span className="truncate italic text-slate-300 block">
              &ldquo;{title}&rdquo;
            </span>
          </div>
          {(meta || externalLink) && (
            <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
              {meta && <span>{meta}</span>}
              {externalLink && (
                <a
                  href={externalLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1 text-[#2DD4BF] hover:underline"
                >
                  <span>Sumber asli</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center space-x-2 shrink-0 self-stretch sm:self-auto justify-end">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] flex-1 sm:flex-initial px-3.5 py-2 bg-[#1E7B85] hover:bg-[#1E7B85]/80 text-white rounded-lg text-xs font-semibold transition inline-flex items-center justify-center space-x-1.5 shadow-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Berita</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center p-2 text-slate-400 hover:text-white rounded-lg transition border border-[#1E2736] sm:border-transparent"
              title="Tutup panel berita asal"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {otherSupportedTickers.length > 0 && onSelectTicker && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#1C2738] text-[11px]">
          <span className="text-slate-400">Emiten lain di berita ini:</span>
          <div className="flex flex-wrap items-center gap-1.5 font-mono tnum">
            {otherSupportedTickers.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onSelectTicker(t)}
                className="min-h-[36px] px-2.5 py-1 rounded bg-[#172332] hover:bg-[#1E7B85] text-slate-200 hover:text-white border border-[#25354A] hover:border-[#1E7B85] transition inline-flex items-center"
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
