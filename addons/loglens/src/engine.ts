export const limit = 8 * 1024 * 1024;
export const levels = ["critical", "error", "warning", "information"];
export interface Rule {
  id: string;
  name: string;
  severity: string;
  pattern: string;
  description: string;
  cause: string;
  solution: string;
}
export interface Hit {
  rule: Rule;
  count: number;
  lines: number[];
  context: string[];
  plugins: string[];
  evidence: number;
}
interface Trace {
  line: number;
  count: number;
  frames: string[];
  cause: string;
}
interface Plugin {
  name: string;
  issues: string[];
  conflict: boolean;
}
interface Event {
  line: number;
  time: string;
  id: string;
}

// A conservative display helper only. Never rely on masking for persisted or shared reports.
export function mask(text: string): string {
  return text
    .replace(/\x1b\[[0-9;]*m/g, "")
    .replace(/\b(?:https?|wss?|jdbc|mysql|redis|mongodb):\S+/gi, "[URL]")
    .replace(
      /\b(?:password|passwd|passphrase|rcon\.password|pwd|token|access[_-]?token|refresh[_-]?token|api[_-]?key|secret|authorization|cookie|session|signature|webhook|username|uuid)["']?\s*[:=]\s*[^\r\n]*/gi,
      "[REDACTED]",
    )
    .replace(
      /\b(?:bearer\s+\S+|(?:gh[pousr]_|github_pat_|sk-)[\w-]{12,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/gi,
      "[TOKEN]",
    )
    .replace(
      /(?:^|\s)\/(?:login|register|changepassword|l|reg)\s+[^\r\n]*/gi,
      " [REDACTED]",
    )
    .replace(/(?<![^\s<>@])[^\s<>@]+@[^\s<>@]+/g, "[EMAIL]")
    .replace(
      /\b[\da-f]{8}-?[\da-f]{4}-?[\da-f]{4}-?[\da-f]{4}-?[\da-f]{12}\b/gi,
      "[UUID]",
    )
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, "[IP]")
    .replace(
      /(?:\[[\da-f:]{2,45}\](?::\d+)?|(?:[\da-f]{0,4}:){2,7}[\da-f]{0,4})/gi,
      (value) =>
        value.includes("::") || value.split(":").length > 3 ? "[IP]" : value,
    )
    .replace(/((?:\/home\/|\/Users\/|\\Users\\))[^/\\\s]+/gi, "$1[USER]")
    .replace(
      /(UUID of player |[Aa]ccess denied for user ['"]?|\bplayer )\w{1,32}\b/gi,
      "$1[PLAYER]",
    )
    .replace(
      /\b\w{1,16}(?=\s+(?:joined the game|left the game|lost connection|issued server command)|\[\/\[IP\]\])/gi,
      "[PLAYER]",
    )
    .replace(/<[\w.-]{1,32}>[^\r\n]*/g, "[CHAT]");
}

// Score the log sample, not the underlying machine. One penalty per affected line,
// using its highest severity. Repeated symptoms saturate at the category cap.
function health(counts: Record<string, number>, loop: boolean) {
  const deductions: Record<string, number> = {
    loop: loop ? 20 : 0,
    critical: 0,
    error: 0,
    warning: 0,
    information: 0,
  };
  let score = 100 - deductions.loop;
  for (const [severity, weight, cap] of [
    ["critical", 25, 75],
    ["error", 10, 40],
    ["warning", 3, 15],
  ] as const) {
    const value = Math.min(score, cap, counts[severity] * weight);
    deductions[severity] = value;
    score -= value;
  }
  return { score, deductions };
}
function detectVersions(
  text: string,
  versions: { minecraft: string; java: string; engine: string },
) {
  const mc =
    /(?:Starting minecraft server version |Minecraft Version:\s*|Loading Minecraft |\bMC:\s*|for Minecraft )([\d.]{3,18}(?:-(?:pre|rc)\d+)?)/i.exec(
      text,
    );
  if (mc) versions.minecraft = mc[1];
  const java =
    /\b(?:Running Java |Java(?: runtime)? version[: ]+|Java:\s+|JVM identified as [\w .-]{0,40} - )[\s"']*([\d][\d._+\-]{0,30})/i.exec(
      text,
    );
  if (java) versions.java = java[1];
  const engine =
    /(?:\b(?:This server is running|Starting|Booting up|Running|Loading|with|powered by|Server brand:)\s+|\[)(NeoForge|Forge|Fabric(?: Loader)?|Paper|Spigot|Purpur|Velocity|BungeeCord|Waterfall|Vanilla)\b(?:[ :/-]+(?:version |v|git-)?([0-9][\w.+-]{0,45}))?/i.exec(
      text,
    );
  if (engine) versions.engine = engine[1] + (engine[2] ? " " + engine[2] : "");
}

function hints(text: string) {
  const named =
    /(?:\b(?:enabling|disabling|plugin:?)\s+['"]?|plugins[/\\])([\w.-]{2,80})/i.exec(
      text,
    )?.[1];
  const conflict =
    /(?:ambiguous plugin name|duplicate plugins?|plugin conflict|conflicts? with|incompatible with)\b/i.test(
      text,
    );
  const names = new Set<string>();
  function add(name?: string) {
    if (
      name &&
      !/^(?:name|conflict|from|plugins?|with|in|is|was|the|manager|version)$/i.test(
        name,
      )
    )
      names.add(name.replace(/\.jar$/i, ""));
  }
  add(named);
  if (conflict) {
    for (const m of text.matchAll(
      /(?:plugins[/\\]|\b(?:conflicts? with|incompatible with|plugin name|duplicate plugin)[: ]+['"]?)([\w.-]{2,80})/gi,
    )) {
      add(m[1]);
      if (names.size >= 8) break;
    }
    add(
      /(?:^|\s)([\w.-]{2,80}) (?:conflicts? with|is incompatible with)/i.exec(
        text,
      )?.[1],
    );
  }
  return { conflict, names: [...names] };
}

export async function scan(stream: ReadableStream<Uint8Array>, rules: Rule[]) {
  const groups = new Map<string, Hit>();
  const catalog = rules.map((rule) => ({
    rule,
    needle: rule.pattern.toLowerCase(),
  }));
  const versions = { minecraft: "", java: "", engine: "" };
  const timeline: Event[] = [];
  const plugins = new Map<string, Plugin>();
  const traces = new Map<string, Trace>();
  const counts: Record<string, number> = { critical: 0, error: 0, warning: 0 };
  let total = 0,
    size = 0,
    tail = "",
    last = "",
    starts = 0,
    failures = 0,
    failed = false;
  let pending: Hit[] = [];
  let trace: Trace | undefined,
    firstFrame = "",
    pluginHint: string[] = [],
    hintLine = 0;
  let depth = 0,
    outer = "";
  const started = performance.now();
  function finishTrace() {
    if (!trace) return;
    const key = trace.cause + "|" + firstFrame + "|" + outer;
    const existing = traces.get(key);
    if (existing) existing.count++;
    else if (traces.size < 32) traces.set(key, trace);
    trace = undefined;
    firstFrame = "";
    depth = 0;
    outer = "";
  }
  function line(raw: string) {
    if (++total > 200000 || raw.length > 65536) throw Error("limit");
    const text = raw.replace(/\x1b\[[0-9;]*m/g, "").replace(/\r$/, "");
    const lower = text.toLowerCase();
    const snippet = total + "  " + text.slice(0, 320);
    for (const hit of pending) hit.context.push(snippet);
    pending = [];
    if (lower.includes("starting minecraft server version")) {
      starts++;
      failed = false;
    }
    if (
      !failed &&
      starts &&
      /encountered an unexpected exception|crash report has been saved|failed to start the minecraft server/i.test(
        text,
      )
    ) {
      failures++;
      failed = true;
    }
    const header = text.slice(0, 1024);
    detectVersions(header, versions);
    const nested =
      /^\s*(?:\[[^\]]{1,80}\]\s*){0,3}(?:Caused by:|Suppressed:)/i.test(header);
    const frame =
      /^\s*(?:\[[^\]]{1,80}\]\s*){0,3}(?:at\s+([\w.$/<>-]+)\(|\.\.\. \d+ (?:more|common frames omitted))/.exec(
        header,
      );
    const exception =
      /\b([\w.$]{1,160}(?:Exception|Error|Throwable))(?=[:\s]|$)/.exec(
        header,
      )?.[1];
    if (!nested && !frame) finishTrace();
    if (nested && header.includes("Caused by:")) depth++;
    if (!trace && (exception || nested)) {
      outer = exception ?? "";
      trace = {
        line: total,
        count: 1,
        frames: [snippet],
        cause: exception ?? "",
      };
    } else if (trace) {
      if (trace.frames.length < 128) trace.frames.push(snippet);
      if (nested && exception && !header.includes("Suppressed:")) {
        trace.cause = exception;
        firstFrame = "";
      }
      if (frame?.[1] && !firstFrame) firstFrame = frame[1];
    }
    const { names, conflict } = hints(header);
    if (names.length) {
      pluginHint = names;
      hintLine = total;
    } else if ((!frame && !nested && !exception) || total - hintLine > 32)
      pluginHint = [];
    const related: Plugin[] = [];
    for (const name of pluginHint) {
      const key = name.toLowerCase();
      const plugin =
        plugins.get(key) ?? ({ name, issues: [], conflict: false } as Plugin);
      if (plugins.size >= 128 && !plugins.has(key)) continue;
      plugin.conflict ||= conflict;
      plugins.set(key, plugin);
      related.push(plugin);
    }
    let highest = 3;
    for (const { rule, needle } of catalog) {
      if (!lower.includes(needle)) continue;
      const rank = levels.indexOf(rule.severity);
      if (rank >= 0) highest = Math.min(highest, rank);
      let hit = groups.get(rule.id);
      if (!hit) {
        hit = {
          rule,
          count: 0,
          lines: [],
          context: [last, snippet].filter(Boolean),
          plugins: [],
          evidence: 0,
        };
        groups.set(rule.id, hit);
        pending.push(hit);
      }
      hit.count++;
      if (hit.lines.length < 100) hit.lines.push(total);
      for (const plugin of related) {
        if (!plugin.issues.includes(rule.id)) plugin.issues.push(rule.id);
        if (hit.plugins.length < 8 && !hit.plugins.includes(plugin.name))
          hit.plugins.push(plugin.name);
      }
      if (timeline.length < 512)
        timeline.push({
          line: total,
          time: /\b\d{2}:\d{2}:\d{2}\b/.exec(header)?.[0] ?? "",
          id: rule.id,
        });
      // Diagnostic ranking, not a probability. Prefer specific errors and nested causes over wrappers.
      const base = [60, 50, 20, 0][rank] ?? 0;
      const specificity = Math.min(12, Math.floor(needle.length / 3));
      const wrapper = [
        "load",
        "enable",
        "startup",
        "report",
        "invalid",
        "oom",
        "bind",
        "mods",
      ].includes(rule.id);
      const causal = nested && header.includes("Caused by:") && rank < 2;
      hit.evidence = Math.max(
        hit.evidence,
        Math.min(
          100,
          base +
            specificity +
            (causal ? 20 + Math.min(depth, 5) * 5 : 0) +
            (related.length ? 3 : 0) -
            (wrapper ? 10 : 0),
        ),
      );
    }
    if (highest < 3) counts[levels[highest]]++;
    last = snippet;
  }
  const reader = stream.getReader(),
    decoder = new TextDecoder("utf-8", { fatal: true });
  let nextYield = started + 12;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.length) > limit) throw Error("limit");
      for (let pos = 0; pos < value.length; pos += 32768) {
        const part =
          tail +
          decoder.decode(value.subarray(pos, pos + 32768), { stream: true });
        if (part.includes("\0")) throw Error("binary");
        const lines = part.split("\n");
        tail = lines.pop()!;
        if (tail.length > 65536) throw Error("limit");
        for (const s of lines) line(s);
        if (performance.now() - started > 12000) throw Error("limit");
        if (performance.now() >= nextYield) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          nextYield = performance.now() + 12;
        }
      }
    }
    tail += decoder.decode();
    if (tail) line(tail);
    finishTrace();
  } finally {
    void reader.cancel().catch(() => {});
  }
  const hits = [...groups.values()].sort(
    (a, b) =>
      levels.indexOf(a.rule.severity) - levels.indexOf(b.rule.severity) ||
      b.count - a.count,
  );
  const loop = starts >= 3 && failures >= 2;
  const root = hits
    .filter((hit) => hit.rule.severity !== "information")
    .sort(
      (a, b) =>
        b.evidence - a.evidence || b.count - a.count || a.lines[0] - b.lines[0],
    )
    .at(0);
  return {
    total,
    loop,
    hits,
    versions,
    timeline,
    health: health(counts, loop),
    root,
    plugins: [...plugins.values()],
    traces: [...traces.values()],
  };
}
export type Result = Awaited<ReturnType<typeof scan>>;

// Match shared symptoms by exact ID. Distinct server labels are required.
// Co-occurrence alone proves neither clock alignment nor a common root cause.
export function correlate(servers: { server: string; result: Result }[]) {
  const shared = new Map<
    string,
    { id: string; servers: string[]; count: number }
  >();
  for (const { server, result } of servers) {
    for (const { rule, count } of result.hits) {
      if (rule.severity === "information") continue;
      const item =
        shared.get(rule.id) ??
        ({ id: rule.id, servers: [], count: 0 } as {
          id: string;
          servers: string[];
          count: number;
        });
      if (!item.servers.includes(server)) {
        item.count += count;
        item.servers.push(server);
        shared.set(rule.id, item);
      }
    }
  }
  return [...shared.values()]
    .filter((item) => item.servers.length > 1)
    .sort((a, b) => b.servers.length - a.servers.length || b.count - a.count);
}

// Export only trusted catalog metadata and numeric evidence. Never serialize excerpts or administrator text.
export function report(result: Result, builtins: Rule[]) {
  return {
    lines: result.total,
    possibleLoop: result.loop,
    score: result.health.score,
    deductions: result.health.deductions,
    root: result.root
      ? builtins.includes(result.root.rule)
        ? result.root.rule.id
        : "custom"
      : null,
    findings: result.hits.map(({ rule, count, lines }) => {
      const safe = builtins.find((item) => item === rule);
      return {
        id: safe?.id ?? "custom",
        severity: levels.includes(rule.severity) ? rule.severity : "unknown",
        count,
        lines,
        solution: safe?.solution,
      };
    }),
  };
}
