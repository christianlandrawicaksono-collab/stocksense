/**
 * Server-side Physical Open-Data Aggregator (BMKG InfoGempa, GDACS UN/EC, Open-Meteo Marine,
 * dan opsional NASA FIRMS VIIRS). Hanya berjalan di server; seluruh timeout dan sanitasi
 * ditangani sebelum dikirim ke client via /api/corridors.
 */

import { createHash } from "node:crypto";
import { cacheLife } from "next/cache";
import { createEpistemicMeta, type EpistemicMeta } from "@/lib/epistemic";
import {
  MARINE_CHECKPOINTS,
  PHYSICAL_ASSET_HUBS,
  STRATEGIC_CORRIDORS,
  computeCorridorAlertMap,
  createFirmsNotObservableMeta,
  parseBmkgInfoGempaPayload,
  parseGdacsGeoJsonPayload,
  parseNasaFirmsCsvPayload,
  parseOpenMeteoMarinePayload,
  type MarineCheckpointReading,
  type PhysicalFeedsSnapshot,
  type PhysicalRiskEvent,
} from "@/lib/corridor-trackers";

const FETCH_TIMEOUT_MS = 6000;
const USER_AGENT = "StocksSense/1.0 (+https://stocksense.app)";

async function fetchJsonCached(url: string): Promise<unknown> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 1800 });

  const res = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json, application/geo+json;q=0.9, */*;q=0.8",
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`Upstream HTTP ${res.status} for ${url}`);
  }

  return res.json();
}

async function fetchTextCached(url: string): Promise<string> {
  "use cache";
  cacheLife({ stale: 900, revalidate: 3600, expire: 14400 });

  const res = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/csv, text/plain;q=0.9, */*;q=0.8",
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`Upstream HTTP ${res.status}`);
  }

  const text = await res.text();
  if (!text) {
    throw new Error("Empty upstream text body");
  }
  return text;
}

export function buildCorridorsEtag(snapshot: Omit<PhysicalFeedsSnapshot, "timestamp">): string {
  const eventsKey = snapshot.events
    .map((e) => `${e.id}|${e.severity}|${e.metricLabel}|${e.observedAtIso.slice(0, 16)}`)
    .join(";");
  const marineKey = snapshot.marineCheckpoints
    .map((m) => `${m.id}:${m.waveHeightMeters ?? "na"}`)
    .join(",");
  const statusKey = [
    snapshot.sourceStatuses.bmkg.tier,
    snapshot.sourceStatuses.gdacs.tier,
    snapshot.sourceStatuses.marine.tier,
    snapshot.sourceStatuses.firms.tier,
  ].join("|");

  const hash = createHash("sha1")
    .update(`${statusKey}::${marineKey}::${eventsKey}`)
    .digest("hex")
    .slice(0, 16);
  return `W/"corridors:v1:${hash}"`;
}

export interface CorridorsServerResult {
  snapshot: PhysicalFeedsSnapshot;
  etag: string;
}

export async function getPhysicalCorridorsServer(): Promise<CorridorsServerResult> {
  const asOfIso = new Date().toISOString();

  const marineLats = MARINE_CHECKPOINTS.map((c) => c.lat).join(",");
  const marineLons = MARINE_CHECKPOINTS.map((c) => c.lon).join(",");
  const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${marineLats}&longitude=${marineLons}&current=wave_height,wind_wave_height&timezone=UTC`;

  const rawFirmsKey = process.env.NASA_FIRMS_MAP_KEY?.trim() || "";
  const validFirmsKey = /^[A-Za-z0-9_-]{12,64}$/.test(rawFirmsKey) ? rawFirmsKey : "";

  const [autoGempaRes, terkiniRes, gdacsRes, marineRes, firmsRes] = await Promise.allSettled([
    fetchJsonCached("https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json"),
    fetchJsonCached("https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json"),
    fetchJsonCached("https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP"),
    fetchJsonCached(marineUrl),
    validFirmsKey
      ? fetchTextCached(
          `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(
            validFirmsKey
          )}/VIIRS_SNPP_NRT/95,-11,141,6/1`
        )
      : Promise.resolve(null),
  ]);

  const eventsMap = new Map<string, PhysicalRiskEvent>();
  const pushUniqueEvent = (ev: PhysicalRiskEvent) => {
    if (!eventsMap.has(ev.id)) eventsMap.set(ev.id, ev);
  };

  let bmkgOk = false;
  if (autoGempaRes.status === "fulfilled") {
    bmkgOk = true;
    for (const ev of parseBmkgInfoGempaPayload(autoGempaRes.value, asOfIso)) {
      pushUniqueEvent(ev);
    }
  }
  if (terkiniRes.status === "fulfilled") {
    bmkgOk = true;
    for (const ev of parseBmkgInfoGempaPayload(terkiniRes.value, asOfIso)) {
      pushUniqueEvent(ev);
    }
  }

  let gdacsOk = false;
  if (gdacsRes.status === "fulfilled") {
    gdacsOk = true;
    for (const ev of parseGdacsGeoJsonPayload(gdacsRes.value, asOfIso)) {
      pushUniqueEvent(ev);
    }
  }

  let marineOk = false;
  let marineCheckpoints: MarineCheckpointReading[] = [];
  if (marineRes.status === "fulfilled") {
    marineOk = true;
    const parsedMarine = parseOpenMeteoMarinePayload(
      marineRes.value,
      MARINE_CHECKPOINTS,
      asOfIso
    );
    marineCheckpoints = parsedMarine.readings;
    for (const ev of parsedMarine.events) {
      pushUniqueEvent(ev);
    }
  } else {
    marineCheckpoints = MARINE_CHECKPOINTS.map((cp) => ({
      id: cp.id,
      name: cp.name,
      shortLabel: cp.shortLabel,
      lat: cp.lat,
      lon: cp.lon,
      corridorId: cp.corridorId,
      waveHeightMeters: null,
      windWaveMeters: null,
      severity: "info",
      observedAtIso: asOfIso,
      observedWib: "Terkini",
      affectedTickers: cp.affectedTickers,
      epistemic: createEpistemicMeta({
        tier: "not_observable",
        asOf: asOfIso,
        sourceLabel: "Open-Meteo Marine",
        unobservableReason: "Telemetri gelombang laut Open-Meteo timeout sementara.",
      }),
    }));
  }

  let firmsStatus: EpistemicMeta;
  if (!validFirmsKey) {
    firmsStatus = createFirmsNotObservableMeta(asOfIso);
  } else if (firmsRes.status === "fulfilled" && typeof firmsRes.value === "string") {
    const firmsEvents = parseNasaFirmsCsvPayload(firmsRes.value, asOfIso);
    for (const ev of firmsEvents) pushUniqueEvent(ev);
    firmsStatus = createEpistemicMeta({
      tier: "open_feed_event",
      asOf: asOfIso,
      sourceLabel: "NASA FIRMS VIIRS",
      methodNote:
        firmsEvents.length > 0
          ? `${firmsEvents.length} klaster hotspot aktif Sumatra/Kalimantan.`
          : "Tidak ada klaster hotspot signifikan dalam 24 jam terakhir.",
    });
  } else {
    firmsStatus = createEpistemicMeta({
      tier: "not_observable",
      asOf: asOfIso,
      sourceLabel: "NASA FIRMS VIIRS",
      unobservableReason: "Feed NASA FIRMS sementara gagal dijangkau atau limit kuota tercapai.",
    });
  }

  const severityWeight: Record<PhysicalRiskEvent["severity"], number> = {
    critical: 3,
    elevated: 2,
    info: 1,
  };

  const events = Array.from(eventsMap.values())
    .sort((a, b) => {
      const sevDiff = severityWeight[b.severity] - severityWeight[a.severity];
      if (sevDiff !== 0) return sevDiff;
      return Date.parse(b.observedAtIso) - Date.parse(a.observedAtIso);
    })
    .slice(0, 18);

  const sourceStatuses = {
    bmkg: bmkgOk
      ? createEpistemicMeta({
          tier: "open_feed_event",
          asOf: asOfIso,
          sourceLabel: "BMKG InfoGempa",
          methodNote: "Feed resmi TEWS BMKG (gempa M >= 4,5).",
        })
      : createEpistemicMeta({
          tier: "not_observable",
          asOf: asOfIso,
          sourceLabel: "BMKG InfoGempa",
          unobservableReason: "Feed BMKG TEWS sementara tidak dapat dijangkau.",
        }),
    gdacs: gdacsOk
      ? createEpistemicMeta({
          tier: "open_feed_event",
          asOf: asOfIso,
          sourceLabel: "GDACS UN/EC",
          methodNote: "Peringatan bencana global koridor Indo-Pasifik & Teluk.",
        })
      : createEpistemicMeta({
          tier: "not_observable",
          asOf: asOfIso,
          sourceLabel: "GDACS UN/EC",
          unobservableReason: "Feed GDACS sementara tidak dapat dijangkau.",
        }),
    marine: marineOk
      ? createEpistemicMeta({
          tier: "open_feed_event",
          asOf: asOfIso,
          sourceLabel: "Open-Meteo Marine",
          methodNote: "Tinggi gelombang laut 4 chokepoint strategis (Malaka, Sunda, Makassar, Hormuz).",
        })
      : createEpistemicMeta({
          tier: "not_observable",
          asOf: asOfIso,
          sourceLabel: "Open-Meteo Marine",
          unobservableReason: "Feed gelombang Open-Meteo Marine sementara gagal dijangkau.",
        }),
    firms: firmsStatus,
  };

  const snapshot: PhysicalFeedsSnapshot = {
    corridors: STRATEGIC_CORRIDORS,
    hubs: PHYSICAL_ASSET_HUBS,
    events,
    marineCheckpoints,
    sourceStatuses,
    activeCorridorAlerts: computeCorridorAlertMap(events),
    timestamp: asOfIso,
    isFallback: !bmkgOk && !gdacsOk && !marineOk,
  };

  return {
    snapshot,
    etag: buildCorridorsEtag(snapshot),
  };
}
