import type React from "react";
import type {
  CorridorAlertStatus,
  PhysicalAssetHub,
  PhysicalRiskEvent,
  StrategicCorridor,
} from "@/lib/corridor-trackers";
import type { GlobalMarketHubSnapshot, GlobalMarketId } from "@/lib/global-markets";
import type { GlobalNewsPinId, GlobeNewsPin } from "@/lib/global-news";

export interface GlobeDisplayMarker {
  id: string;
  label: string;
  secondaryText: string;
  tooltip: string;
  lat: number;
  lon: number;
  isoNumeric: string;
  isSelected: boolean;
  isPulsing: boolean;
  accentHexNum: number;
  dotClass: string;
  secondaryClass: string;
  spikeHeight: number;
  isJakartaOrigin: boolean;
}

export interface GlobePhysicalOverlayMarker {
  id: string;
  kind: "hub" | "event";
  label: string;
  secondaryText: string;
  tooltip: string;
  lat: number;
  lon: number;
  corridorId?: string;
  hubId?: string;
  eventId?: string;
  severity: "normal" | "elevated" | "critical";
  accentHexNum: number;
  dotClass: string;
  secondaryClass: string;
}

export type GlobeVisualTheme = "dark-orbital" | "editorial-atlas" | "editorial-cartography";

export const MAX_CLUSTER_PILLS = 12;
export const MAX_OFFSCREEN_BADGES = 3;

export interface WorldGlobe3DProps {
  hubs?: GlobalMarketHubSnapshot[];
  selectedHubId?: GlobalMarketId;
  onSelectHub?: (id: GlobalMarketId) => void;
  newsPins?: GlobeNewsPin[];
  selectedNewsPinId?: GlobalNewsPinId;
  onSelectNewsPin?: (pin: GlobeNewsPin) => void;
  corridors?: readonly StrategicCorridor[];
  physicalHubs?: readonly PhysicalAssetHub[];
  physicalEvents?: readonly PhysicalRiskEvent[];
  corridorAlerts?: Record<string, CorridorAlertStatus>;
  selectedCorridorId?: string | null;
  onSelectCorridor?: (corridor: StrategicCorridor | null) => void;
  onSelectBeiStock?: (ticker: string) => void;
  cameraZoomBias?: number;
  scrollBehavior?: "pullback" | "scrollytelling";
  scrollProgressRef?: React.RefObject<number>;
  viewOffsetXRatioRef?: React.RefObject<number>;
  viewOffsetYRatioRef?: React.RefObject<number>;
  visualTheme?: GlobeVisualTheme;
  seamless?: boolean;
  onToggleEditorialStyle?: () => void;
  isExploreMode?: boolean;
  onToggleExploreMode?: () => void;
  showFixedDock?: boolean;
  avoidLeftRail?: boolean;
  reducedMotion?: boolean;
}
