"use client";

import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export interface WorkspaceErrorBoundaryProps {
  label: string;
  theme: "light" | "dark";
  compact?: boolean;
  resetKey?: string | number;
  onReset?: () => void;
  children: React.ReactNode;
}

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
}

export class WorkspaceErrorBoundary extends React.Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  public state: WorkspaceErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): WorkspaceErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("[WorkspaceErrorBoundary]", this.props.label, error, info.componentStack);
  }

  public componentDidUpdate(prevProps: WorkspaceErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleReset = (): void => {
    this.props.onReset?.();
    this.setState({ hasError: false });
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { label, theme, compact = false } = this.props;
    const isLight = theme === "light";

    return (
      <div
        role="alert"
        data-testid="workspace-error-boundary"
        data-theme={theme}
        className={`w-full flex flex-col items-center justify-center text-center border transition-colors ${
          compact ? "min-h-[240px] p-5 rounded-lg" : "min-h-[55vh] p-8 rounded-xl"
        } ${
          isLight
            ? "bg-[#FCFBF7] border-[#D8D1C2] text-[#1D1B18]"
            : "bg-[#0D1118] border-[#1B2230] text-slate-100"
        }`}
      >
        <div
          className={`max-w-sm flex flex-col items-center ${compact ? "gap-3" : "gap-4"}`}
        >
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[10.5px] font-semibold tracking-wide ${
              isLight
                ? "bg-amber-500/10 border-amber-600/25 text-amber-800"
                : "bg-amber-500/12 border-amber-500/30 text-amber-300"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>PANEL TERKENDALA</span>
          </div>

          <div className="space-y-1.5">
            <h2
              className={`font-semibold tracking-tight ${
                compact ? "text-sm" : "text-base sm:text-lg"
              } ${isLight ? "font-serif text-[#1D1B18]" : "font-sans text-white"}`}
            >
              {label} mengalami gangguan tampilan
            </h2>
            <p
              className={`text-xs leading-relaxed ${
                isLight ? "text-[#5C626C]" : "text-slate-400"
              }`}
            >
              Ruang kerja lain dan data Anda tetap aman. Coba muat ulang panel ini untuk
              melanjutkan.
            </p>
          </div>

          <button
            type="button"
            onClick={this.handleReset}
            className={`min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
              isLight
                ? "bg-[#1E7B85] hover:bg-[#196770] text-white focus-visible:ring-[#1E7B85] focus-visible:ring-offset-[#FCFBF7]"
                : "bg-[#1E7B85] hover:bg-[#23909C] text-white focus-visible:ring-[#2DD4BF] focus-visible:ring-offset-[#0D1118]"
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Coba Muat Ulang</span>
          </button>
        </div>
      </div>
    );
  }
}
