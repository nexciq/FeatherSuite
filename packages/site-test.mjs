import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const base = "https://example.invalid/FeatherSuite/";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const failures = [],
    traffic = [];
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => failures.push(e.message));
  page.on("websocket", (s) => failures.push(s.url()));
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    const file = url.slice(base.length).split("?")[0];
    if (
      !url.startsWith(base) ||
      !/^(index\.html|brand\.svg|rules\.html|demo\/(?:index\.html|style\.css|sample\.js|app\.js))$/.test(
        file,
      )
    ) {
      failures.push("Unexpected request");
      return route.abort();
    }
    traffic.push(file);
    return route.fulfill({ path: "packages/site/dist/" + file });
  });
  await page.goto(base + "index.html#analyze");
  const frame = page.frameLocator("iframe");
  await frame.locator("details").first().waitFor();
  const trafficBefore = traffic.length;
  await frame
    .locator("#paste")
    .fill(
      "java.lang.OutOfMemoryError: Java heap space password=hide-me\njava.lang.OutOfMemoryError",
    );
  await frame.locator("#scan").click();
  await frame.getByText("× 2", { exact: true }).first().waitFor();
  assert.equal(traffic.length, trafficBefore);
  await page.setViewportSize({ width: 360, height: 770 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByText("Rule catalog", { exact: true }).click();
  assert.equal(page.url(), base + "rules.html");
  await page.fill("#search", "java.lang.OutOfMemoryError");
  assert(await page.locator("#items details").count() > 0);
  await page.getByText(/Community packs/).click();
  for (const button of await page.locator("#packs button").all()) {
    const [dl] = await Promise.all([page.waitForEvent("download"), button.click()]);
    const pack = JSON.parse(await readFile(await dl.path(), "utf8"));
    assert(pack.length === 1 && pack[0].pattern.length >= 4);
  }
  assert(
    (await readFile("packages/site/dist/demo/index.html", "utf8")).includes(
      "connect-src 'none'",
    ),
  );
  assert.deepEqual(failures, []);
  console.log(
    "Site OK: embedded sandbox, sample, isolated local input, narrow layout, rule catalog",
  );
} finally {
  await browser.close();
}
