import { scan, report, levels, limit, type Rule, type Result } from "./engine";
import builtin from "../rules.json";
import translations from "../diagnostics.json";
import words from "./locales.txt";

const q = new URLSearchParams(location.search),
  server = (() => {
    try {
      const match = parent.location.pathname.match(
        /^\/server\/([a-z0-9-]+)(?:\/|$)/i,
      );
      return match?.[1] ?? q.get("serverUuid") ?? "";
    } catch {
      return "";
    }
  })();
const base = "/api/user/servers/" + encodeURIComponent(server);
const el = (id: string) => document.getElementById(id)!;
const select = (id: string) => el(id) as HTMLSelectElement;
const field = (id: string) => el(id) as HTMLInputElement;
const node = (tag: string, text = "", cls = "") => {
  const n = document.createElement(tag);
  n.textContent = text;
  n.className = cls;
  return n;
};
const languages = ["en", "pl", "de", "es", "fr"];
let lang = 0,
  page = 0,
  result: Result | undefined,
  catalog: Rule[] = [...builtin],
  key = "",
  timer = 0,
  busy = false;
const dict: Record<string, string[]> = {};
for (const row of words.trim().split("\n")) {
  const [key, ...values] = row.trim().split("|");
  dict[key] = values;
}
const t = (id: string) => dict[id][lang];
function local(rule: Rule) {
  const tr: Record<string, Record<string, Partial<Rule>>> = translations;
  return { ...rule, ...tr[languages[lang]]?.[rule.id] };
}
function theme(value: string) {
  document.documentElement.classList.toggle("dark", value === "dark");
}
theme(q.get("__theme") || "light");
window.addEventListener("message", (e) => {
  if (
    e.origin === location.origin &&
    e.source === parent &&
    e.data?.type === "featherpanel-theme"
  )
    theme(e.data.theme);
});
function notice(id: string) {
  clearTimeout(timer);
  el("notice").textContent = t(id);
  timer = window.setTimeout(() => (el("notice").textContent = ""), 6000);
}
function render() {
  const list = el("list"),
    summary = el("summary");
  list.replaceChildren();
  summary.replaceChildren();
  el("exports").hidden = !result;
  el("pages").hidden = true;
  if (!result) {
    list.textContent = t("ready");
    return;
  }
  const { hits, total, loop } = result;
  const bar = node("div", "", "meter");
  summary.append(node("b", t("lines") + " · " + total), bar);
  for (const level of levels) {
    const count = hits
      .filter((h) => h.rule.severity === level)
      .reduce((s, h) => s + h.count, 0);
    const part = node("i", "", level);
    part.style.flex = String(count);
    bar.append(part);
    summary.append(node("span", t(level) + " " + count, "key " + level));
  }
  if (loop) summary.append(node("p", t("loop")));
  const matches = hits.filter(
    (h) =>
      (!select("level").value || select("level").value === h.rule.severity) &&
      [...Object.values(local(h.rule)), ...h.plugins, ...h.context]
        .join(" ")
        .toLowerCase()
        .includes(field("search").value.toLowerCase()),
  );
  if (!matches.length) list.append(node("p", t("empty")));
  const pages = Math.ceil(matches.length / 6);
  page = Math.max(0, Math.min(pages - 1, page));
  el("pages").hidden = pages < 2;
  field("prev").disabled = !page;
  field("next").disabled = page + 1 >= pages;
  el("page").textContent = page + 1 + " / " + pages;
  for (const hit of matches.slice(page * 6, page * 6 + 6)) {
    const r = local(hit.rule),
      card = node("details"),
      head = node("summary");
    head.append(
      node("span", t(r.severity), "key " + r.severity),
      node("b", r.name),
      node("strong", "× " + hit.count),
    );
    card.append(
      head,
      node("p", r.description),
      node("b", t("cause")),
      node("p", r.cause),
      node("b", t("fix")),
      node("p", r.solution),
    );
    if (hit.plugins.length)
      card.append(node("p", t("plugins") + " · " + hit.plugins.join(", ")));
    card.append(
      node(
        "small",
        t("lines") +
          " · " +
          hit.lines.join(", ") +
          (hit.count > 100 ? " …" : ""),
      ),
      node("pre", hit.context.join("\n")),
    );
    list.append(card);
  }
}
function translate() {
  lang = select("lang").selectedIndex;
  document.documentElement.lang = languages[lang];
  document
    .querySelectorAll<HTMLElement>("[data-t]")
    .forEach((n) => (n.textContent = t(n.dataset.t!)));
  for (const id of ["search", "paste", "level", "source", "file"]) {
    const label = t(id === "level" ? "all" : id === "file" ? "import" : id);
    field(id).placeholder = label;
    el(id).setAttribute("aria-label", label);
  }
  const current = select("level").value;
  select("level").replaceChildren(
    new Option(t("all"), ""),
    ...levels.map((l) => new Option(t(l), l)),
  );
  select("level").value = current;
  el("live").textContent = t(socket ? "stop" : "live");
  render();
  historyList();
}
function historyList(save = false) {
  if (!key) return;
  try {
    const days = Number(select("days").value);
    sessionStorage.setItem(key + "-days", String(days));
    const rows: [number, number, number][] = JSON.parse(
      sessionStorage.getItem(key) || "[]",
    );
    if (save && result && days)
      rows.unshift([
        Date.now(),
        result.total,
        result.hits.reduce((sum, h) => sum + h.count, 0),
      ]);
    const recent = rows
      .filter(([stamp]) => stamp > Date.now() - days * 86400000)
      .slice(0, 50);
    sessionStorage.setItem(key, JSON.stringify(recent));
    el("past").replaceChildren(
      ...recent.map(([stamp, total, count]) =>
        node(
          "p",
          new Date(stamp).toLocaleString(languages[lang]) +
            " · " +
            t("lines") +
            " " +
            total +
            " · " +
            t("count") +
            " " +
            count,
        ),
      ),
    );
    el("history").hidden = false;
  } catch {
    el("history").hidden = true;
  }
}
async function request(path: string, method = "GET") {
  if (!/^[a-z0-9-]{1,64}$/i.test(server)) throw Error();
  const res = await fetch(base + path, {
    method,
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
    redirect: "error",
    mode: "same-origin",
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  if (!res.ok) throw Error();
  return res;
}
async function rules() {
  const { data } = await (await request("/loglens/rules")).json();
  if (!/^\d+$/.test(data.userId) || !Array.isArray(data.rules)) throw Error();
  catalog = [...builtin, ...data.rules];
  const next = "loglens:" + server + ":" + data.userId;
  if (next !== key) {
    key = next;
    result = undefined;
    render();
    try {
      select("days").value = sessionStorage.getItem(key + "-days") || "1";
    } catch {
      key = "";
    }
    historyList();
  }
}
async function run(fn: () => Promise<void>) {
  if (busy) return;
  busy = true;
  document.body.classList.add("busy");
  try {
    await fn();
  } catch (e) {
    notice(e instanceof Error && e.message === "limit" ? "limit" : "fail");
  } finally {
    busy = false;
    document.body.classList.remove("busy");
  }
}
async function analyze(stream: ReadableStream<Uint8Array>, save = true) {
  result = await scan(stream, catalog);
  page = 0;
  field("search").value = "";
  select("level").value = "";
  render();
  if (save) {
    historyList(true);
    notice("done");
  }
}
async function listing(dir: string) {
  const { data } = await (
    await request("/files?path=" + encodeURIComponent(dir))
  ).json();
  return (data.contents as { name: string; size: number; type: string }[])
    .filter(
      (f) =>
        f.type !== "directory" &&
        Number.isSafeInteger(f.size) &&
        f.size >= 0 &&
        f.size <= limit &&
        /^[\w-][\w. -]{0,160}\.(log|txt)$/i.test(f.name),
    )
    .map((f) => (dir === "/" ? "" : dir) + "/" + f.name);
}
async function discover() {
  field("read").disabled = field("source").disabled = true;
  select("source").replaceChildren();
  await rules();
  const files = (
    await Promise.allSettled(["/logs", "/crash-reports", "/"].map(listing))
  )
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((p) => !/^\/[^/]+$/.test(p) || /^\/server\.log(\.txt)?$/i.test(p));
  if (!files.length) throw Error();
  files.sort(
    (a, b) =>
      Number(b === "/logs/latest.log") - Number(a === "/logs/latest.log") ||
      b.localeCompare(a),
  );
  select("source").replaceChildren(
    ...files.slice(0, 300).map((p) => new Option(p, p)),
  );
  field("read").disabled = field("source").disabled = false;
  if (files[0] === "/logs/latest.log") await read();
}
async function read() {
  const p = select("source").value;
  if (!p || !(await listing(p.slice(0, p.lastIndexOf("/")) || "/")).includes(p))
    throw Error();
  const res = await request("/file?path=" + encodeURIComponent(p));
  if (!res.body || Number(res.headers.get("content-length")) > limit)
    throw Error("limit");
  await analyze(res.body);
}
let socket: WebSocket | undefined;
function stop() {
  if (!socket) return;
  const ws = socket;
  socket = undefined;
  ws.close();
  el("live").textContent = t("live");
  el("live").setAttribute("aria-pressed", "false");
  for (const id of ["scan", "import", "refresh", "read"])
    field(id).disabled = id === "read" && !select("source").value;
}
async function live() {
  await rules();
  const { data } = await (await request("/jwt", "POST")).json();
  if (new URL(data.connection_string).protocol !== "wss:" || !data.token)
    throw Error();
  const ws = (socket = new WebSocket(data.connection_string));
  let buffer = "",
    dirty = false,
    authenticated = false;
  const clock = setInterval(() => {
    if (socket !== ws) {
      clearInterval(clock);
      return;
    }
    if (!dirty || busy) return;
    dirty = false;
    void run(async () => {
      const update = await scan(new Blob([buffer]).stream(), catalog);
      if (socket === ws) {
        result = update;
        render();
      }
    });
  }, 1500);
  setTimeout(() => {
    if (!authenticated && socket === ws) {
      stop();
      notice("fail");
    }
  }, 10000);
  for (const id of ["scan", "import", "refresh", "read"])
    field(id).disabled = true;
  el("live").textContent = t("stop");
  el("live").setAttribute("aria-pressed", "true");
  ws.onopen = () =>
    ws.send(JSON.stringify({ event: "auth", args: [data.token] }));
  ws.onclose = () => {
    if (socket === ws) {
      stop();
      notice("fail");
    }
  };
  ws.onmessage = (e) => {
    try {
      if (socket !== ws) return;
      const msg = JSON.parse(e.data);
      if (msg.event === "auth success") {
        authenticated = true;
        result = undefined;
        render();
      }
      if (
        [
          "auth_error",
          "auth error",
          "token expired",
          "token expiring",
        ].includes(msg.event)
      )
        throw Error();
      if (
        authenticated &&
        msg.event === "console output" &&
        typeof msg.args?.[0] === "string"
      ) {
        buffer = (buffer + msg.args[0].slice(-8192) + "\n").slice(-131072);
        dirty = true;
      }
    } catch {
      stop();
      notice("fail");
    }
  };
}
function output(format: string) {
  if (!result) return;
  const safe = report(result, builtin);
  const text = [
    "LogLens",
    t("lines") + " " + safe.lines,
    safe.possibleLoop ? t("loop") : "",
    ...safe.findings.map((f) =>
      [
        f.id,
        t(f.severity),
        "×" + f.count,
        t("lines") + " " + f.lines.join(", "),
        f.solution,
      ].join(" · "),
    ),
  ].join("\n\n");
  if (format === "pdf") {
    el("paper").textContent = text;
    window.print();
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([format === "json" ? JSON.stringify(safe, null, 2) : text], {
      type: "text/plain;charset=utf-8",
    }),
  );
  a.download = "loglens." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
select("lang").replaceChildren(
  ...dict.lang.map((name, i) => new Option(name, languages[i])),
);
select("days").replaceChildren(
  ...[0, 1, 7, 30].map((day) => new Option(String(day), String(day))),
);
select("lang").onchange = translate;
select("days").onchange = () => historyList();
el("clear").onclick = () => {
  if (confirm(t("confirm"))) {
    sessionStorage.removeItem(key);
    historyList();
  }
};
el("refresh").onclick = () => run(discover);
el("read").onclick = () => run(read);
el("live").onclick = () => (socket ? stop() : run(live));
window.addEventListener("pagehide", stop);
el("scan").onclick = () =>
  run(async () => {
    const text = field("paste").value;
    if (!text.trim()) throw Error();
    await analyze(new Blob([text]).stream());
  });
el("import").onclick = () => field("file").click();
field("file").onchange = () =>
  run(async () => {
    const file = field("file").files?.[0];
    field("file").value = "";
    if (!file || !file.size || !/\.(txt|log)$/i.test(file.name)) throw Error();
    if (file.size > limit) throw Error("limit");
    await analyze(file.stream());
  });
for (const id of ["json", "txt", "pdf"]) el(id).onclick = () => output(id);
el("search").oninput = select("level").onchange = () => {
  page = 0;
  render();
};
el("prev").onclick = () => {
  page--;
  render();
};
el("next").onclick = () => {
  page++;
  render();
};
translate();
if (server) void run(discover);
else for (const id of ["live", "refresh"]) field(id).disabled = true;
