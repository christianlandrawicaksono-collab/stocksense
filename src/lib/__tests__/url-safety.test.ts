import { describe, expect, it } from "vitest";
import { sanitizeHttpUrl as catalystSanitizeHttpUrl } from "../catalyst-ledger";
import { sanitizeExternalHttpUrl } from "../corridor-trackers";
import {
  isSafeHttpUrl,
  isSafeHttpsUrl,
  sanitizeHttpUrl,
  sanitizeHttpsUrl,
} from "../url-safety";
import {
  isSafeHttpUrl as schemaIsSafeHttpUrl,
  isSafeHttpsUrl as schemaIsSafeHttpsUrl,
} from "../user-schemas";

describe("canonical url-safety helpers", () => {
  it("normalizes and accepts valid http/https URLs including uppercase schemes and outer whitespace", () => {
    expect(sanitizeHttpUrl("https://www.idx.co.id/id")).toBe("https://www.idx.co.id/id");
    expect(sanitizeHttpUrl("  http://example.com/path?a=1  ")).toBe("http://example.com/path?a=1");
    expect(sanitizeHttpUrl("HTTPS://EXAMPLE.COM/report")).toBe("https://example.com/report");
    expect(isSafeHttpUrl("https://kontan.co.id")).toBe(true);
    expect(isSafeHttpsUrl("https://i.ytimg.com/vi/abc/hqdefault.jpg")).toBe(true);
    expect(sanitizeHttpsUrl("https://i.ytimg.com/vi/abc/hqdefault.jpg")).toBe(
      "https://i.ytimg.com/vi/abc/hqdefault.jpg"
    );
  });

  it("rejects http URLs for HTTPS-only validators", () => {
    expect(isSafeHttpsUrl("http://example.com/thumb.jpg")).toBe(false);
    expect(sanitizeHttpsUrl("http://example.com/thumb.jpg")).toBeUndefined();
  });

  it("blocks dangerous schemes, protocol-relative URLs, control chars, and non-strings", () => {
    const blocked: unknown[] = [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "//evil.com/path",
      "https://example.com/\u0000bad",
      "https://example.com/\r\nbad",
      "",
      "   ",
      null,
      undefined,
      123,
      { href: "https://example.com" },
    ];

    for (const candidate of blocked) {
      expect(sanitizeHttpUrl(candidate)).toBeUndefined();
      expect(sanitizeHttpsUrl(candidate)).toBeUndefined();
      expect(isSafeHttpUrl(candidate)).toBe(false);
      expect(isSafeHttpsUrl(candidate)).toBe(false);
    }
  });

  it("preserves backwards-compatible re-exports across catalyst-ledger, corridor-trackers, and user-schemas", () => {
    expect(catalystSanitizeHttpUrl).toBe(sanitizeHttpUrl);
    expect(sanitizeExternalHttpUrl).toBe(sanitizeHttpUrl);
    expect(schemaIsSafeHttpUrl).toBe(isSafeHttpUrl);
    expect(schemaIsSafeHttpsUrl).toBe(isSafeHttpsUrl);
  });
});
