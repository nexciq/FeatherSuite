import { Monitor, concurrent } from "../addons/loglens/src/monitor.ts";
import assert from "node:assert/strict";
const batch = (id, count) => ({
  hits: [{ count, rule: { id, severity: "error" } }],
  timeline: [{ time: "12:00:33", id }],
});
const m = new Monitor();
assert.equal(m.record(batch("sql", 1), false, 0), "new");
assert.equal(m.record(batch("redis", 1), false, 500), undefined);
assert.equal(m.record(batch("sql", 11), false, 60000), "spike");
assert.deepEqual(m.values(61000).slice(-2), [2, 11]);
assert.equal(m.record(batch("sql", 1), true, 120000), "loop");
assert.equal(m.record(batch("sql", 1), true, 190000), undefined);
assert.equal(
  m.values(1200000).reduce((a, b) => a + b),
  0,
);
m.reset();
assert.equal(m.record(batch("sql", 1), false, 0), "new");
const rows = [
  { server: "A", result: batch("sql", 1) },
  { server: "B", result: batch("redis", 1) },
];
assert.equal(concurrent(rows).length, 1);
rows[0].result.timeline[0].time = "13:00:33";
assert.equal(concurrent(rows).length, 0);
console.log(
  "PASS rate window, cooldown, spike, distinct alerts and minute correlation",
);
