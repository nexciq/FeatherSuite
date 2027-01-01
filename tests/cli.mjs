import { analyze, signatures } from "../packages/sdk/dist/index.js";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run = (args, input = "") =>
  spawnSync(process.execPath, ["packages/cli/dist/loglens.mjs", ...args], {
    input,
    encoding: "utf8",
    timeout: 15000,
  });
const input = "java.lang.OutOfMemoryError: Java heap space password=hide-me";
const safe = await analyze(input);
assert(!JSON.stringify(safe).includes("hide-me"));
assert(safe.findings.some((f) => f.id === "oom"));
const custom = await analyze(new Blob(["private literal"]).stream(), [
  { pattern: "private literal", severity: "warning" },
]);
assert.equal(custom.findings[0].customIndex, 0);
assert(!JSON.stringify(custom).includes("private literal"));
for (const pattern of ["ab", "x\nyz012", "🪶".repeat(30)])
  await assert.rejects(analyze("", [{ pattern, severity: "warning" }]));
await assert.rejects(
  analyze("", Array(21).fill({ pattern: "sample", severity: "error" })),
);
const rules = signatures();
rules[0].id = "changed";
assert.notEqual(signatures()[0].id, "changed");
const result = run(["--json", "-"], input);
assert.equal(result.status, 0, result.stderr);
assert.deepEqual(JSON.parse(result.stdout), JSON.parse(JSON.stringify(safe)));
assert.equal(run(["--fail-on", "critical", "-"], input).status, 1);
assert.equal(run(["--fail-on", "error", "-"], "all clear").status, 0);
assert.equal(run(["--help"]).status, 0);
assert.equal(run(["-"], "foo\0bar").status, 2);
assert.equal(run(["-"], "").status, 2);
assert.equal(run(["--bad"]).status, 2);
const dir = await mkdtemp(join(tmpdir(), "feathersuite-"));
try {
  const path = join(dir, "hide-me.log");
  await writeFile(path, input);
  const local = run([path]);
  assert.equal(local.status, 0, local.stderr);
  assert.match(local.stdout, /oom/);
  assert(!local.stdout.includes("hide-me"));
} finally {
  await rm(dir, { recursive: true });
}
console.log(
  "CLI and SDK passed stdin, local input, reports, privacy, fail thresholds and signature limits",
);
