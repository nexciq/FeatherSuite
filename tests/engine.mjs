import { scan, report, limit } from "../addons/loglens/src/engine.ts";
import assert from "node:assert/strict";
import rules from "../addons/loglens/rules.json" with { type: "json" };
const input = (text) => new Blob([text]).stream();
for (const rule of rules) {
  assert.equal(
    (await scan(input(rule.example), [rule])).hits.length,
    1,
    rule.id,
  );
  assert.equal(
    (await scan(input(rule.negative), [rule])).hits.length,
    0,
    rule.id,
  );
}
const sample =
  "Starting Minecraft server version 1.21\njava.lang.OutOfMemoryError: Java heap space password=hide-me\nEncountered an unexpected exception\n";
const result = await scan(input(sample.repeat(3)), rules);
assert(result.loop);
assert.deepEqual(result.hits.find((h) => h.rule.id === "oom").lines, [2, 5, 8]);
assert(!JSON.stringify(report(result, rules)).includes("hide-me"));
const custom = { ...rules[0], id: "local-x", solution: "hide-me" };
assert(
  !JSON.stringify(report(await scan(input(sample), [custom]), rules)).includes(
    "hide-me",
  ),
);
await assert.rejects(scan(input("a".repeat(65537)), rules), /limit/);
await assert.rejects(scan(input("a\n".repeat(200001)), rules), /limit/);
await assert.rejects(
  scan(input(("x".repeat(1023) + "\n").repeat(limit / 1024 + 1)), rules),
  /limit/,
);
await assert.rejects(scan(input("foo\0bar"), rules));
const split = new ReadableStream({
  start(c) {
    for (const b of new TextEncoder().encode("żółć " + sample))
      c.enqueue(Uint8Array.of(b));
    c.close();
  },
});
assert((await scan(split, rules)).hits.length >= 2);
console.log(
  "Engine OK:",
  rules.length,
  "positive and negative pairs, loop, redaction, limits, binary and chunk boundaries",
);
