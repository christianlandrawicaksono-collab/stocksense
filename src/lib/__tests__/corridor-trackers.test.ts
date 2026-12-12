import { describe, expect, it } from "vitest";
import {
  MARINE_CHECKPOINTS,
  PHYSICAL_ASSET_HUBS,
  STRATEGIC_CORRIDORS,
  THEME_CAUSAL_CHAINS,
  buildFallbackPhysicalSnapshot,
  createFirmsNotObservableMeta,
  evaluateThemeCausalMatrix,
  formatPhysicalEventPinLabel,
  parseBmkgInfoGempaPayload,
  parseGdacsGeoJsonPayload,
  parseNasaFirmsCsvPayload,
  parseOpenMeteoMarinePayload,
  sanitizeExternalHttpUrl,
} from "../corridor-trackers";
import { buildCorridorsEtag } from "../physical-feeds-server";
import type { MarketTickerItem } from "@/types/market";

describe("corridor-trackers registry & physical open-data parsers", () => {
  it("contains canonical Malacca, Hormuz, AI DC, Nickel, Coal & CPO chains", () => {
    expect(STRATEGIC_CORRIDORS.some((c) => c.id === "malacca_strait")).toBe(true);
    expect(STRATEGIC_CORRIDORS.some((c) => c.id === "hormuz_persian_gulf")).toBe(true);
    expect(PHYSICAL_ASSET_HUBS.some((h) => h.tickers.includes("DCII"))).toBe(true);
    expect(PHYSICAL_ASSET_HUBS.some((h) => h.tickers.includes("NCKL"))).toBe(true);
    expect(THEME_CAUSAL_CHAINS.find((t) => t.id === "ai_datacentre_ri")?.tickers.map((x) => x.ticker)).toEqual(
      expect.arrayContaining(["DCII", "TLKM", "ISAT"])
    );
    expect(THEME_CAUSAL_CHAINS.find((t) => t.id === "nickel_downstream_smelter")?.tickers.map((x) => x.ticker)).toEqual(
      expect.arrayContaining(["MDKA", "NCKL", "INCO"])
    );
    expect(THEME_CAUSAL_CHAINS.find((t) => t.id === "energy_hormuz_shipping")?.tickers.map((x) => x.ticker)).toEqual(
      expect.arrayContaining(["MEDC", "ADRO", "SMDR"])
    );
  });

  it("parses BMKG InfoGempa safely, rejects bad coords/small quakes, and strips HTML", () => {
    const payload = {
      Infogempa: {
        gempa: [
          {
            Coordinates: "-2.70,122.25",
            Magnitude: "5.4",
            Kedalaman: "10 km",
            Wilayah: "<b>Morowali</b> Sulawesi Tengah",
            DateTime: "2026-12-12T06:00:00+00:00",
          },
          {
            Coordinates: "999,122.25",
            Magnitude: "6.2",
            Wilayah: "Koordinat Rusak",
          },
          {
            Coordinates: "-6.2,106.8",
            Magnitude: "3.1",
            Wilayah: "Terlalu Kecil",
          },
        ],
      },
    };

    const events = parseBmkgInfoGempaPayload(payload, "2026-12-12T06:10:00.000Z");
    expect(events).toHaveLength(1);
    expect(events[0].source).toBe("bmkg");
    expect(events[0].severity).toBe("critical");
    expect(events[0].title).toContain("Morowali Sulawesi Tengah");
    expect(events[0].title).not.toContain("<b>");
    expect(events[0].nearestHubId).toBe("morowali_nickel");
    expect(events[0].affectedTickers).toContain("NCKL");
    expect(events[0].epistemic.tier).toBe("open_feed_event");
  });

  it("parses GDACS GeoJSON within Indo-Pacific/Gulf corridors and blocks unsafe URLs", () => {
    expect(sanitizeExternalHttpUrl("javascript:alert(1)")).toBeUndefined();
    expect(sanitizeExternalHttpUrl("https://www.gdacs.org/report.aspx?eventid=1")).toBe(
      "https://www.gdacs.org/report.aspx?eventid=1"
    );

    const gdacs = {
      features: [
        {
          geometry: { type: "Point", coordinates: [102.5, 2.1] },
          properties: {
            eventid: "TC-901",
            eventtype: "TC",
            alertlevel: "Orange",
            name: "Siklon Selat Malaka",
            country: "Indonesia",
            fromdate: "2026-12-12T03:00:00Z",
            url: { report: "javascript:alert(99)" },
          },
        },
        {
          geometry: { type: "Point", coordinates: [-80.0, 25.0] },
          properties: {
            eventid: "OUT-1",
            eventtype: "TC",
            alertlevel: "Red",
            name: "Atlantic Storm",
          },
        },
      ],
    };

    const parsed = parseGdacsGeoJsonPayload(gdacs, "2026-12-12T06:10:00.000Z");
    expect(parsed).toHaveLength(1);
    expect(parsed[0].severity).toBe("elevated");
    expect(parsed[0].sourceUrl).toBeUndefined();
    expect(parsed[0].epistemic.tier).toBe("open_feed_event");
  });

  it("parses batched Open-Meteo Marine wave telemetry and flags missing points honestly", () => {
    const marineRaw = [
      { current: { wave_height: 2.7, wind_wave_height: 1.9, time: "2026-12-12T05:00" } },
      { current: { wave_height: 1.1, wind_wave_height: 0.7, time: "2026-12-12T05:00" } },
      { current: { wave_height: 1.7, wind_wave_height: 1.2, time: "2026-12-12T05:00" } },
      { current: {} },
    ];

    const { readings, events } = parseOpenMeteoMarinePayload(
      marineRaw,
      MARINE_CHECKPOINTS,
      "2026-12-12T06:00:00.000Z"
    );
    expect(readings).toHaveLength(4);
    expect(readings[0].severity).toBe("critical");
    expect(readings[1].severity).toBe("info");
    expect(readings[2].severity).toBe("elevated");
    expect(readings[3].waveHeightMeters).toBeNull();
    expect(readings[3].epistemic.tier).toBe("not_observable");
    expect(events).toHaveLength(2);
  });

  it("aggregates NASA FIRMS VIIRS CSV clusters and produces honest not_observable without key", () => {
    const csv = [
      "latitude,longitude,bright_ti4,acq_date,acq_time,confidence",
      "0.52,101.44,335.2,2026-12-12,0600,n",
      "0.49,101.51,341.0,2026-12-12,0605,h",
      "-0.48,117.12,330.1,2026-12-12,0610,n",
      "999,101.0,300,2026-12-12,0615,l",
    ].join("\n");

    const events = parseNasaFirmsCsvPayload(csv, "2026-12-12T06:20:00.000Z");
    expect(events).toHaveLength(2);
    expect(events[0].affectedTickers).toContain("AALI");
    expect(events[1].affectedTickers).toContain("ADRO");

    const noKeyMeta = createFirmsNotObservableMeta("2026-12-12T06:20:00.000Z");
    expect(noKeyMeta.tier).toBe("not_observable");
    expect(noKeyMeta.unobservableReason).toContain("NASA_FIRMS_MAP_KEY");
  });

  it("evaluates 2-link Theme-to-Ticker Causal Matrix and generates stable Weak ETags", () => {
    const snap = buildFallbackPhysicalSnapshot("2026-12-12T06:00:00.000Z");
    snap.events = [
      {
        id: "marine:marine_makassar:2026-12-12T06",
        source: "open_meteo_marine",
        category: "marine_wave",
        severity: "elevated",
        title: "Gelombang 1.8 m di Selat Makassar (Mahakam)",
        regionLabel: "Selat Makassar",
        lat: -1.2,
        lon: 117.8,
        observedAtIso: "2026-12-12T06:00:00.000Z",
        observedWib: "12 Des 13.00 WIB",
        metricLabel: "Gelombang 1.8 m",
        corridorId: "makassar_mahakam_coal",
        affectedTickers: ["ADRO", "ITMG", "PTBA"],
        epistemic: {
          tier: "open_feed_event",
          asOf: "2026-12-12T06:00:00.000Z",
          sourceLabel: "Open-Meteo Marine",
        },
      },
    ];

    const macro: MarketTickerItem[] = [
      { symbol: "BRENT", name: "Brent", value: "$84", change: 2.3, isPositive: true },
      { symbol: "S&P 500", name: "S&P 500", value: "5.900", change: 1.4, isPositive: true },
    ];

    const rows = evaluateThemeCausalMatrix(macro, snap);
    expect(rows).toHaveLength(6);

    const coalRow = rows.find((r) => r.id === "coal_mahakam_barging")!;
    expect(coalRow.statusLabel).toBe("Waspada Fisik");
    expect(coalRow.epistemic.tier).toBe("open_feed_event");

    const energyRow = rows.find((r) => r.id === "energy_hormuz_shipping")!;
    expect(energyRow.statusLabel).toBe("Katalis Aktif");

    const cpoRow = rows.find((r) => r.id === "cpo_sumatra_thermal")!;
    expect(cpoRow.secondaryEpistemic?.tier).toBe("not_observable");

    const etagA = buildCorridorsEtag(snap);
    const snapLater = { ...snap, timestamp: "2026-12-12T07:00:00.000Z" };
    const etagB = buildCorridorsEtag(snapLater);
    expect(etagA).toMatch(/^W\/"corridors:v1:[a-f0-9]{16}"$/);
    expect(etagA).toBe(etagB);

    const quakePinLabel = formatPhysicalEventPinLabel({
      id: "bmkg:test",
      source: "bmkg",
      category: "earthquake",
      severity: "elevated",
      title: "Gempa M 5.3",
      regionLabel: "138 km BaratDaya Sumbawa-NTB",
      lat: -8.9,
      lon: 117.1,
      observedAtIso: "2026-12-12T06:00:00.000Z",
      observedWib: "12 Des 13.00 WIB",
      metricLabel: "M 5.3 · 10 km",
      nearestHubId: "sumbawa_gresik_copper",
      nearestHubName: "Sumbawa–Gresik",
      corridorId: "makassar_mahakam_coal",
      affectedTickers: ["AMMN"],
      epistemic: {
        tier: "open_feed_event",
        asOf: "2026-12-12T06:00:00.000Z",
        sourceLabel: "BMKG InfoGempa",
      },
    });
    expect(quakePinLabel).toBe("Gempa Sumbawa-NTB");
    expect(quakePinLabel).not.toContain("Gresik");
  });
});
