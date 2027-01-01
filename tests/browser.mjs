import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 980, height: 940 } });
  page.setDefaultTimeout(4000);
  const errors = [],
    requests = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const sample =
    "[Server thread/INFO] Starting Minecraft server version 1.21.4\n[Server thread/ERROR] java.lang.OutOfMemoryError: Java heap space\n[Server thread/WARN] Can't keep up! Is the server overloaded?\n[Server thread/ERROR] java.lang.OutOfMemoryError: Java heap space";
  const prefix = "/api/user/servers/abc12345/";
  let denied = false;
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname;
    requests.push(url.href);
    if (url.origin !== "https://lab.invalid") return route.abort();
    if (path === "/api/user/servers")
      return route.fulfill({
        json: {
          data: {
            servers: [
              { uuidShort: "abc12345", name: "Lobby" },
              { uuidShort: "def45678", name: "Proxy" },
              { uuidShort: "bad12345", name: "Denied" },
            ],
          },
        },
      });
    if (path.startsWith("/api/user/servers/bad12345/"))
      return route.fulfill({ status: 403 });
    if (
      path.startsWith(prefix) ||
      path.startsWith("/api/user/servers/def45678/")
    ) {
      if (denied) return route.fulfill({ status: 403 });
      const action = path.slice(prefix.length),
        dir = url.searchParams.get("path");
      if (action === "file")
        return route.fulfill({
          body:
            dir === "/logs/latest.log"
              ? sample
              : "java.lang.ClassNotFoundException",
        });
      const data =
        action === "jwt"
          ? {
              token: "fixture",
              connection_string: "wss://node.invalid/console",
            }
          : action === "loglens/rules"
            ? { rules: [], userId: "5" }
            : {
                contents: [
                  {
                    name: dir === "/logs" ? "latest.log" : "crash.txt",
                    size: 500,
                    type: "file",
                  },
                  { name: "../bad.log", size: 1 },
                  { name: "big.log", size: 999999999 },
                ],
              };
      return route.fulfill({ json: { data } });
    }
    const file = path.split("/").pop();
    if (!["index.html", "app.js", "style.css"].includes(file))
      return route.abort();
    return route.fulfill({
      path: "addons/loglens/Frontend/Components/loglens/dist/" + file,
    });
  });
  let connections = 0;
  let active;
  await page.routeWebSocket("wss://node.invalid/console", (ws) =>
    ws.onMessage((m) => {
      active = ws;
      connections++;
      assert.equal(JSON.parse(m).event, "auth");
      ws.send(JSON.stringify({ event: "auth success" }));
      ws.send(
        JSON.stringify({
          event: "console output",
          args: ["java.net.UnknownHostException"],
        }),
      );
    }),
  );
  const url =
    "https://lab.invalid/components/loglens/loglens/dist/index.html?serverUuid=abc12345";
  await page.goto(url + "&__theme=dark");
  const version = /^  version: '([^']+)'$/m.exec(await readFile("addons/loglens/conf.yml", "utf8"))[1];
  for (const asset of ["app.js", "style.css"])
    assert(requests.some((r) => r.endsWith(`/${asset}?v=${version}`)));
  await page.waitForSelector("details");
  assert.equal(await page.locator("#source option").count(), 2);
  assert.match(await page.innerText("#list"), /× 2/);
  await page.locator("summary").first().click();
  await page.evaluate(
    () => (document.querySelector("#notice").textContent = ""),
  );
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: "docs/loglens.png", fullPage: true });
  await page.selectOption("#source", "/crash-reports/crash.txt");
  await page.click("#read");
  await page.getByText("× 1").first().waitFor();
  await page.fill(
    "#paste",
    "<img src=x onerror=alert()> secret123 java.lang.OutOfMemoryError",
  );
  await page.click("#scan");
  await page
    .locator("pre")
    .filter({ hasText: "secret123" })
    .first()
    .waitFor({ state: "attached" });
  assert.equal(await page.locator("img").count(), 0);
  for (const format of ["json", "txt"]) {
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#" + format),
    ]);
    const body = await readFile(await dl.path(), "utf8");
    assert(body.includes("oom") && !body.includes("secret123"));
  }
  await page.evaluate(() => (window.print = () => {}));
  await page.click("#pdf");
  assert(!(await page.textContent("#paper")).includes("secret123"));
  await page.emulateMedia({ media: "print" });
  assert((await page.pdf()).length > 1000);
  await page.emulateMedia({ media: "screen" });
  await page.fill("#search", "missingXYZ");
  assert.equal(await page.locator("details").count(), 0);
  await page.fill("#search", "");
  await page.selectOption("#level", "warning");
  assert.equal(await page.locator("details").count(), 0);
  await page.setInputFiles("#file", {
    name: "sample.log",
    mimeType: "text/plain",
    buffer: Buffer.from(sample),
  });
  await page.waitForSelector("details");
  await page.setViewportSize({ width: 360, height: 800 });
  for (const lang of ["pl", "de", "es", "fr", "en"]) {
    await page.selectOption("#lang", lang);
    assert.equal(await page.getAttribute("html", "lang"), lang);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      lang,
    );
  }
  assert(
    !(await page.evaluate(() => JSON.stringify(sessionStorage))).includes(
      "secret123",
    ),
  );
  await page.click("#servers");
  await page.check("#choices input[value=def45678]");
  await page.check("#choices input[value=bad12345]");
  await page.click("#scanNet");
  await page.waitForFunction(() =>
    document.querySelector("#networkResults").innerText.includes("Denied"),
  );
  assert.equal(await page.locator("#networkResults button").count(), 2);
  assert.equal(await page.locator("#networkResults details").count(), 2);
  assert.match(await page.innerText("#networkResults"), /Shared symptoms/);
  await page.locator("#networkResults button").last().click();
  assert.match(await page.innerText("#insights"), /Proxy/);
  await page.locator("#past button").first().click();
  assert.match(await page.innerText("#comparison"), /Change in matches/);
  assert(
    !(await page.evaluate(() => JSON.stringify(localStorage))).includes(
      "secret123",
    ),
  );
  await page.selectOption("#days", "0");
  assert.equal(await page.locator("#past p").count(), 0);
  await page.click("#live");
  await page.waitForFunction(() =>
    document
      .querySelector("#list")
      .textContent.includes("UnknownHostException"),
  );
  assert.equal(await page.locator("#monitor i").count(), 15);
  active.close();
  await page.waitForTimeout(2900);
  assert.equal(connections, 2);
  await page.click("#live");
  assert(!requests.some((r) => r.includes("/loglens/alert")));
  denied = true;
  await page.goto(url + "&__theme=light");
  await page.getByText(/Cannot read source/).waitFor();
  assert(await page.isDisabled("#read"));
  await page.evaluate(() => localStorage.setItem("locale", "pl-PL"));
  await page.reload();
  assert.equal(await page.inputValue("#lang"), "pl");
  await page.selectOption("#lang", "de");
  assert.equal(await page.evaluate(() => localStorage.getItem("locale")), "pl-PL");
  assert(
    requests.every(
      (x) => x.startsWith("https://lab.invalid/") && !x.includes("secret123"),
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Chromium OK: mock panel, WSS, access denial, mobile, i18n, file, paste, XSS, export, filters, retention",
  );
} finally {
  await browser.close();
}
