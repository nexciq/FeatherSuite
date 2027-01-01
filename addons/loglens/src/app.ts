import { Monitor, concurrent } from "./monitor";
import {
  mask,
  correlate,
  scan,
  report,
  levels,
  limit,
  type Rule,
  type Result,
} from "./engine";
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
  el("insights").replaceChildren();
  el("investigate").hidden = true;
  el("investigate").replaceChildren();
  el("comparison").replaceChildren();
  summary.replaceChildren();
  el("exports").hidden = !result;
  el("pages").hidden = true;
  if (!result) {
    list.textContent = t("ready");
    return;
  }
  overview(result);
  if (inspected) el("insights").prepend(node("b", display(inspected)));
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
      [
        ...Object.values(local(h.rule)),
        ...h.plugins.map(display),
        ...h.context.map(display),
      ]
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
      card.append(
        node("p", t("plugins") + " · " + display(hit.plugins.join(", "))),
      );
    card.append(
      node(
        "small",
        t("lines") +
          " · " +
          hit.lines.join(", ") +
          (hit.count > 100 ? " …" : ""),
      ),
      node("pre", display(hit.context.join("\n"))),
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
  renderNet();
}
async function request(path: string, method = "GET", target = server) {
  if (!/^[a-z0-9-]{1,64}$/i.test(target)) throw Error();
  const res = await fetch(
    "/api/user/servers/" + encodeURIComponent(target) + path,
    {
      method,
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
      redirect: "error",
      mode: "same-origin",
      headers: { "X-Requested-With": "XMLHttpRequest" },
    },
  );
  if (!res.ok) throw Error();
  return res;
}
async function rules() {
  const { data } = await (await request("/loglens/rules")).json();
  if (!/^\d+$/.test(data.userId) || !Array.isArray(data.rules)) throw Error();
  catalog = [...builtin, ...data.rules];
  el("network").hidden = false;
  el("discordLabel").hidden = !data.alerts;
  if (!data.alerts) field("discord").checked = false;
  const next = "loglens:v2:" + server + ":" + data.userId;
  if (next !== key) {
    networkRows = [];
    renderNet();
    el("choices").replaceChildren();
    key = next;
    result = undefined;
    render();
    try {
      select("days").value = localStorage.getItem(key + "-days") || "1";
    } catch {
      el("history").hidden = true;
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
  inspected = "";
  page = 0;
  field("search").value = "";
  select("level").value = "";
  render();
  if (save) {
    historyList(true);
    notice("done");
  }
}
async function listing(dir: string, target = server) {
  const { data } = await (
    await request("/files?path=" + encodeURIComponent(dir), "GET", target)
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
    await Promise.allSettled(
      ["/logs", "/crash-reports", "/"].map((dir) => listing(dir)),
    )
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
let socket: WebSocket | undefined,
  retries = 0,
  retryTimer = 0,
  liveEpoch = 0;
function reconnect() {
  if (!socket) return;
  const epoch = liveEpoch;
  const closed = socket;
  closed.onclose = null;
  closed.onmessage = null;
  closed.close();
  if (retries >= 3) {
    stop();
    notice("fail");
    return;
  }
  notice("retry");
  retryTimer = window.setTimeout(
    () => {
      if (epoch !== liveEpoch) return;
      void live().catch(() => {
        if (epoch === liveEpoch) reconnect();
      });
    },
    2000 * 2 ** retries++,
  );
}
function stop() {
  liveEpoch++;
  clearTimeout(retryTimer);
  retries = 0;
  el("monitor").hidden = true;
  monitor.reset();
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
  const epoch = liveEpoch;
  await rules();
  const { data } = await (await request("/jwt", "POST")).json();
  if (epoch !== liveEpoch) return;
  if (new URL(data.connection_string).protocol !== "wss:" || !data.token)
    throw Error();
  const ws = (socket = new WebSocket(data.connection_string));
  let buffer = "",
    delta = "",
    dirty = false,
    authenticated = false;
  const clock = setInterval(() => {
    if (socket !== ws || ws.readyState >= 2) {
      clearInterval(clock);
      return;
    }
    chart();
    if (!dirty || busy) return;
    dirty = false;
    void run(async () => {
      const incoming = delta;
      delta = "";
      const snapshot = buffer;
      const update = await scan(new Blob([snapshot]).stream(), catalog);
      const batch = await scan(new Blob([incoming]).stream(), catalog);
      if (socket === ws) {
        const alert = monitor.record(batch, update.loop, Date.now());
        chart();
        if (alert) {
          notice(alert);
          if (field("discord").checked && !el("discordLabel").hidden)
            void request("/loglens/alert?kind=" + alert, "POST").catch(() =>
              notice("delivery"),
            );
        }
        inspected = "";
        result = update;
        render();
      }
    });
  }, 1500);
  setTimeout(() => {
    if (!authenticated && socket === ws && ws.readyState < 2) {
      reconnect();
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
      reconnect();
    }
  };
  ws.onmessage = (e) => {
    try {
      if (socket !== ws) return;
      const msg = JSON.parse(e.data);
      if (msg.event === "auth success") {
        authenticated = true;
        setTimeout(() => {
          if (socket === ws && ws.readyState === 1) retries = 0;
        }, 30000);
        result = undefined;
        render();
      }
      if (msg.event === "token expired" || msg.event === "token expiring") {
        reconnect();
        return;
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
        delta = (delta + msg.args[0].slice(-8192) + "\n").slice(-131072);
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
    const paper = el("paper");
    paper.replaceChildren(
      node("h1", "LogLens · " + safe.score + "/100"),
      node(
        "p",
        t("lines") +
          " " +
          safe.lines +
          " · " +
          new Date().toLocaleDateString(languages[lang]),
      ),
    );
    if (safe.possibleLoop) paper.append(node("b", t("loop")));
    for (const f of safe.findings) {
      const section = node("section");
      const rule = builtin.find((r) => r.id === f.id);
      section.append(
        node(
          "h2",
          t(f.severity) +
            " · " +
            (rule ? local(rule).name : f.id) +
            " × " +
            f.count,
        ),
        node("p", t("lines") + " " + f.lines.join(", ")),
      );
      if (rule)
        section.append(node("b", t("fix")), node("p", local(rule).solution));
      paper.append(section);
    }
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
try {
  const locale = localStorage.getItem("locale")?.toLowerCase().split(/[-_]/)[0];
  if (locale && languages.includes(locale)) select("lang").value = locale;
} catch {
  // Storage may be unavailable in a sandboxed demo.
}
select("days").replaceChildren(
  ...[0, 1, 7, 30].map((day) => new Option(String(day), String(day))),
);
select("lang").onchange = translate;
function refreshRetention() {
  historyList();
  networkRows = [];
  renderNet();
}
select("days").onchange = refreshRetention;
el("clear").onclick = () => {
  if (confirm(t("confirm"))) {
    localStorage.removeItem(key);
    refreshRetention();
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
function initialize() {
  translate();
  if (server) void run(discover);
  else for (const id of ["live", "refresh"]) field(id).disabled = true;
}
function display(value: string) {
  return field("privacy").checked ? mask(value) : value;
}
function label(id: string) {
  const r = catalog.find((rule) => rule.id === id);
  return r ? local(r).name : id;
}
function overview(res: Result) {
  const { health, root, versions, plugins, timeline, traces } = res;
  const add = (name: string, value: string, sub: string) => {
    const tile = node("div", "", "tile");
    tile.append(node("b", name), node("strong", value), node("small", sub));
    el("insights").append(tile);
  };
  const losses = Object.entries(health.deductions)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => t(id === "loop" ? "loopShort" : id) + " −" + n);
  add(
    t("health"),
    res.total ? health.score + " / 100" : "—",
    losses.length
      ? t("deduct") + " · " + losses.join(" · ")
      : t("lines") + " · " + res.total,
  );
  const version = [
    versions.engine,
    versions.minecraft ? "Minecraft " + versions.minecraft : "",
    versions.java ? "Java " + versions.java : "",
  ]
    .filter(Boolean)
    .join(" · ");
  add(
    t("root"),
    root ? local(root.rule).name : t("empty"),
    [root ? t("evidence") + " " + root.evidence : "", display(version)]
      .filter(Boolean)
      .join(" · "),
  );
  const pane = el("investigate");
  function block(name: string, rows: string[]) {
    if (rows.length) {
      pane.hidden = false;
      pane.append(node("h2", t(name)), node("pre", rows.join("\n")));
    }
  }
  block(
    "plugins",
    plugins.map(
      (p) =>
        display(p.name) +
        " · " +
        (p.conflict ? t("conflict") + " · " : "") +
        p.issues.map(label).join(", "),
    ),
  );
  block(
    "trace",
    traces.map(
      (tr) =>
        "#" +
        tr.line +
        " × " +
        tr.count +
        " " +
        display(tr.cause) +
        "\n" +
        display(tr.frames.join("\n")),
    ),
  );
  block(
    "timeline",
    timeline.map(
      (e) => "#" + e.line + "  " + display(e.time) + "  " + label(e.id),
    ),
  );
}
type Snapshot = {
  time: number;
  lines: number;
  score: number;
  counts: Record<string, number>;
};
function snapshot(res: Result): Snapshot {
  const counts: Record<string, number> = {};
  for (const f of report(res, builtin).findings)
    counts[f.id] = (counts[f.id] ?? 0) + f.count;
  return {
    time: Date.now(),
    lines: res.total,
    score: res.health.score,
    counts,
  };
}
function historyList(save = false) {
  if (!key) return;
  try {
    const days = Number(select("days").value);
    localStorage.setItem(key + "-days", String(days));
    const rows: Snapshot[] = JSON.parse(localStorage.getItem(key) || "[]");
    if (save && result && days) rows.unshift(snapshot(result));
    const recent = rows
      .filter((s) => s.time > Date.now() - days * 86400000)
      .slice(0, 50);
    localStorage.setItem(key, JSON.stringify(recent));
    el("comparison").replaceChildren();
    el("past").replaceChildren(
      ...recent.map((s) => {
        const row = node(
          "p",
          new Date(s.time).toLocaleString(languages[lang]) +
            " · " +
            t("lines") +
            " " +
            s.lines +
            " · " +
            s.score +
            "/100",
          "row",
        );
        const compare = node("button", t("compare")) as HTMLButtonElement;
        compare.onclick = () => {
          if (!result) {
            notice("ready");
            return;
          }
          const current = snapshot(result);
          const delta = [
            ...new Set([
              ...Object.keys(current.counts),
              ...Object.keys(s.counts),
            ]),
          ].flatMap((id) => {
            const change = (current.counts[id] ?? 0) - (s.counts[id] ?? 0);
            return change
              ? [label(id) + " " + (change > 0 ? "+" : "") + change]
              : [];
          });
          el("comparison").textContent =
            t("health") +
            " " +
            s.score +
            " → " +
            current.score +
            " · " +
            t("change") +
            " · " +
            (delta.join(" / ") || "0");
        };
        row.append(compare);
        return row;
      }),
    );
    el("history").hidden = false;
  } catch {
    el("history").hidden = true;
  }
}
const monitor = new Monitor();
function chart() {
  const values = monitor.values(Date.now()),
    max = Math.max(...values, 1);
  const bar = node("div", "", "chart");
  for (const n of values) {
    const b = node("i");
    b.style.height = (n / max) * 100 + "%";
    b.title = String(n);
    bar.append(b);
  }
  el("monitor").replaceChildren(
    node("b", t("rate")),
    bar,
    node("small", values.join(" · ")),
  );
  el("monitor").hidden = false;
}
async function loadServers() {
  const response = await fetch("/api/user/servers?limit=100", {
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
    redirect: "error",
    mode: "same-origin",
  });
  if (!response.ok) throw Error();
  const { data } = await response.json();
  const choices = el("choices");
  choices.replaceChildren();
  for (const s of data.servers.slice(0, 100)) {
    if (!/^[a-z0-9-]{1,64}$/i.test(s.uuidShort)) continue;
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = s.uuidShort;
    box.checked = box.value === server;
    const name = node("label");
    name.append(box, document.createTextNode(" " + s.name));
    choices.append(name);
  }
  el("picker").hidden = false;
}
let inspected = "";
let networkRows: { server: string; result?: Result; history?: Snapshot[] }[] =
  [];
function renderNet() {
  const box = el("networkResults");
  box.replaceChildren();
  const success: { server: string; result: Result }[] = [];
  for (const item of networkRows) {
    const res = item.result;
    const row = node(
      "p",
      display(item.server) +
        " · " +
        (res
          ? res.health.score +
            "/100 · " +
            (res.root ? local(res.root.rule).name : t("empty"))
          : t("fail")),
      "row",
    );
    if (res) {
      success.push({ server: item.server, result: res });
      const inspect = node("button", t("inspect"));
      inspect.onclick = () => {
        stop();
        inspected = item.server;
        result = res;
        page = 0;
        select("level").value = "";
        field("search").value = "";
        render();

        el("insights").scrollIntoView();
      };
      row.append(inspect);
    }
    box.append(row);
    if (item.history?.length) {
      const previous = node("details");
      previous.append(
        node("summary", t("history") + " · " + item.history.length),
      );
      for (const entry of item.history) {
        previous.append(
          node(
            "p",
            [
              new Date(entry.time).toLocaleString(languages[lang]),
              entry.score + "/100",
              ...Object.entries(entry.counts).map(
                ([id, n]) => label(id) + " × " + n,
              ),
            ].join(" · "),
          ),
        );
      }
      box.append(previous);
    }
  }
  if (success.length > 1) {
    const related = success.flatMap(({ server, result }) =>
      result.hits
        .filter((h) =>
          /^(velocity-|bungee-|proxy-|forward$|online$|refused$|timeout$|dns$|route$|redis$|sql$|jdbc$|mysql$)/.test(
            h.rule.id,
          ),
        )
        .map(
          (h) => display(server) + " · " + local(h.rule).name + " × " + h.count,
        ),
    );
    if (related.length) {
      box.append(node("b", t("link")), node("pre", related.join("\n")));
    }
    const same = concurrent(success);
    if (same.length) {
      box.append(
        node("b", t("near")),
        node(
          "pre",
          same
            .map(
              ([minute, servers]) =>
                minute +
                " · " +
                [...servers]
                  .map(
                    ([name, ids]) =>
                      display(name) + " — " + [...ids].map(label).join(", "),
                  )
                  .join(" / "),
            )
            .join("\n"),
        ),
      );
    }
    box.append(node("b", t("common")));
    const groups = correlate(success);
    if (!groups.length) box.append(node("p", t("empty")));
    for (const group of groups)
      box.append(
        node(
          "p",
          label(group.id) +
            " × " +
            group.count +
            " · " +
            display(group.servers.join(", ")),
        ),
      );
  }
}
async function networkScan() {
  const selected = Array.from(
    document.querySelectorAll<HTMLInputElement>("#choices input:checked"),
  );
  if (!selected.length || selected.length > 8) {
    notice("choose");
    return;
  }
  stop();
  networkRows = [];
  renderNet();
  for (const box of selected) {
    const id = box.value;
    if (!/^[a-z0-9-]{1,64}$/i.test(id)) throw Error();
    const server =
      (box.parentElement?.textContent?.trim() || "") + " [" + id + "]";
    try {
      const context = await (await request("/loglens/rules", "GET", id)).json();
      if (!key.endsWith(":" + context.data.userId)) throw Error();
      const files = await listing("/logs", id);
      if (!files.includes("/logs/latest.log")) throw Error();
      const res = await request("/file?path=%2Flogs%2Flatest.log", "GET", id);
      if (!res.body || Number(res.headers.get("content-length")) > limit)
        throw Error();
      const value = await scan(res.body, catalog);
      const item: (typeof networkRows)[number] = { server, result: value };
      networkRows.push(item);
      const targetKey = "loglens:v2:" + id + ":" + context.data.userId;
      {
        try {
          const days = Number(localStorage.getItem(targetKey + "-days") ?? 1);
          if ([1, 7, 30].includes(days)) {
            const rows: Snapshot[] = JSON.parse(
              localStorage.getItem(targetKey) || "[]",
            );
            item.history = [
              snapshot(value),
              ...rows.filter((r) => r.time > Date.now() - days * 86400000),
            ].slice(0, 50);
            localStorage.setItem(targetKey, JSON.stringify(item.history));
            if (targetKey === key) historyList();
          }
        } catch {
          /* Storage is optional. */
        }
      }
    } catch {
      networkRows.push({ server });
    }
    renderNet();
  }
}
el("servers").onclick = () => run(loadServers);
el("scanNet").onclick = () => run(networkScan);
field("privacy").onchange = () => {
  render();
  renderNet();
};

initialize();
