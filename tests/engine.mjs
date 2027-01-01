import {
  scan,
  report,
  limit,
  correlate,
  mask,
} from "../addons/loglens/src/engine.ts";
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

const trace =
  [
    "[12:34:56] [Server thread/ERROR]: Error occurred while enabling Example v1.2",
    "java.lang.RuntimeException: initialization failed",
    "\tat demo.Boot.start(Boot.java:18)",
    "Caused by: java.lang.NoClassDefFoundError: example/Plugin",
    "\tat demo.Loader.run(Loader.java:13)",
    "Caused by: java.lang.ClassNotFoundException: example.Plugin",
    "\tat demo.Instance.open(Instance.java:46)",
    "\t... 2 more",
  ].join("\n") + "\n";
const traced = await scan(
  input(
    "Starting minecraft server version 1.21.1\nRunning Java 21.0.4\nThis server is running Paper version 1.21.1\n" +
      trace.repeat(2),
  ),
  rules,
);
assert.deepEqual(traced.versions, {
  minecraft: "1.21.1",
  java: "21.0.4",
  engine: "Paper 1.21.1",
});
assert.equal(traced.traces.length, 1);
assert.equal(traced.traces[0].count, 2);
assert.equal(traced.traces[0].frames.length, 7);
assert.equal(traced.traces[0].cause, "java.lang.ClassNotFoundException");
assert.equal(traced.root.rule.id, "lookup");
assert.deepEqual(traced.root.plugins, ["Example"]);
assert(traced.plugins[0].issues.includes("lookup"));
assert.equal(traced.timeline[0].time, "12:34:56");
assert.equal(traced.timeline[0].line, 4);
assert.equal(
  traced.health.score +
    Object.values(traced.health.deductions).reduce((a, b) => a + b),
  100,
);
assert(!JSON.stringify(report(traced, rules)).includes("Example"));
assert.equal(report(traced, rules).root, "lookup");
assert.equal(
  (await scan(input("java.lang.OutOfMemoryError: Java heap space"), rules))
    .health.score,
  75,
);
assert.equal(
  (
    await scan(
      input(
        "Starting minecraft server version 1.20\n".repeat(3) +
          "Encountered an unexpected exception\nThis crash report has been saved to",
      ),
      rules,
    )
  ).loop,
  false,
);
const empty = await scan(input(""), rules);
assert.equal(empty.root, undefined);
assert.equal(report(empty, rules).root, null);
assert.equal(empty.health.score, 100);
const conflicting = await scan(
  input(
    "Ambiguous plugin name 'Foo' for files 'plugins/Foo-1.jar' and 'plugins/Foo-2.jar'\nPlugin Red conflicts with Blue",
  ),
  rules,
);
for (const name of ["Foo", "Foo-1", "Foo-2", "Red", "Blue"])
  assert(
    conflicting.plugins.some((p) => p.name === name && p.conflict),
    name,
  );
const network = await scan(
  input("Connection refused\n".repeat(600)),
  rules.filter((r) => r.id === "refused"),
);
assert.equal(network.timeline.length, 512);
assert.equal(network.hits[0].lines.length, 100);
const lobby = { server: "lobby", result: network };
const proxy = { server: "proxy", result: network };
assert.deepEqual(
  correlate([proxy, lobby, lobby, { server: "empty", result: empty }]),
  [{ id: "refused", servers: ["proxy", "lobby"], count: 1200 }],
);
assert.deepEqual(correlate([proxy, proxy]), []);
for (const secret of [
  "203.0.113.42:25565",
  "2001:db8::1",
  "[fd00::1]:25565",
  "alice@example.invalid",
  "user=demo password=private",
  "token: Private",
  "/login Private",
  "https://example.invalid/path",
  "Bearer private",
  "aabbccdd-1122-3344-5566-778899aabbcc",
  "<Alice> hello",
  "Alice joined the game",
  "Alice[/203.0.113.42:25565]",
  "/home/Alice/plugins",
]) {
  assert.doesNotMatch(
    mask(secret),
    /203\.0|2001:|fd00|alice|private|example|aabbccdd|hello/i,
    secret,
  );
}
assert.equal(
  mask("[12:34:56] java.lang.ClassNotFoundException"),
  "[12:34:56] java.lang.ClassNotFoundException",
);
console.log(
  "Engine OK: traces, evidence ranking, plugins, health, timeline, correlation, display masking",
);
