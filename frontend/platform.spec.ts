import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("library, analysis, version, evaluation, drift and contracts", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 900, height: 1024 });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.getByText("Sign in or create a local account").click();
  await page.getByLabel("Username").fill("test_" + Date.now());
  await page.getByLabel(/Password/).fill(crypto.randomUUID());
  await button("Create account").click();
  await expect(page.getByText("Dataset library")).toBeVisible();
  const csv =
    "x,city,y\n" +
    Array.from({ length: 80 }, (_, i) =>
      [i, i % 4 < 2 ? "Pune" : "Goa", i % 2].join(","),
    ).join("\n");
  await page.locator("input[type=file]").setInputFiles({
    name: "synthetic.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await page.getByLabel("Objective").selectOption("classification");
  await page.getByLabel("Target").selectOption("y");
  await page.getByText(/Analyze dataset/).click();
  await button("ML Readiness").click();
  await expect(page.getByText("Leakage review")).toBeVisible();
  await page.screenshot({ path: info.outputPath("tablet.png") });
  await page.getByText(/Feature Preparation ·/).click();
  await page.getByLabel("Operation").selectOption("scale");
  await button("+ Add step").click();
  await button("Edit").click();
  await page.getByLabel("Operation").selectOption("robust");
  await button("Save step").click();
  await expect(page.getByText(/1\. Robust scaling/)).toBeVisible();
  await button("Edit").click();
  await page.getByLabel("Operation").selectOption("scale");
  await button("Save step").click();
  await page
    .getByRole("combobox", { name: "Feature", exact: true })
    .selectOption("city");
  await page.getByLabel("Operation").selectOption("onehot");
  await button("+ Add step").click();
  await button("Processing Plan").click();
  await expect(page.getByText(/2\. One-hot encoding/)).toBeVisible();
  await page.getByText(/Preview changes →/).click();
  await button("Apply changes").click();
  await button("Undo").click();
  await button("Redo v1").click();
  await button("Experiments").click();
  await button("Compare models").click();
  await expect(button("Evaluation PDF")).toBeVisible({ timeout: 20000 });
  await button("Data Changes & Drift").click();
  await button("Measure drift").click();
  await expect(button("Drift PDF")).toBeVisible();
  await button("Data Validation Rules").click();
  await button("Approve and validate").click();
  await expect(page.getByText("Contract passed")).toBeVisible();
  await button("Background Tasks").click();
  await button("Queue task").click();
  await expect(button("Inspect")).toBeVisible({ timeout: 20000 });
  await button("Inspect").click();
  await expect(
    page.getByText(/64 training rows, 0 missing cells/),
  ).toBeVisible();
  await button("Activity History").click();
  await expect(button("View recent events")).toBeVisible();
  await button("Close dataset").click();
  await button("Open").click();
  await button("Compare & export").click();
  await expect(page.getByText("Download applied version 1")).toBeVisible();
  const download = page.waitForEvent("download");
  await button("quality.pdf").click();
  const pdf = await readFile(await (await download).path());
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.toString("latin1").trimEnd().endsWith("%%EOF")).toBe(true);
  await button("Experiments").click();
  await page.locator("summary").filter({ hasText: "ML objective" }).click();
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain("new library copy");
    await dialog.accept();
  });
  await button("Configure a new objective").click();
  await expect(page.getByLabel("Objective")).toHaveValue("explore");
  await page.getByLabel("Objective").selectOption("regression");
  await page.getByLabel("Target").selectOption("x");
  await page.getByLabel("Custom test fraction").fill("0.25");
  await page.getByText(/Analyze dataset/).click();
  await expect(page.getByText(/20 rows held out/)).toBeVisible();
});
