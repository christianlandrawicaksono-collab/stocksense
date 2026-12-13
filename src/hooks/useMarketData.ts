"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  getQuotes,
  getMacroTickers,
  getIllustrativeQuotesMap,
  MarketQuote,
  MarketProvider,
  getActiveMarketProvider,
} from "@/lib/market-data";
import { LIVE_MARKET_TICKERS } from "@/data/macroData";
import { STOCKS_DATA } from "@/data/stocksData";
import { MarketTickerItem } from "@/types/market";
import { getIdxMarketStatus, MarketStatus } from "@/lib/market-hours";
import { isDocumentHidden, subscribeDocumentVisible } from "@/lib/polling-visibility";

const DEFAULT_TICKERS = STOCKS_DATA.map((s) => s.ticker);

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

export function useMarketData(extraTickers: string[] = []) {
  const [provider, setProvider] = useState<MarketProvider>(() =>
    getActiveMarketProvider()
  );
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>(() =>
    getIllustrativeQuotesMap()
  );
  const [macroTickers, setMacroTickers] = useState<MarketTickerItem[]>(() =>
    getActiveMarketProvider() === "yahoo" ? [] : LIVE_MARKET_TICKERS
  );
  const [isMacroFallback, setIsMacroFallback] = useState<boolean>(
    () => getActiveMarketProvider() !== "yahoo"
  );
  const [marketStatus, setMarketStatus] = useState<MarketStatus>(() =>
    getIdxMarketStatus()
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    () => getActiveMarketProvider() === "yahoo"
  );
  const [lastFetched, setLastFetched] = useState<string>("");
  const [marketError, setMarketError] = useState<string | null>(null);
  const [isDegraded, setIsDegraded] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);

  const normalizedExtraKey = Array.from(
    new Set(
      extraTickers
        .map((t) => t.trim().toUpperCase())
        .filter((t) => /^[A-Z]{4}$/.test(t) && !DEFAULT_TICKERS.includes(t))
    )
  )
    .sort()
    .join(",");

  const isFetchingRef = useRef(false);
  const hasLiveQuotesRef = useRef(false);
  const prevIsOpenRef = useRef<boolean>(getIdxMarketStatus().isOpen);

  const buildActiveTickerList = useCallback(() => {
    const extra = normalizedExtraKey ? normalizedExtraKey.split(",") : [];
    return [...DEFAULT_TICKERS, ...extra];
  }, [normalizedExtraKey]);

  const applyMarketFetchOutcome = useCallback(
    (
      quotesRes: PromiseSettledResult<Awaited<ReturnType<typeof getQuotes>>>,
      macroRes: PromiseSettledResult<Awaited<ReturnType<typeof getMacroTickers>>>
    ) => {
      const errors: string[] = [];

      if (quotesRes.status === "fulfilled" && quotesRes.value?.quotes) {
        const qData = quotesRes.value;
        if (qData.isDegraded) {
          errors.push(
            qData.error || "Koneksi kutipan harga gagal — menampilkan data acuan sementara."
          );
          if (!hasLiveQuotesRef.current) {
            setQuotes((prev) => ({ ...prev, ...qData.quotes }));
          }
        } else {
          if (qData.provider === "yahoo") {
            hasLiveQuotesRef.current = true;
          }
          setQuotes((prev) => ({ ...prev, ...qData.quotes }));
          setProvider(qData.provider);
          setMarketStatus(qData.marketStatus);
          setLastFetched(qData.marketStatus.timeWib);
        }
      } else if (quotesRes.status === "rejected" && !isAbortError(quotesRes.reason)) {
        errors.push("Gagal memuat kutipan harga saham.");
      }

      if (macroRes.status === "fulfilled" && macroRes.value) {
        const mData = macroRes.value;
        if (mData.isDegraded) {
          errors.push(
            mData.error || "Koneksi indikator makro gagal — menampilkan nilai acuan."
          );
          setMacroTickers((prev) => (prev.length > 0 ? prev : mData.tickers));
          setIsMacroFallback(mData.isFallback);
        } else {
          setMacroTickers(mData.tickers);
          setIsMacroFallback(mData.isFallback);
        }
      } else if (macroRes.status === "rejected" && !isAbortError(macroRes.reason)) {
        errors.push("Gagal memuat indikator makro pasar.");
      }

      if (errors.length > 0) {
        setIsDegraded(true);
        setMarketError(
          "Sinkronisasi harga/makro sempat terganggu. Data terakhir/acuan tetap dipertahankan."
        );
        setRetryCount((c) => c + 1);
      } else {
        setIsDegraded(false);
        setMarketError(null);
        setRetryCount(0);
      }
    },
    []
  );

  const fetchLatestMarketData = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setIsLoading(true);

    try {
      const activeList = buildActiveTickerList();
      const [quotesRes, macroRes] = await Promise.allSettled([
        getQuotes(activeList),
        getMacroTickers(),
      ]);
      applyMarketFetchOutcome(quotesRes, macroRes);
    } catch (err) {
      if (!isAbortError(err)) {
        console.warn("[useMarketData] Polling fetch error:", err);
        setIsDegraded(true);
        setMarketError("Koneksi data pasar gagal. Klik Ulangi untuk menyinkronkan ulang.");
        setRetryCount((c) => c + 1);
      }
    } finally {
      setIsLoading(false);
      isFetchingRef.current = false;
    }
  }, [applyMarketFetchOutcome, buildActiveTickerList]);

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    const activeList = buildActiveTickerList();

    Promise.allSettled([
      getQuotes(activeList, controller.signal),
      getMacroTickers(controller.signal),
    ])
      .then(([quotesRes, macroRes]) => {
        if (!isMounted || controller.signal.aborted) return;
        applyMarketFetchOutcome(quotesRes, macroRes);
      })
      .catch((err) => {
        if (!isMounted || isAbortError(err)) return;
        console.warn("[useMarketData] Initial fetch error:", err);
        setIsDegraded(true);
        setMarketError("Gagal memuat data pasar awal. Klik Ulangi untuk mencoba lagi.");
        setRetryCount((c) => c + 1);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    const intervalId = setInterval(() => {
      const currentStatus = getIdxMarketStatus();
      setMarketStatus(currentStatus);

      const wasOpen = prevIsOpenRef.current;
      prevIsOpenRef.current = currentStatus.isOpen;

      if ((currentStatus.isOpen || wasOpen) && !isDocumentHidden()) {
        void fetchLatestMarketData();
      }
    }, 60000);

    const unsubscribeVisibility = subscribeDocumentVisible(() => {
      const currentStatus = getIdxMarketStatus();
      setMarketStatus(currentStatus);
      prevIsOpenRef.current = currentStatus.isOpen;
      if (currentStatus.isOpen) {
        void fetchLatestMarketData();
      }
    });

    return () => {
      isMounted = false;
      controller.abort();
      clearInterval(intervalId);
      unsubscribeVisibility();
    };
  }, [applyMarketFetchOutcome, buildActiveTickerList, fetchLatestMarketData]);

  return {
    quotes,
    macroTickers,
    isMacroFallback,
    provider,
    marketStatus,
    isLoading,
    lastFetched,
    marketError,
    isDegraded,
    retryCount,
    refetch: fetchLatestMarketData,
    retry: fetchLatestMarketData,
  };
}
