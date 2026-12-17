import { expect, test, type Page } from "@playwright/test";

function attachRuntimeErrorGuards(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      // Ignore benign WebGL context creation warnings in headless software renderers
      if (/webgl|three\.webglrenderer/i.test(text)) return;
      consoleErrors.push(text);
    }
  });

  return { pageErrors, consoleErrors };
}

test.describe("StocksSense Critical E2E Flows", () => {
  test("tri-mode switching (berita <-> terminal <-> canvas) and deep-link restoration", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const { pageErrors } = attachRuntimeErrorGuards(page);

    await page.goto("/?mode=berita", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("StocksSense", { exact: true }).first()).toBeVisible({
      timeout: 25_000,
    });
    await expect(page.getByRole("button", { name: "Terminal", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Canvas", exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Buka asisten konsultasi AI/i })
    ).toBeVisible();

    // Switch to Terminal
    await page.getByRole("button", { name: "Terminal", exact: true }).click();
    await expect(page).toHaveURL(/mode=terminal/);
    await expect(page.getByRole("tab", { name: /Valuasi/i })).toBeVisible({ timeout: 30_000 });

    // Switch to Canvas — Konsultasi AI button must stay hidden in Canvas mode
    await page.getByRole("button", { name: "Canvas", exact: true }).click();
    await expect(page).toHaveURL(/mode=canvas/);
    await expect(
      page.locator('section[aria-label="StocksSense Investigation Canvas"]')
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByRole("button", { name: /Buka asisten konsultasi AI/i })
    ).toHaveCount(0);

    // Direct deep-link into Terminal for TLKM
    await page.goto("/?mode=terminal&ticker=TLKM", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/mode=terminal/);
    await expect(page).toHaveURL(/ticker=TLKM/);
    await expect(
      page.getByRole("button", { name: /Buka pencarian cepat emiten BEI/i })
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.locator("#terminal-chart-section span.text-xl", { hasText: "TLKM" }).first()
    ).toBeVisible({ timeout: 25_000 });

    expect(pageErrors).toEqual([]);
  });

  test("terminal ticker switch, tab switching, guest watchlist & mobile 390px layout check", async ({
    page,
  }) => {
    const { pageErrors } = attachRuntimeErrorGuards(page);

    await page.goto("/?mode=terminal&ticker=BBCA", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator("#terminal-chart-section span.text-xl", { hasText: "BBCA" }).first()
    ).toBeVisible({
      timeout: 30_000,
    });

    // Switch ticker via Command Search (BBCA -> TLKM)
    await page.getByRole("button", { name: /Buka pencarian cepat emiten BEI/i }).click();
    const cmdDialog = page.getByRole("dialog", { name: /Pencarian cepat emiten saham BEI/i });
    await expect(cmdDialog).toBeVisible();
    const searchInput = cmdDialog.getByPlaceholder(/Ketik kode saham/i);
    await searchInput.fill("TLKM");
    await searchInput.press("Enter");

    await expect(page).toHaveURL(/ticker=TLKM/);
    await expect(
      page.locator("#terminal-chart-section span.text-xl", { hasText: "TLKM" }).first()
    ).toBeVisible({
      timeout: 25_000,
    });

    // Switch tabs inside TerminalMainPane
    await page.getByRole("tab", { name: /Screener/i }).click();
    await expect(page.getByText(/Screener/i).first()).toBeVisible();

    await page.getByRole("tab", { name: /Simulasi/i }).click();
    await expect(page.getByRole("tab", { name: /DCA & Lump-Sum/i })).toBeVisible();

    await page.getByRole("tab", { name: /Valuasi/i }).click();
    await expect(page.getByRole("tab", { name: /Valuasi/i })).toHaveAttribute(
      "aria-selected",
      "true"
    );

    // Verify guest watchlist panel shows curated IDX stocks
    await expect(page.locator("#terminal-watchlist-section")).toBeVisible();

    // Verify mobile 390x844 has zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(350);
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasOverflow).toBe(false);

    expect(pageErrors).toEqual([]);
  });

  test("berita filter selection persists across page reload", async ({ page }) => {
    const { pageErrors } = attachRuntimeErrorGuards(page);

    await page.goto("/?mode=berita", { waitUntil: "domcontentloaded" });
    const categoryList = page.getByRole("tablist", { name: /Kategori berita pasar/i });
    await categoryList.waitFor({ state: "attached", timeout: 30_000 });
    await categoryList.scrollIntoViewIfNeeded();
    await expect(categoryList).toBeVisible({ timeout: 25_000 });

    await categoryList.getByRole("tab", { name: /Korporasi/i }).click();
    await page.getByRole("button", { name: /Sentimen:/i }).click();
    await page.getByRole("option", { name: /Positif/i }).click();

    await expect(page).toHaveURL(/ncat=CORPORATE/);
    await expect(page).toHaveURL(/nsent=BULLISH/);

    await page.reload({ waitUntil: "domcontentloaded" });

    const reloadedCategoryList = page.getByRole("tablist", {
      name: /Kategori berita pasar/i,
    });
    await reloadedCategoryList.waitFor({ state: "attached", timeout: 30_000 });
    await reloadedCategoryList.scrollIntoViewIfNeeded();
    await expect(reloadedCategoryList).toBeVisible({ timeout: 25_000 });
    await expect(reloadedCategoryList.getByRole("tab", { name: /Korporasi/i })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(page.getByRole("button", { name: /Sentimen:\s*Positif/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Hapus filter sentimen" })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("canvas add note, toggle theme Obsidian/Warm, and reload persistence", async ({
    page,
  }) => {
    const { pageErrors } = attachRuntimeErrorGuards(page);

    await page.goto("/?mode=canvas", { waitUntil: "domcontentloaded" });
    const canvasSection = page.locator(
      'section[aria-label="StocksSense Investigation Canvas"]'
    );
    await expect(canvasSection).toBeVisible({ timeout: 25_000 });

    // Add a thesis note card
    await page.getByRole("button", { name: "Tambah Catatan" }).click();
    await expect(page.locator('input[value="Tesis Investigasi"]').first()).toBeVisible();

    // Toggle theme Warm -> Obsidian
    await page.getByRole("button", { name: /Ganti ke tema Obsidian/i }).click();
    await expect(page.getByRole("button", { name: /Ganti ke tema Warm Desk/i })).toBeVisible();
    await expect(canvasSection).toHaveClass(/bg-\[#090C12\]/);

    // Allow localStorage/debounced sync write to settle cleanly before reload
    await page.waitForTimeout(450);
    await page.reload({ waitUntil: "domcontentloaded" });

    await expect(canvasSection).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole("button", { name: /Ganti ke tema Warm Desk/i })).toBeVisible();
    await expect(page.locator('input[value="Tesis Investigasi"]').first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("cross-mode berita <-> terminal continuity and canvas marquee + mobile rail toggle", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const { pageErrors, consoleErrors } = attachRuntimeErrorGuards(page);

    await page.goto("/?mode=berita", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "Terminal", exact: true })).toBeVisible({
      timeout: 25_000,
    });

    // Rapid berita <-> terminal switches without runtime/context crashes
    await page.getByRole("button", { name: "Terminal", exact: true }).click();
    await expect(page).toHaveURL(/mode=terminal/);
    await expect(page.getByRole("tab", { name: /Valuasi/i })).toBeVisible({ timeout: 25_000 });

    await page.getByRole("button", { name: "Berita", exact: true }).click();
    await expect(page).toHaveURL(/mode=berita/);
    await expect(page.getByRole("button", { name: "Terminal", exact: true })).toBeVisible();

    // Switch to Canvas and verify Pilih Area marquee + mobile rail expand toggle
    await page.getByRole("button", { name: "Canvas", exact: true }).click();
    const canvasSection = page.locator(
      'section[aria-label="StocksSense Investigation Canvas"]'
    );
    await expect(canvasSection).toBeVisible({ timeout: 25_000 });

    await page.getByRole("button", { name: "Pilih Area" }).click();
    await expect(page.getByRole("button", { name: "Pilih Area" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const openPanelBtn = page.getByRole("button", { name: "Buka panel alat" });
    await expect(openPanelBtn).toBeVisible();
    await openPanelBtn.click();
    await expect(page.getByRole("button", { name: "Lepas kunci panel samping" })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
