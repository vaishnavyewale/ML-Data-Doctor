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
  await page
    .getByRole("button", { name: "Column Analysis", exact: true })
    .click();
  await page.getByPlaceholder("Find a column").fill("city");
  await page.getByRole("button", { name: /city/ }).click();
  await expect(page.getByText("Most Common Values")).toBeVisible();
  await page.getByText(/Review Issues ·/).click();
  await page.getByText("Dismiss").first().click();
  await page.getByText("Restore suggestion").click();
  await page.getByText("Add median").click();
  await page.getByText("Add deduplicate").click();
  await page.getByText(/View plan/).click();
  await page.getByText(/Preview changes →/).click();
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain("lossy");
    await dialog.accept();
  });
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

test("protected keys, clip review and training charts", async ({
  page,
}, info) => {
  await page.goto("/");
  const data =
    "employee_id,age,years,salary,team\n" +
    Array.from({ length: 98 }, (_, i) =>
      [
        String(i).padStart(5, "0"),
        25 + (i % 25),
        i % 13,
        i === 97 ? 950000 : 60000 + i * 400,
        i % 2 ? "A" : "B",
      ].join(","),
    ).join("\n");
  await page.locator("input[type=file]").setInputFiles({
    name: "employee.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(data),
  });
  await page.getByText(/Analyze dataset/).click();
  await page
    .getByRole("button", { name: "Column Analysis", exact: true })
    .click();
  await expect(page.getByText(/Protected identifier/)).toBeVisible();
  await page.getByRole("button", { name: "Feature Relationships" }).click();
  await page.getByRole("button", { name: "Draw chart" }).click();
  await expect(page.getByText(/98 complete training rows/)).toBeVisible();
  await page.getByLabel("Right Y for lines").selectOption("salary");
  await page.getByRole("button", { name: "Draw chart" }).click();
  await expect(page.getByText(/25 plotted points/)).toBeVisible();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  const axis = page.locator(".recharts-cartesian-axis-tick-value").first();
  await expect(axis).toHaveCSS("fill", "rgb(217, 238, 239)");
  await page.screenshot({
    path: info.outputPath("relationships-dark.png"),
    fullPage: true,
  });
  await page.getByText(/Review Issues ·/).click();
  await page.screenshot({
    path: info.outputPath("issues.png"),
    fullPage: true,
  });
  await page.getByText("Add clip", { exact: true }).click();
  await page.getByText(/View plan/).click();
  await expect(
    page.getByRole("option", { name: "employee_id · identifier", exact: true }),
  ).toBeDisabled();
  await page.getByText(/Preview changes/).click();
  await expect(
    page.getByRole("cell", { name: "950000", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Remaining findings · 1" }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("impact.png"),
    fullPage: true,
  });
  await expect(
    page.getByRole("heading", { name: "Distribution changes" }),
  ).toBeVisible();
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain("lossy");
    await dialog.dismiss();
  });
  await page.getByText("Apply changes").click();
  await expect(page.getByText("Proposed result")).toBeVisible();
  await page.getByText(/Keep extremes/).click();
  await expect(page.getByText(/No steps selected/)).toBeVisible();
});

test("keyboard navigation and compact layout", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const sample = page.getByRole("button", { name: /Explore a sample/ });
  await sample.focus();
  await page.keyboard.press("Enter");
  const analyze = page.getByRole("button", { name: /Analyze dataset/ });
  await analyze.focus();
  await page.keyboard.press("Enter");
  const group = page.locator("summary").filter({ hasText: "Data Preparation" });
  await group.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: /Review Issues/ }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Add median")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("issues-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
