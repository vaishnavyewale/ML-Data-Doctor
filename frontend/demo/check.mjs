// Exercise the static artifact using an ephemeral loopback server.
import { createServer } from "node:http";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";

import { join } from "node:path";
const shots = await mkdtemp(join(tmpdir(), "doctor-static-"));
const browser = await chromium.launch();
const errors = [];
const server = createServer(async (req, res) => {
  const path = req.url;
  if (
    !/^\/(assets\/[\w.-]+\.(css|js)|samples\/(employees|commerce|students)(-clean)?\.(csv|json|pdf)|index\.html)$/.test(
      path,
    )
  ) {
    res.writeHead(404).end();
    return;
  }
  const type = {
    html: "text/html",
    js: "application/javascript",
    css: "text/css",
    json: "application/json",
    pdf: "application/pdf",
    csv: "text/csv",
  }[path.split(".").at(-1)];
  try {
    const data = await readFile(new URL("./dist" + path, import.meta.url));
    res.writeHead(200, { "Content-Type": type }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
try {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith("/api/")) {
      errors.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(origin + "/index.html");
  for (const [i, label] of [
    "Employee records",
    "E-commerce orders",
    "Student performance",
  ].entries()) {
    await page.getByRole("button", { name: label }).click();
    await page.getByRole("heading", { name: label, exact: true }).waitFor();
    assert.equal(await page.locator("input[type=file]").count(), 0);
    if (!i) await page.screenshot({ path: join(shots, "sample.png") });
    await page.getByRole("button", { name: "Explore columns" }).click();
    await page.getByPlaceholder("Find a column").waitFor();
    await page.getByRole("button", { name: "Review suggestions" }).click();
    await page.getByRole("button", { name: "Before and after" }).click();
    await page
      .getByRole("heading", { name: "Precomputed cleaning recipe" })
      .waitFor();
    for (const text of ["Original CSV", "Cleaned CSV", "Cleaned quality PDF"]) {
      const download = page.waitForEvent("download");
      await page.getByRole("link", { name: text }).click();
      const bytes = await readFile(await (await download).path());
      assert.ok(
        text.endsWith("PDF")
          ? bytes.subarray(0, 5).toString() === "%PDF-"
          : bytes.toString().split("\n").length > 50,
      );
    }
  }
  assert.deepEqual(errors, []);
  console.log("Three static samples and nine downloads verified", shots);
} finally {
  server.close();
  await browser.close();
}
