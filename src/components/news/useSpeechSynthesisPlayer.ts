"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export type SpeechPlayerStatus = "idle" | "playing" | "paused";

const emptySubscribe = () => () => {};
const getSpeechSupportedClient = () =>
  typeof window !== "undefined" &&
  "speechSynthesis" in window &&
  typeof window.SpeechSynthesisUtterance !== "undefined";
const getSpeechSupportedServer = () => false;

/**
 * Shared client-side Web SpeechSynthesis controller (id-ID) yang aman SSR dan auto-cleanup.
 */
export function useSpeechSynthesisPlayer() {
  const isSupported = useSyncExternalStore(
    emptySubscribe,
    getSpeechSupportedClient,
    getSpeechSupportedServer
  );

  const [state, setState] = useState<{ status: SpeechPlayerStatus; activeKey: string | null }>({
    status: "idle",
    activeKey: null,
  });
  const activeTokenRef = useRef<number>(0);

  const stop = useCallback(() => {
    activeTokenRef.current += 1;
    if (getSpeechSupportedClient()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Abaikan bila lingkungan browser membatasi Audio/TTS API
      }
    }
    setState({ status: "idle", activeKey: null });
  }, []);

  const pause = useCallback(() => {
    if (!getSpeechSupportedClient()) return;
    try {
      window.speechSynthesis.pause();
      setState((prev) => (prev.status === "playing" ? { ...prev, status: "paused" } : prev));
    } catch {
      // Abaikan error kontrol playback
    }
  }, []);

  const resume = useCallback(() => {
    if (!getSpeechSupportedClient()) return;
    try {
      window.speechSynthesis.resume();
      setState((prev) => (prev.status === "paused" ? { ...prev, status: "playing" } : prev));
    } catch {
      // Abaikan error kontrol playback
    }
  }, []);

  const play = useCallback((scriptText: string, key: string) => {
    if (!getSpeechSupportedClient() || !scriptText.trim()) return;
    const token = activeTokenRef.current + 1;
    activeTokenRef.current = token;

    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const utterance = new window.SpeechSynthesisUtterance(scriptText);
      utterance.lang = "id-ID";
      utterance.rate = 1.02;
      utterance.pitch = 1.0;

      if (typeof synth.getVoices === "function") {
        const voices = synth.getVoices();
        const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith("id"));
        if (idVoice) {
          utterance.voice = idVoice;
        }
      }

      utterance.onend = () => {
        if (activeTokenRef.current === token) {
          setState({ status: "idle", activeKey: null });
        }
      };
      utterance.onerror = () => {
        if (activeTokenRef.current === token) {
          setState({ status: "idle", activeKey: null });
        }
      };

      setState({ status: "playing", activeKey: key });
      synth.speak(utterance);
    } catch {
      setState({ status: "idle", activeKey: null });
    }
  }, []);

  useEffect(() => {
    return () => {
      activeTokenRef.current += 1;
      if (getSpeechSupportedClient()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Abaikan
        }
      }
    };
  }, []);

  return {
    isSupported,
    status: state.status,
    activeKey: state.activeKey,
    play,
    pause,
    resume,
    stop,
  };
}
