# Boundaries

## 0.2.0 changes to the original design

An optional owner-only POST route sends fixed Discord alert categories and the resolved short server ID. The host rate limit is one per minute. The browser groups critical and error matches in 15 minute buckets and retries broken connections three times. History now uses localStorage. Each network scan checks permissions for every requested server, reads latest.log sequentially and stores summaries according to each server's retention. Time correlations use HH:MM only. Up to 512 timeline entries, 32 trace groups and 128 lines per trace are retained, with 320 characters of excerpt per line. The SDK and CLI share the scanning engine.

## Original 0.1.1 design

Each addon owns its manifest, sidebar metadata, route collection, UI and installer artifact. esbuild bundles TypeScript and dictionaries into one browser script. No runtime dependency on a second extension, CDN, React host version or shared database. Extract common packages only after a second consumer exists. Bundle those imports into every artifact.

1. The native server iframe provides a server hint. The panel session and server middleware remain authoritative. One read-only route returns parsed, public-to-authorized-readers diagnostic settings and a user ID. Rate limit 20/min. Administration uses panel settings, authorization and request protections. The plugin has no mutation route, database schema or migration.
2. Discovery requests three directories and rechecks file size before fetching. Up to 300 entries from the host listings are offered. The panel still buffers the file and a file may grow during a read. Browser requests time out after 15 seconds. Use local import for offline analysis.
3. Engine input is chunked into 32 KiB slices and decoded incrementally. Case-insensitive literal matching counts matching lines per rule. Limits bound memory and CPU. The 12-second elapsed budget is cooperative, checked between slices. First 100 line positions and the first three-line context per group are retained in memory. An overload may match several symptoms. Three Minecraft start markers plus two failure markers flag a possible loop without asserting timing or causality.
4. Live analysis uses the last 131072 UTF-16 code units, 8192 per event, sampled on changes every 1.5 seconds. Line numbers are relative to that window. Sessions are not merged. The panel controls the WSS destination. Only use trusted nodes. No API credentials are stored by the addon.
5. Text nodes render user data. Report generation uses an allowlist of shipped rule identifiers, severity, numeric evidence and shipped English advice. Custom text is omitted. Local match contents never enter session storage or an upload. History keys include both identities. Same-origin code can read browser storage. Clear shared devices after use.
