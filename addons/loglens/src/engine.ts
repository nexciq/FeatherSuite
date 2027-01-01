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
}
export async function scan(stream: ReadableStream<Uint8Array>, rules: Rule[]) {
  const groups = new Map<string, Hit>();
  const catalog = rules.map((rule) => ({
    rule,
    needle: rule.pattern.toLowerCase(),
  }));
  let total = 0,
    size = 0,
    tail = "",
    last = "",
    starts = 0,
    failures = 0;
  let pending: Hit[] = [];
  const started = performance.now();
  function line(raw: string) {
    if (++total > 200000 || raw.length > 65536) throw Error("limit");
    const text = raw.replace(/\x1b\[[0-9;]*m/g, "").replace(/\r$/, "");
    const lower = text.toLowerCase();
    const snippet = total + "  " + text.slice(0, 320);
    for (const hit of pending) hit.context.push(snippet);
    pending = [];
    if (lower.includes("starting minecraft server version")) starts++;
    if (
      /encountered an unexpected exception|crash report has been saved|failed to start the minecraft server/i.test(
        text,
      )
    )
      failures++;
    for (const { rule, needle } of catalog) {
      if (!lower.includes(needle)) continue;
      let hit = groups.get(rule.id);
      if (!hit) {
        hit = {
          rule,
          count: 0,
          lines: [],
          context: [last, snippet].filter(Boolean),
          plugins: [],
        };
        groups.set(rule.id, hit);
        pending.push(hit);
      }
      hit.count++;
      if (hit.lines.length < 100) hit.lines.push(total);
      if (hit.plugins.length < 8) {
        const plugin =
          /(?:enabling |loading |plugin ['"]?|plugins[/\\])([\w.-]{2,80})/i.exec(
            text,
          )?.[1];
        if (plugin && !hit.plugins.includes(plugin)) hit.plugins.push(plugin);
      }
    }
    last = snippet;
  }
  const reader = stream.getReader(),
    decoder = new TextDecoder("utf-8", { fatal: true });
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
        if (pos % 262144 === 0)
          await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    tail += decoder.decode();
    if (tail) line(tail);
  } finally {
    void reader.cancel().catch(() => {});
  }
  return {
    total,
    loop: starts >= 3 && failures >= 2,
    hits: [...groups.values()].sort(
      (a, b) =>
        levels.indexOf(a.rule.severity) - levels.indexOf(b.rule.severity) ||
        b.count - a.count,
    ),
  };
}
export type Result = Awaited<ReturnType<typeof scan>>;
// Export only trusted catalog metadata and numeric evidence. Never serialize excerpts or administrator text.
export function report(result: Result, builtins: Rule[]) {
  return {
    lines: result.total,
    possibleLoop: result.loop,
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
