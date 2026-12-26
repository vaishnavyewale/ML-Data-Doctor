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
  await page.getByText("View affected rows · duplicates").click();
  await expect(page.getByText("1 · Keep")).toBeVisible();
  await expect(page.getByText("1 · Remove")).toBeVisible();
  await page.getByText("Dismiss").first().click();
  await page.getByText("Restore suggestion").click();
  await page.getByText("Add Median fill").click();
  await page.getByText("Add duplicate removal").click();
  await page.getByText(/View plan/).click();
  await page.getByText(/Preview changes →/).click();
  await page.getByText("Changed and removed records").click();
  await expect(
    page.getByRole("table", { name: /Modified records/ }),
  ).toContainText("Median fill");
  await expect(
    page.getByRole("table", { name: /Removed records/ }),
  ).toContainText("Exact duplicate");
  await page.getByText("Apply changes").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("lossy");
  await dialog.getByRole("button", { name: "Confirm" }).click();

  const download = page.waitForEvent("download");
  await page.getByText("clean.csv").click();
  const text = await readFile(await (await download).path(), "utf8");
  expect(text.trim().split("\n")).toHaveLength(10);
  expect(text).toContain("32.0,Pune,4,yes");
  await page
    .getByRole("button", { name: "Processing Plan", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Move step 2 up" }),
  ).toBeDisabled();
  await page.getByText(/Preview changes →/).click();
  await expect(
    page.getByRole("heading", { name: "Changes already applied" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply changes" })).toHaveCount(
    0,
  );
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
  await expect(page.getByLabel("Right Y for lines")).toHaveCount(0);
  await page.getByLabel("Chart type").selectOption("line");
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
  await page.getByText("Add Clip to IQR fences", { exact: true }).click();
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
  await page.getByText("Apply changes").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("lossy");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Version saved.")).toHaveCount(0);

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
  await expect(page.getByText("Add Median fill")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("issues-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("numeric equality, strings and actionable filters", async ({ page }) => {
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({
    name: "filter.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "employee_id,age\n00025,25\n00002,25.0\n00003,-2.5\n00004,\n00005,25\n00006,25\n",
    ),
  });
  await page.getByText(/Analyze dataset/).click();
  await page.getByRole("button", { name: "Data Table" }).click();
  const filter = async (
    column: string,
    op: string,
    q: string,
    count: number,
  ) => {
    await page.getByLabel("Filter column").selectOption(column);
    await page.getByLabel("Condition").selectOption(op);
    await page.getByLabel("Search value").fill(q);
    await page.getByRole("button", { name: "Filter rows" }).click();
    await expect(
      page.getByText(
        new RegExp(count + " matching row" + (count === 1 ? "" : "s") + "$"),
      ),
    ).toBeVisible();
  };
  await filter("age", "equals", "25", 4);
  await filter("age", "equals", "25.0", 4);
  await filter("age", "contains", "00025", 0);
  await filter("employee_id", "equals", "00025", 1);
  await filter("employee_id", "equals", "25", 0);
  await page.getByLabel("Filter column").selectOption("age");
  await page.getByLabel("Search value").fill("invalid");
  await page.getByRole("button", { name: "Filter rows" }).click();
  await expect(page.getByText(/finite numbers/)).toBeVisible();
});

test("resolve missing targets and refit a reused recipe without copying", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({
    name: "salary.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "employee_id,years,salary\n" +
        Array.from({ length: 41 }, (_, i) =>
          [String(i).padStart(5, "0"), i, i === 2 ? "" : 500 + i * i].join(","),
        ).join("\n"),
    ),
  });
  await page.getByText(/Analyze dataset/).click();
  await page.getByText(/Review Issues \u00b7/).click();
  await page.getByText("Add Median fill").click();
  await page.getByRole("button", { name: "Edit setup" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Edit setup" })
    .click();
  await page.getByLabel("Objective").selectOption("regression");
  await page
    .getByRole("combobox", { name: "Target", exact: true })
    .selectOption("salary");
  await expect(page.getByText(/1 row has no value/)).toBeVisible();
  await page.getByText("View affected rows", { exact: true }).click();
  await expect(page.getByText(/Source indices .*2/)).toBeVisible();
  await page.getByLabel("Exclude missing targets and continue").check();
  await page.getByText(/Analyze dataset/).click();
  await expect(
    page.getByText(/32 training \u00b7 8 test \u00b7 1 unlabelled/),
  ).toBeVisible();
  await expect(page.getByText(/cannot transform the target/)).toBeVisible();
  await page.getByRole("button", { name: "Experiments" }).click();
  await expect(
    page.getByRole("button", { name: "Compare models" }),
  ).toBeDisabled();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Processing Plan").click();
  await page.getByText(/Preview changes →/).click();
  await button("Apply changes").click();
  await button("Experiments").click();
  await button("Compare models").click();
  await expect(button("Evaluation PDF")).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/Confusion matrix/i)).toHaveCount(0);
  await page.getByLabel("Final model").selectOption("0");
  await button("Evaluate on reserved test").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Evaluate selected model" })
    .click();
  const result = page
    .getByRole("heading", { name: /Final test · Linear Regression/ })
    .locator("..");
  await expect(result).toContainText(/MAE [0-9].*RMSE/);
  await expect(result).not.toContainText("Accuracy");
});

test("guided regression, zoom, approval and history", async ({
  page,
}, info) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const csv =
    "employee_id,x,city,salary,years\n" +
    Array.from({ length: 80 }, (_, i) =>
      [
        String(i).padStart(5, "0"),
        i,
        i % 2 ? "Pune" : "Goa",
        i === 79 ? 950000 : 50000 + 100 * i,
        2 * i + 3,
      ].join(","),
    ).join("\n");
  await page.locator("input[type=file]").setInputFiles({
    name: "review.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await page.getByText(/Analyze dataset/).click();
  await expect(
    page.getByText("Data Quality Score", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText(/80 rows · Exploration mode/)).toBeVisible();
  await button("Column Analysis").click();
  await page
    .getByRole("button", { name: /salary/ })
    .first()
    .click();
  await button("Zoom to typical values").click();
  await expect(page.getByText(/1 of 80 observations outside/)).toBeVisible();
  await page.getByText("Advanced statistics", { exact: true }).click();
  await expect(
    page.getByText("Interquartile range", { exact: true }),
  ).toBeVisible();
  const median = page
    .locator(".stat-groups dt")
    .filter({ hasText: /^50th$/ })
    .locator("..")
    .locator("dd");
  await expect(median).toHaveText("53,950");
  await expect(
    page.locator(".stat-groups dd").filter({ hasText: /%$/ }),
  ).toHaveCount(2);
  await page.screenshot({ path: info.outputPath("zoom.png"), fullPage: true });
  await button("Full range").click();
  await expect(page.getByText(/0 of 80 observations outside/)).toBeVisible();
  await button("ML Readiness").click();
  await button("Prepare for ML").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Edit setup" })
    .click();
  await page.getByLabel("Objective").selectOption("regression");
  await page
    .getByRole("combobox", { name: "Target", exact: true })
    .selectOption("years");
  await page.getByText(/Analyze dataset/).click();
  await button("ML Readiness").click();
  await expect(
    page.getByText("Categorical encoding", { exact: false }).first(),
  ).toContainText("Automatic");
  await page.screenshot({ path: info.outputPath("guide.png"), fullPage: true });
  await button("Review & Apply Recommended Steps").click();
  await button("Apply changes").click();
  await button("3 · Train and compare").click();
  await button("Compare models").click();
  const active = page
    .getByRole("heading", { name: "3 · Train and compare" })
    .locator("..");
  const recommendation = active.locator(".result-summary strong");
  await expect(recommendation).toHaveText(
    /Recommended model · (Linear Regression|Decision Tree Regressor)/,
    { timeout: 20000 },
  );
  const linear = (await recommendation.innerText()).includes(
    "Linear Regression",
  );
  await expect(page.getByLabel("Final model")).toHaveValue(linear ? "0" : "1");
  await expect(active.locator(".model-table tr.recommended th")).toContainText(
    linear ? "Linear Regression" : "Decision Tree Regressor",
  );
  await expect(
    active.getByText(/lower MAE than the Reference Baseline/),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: /Final test ·/ })).toHaveCount(
    0,
  );
  await page.screenshot({
    path: info.outputPath("recommendation.png"),
    fullPage: true,
  });
  await page.getByLabel("Final model").selectOption(linear ? "1" : "0");
  await button("Compare models").click();
  await expect(
    page.getByText(
      linear
        ? /Selected · Decision Tree Regressor/
        : /Selected · Linear Regression/,
    ),
  ).toBeVisible({ timeout: 20000 });
  await expect(
    page.getByText(/Version 1 · active · regression.*Models evaluated/),
  ).toBeVisible();
  await expect(button("Older results")).toHaveCount(0);
});
