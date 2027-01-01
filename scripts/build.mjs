import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
const base = "addons/loglens/",
  out = base + "Frontend/Components/loglens/dist/";
await mkdir(out, { recursive: true });
for (const file of ["index.html", "style.css"])
  await copyFile(base + "src/" + file, out + file);
await build({
  entryPoints: [base + "src/app.ts"],
  loader: { ".txt": "text" },
  bundle: true,
  target: "es2022",
  minify: true,
  outfile: out + "app.js",
});
