import { build } from "esbuild";
import { chmod, copyFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const options = {
  bundle: true,
  format: "esm",
  target: "es2022",
  legalComments: "none",
};
const cli = "packages/cli/dist/loglens.mjs";
for (const dest of ["packages/cli/dist", "packages/sdk/dist"]) {
  await mkdir(dest, { recursive: true });
  await copyFile("LICENSE", dest + "/LICENSE");
}
execFileSync(
  process.execPath,
  [
    "node_modules/typescript/bin/tsc",
    "--project",
    "packages/sdk/tsconfig.json",
  ],
  { stdio: "inherit" },
);
await build({
  ...options,
  platform: "node",
  entryPoints: ["packages/cli/loglens.mjs"],
  outfile: cli,
});
await chmod(cli, 0o755);
await build({
  ...options,
  platform: "neutral",
  entryPoints: ["packages/sdk/index.ts"],
  outfile: "packages/sdk/dist/index.js",
});
await copyFile(
  "packages/sdk/dist/types/packages/sdk/index.d.ts",
  "packages/sdk/dist/index.d.ts",
);
