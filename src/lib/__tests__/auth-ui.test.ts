import { describe, expect, it } from "vitest";
import {
  appendWelcomeFlag,
  buildLoginRedirectHref,
  buildWorkspacePath,
  formatAuthErrorMessage,
  getGlobalMarketClockStatuses,
  resolveWorkspaceDeepLink,
  sanitizeCallbackPath,
  sanitizeCanvasBoardId,
  sanitizeInternalTicker,
} from "../auth-ui";

describe("auth-ui routing, error diagnostics, and global exchange clock", () => {
  it("sanitizes open redirect attacks while preserving safe internal paths", () => {
    expect(sanitizeCallbackPath(null)).toBe("/");
    expect(sanitizeCallbackPath("/?mode=terminal&saham=BBCA")).toBe("/?mode=terminal&saham=BBCA");
    expect(sanitizeCallbackPath("https://evil.example.com")).toBe("/");
    expect(sanitizeCallbackPath("//evil.example.com/phish")).toBe("/");
    expect(sanitizeCallbackPath("/\\evil.example.com")).toBe("/");
  });

  it("appends auth_welcome=1 cleanly to both root Berita and Terminal query paths", () => {
    expect(appendWelcomeFlag("/")).toBe("/?auth_welcome=1");
    expect(appendWelcomeFlag("/?mode=terminal&saham=BBCA")).toBe(
      "/?mode=terminal&saham=BBCA&auth_welcome=1"
    );
    expect(appendWelcomeFlag("https://evil.example.com")).toBe("/?auth_welcome=1");
  });

  it("maps OAuth error codes into clear actionable Indonesian diagnostics", () => {
    expect(formatAuthErrorMessage(null)).toBeNull();

    const stateErr = formatAuthErrorMessage("state_mismatch");
    expect(stateErr?.title).toContain("Sesi browser terputus");
    expect(stateErr?.detail).toContain("Chrome");

    const denied = formatAuthErrorMessage("access_denied");
    expect(denied?.title).toContain("dibatalkan");

    const emailErr = formatAuthErrorMessage("email_not_found");
    expect(emailErr?.title).toContain("Email");
  });

  it("evaluates global exchange open/close status accurately across timezones", () => {
    // Senin 03:30 UTC = 10:30 WIB (Jakarta BEI Buka), 12:30 JST (Tokyo TSE Buka),
    // 03:30 GMT (London Tutup), 22:30 EST Minggu (New York Tutup)
    const mondayJakartaMorning = new Date("2026-11-30T03:30:00.000Z");
    const items = getGlobalMarketClockStatuses(mondayJakartaMorning);

    expect(items).toHaveLength(4);
    const byId = Object.fromEntries(items.map((x) => [x.id, x]));
    expect(byId.IDX.isOpen).toBe(true);
    expect(byId.IDX.localTime).toBe("10:30");
    expect(byId.TSE.isOpen).toBe(true);
    expect(byId.LSE.isOpen).toBe(false);
    expect(byId.NYSE.isOpen).toBe(false);
  });

  it("preserves deep-link params (?mode=...&ticker=...&board=...) and legacy ?saham=... across redirects", () => {
    expect(sanitizeInternalTicker(" bmri ")).toBe("BMRI");
    expect(sanitizeInternalTicker("bad!1")).toBeNull();
    expect(sanitizeCanvasBoardId("board_123-abc")).toBe("board_123-abc");
    expect(sanitizeCanvasBoardId("bad/board?x=1")).toBeNull();

    const fromTicker = resolveWorkspaceDeepLink("?mode=terminal&ticker=BMRI");
    expect(fromTicker.mode).toBe("terminal");
    expect(fromTicker.ticker).toBe("BMRI");
    expect(fromTicker.hasExplicitTicker).toBe(true);

    const fromLegacySaham = resolveWorkspaceDeepLink("?saham=tlkm");
    expect(fromLegacySaham.mode).toBe("terminal");
    expect(fromLegacySaham.ticker).toBe("TLKM");

    const fromCanvas = resolveWorkspaceDeepLink("?mode=canvas&board=board_main_2");
    expect(fromCanvas.mode).toBe("canvas");
    expect(fromCanvas.boardId).toBe("board_main_2");

    expect(
      buildWorkspacePath({
        pathname: "/",
        currentSearchParams: "mode=terminal&saham=BBRI&auth_welcome=1",
        ticker: "ASII",
      })
    ).toBe("/?mode=terminal&ticker=ASII");

    const loginHref = buildLoginRedirectHref(
      "/",
      "mode=canvas&ticker=BBCA&board=board_alpha&auth_welcome=1"
    );
    expect(loginHref).toBe(
      `/login?next=${encodeURIComponent("/?mode=canvas&ticker=BBCA&board=board_alpha")}`
    );

    const decodedNext = decodeURIComponent(loginHref.replace("/login?next=", ""));
    expect(appendWelcomeFlag(decodedNext)).toBe(
      "/?mode=canvas&ticker=BBCA&board=board_alpha&auth_welcome=1"
    );
  });
});
