"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import {
  beginModeChunkLoading,
  completeModeChunkLoading,
  type LoadingGateTarget,
} from "@/lib/loading-gate";

function ChunkLoadingBeacon({
  mode,
  children,
}: {
  mode: LoadingGateTarget;
  children: React.ReactNode;
}) {
  useEffect(() => {
    beginModeChunkLoading(mode);
  }, [mode]);
  return <>{children}</>;
}

export function withChunkReadySignal<P extends object>(
  mode: LoadingGateTarget,
  loader: () => Promise<React.ComponentType<P>>,
  fallback: () => React.ReactNode
) {
  return dynamic(
    async () => {
      const Comp = await loader();
      function MonitoredChunkComponent(props: P) {
        useEffect(() => {
          completeModeChunkLoading(mode);
        }, []);
        return <Comp {...props} />;
      }
      MonitoredChunkComponent.displayName = `ChunkReady(${mode})`;
      return MonitoredChunkComponent;
    },
    {
      ssr: false,
      loading: () => <ChunkLoadingBeacon mode={mode}>{fallback()}</ChunkLoadingBeacon>,
    }
  );
}
