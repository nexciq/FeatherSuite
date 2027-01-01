import {
  scan,
  report,
  limit,
  levels,
  type Rule,
} from "../../addons/loglens/src/engine.js";
import catalog from "../../addons/loglens/rules.json";

export type Severity = "critical" | "error" | "warning" | "information";
export type Signature = { pattern: string; severity: Severity };
export const maxBytes = limit;
export type DiagnosticReport = Awaited<ReturnType<typeof analyze>>;

/** Metadata only. Every call returns independent records. */
export function signatures() {
  return catalog.map(({ id, name, category, severity, solution }) => ({
    id,
    name,
    category,
    severity,
    solution,
  }));
}

function additions(extra: readonly Signature[]): Rule[] {
  if (!Array.isArray(extra) || extra.length > 20)
    throw new RangeError("Expected up to 20 custom rules");
  const seen = new Set(catalog.map((rule) => rule.pattern.toLowerCase()));
  return Array.from(extra, (rule, index) => {
    const { pattern, severity } = rule ?? {};
    if (
      typeof pattern !== "string" ||
      !levels.includes(severity) ||
      pattern.length > 100 ||
      /[\x00-\x1f<>\x7f]/.test(pattern)
    )
      throw new TypeError("Invalid signature");
    const text = pattern.trim(),
      length = new TextEncoder().encode(text).length;
    if (length < 4 || length > 100 || seen.has(text.toLowerCase()))
      throw new RangeError("Distinct patterns must contain 4–100 UTF-8 bytes");
    seen.add(text.toLowerCase());
    return {
      id: "local-" + index,
      pattern: text,
      severity,
      name: "Local",
      cause: "",
      description: "",
      solution: "",
    };
  });
}

/** Reads the stream once. No filename, excerpt, version, or custom pattern is returned. */
export async function analyze(
  input: string | ReadableStream<Uint8Array>,
  extra: readonly Signature[] = [],
) {
  const rules = additions(extra);
  if (typeof input === "string" && input.length > maxBytes)
    throw new RangeError("limit");
  const stream = typeof input === "string" ? new Blob([input]).stream() : input;
  const result = await scan(stream, [...catalog, ...rules]);
  const safe = report(result, catalog);
  return {
    ...safe,
    findings: safe.findings.map((item, index) => {
      const local = rules.indexOf(result.hits[index].rule);
      return local < 0 ? item : { ...item, customIndex: local };
    }),
  };
}
