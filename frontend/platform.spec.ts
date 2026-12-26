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
  await expect(
    page.getByRole("heading", { name: "Leakage review" }),
  ).toBeVisible();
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
  await expect(
    page.getByText(/Best observed mean|Recommended model/).first(),
  ).toBeVisible();
  await page.getByLabel("Final model").selectOption("0");
  await button("Evaluate on reserved test").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Evaluate selected model" })
    .click();
  const score = page
    .getByRole("heading", { name: /Final test · Logistic Regression/ })
    .locator("..");
  await expect(score).toContainText(/Accuracy [0-9].*Macro precision/);
  await expect(score).not.toContainText("MAE");
  await score.screenshot({ path: info.outputPath("final-test.png") });
  await page.screenshot({
    path: info.outputPath("experiments.png"),
    fullPage: true,
  });
  await page.getByText(/Advanced evaluation ·/).click();
  await page.getByLabel("Cross-validation folds").selectOption("2");
  await expect(page.getByText(/Settings changed/)).toBeVisible();
  await button("Data Changes & Drift").click();
  await button("Measure drift").click();
  await expect(button("Drift PDF")).toBeVisible();
  await page
    .locator("details")
    .filter({ has: page.locator("summary").filter({ hasText: /^x .*PSI/ }) })
    .locator("summary")
    .first()
    .click();
  await expect(
    page.getByRole("table", { name: "Smoothed proportions by reference bin" }),
  ).toContainText(/Below .*%/);
  await button("Data Validation Rules").click();
  await expect(page.getByRole("checkbox", { name: "Enable x" })).toBeChecked();
  await page.getByLabel("Allow missing values").check();
  await page.getByLabel("Maximum missing values (%)").fill("12.5");
  await expect(page.getByLabel("Contract", { exact: true })).toHaveValue(
    /"missing": 0.125/,
  );
  await button("Validate dataset").click();
  await expect(page.getByText(/rules passed/)).toBeVisible();
  await button("Save approved rules").click();
  await expect(page.getByText("Contract passed")).toBeVisible();
  await button("Activity & Tasks").click();
  await button("Queue task").click();
  await expect(button("Inspect")).toBeVisible({ timeout: 20000 });
  await button("Inspect").click();
  await expect(
    page.getByText(/64 training rows, 0 missing cells/),
  ).toBeVisible();
  await page.getByLabel("Background task").selectOption("evaluation");
  await page
    .getByRole("combobox", { name: "Algorithm", exact: true })
    .selectOption("tree");
  await button("Queue task").click();
  await expect(button("Inspect")).toHaveCount(2, { timeout: 25000 });
  await button("Inspect").first().click();
  const job = page.getByRole("table", { name: "Mean across training folds" });
  await expect(job).toContainText("Decision Tree Classifier");
  await expect(job).toContainText("Reference Baseline");
  await expect(job).not.toContainText("Logistic Regression");
  await button("Save comparison to history").click();
  await expect(page.getByText(/Saved in Versions & Experiments/)).toBeVisible();
  await button("Save comparison to history").click();
  await button("Activity History").click();
  await expect(button("View recent events")).toBeVisible();
  await button("View recent events").click();
  await expect(page.getByText(/Model comparison completed/)).toHaveCount(2);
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
  await button("Edit setup").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(
    "Saved versions and experiments stay available",
  );
  await dialog.getByRole("button", { name: "Edit setup" }).click();
  await expect(page.getByLabel("Objective")).toHaveValue("explore");
  await page.getByLabel("Objective").selectOption("regression");
  await page.getByLabel("Target").selectOption("x");
  await expect(page.getByLabel("Custom test percentage")).toHaveCount(0);
  await page.getByLabel("Train/Test Split").selectOption("custom");
  await page.getByLabel("Custom test percentage").fill("25");
  await page.getByText(/Analyze dataset/).click();
  await expect(page.getByText(/20 rows held out/)).toBeVisible();
});
