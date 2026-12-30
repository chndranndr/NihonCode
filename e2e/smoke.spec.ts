import { expect, test } from "@playwright/test";
import type { LogRecord } from "../src/observability/logger";

test("app boots, renders the shell, and emits the startup signal", async ({ page }, testInfo) => {
  const bootRecords: LogRecord[] = [];
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
    const text = message.text();
    try {
      const parsed = JSON.parse(text) as LogRecord;
      if (parsed && typeof parsed.ns === "string") bootRecords.push(parsed);
    } catch {
      // not a structured record; ignore
    }
  });

  await page.goto("/");

  await expect(page.getByTestId("dashboard")).toBeAttached();

  await expect
    .poll(() => bootRecords.some((r) => r.ns === "app" && r.msg === "boot"), { timeout: 5_000 })
    .toBe(true);
  const boot = bootRecords.find((r) => r.ns === "app" && r.msg === "boot");
  expect(boot?.level).toBe("info");
  expect(typeof boot?.ts).toBe("string");
  expect(typeof boot?.data?.version).toBe("string");

  const inPageLog = await page.evaluate(() => {
    const w: unknown = window;
    if (w && typeof w === "object" && "__nihonLog" in w) {
      const log = w.__nihonLog;
      return Array.isArray(log) ? log.length : 0;
    }
    return 0;
  });
  expect(inPageLog).toBeGreaterThan(0);

  expect(consoleErrors, `console errors during boot: ${consoleErrors.join(" | ")}`).toEqual([]);

  await page.screenshot({
    path: testInfo.outputPath(`boot-${testInfo.project.name}.png`),
    fullPage: true,
  });
});

test("progress surface reads honest zeros in a fresh context", async ({ page }) => {
  await page.goto("/progress");
  await expect(page.getByTestId("progress")).toBeVisible();
  await expect(page.getByTestId("coverage")).toHaveText("Covered (SRS + lessons)0%");
  await expect(page.getByTestId("achievements")).toContainText("(locked)");
  await expect(page.getByTestId("map-legend")).toBeVisible();
  await expect(page.getByTestId("achievements")).not.toContainText("(unlocked)");
});
