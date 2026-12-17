import { describe, expect, it } from "vitest";
import {
  buildYahooCalendarCatalysts,
  classifyCatalystRecency,
  extractCatalystsFromNews,
  formatCatalystDateId,
  getIllustrativeCatalystFixtures,
  isValidIsoDateOnly,
  mergeAndSortCatalysts,
  sanitizeHttpUrl,
} from "@/lib/catalyst-ledger";
import type { LiveMarketNewsItem } from "@/types/market";

describe("catalyst-ledger helpers", () => {
  it("sanitizes external URLs and rejects unsafe protocols", () => {
    expect(sanitizeHttpUrl("https://www.idx.co.id/id")).toBe("https://www.idx.co.id/id");
    expect(sanitizeHttpUrl("http://example.com/news")).toBe("http://example.com/news");
    expect(sanitizeHttpUrl("javascript:alert(1)")).toBeUndefined();
    expect(sanitizeHttpUrl("data:text/html,<script>1</script>")).toBeUndefined();
    expect(sanitizeHttpUrl("not a url")).toBeUndefined();
  });

  it("validates ISO date-only strings and formats Indonesian short dates", () => {
    expect(isValidIsoDateOnly("2026-12-18")).toBe(true);
    expect(isValidIsoDateOnly("2026-02-30")).toBe(false);
    expect(isValidIsoDateOnly("2026-12-18T10:00:00Z")).toBe(false);
    expect(formatCatalystDateId("2026-12-18")).toBe("18 Des 2026");
  });

  it("builds verified Yahoo calendar catalysts while discarding invalid dates", () => {
    const events = buildYahooCalendarCatalysts(
      "bbca",
      "Bank Central Asia Tbk",
      {
        exDividendDate: "2026-12-18",
        dividendDate: "2026-12-28",
        nextEarningsDate: "invalid-date",
      },
      "2026-12-11T08:00:00.000Z"
    );

    expect(events).toHaveLength(2);
    expect(events[0].ticker).toBe("BBCA");
    expect(events[0].kind).toBe("DIVIDEND");
    expect(events[0].epistemic.tier).toBe("verified_live");
    expect(events[1].dateLabel).toBe("28 Des 2026");
  });

  it("extracts corporate action claims from RSS news items with media_claim tier", () => {
    const news: LiveMarketNewsItem[] = [
      {
        id: "n1",
        title: "ADRO Jadwalkan RUPSLB Pembagian Dividen Interim Akhir Tahun",
        summary: "Perseroan menyiapkan agenda rapat pemegang saham.",
        publisher: "Kontan",
        publishedAt: "2026-12-11T03:00:00.000Z",
        publishedWib: "11 Des 2026, 10:00 WIB",
        link: "https://investasi.kontan.co.id/news/adro-rups",
        category: "CORPORATE",
        sentiment: "BULLISH",
        tickers: ["ADRO"],
      },
      {
        id: "n2",
        title: "IHSG Dibuka Menguat Tipis Pagi Ini",
        summary: "Indeks menguat terdorong sektor keuangan.",
        publisher: "CNBC Indonesia",
        publishedAt: "2026-12-11T02:00:00.000Z",
        publishedWib: "11 Des 2026, 09:00 WIB",
        link: "javascript:alert(1)",
        category: "GLOBAL_MACRO",
        sentiment: "NEUTRAL",
        tickers: ["BBCA"],
      },
    ];

    const extracted = extractCatalystsFromNews(news, "2026-12-11T05:00:00.000Z");
    expect(extracted).toHaveLength(1);
    expect(extracted[0].ticker).toBe("ADRO");
    expect(extracted[0].epistemic.tier).toBe("media_claim");
    expect(extracted[0].sourceUrl).toBe("https://investasi.kontan.co.id/news/adro-rups");
  });

  it("merges, prioritizes verified_live over duplicates, filters, and sorts chronologically", () => {
    const verified = buildYahooCalendarCatalysts(
      "BBRI",
      "Bank Rakyat Indonesia",
      { exDividendDate: "2026-12-20" },
      "2026-12-11T00:00:00.000Z"
    );
    const duplicateEstimated = [
      {
        ...verified[0],
        id: "dup-est",
        epistemic: {
          tier: "model_estimate" as const,
          asOf: "2026-12-11T00:00:00.000Z",
          sourceLabel: "Ilustrasi",
        },
      },
    ];
    const fixtures = getIllustrativeCatalystFixtures("2026-12-11");

    const merged = mergeAndSortCatalysts([duplicateEstimated, verified, fixtures], {
      tickersFilter: ["BBRI", "BBCA"],
    });

    const bbriDiv = merged.find((e) => e.ticker === "BBRI" && e.kind === "DIVIDEND");
    expect(bbriDiv?.epistemic.tier).toBe("verified_live");
    expect(merged.every((e) => e.ticker === "BBRI" || e.ticker === "BBCA")).toBe(true);
    for (let i = 1; i < merged.length; i += 1) {
      expect(merged[i - 1].dateIso <= merged[i].dateIso).toBe(true);
    }
  });

  it("classifies catalyst recency relative to todayWibKey with safe fallback", () => {
    expect(classifyCatalystRecency("2026-10-01", "2026-12-17")).toBe("past");
    expect(classifyCatalystRecency("2026-12-17", "2026-12-17")).toBe("today");
    expect(classifyCatalystRecency("2026-12-24", "2026-12-17")).toBe("upcoming");
    expect(classifyCatalystRecency("invalid-date", "2026-12-17")).toBe("upcoming");
    expect(classifyCatalystRecency("", "2026-12-17")).toBe("upcoming");
  });
});
