#!/usr/bin/env node
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { analyze, maxBytes } from "../sdk/index.ts";

const help =
  "Usage: loglens [--json] [--fail-on error|critical] <file.log|file.txt|->";
function parse(args) {
  let json = false,
    failOn,
    path;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--json" && !json) json = true;
    else if (
      arg === "--fail-on" &&
      !failOn &&
      ["critical", "error"].includes(args[i + 1])
    )
      failOn = args[++i];
    else if (
      !path &&
      (arg === "-" || (!arg.startsWith("-") && /\.(log|txt)$/i.test(arg)))
    )
      path = arg;
    else throw Error("usage");
  }
  if (!path) throw Error("usage");
  return { path, json, failOn };
}

async function source(path) {
  if (path === "-") return Readable.toWeb(process.stdin);
  const info = await stat(path);
  if (!info.isFile() || info.size > maxBytes) throw Error("limit");
  return Readable.toWeb(createReadStream(path));
}

function format(data) {
  const rows = ["LogLens  ·  " + data.lines + " lines"];
  if (data.possibleLoop) rows.push("Possible crash loop");
  if (data.score !== undefined)
    rows.push("Health score: " + data.score + "/100");
  if (data.root) rows.push("Likely cause: " + data.root);
  if (!data.findings.length) rows.push("No matching signatures");
  for (const finding of data.findings) {
    const { severity, id, count, lines, solution } = finding;
    rows.push(
      "[" +
        severity +
        "] " +
        id +
        " × " +
        count +
        "  ·  lines " +
        lines.join(", ") +
        (count > lines.length ? " …" : ""),
      "  " + solution,
    );
  }
  return rows.join("\n");
}

const args = process.argv.slice(2);
if (args.length === 1 && ["--help", "-h"].includes(args[0])) console.log(help);
else
  try {
    const { path, json, failOn } = parse(args);
    const data = await analyze(await source(path));
    if (data.lines === 0) throw Error("empty");
    console.log(json ? JSON.stringify(data, null, 2) : format(data));
    if (
      failOn &&
      data.findings.some(
        (f) =>
          f.severity === "critical" ||
          (failOn === "error" && f.severity === "error"),
      )
    )
      process.exitCode = 1;
  } catch (error) {
    console.error(
      error.message === "usage"
        ? help
        : error.message === "limit"
          ? "LogLens: input or time limit exceeded. Split the log."
          : "LogLens: expected a readable nonempty UTF-8 text file or stream.",
    );
    process.exitCode = 2;
  }
