import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("sample, columns, dismissal, preview and export", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.screenshot({ path: testInfo.outputPath("home.png") });
  await page.getByText("Explore a sample", { exact: false }).click();
  await page.getByText("Analyze dataset", { exact: false }).click();
  await expect(page.getByText("Original sample")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("overview.png") });
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  await page.getByPlaceholder("Find a column").fill("city");
  await page.getByRole("button", { name: /city/ }).click();
  await expect(page.getByText("Top labels")).toBeVisible();
  await page.getByText(/Findings ·/).click();
  await page.getByText("Dismiss").first().click();
  await page.getByText("Restore suggestion").click();
  await page.getByText("Add median").click();
  await page.getByText("Add deduplicate").click();
  await page.getByText(/View plan/).click();
  await page.getByText(/Preview changes →/).click();
  await page.getByText("Apply changes").click();
  const download = page.waitForEvent("download");
  await page.getByText("clean.csv").click();
  const text = await readFile(await (await download).path(), "utf8");
  expect(text.trim().split("\n")).toHaveLength(10);
  expect(text).toContain("32.0,Pune,4,yes");
  await page.getByText("Close dataset").click();
});
test("mobile upload, errors and supervised split", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const input = page.locator("input[type=file]");
  const upload = (text: string) =>
    input.setInputFiles({
      name: "tiny.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(text),
    });
  await expect(input).toBeEnabled();
  await upload("x,y");
  await expect(page.getByRole("alert")).toBeVisible();
  await upload("x,y\n1,1\n2,2\n3,3\n4,4\n5,5");
  await page.getByLabel("Objective").selectOption("regression");
  await page.getByLabel("Target").selectOption("y");
  await page.getByText(/Analyze dataset/).click();
  await expect(page.getByText("Original training sample")).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByText("Close dataset").click();
});
