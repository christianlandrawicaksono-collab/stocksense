"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

interface UseDialogFocusTrapOptions {
  isOpen: boolean;
  containerRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onEscape: (event: KeyboardEvent) => void;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => {
      if (el.getAttribute("aria-hidden") === "true") return false;
      if (el.closest("[inert]")) return false;
      const style = window.getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden";
    }
  );
}

/**
 * Lightweight focus-trap + focus-restore + Escape handler for Canvas & Terminal dialogs.
 * Zero extra dependencies; respects `event.defaultPrevented` so nested dialogs stack safely.
 */
export function useDialogFocusTrap({
  isOpen,
  containerRef,
  initialFocusRef,
  onEscape,
}: UseDialogFocusTrapOptions): void {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onEscapeRef = useRef(onEscape);

  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    if (!isOpen) return;

    const active = document.activeElement;
    previousFocusRef.current =
      active instanceof HTMLElement && !containerRef.current?.contains(active)
        ? active
        : null;

    const focusInitialElement = (): boolean => {
      const container = containerRef.current;
      if (!container) return false;

      const preferred = initialFocusRef?.current;
      if (preferred && container.contains(preferred)) {
        preferred.focus();
        return true;
      }
      if (container.contains(document.activeElement)) return true;

      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
      return true;
    };

    const rafId = focusInitialElement()
      ? null
      : window.requestAnimationFrame(() => {
          focusInitialElement();
        });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;

      if (event.key === "Escape") {
        onEscapeRef.current(event);
        return;
      }

      if (event.key !== "Tab") return;
      const container = containerRef.current;
      if (!container) return;

      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement;
      const isInside = current instanceof HTMLElement && container.contains(current);

      if (event.shiftKey) {
        if (!isInside || current === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!isInside || current === last) {
        event.preventDefault();
        first.focus();
      }
    };

    // Capture phase ensures modal Escape runs before parent bubble-phase window listeners.
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", handleKeyDown, true);

      const previous = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previous && previous.isConnected) {
        previous.focus();
      }
    };
  }, [containerRef, initialFocusRef, isOpen]);
}
