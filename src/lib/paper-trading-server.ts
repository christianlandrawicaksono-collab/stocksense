import { getBatchQuotesServer, getIllustrativeQuote } from "./market-server";

export type AuthoritativePriceSource = "yahoo-live" | "illustrative-reference";

export type AuthoritativePriceResult =
  | {
      ok: true;
      price: number;
      source: AuthoritativePriceSource;
    }
  | {
      ok: false;
      error: string;
    };

export interface ResolveAuthoritativePriceDeps {
  fetchLivePrice?: (ticker: string) => Promise<number | null>;
  fetchReferencePrice?: (ticker: string) => number | null;
}

async function defaultFetchLivePrice(ticker: string): Promise<number | null> {
  try {
    const quotes = await getBatchQuotesServer([ticker]);
    const item = quotes[ticker];
    if (item && Number.isFinite(item.price) && item.price > 0 && !item.isFallback) {
      return item.price;
    }
    return null;
  } catch {
    return null;
  }
}

function defaultFetchReferencePrice(ticker: string): number | null {
  const ref = getIllustrativeQuote(ticker);
  return ref && Number.isFinite(ref.price) && ref.price > 0 ? ref.price : null;
}

/**
 * Menentukan harga eksekusi Paper Trading yang otoritatif di sisi server
 * agar payload `price` dari client tidak bisa dimanipulasi (anti-cheat).
 *
 * - Mode `yahoo`: selalu mengutamakan harga live Yahoo Finance dari server; bila upstream
 *   sedang gagal, jatuh ke harga acuan kurasi BEI jika tersedia.
 * - Mode `illustrative`: selalu menggunakan harga acuan kurasi BEI di server.
 * - Tidak pernah menerima harga mentah tak terverifikasi dari client.
 */
export async function resolveAuthoritativePaperPrice(
  ticker: string,
  providerEnv: string = process.env.MARKET_DATA_PROVIDER || "illustrative",
  deps: ResolveAuthoritativePriceDeps = {}
): Promise<AuthoritativePriceResult> {
  const cleanTicker = ticker.trim().toUpperCase();
  const fetchLive = deps.fetchLivePrice ?? defaultFetchLivePrice;
  const fetchRef = deps.fetchReferencePrice ?? defaultFetchReferencePrice;

  if (providerEnv === "yahoo") {
    const livePrice = await fetchLive(cleanTicker);
    if (livePrice !== null && Number.isFinite(livePrice) && livePrice > 0) {
      return { ok: true, price: livePrice, source: "yahoo-live" };
    }
  }

  const refPrice = fetchRef(cleanTicker);
  if (refPrice !== null && Number.isFinite(refPrice) && refPrice > 0) {
    return { ok: true, price: refPrice, source: "illustrative-reference" };
  }

  return {
    ok: false,
    error: `Harga pasar resmi untuk ${cleanTicker} sedang tidak tersedia di server. Silakan coba sesaat lagi.`,
  };
}
