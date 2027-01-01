import {
  readFile,
  mkdir,
  copyFile,
  writeFile,
  readdir,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const out = "packages/site/dist",
  source = "addons/loglens/Frontend/Components/loglens/dist";
await mkdir(out + "/demo", { recursive: true });
for (const file of ["index.html", "brand.svg"])
  await copyFile("docs/" + file, out + "/" + file);
await copyFile("LICENSE", out + "/LICENSE");
for (const file of ["app.js", "style.css"])
  await copyFile(source + "/" + file, out + "/demo/" + file);
await copyFile("packages/site-demo.js", out + "/demo/sample.js");
const base = await readFile(source + "/index.html", "utf8");
if (!base.includes("</head>") || !base.includes('id="paste"'))
  throw Error("Check analyzer entry point");
const policy =
  "default-src 'none'; connect-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'; object-src 'none'";
const html = base
  .replace(
    "<head>",
    '<head><meta http-equiv="Content-Security-Policy" content="' +
      policy +
      '">',
  )
  .replace(
    "</head>",
    '<style>#source,#read,#refresh,#live{display:none!important}</style><script defer src="./sample.js"></script></head>',
  );
await writeFile(out + "/demo/index.html", html);
await copyFile("docs/rules.html", out + "/rules.html");
for (const [dir, allowed] of [
  [out, ["index.html", "brand.svg", "rules.html", "LICENSE", "demo"]],
  [out + "/demo", ["app.js", "style.css", "index.html", "sample.js"]],
]) {
  for (const item of await readdir(dir, { withFileTypes: true }))
    if (!allowed.includes(item.name) || item.isSymbolicLink())
      throw Error("Unexpected public asset: " + item.name);
}
console.log("Public files staged in " + out);
