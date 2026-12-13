/**
 * Shared browser visibility helpers for pausing background polling when tabs are hidden.
 */

export function isDocumentHidden(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(document.hidden || document.visibilityState === "hidden");
}

export function subscribeDocumentVisible(onVisible: () => void): () => void {
  if (typeof document === "undefined" || typeof document.addEventListener !== "function") {
    return () => {};
  }

  const handleVisibilityChange = () => {
    if (!isDocumentHidden()) {
      onVisible();
    }
  };

  document.addEventListener("visibilitychange", handleVisibilityChange);
  return () => {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  };
}
