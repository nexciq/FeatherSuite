import { build } from "esbuild";
import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";
const base = "addons/loglens/",
  out = base + "Frontend/Components/loglens/dist/";
await mkdir(out, { recursive: true });
const manifest = await readFile(base + "conf.yml", "utf8");
const version = /^  version: '(\d+\.\d+\.\d+)'$/m.exec(manifest)?.[1];
if (!version) throw Error("Missing LogLens version");
const html = await readFile(base + "src/index.html", "utf8");
await writeFile(out + "index.html", html.replace(/\.\/(app\.js|style\.css)"/g, `./$1?v=${version}"`));
await copyFile(base + "src/style.css", out + "style.css");
await build({
  entryPoints: [base + "src/app.ts"],
  loader: { ".txt": "text" },
  bundle: true,
  target: "es2022",
  minify: true,
  outfile: out + "app.js",
});
