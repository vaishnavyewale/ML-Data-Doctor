// Validate the exact static artifact and serve only its approved files on loopback.
import { createServer } from "node:http";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root =
  process.argv[2] ?? fileURLToPath(new URL("./dist", import.meta.url));
const shots = await mkdtemp(join(tmpdir(), "doctor-static-"));
const config = JSON.parse(
  await readFile(new URL("./vercel.json", import.meta.url), "utf8"),
);
if (basename(root) === config.outputDirectory) {
  const bundle = dirname(root);
  assert.deepEqual((await readdir(bundle)).sort(), ["public", "vercel.json"]);
  assert.deepEqual(
    JSON.parse(await readFile(join(bundle, "vercel.json"), "utf8")),
    config,
  );
}
const examples = [
  ["employees", "Employee records", "salary", "team", 78, 20, "years"],
  [
    "commerce",
    "E-commerce orders",
    "unit_price",
    "department",
    64,
    16,
    "channel",
  ],
  [
    "students",
    "Student performance",
    "attendance",
    "class_group",
    72,
    18,
    "score",
  ],
];
const downloads = {
  "Original CSV": ".csv",
  "Cleaned CSV": "-clean.csv",
  "Cleaned quality PDF": ".pdf",
  "ML readiness PDF": "-readiness.pdf",
  "Model comparison PDF": "-evaluation.pdf",
};
const allowed = new Set(["index.html"]);
for (const [key] of examples) {
  for (const ext of [".json", ...Object.values(downloads)])
    allowed.add(`samples/${key}${ext}`);
}
const assets = await readdir(join(root, "assets"));
for (const ext of ["css", "js"]) {
  const file = assets.find(
    (f) => /^index-[\w-]+\.(css|js)$/.test(f) && f.endsWith(`.${ext}`),
  );
  assert.ok(file);
  allowed.add(`assets/${file}`);
}
const files = new Map();
for (const dir of ["", "assets", "samples"]) {
  for (const item of await readdir(join(root, dir), { withFileTypes: true })) {
    if (!dir && item.isDirectory() && ["assets", "samples"].includes(item.name))
      continue;
    const key = dir ? `${dir}/${item.name}` : item.name;
    assert.ok(item.isFile() && allowed.has(key), "Unexpected public file");
    const data = await readFile(join(root, key));
    const content = data.toString("utf8");
    const forbidden =
      /localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal|\/api\/|[A-Z]:\\Users\\|\.env\b|redis:\/\/|postgres(ql)?:\/\/|DOCTOR_|VITE_|DASHBOARD_PASSWORD|DB_PASSWORD|BEGIN [\w ]*PRIVATE KEY|Bearer\s+[\w.-]+|github_pat_|ghp_|AKIA[A-Z0-9]{16}|"(password|email|owner|session|token|account|secret)"\s*:/i;
    assert.ok(!forbidden.test(content), `Restricted content in ${key}`);
    for (const match of content.matchAll(/https?:\/\/[\w.:-]+/g))
      assert.ok(
        [
          "http://www.w3.org",
          "https://github.com",
          "https://react.dev",
          "https://tailwindcss.com",
        ].includes(match[0]),
        "Unexpected host",
      );
    files.set(`/${key}`, data);
  }
}
assert.equal(files.size, allowed.size);
const headers = Object.fromEntries(
  config.headers[0].headers.map((h) => [h.key, h.value]),
);
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const path = url.pathname === "/" ? "/index.html" : url.pathname;
  const data = files.get(path);
  if (!data) return res.writeHead(404).end();
  const type = {
    html: "text/html",
    js: "application/javascript",
    css: "text/css",
    json: "application/json",
    pdf: "application/pdf",
    csv: "text/csv",
  }[path.split(".").at(-1)];
  res.writeHead(200, { ...headers, "Content-Type": type }).end(data);
});
const browser = await chromium.launch();
const errors = [];
try {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1360, height: 940 },
      isMobile: mobile,
      hasTouch: mobile,
      colorScheme: mobile ? "dark" : "light",
    });
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (
        url.origin !== origin ||
        url.pathname.startsWith("/api/") ||
        route.request().method() !== "GET"
      ) {
        errors.push(url.pathname);
        return route.abort();
      }
      return route.continue();
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const heading = (name) =>
      page.getByRole("heading", { name, exact: true }).waitFor();
    const checkWidth = async () =>
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `Overflow at ${page.url()}`,
      );
    const capture = async (file, locator = page) =>
      locator.screenshot({ path: join(shots, `${file}.png`) });
    await page.goto(`${origin}/`);
    await heading("Employee records");
    await page
      .locator(mobile ? 'html[data-theme="dark"]' : 'html[data-theme="light"]')
      .waitFor();
    const links = await page
      .locator('a[href^="https"]')
      .evaluateAll((nodes) => nodes.map((a) => a.href));
    assert.equal(links.length, 6);
    for (const link of links)
      assert.match(
        link,
        /^https:\/\/github\.com\/vaishnavyewale\/ML-Data-Doctor(?:\/blob\/main\/(?:docs\/(?:ARCHITECTURE|DEPLOYMENT)\.md|README\.md))?$/,
      );
    const rows = page.getByText("Rows", { exact: true });
    assert.ok(
      await rows.evaluate(
        (el) =>
          el.nextElementSibling.getBoundingClientRect().top >=
          el.getBoundingClientRect().bottom,
      ),
    );
    await capture(mobile ? "sample-mobile" : "sample");
    await page.getByRole("link", { name: /Sample downloads/ }).click();
    assert.equal(new URL(page.url()).hash, "#downloads");
    await button("Inspect the salary distribution →").click();
    await heading("salary");
    await button("Overview").click();
    for (const [
      key,
      label,
      numeric,
      category,
      training,
      testing,
      target,
    ] of examples) {
      await button(label).click();
      await heading(label);
      await heading("Missing cells by column");
      await checkWidth();
      assert.equal(await page.locator("input[type=file], form").count(), 0);
      const { before, after, ml } = JSON.parse(
        files.get(`/samples/${key}.json`),
      );
      assert.ok(
        before.missing > 0 && after.missing === 0 && after.duplicates === 0,
      );
      assert.deepEqual(
        [ml.training, ml.testing, ml.target],
        [training, testing, target],
      );
      assert.equal(ml.models.length, 3);
      assert.ok(
        ml.identifiers.length > 0 &&
          ml.steps.every(
            (s) => s.column !== ml.target && !ml.identifiers.includes(s.column),
          ),
      );
      for (const m of ml.models) {
        assert.equal(m.folds.length, 3);
        assert.ok(m.folds.every((f) => f.train + f.validation === training));
        assert.equal(
          m.folds.reduce((sum, f) => sum + f.validation, 0),
          training,
        );
        assert.ok(
          Math.abs(
            m.folds.reduce((sum, f) => sum + f.score, 0) / 3 -
              m.summary[ml.metric].mean,
          ) < 1e-9,
        );
      }
      await button("Explore columns").click();
      const input = page.getByPlaceholder("Find a column");
      await input.fill(numeric);
      await page.locator("button.bar").click();
      await heading("Histogram");
      await page.getByText("Advanced statistics", { exact: true }).click();
      await checkWidth();
      if (key === "employees") {
        await button("Zoom to typical values").click();
        await page.getByText(/1 of 100 observations outside/).waitFor();
        await button("Full range").click();
        assert.ok(
          files
            .get("/samples/employees-clean.csv")
            .toString()
            .includes("950000"),
        );
      }
      await input.fill(category);
      await page.locator("button.bar").click();
      await heading("Most Common Values");
      await button("Review suggestions").click();
      await heading("Preprocessing recommendations");
      assert.ok(
        (await page.getByText("Included in recipe", { exact: true }).count()) >
          0,
      );
      await checkWidth();
      if (key === "students")
        await button("Compare the distributions →").click();
      else await button("Before and after").click();
      await heading("Precomputed cleaning recipe");
      await heading("Quality changes");
      const select = page.getByLabel("Changed feature");
      await select.selectOption({
        index: (await select.locator("option").count()) - 1,
      });
      await checkWidth();
      if (key === "commerce") await button("Compare classifiers →").click();
      else await button("ML workflow").click();
      await page.reload();
      await heading(label);
      await page.locator(".model-table").waitFor();
      await checkWidth();
      const summary = page.locator(".result-summary strong");
      if (ml.recommended) {
        assert.match(await summary.innerText(), /Recommended model/);
        assert.equal(
          await page.locator(".model-table .recommended").count(),
          1,
        );
      } else assert.equal(await summary.innerText(), "No clear winner");
      assert.equal(await page.locator(".model-table tbody tr").count(), 3);
      await page.getByText("Leakage review", { exact: false }).first().click();
      const model = page.getByLabel("Inspect precomputed folds");
      for (const row of ml.models) {
        await model.selectOption(row.model);
        const values = await page
          .locator(".fold-bars meter")
          .evaluateAll((nodes) => nodes.map((m) => m.value));
        assert.deepEqual(
          values,
          row.folds.map((f) => f.score),
        );
      }
      await button(mobile ? "Light mode" : "Dark mode").click();
      await checkWidth();
      if (key === "employees") {
        await model.selectOption(ml.recommended);
        if (!mobile) await capture("readiness", page.locator(".ml-setup"));
        await capture(
          mobile ? "mobile-ml" : "comparison",
          page.locator(".walkthrough > article"),
        );
      }
      await button(mobile ? "Dark mode" : "Light mode").click();
      await page.goBack();
      await heading("Quality changes");
      for (const [text, suffix] of Object.entries(downloads)) {
        const waiting = page.waitForEvent("download");
        await page.getByRole("link", { name: text, exact: true }).click();
        const download = await waiting;
        const bytes = await readFile(await download.path());
        assert.equal(download.suggestedFilename(), key + suffix);
        assert.deepEqual(bytes, files.get(`/samples/${key}${suffix}`));
        assert.ok(
          text.endsWith("PDF")
            ? bytes.subarray(0, 5).toString() === "%PDF-"
            : bytes.toString().split("\n").length > 50,
        );
      }
    }
    await page.goto(`${origin}/index.html?sample=unknown&view=unknown`);
    await heading("Employee records");
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    `${files.size} public files checked. Three samples, five views and 15 downloads on desktop and mobile. No browser errors. Screenshots in ${shots}`,
  );
} finally {
  server.close();
  await browser.close();
}
