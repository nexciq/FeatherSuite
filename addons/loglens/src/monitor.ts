import type { Result } from "./engine";
export type AlertKind = "loop" | "spike" | "new";
export class Monitor {
  private buckets = new Map<number, number>();
  private seen = new Set<string>();
  private last = -Infinity;
  private loop = false;
  reset() {
    this.buckets.clear();
    this.seen.clear();
    this.last = -Infinity;
    this.loop = false;
  }
  values(now: number) {
    const minute = Math.floor(now / 60000);
    return Array.from(
      { length: 15 },
      (_, i) => this.buckets.get(minute - 14 + i) ?? 0,
    );
  }
  record(
    delta: Result,
    windowLoop: boolean,
    now: number,
  ): AlertKind | undefined {
    const minute = Math.floor(now / 60000);
    for (const key of this.buckets.keys())
      if (key < minute - 14) this.buckets.delete(key);
    const hits = delta.hits.filter((h) =>
      ["critical", "error"].includes(h.rule.severity),
    );
    const count = hits.reduce((sum, h) => sum + h.count, 0);
    const fresh = hits.some((h) => !this.seen.has(h.rule.id));
    hits.forEach((h) => this.seen.add(h.rule.id));
    const prev = this.buckets.get(minute) ?? 0;
    this.buckets.set(minute, prev + count);
    const baseline =
      this.values(now)
        .slice(-6, -1)
        .reduce((a, b) => a + b, 0) / 5;
    const threshold = Math.max(10, Math.ceil(baseline * 3));
    const kind =
      windowLoop && !this.loop
        ? "loop"
        : prev < threshold && prev + count >= threshold
          ? "spike"
          : fresh
            ? "new"
            : undefined;
    this.loop = windowLoop;
    if (!kind || now - this.last < 60000) return;
    this.last = now;
    return kind;
  }
}
// Time-of-day grouping deliberately does not infer a day or timezone.
export function concurrent(rows: { server: string; result: Result }[]) {
  const minutes = new Map<string, Map<string, Set<string>>>();
  for (const { server, result } of rows) {
    const important = new Set(
      result.hits
        .filter((h) => ["critical", "error"].includes(h.rule.severity))
        .map((h) => h.rule.id),
    );
    for (const event of result.timeline) {
      if (!event.time || !important.has(event.id)) continue;
      const minute = event.time.slice(0, 5);
      const servers = minutes.get(minute) ?? new Map<string, Set<string>>();
      const ids = servers.get(server) ?? new Set<string>();
      ids.add(event.id);
      servers.set(server, ids);
      minutes.set(minute, servers);
    }
  }
  return [...minutes]
    .filter(([, servers]) => servers.size > 1)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30);
}
