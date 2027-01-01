# LogLens outside FeatherPanel

The command line program and JavaScript SDK use the same local diagnostic engine and bundled rules as the addon. They run without a panel, web service or paid API. The build downloads developer dependencies. The resulting bundles do not use the network.

## Build and check

From the repository root with Node.js 22.16 or later in the 22.x series, run

```sh
npm ci
node packages/build.mjs
node tests/cli.mjs
```

Copy the relevant dist directory, including its Apache license. These are local builds. No npm package is required at runtime.

## Command line

```sh
node packages/cli/dist/loglens.mjs ./latest.log
printf '%s\n' 'java.lang.OutOfMemoryError: Java heap space' | node packages/cli/dist/loglens.mjs --json -
node packages/cli/dist/loglens.mjs --fail-on error ./crash.txt
```

Pass a single UTF-8 .log or .txt file, or a hyphen for stdin. Use ./ for filenames starting with a dash. Finish the stream to see results. The CLI reports one matching record per rule, with up to 100 matching line positions. Several rules may match the same line. A score reflects known signatures only. Text and JSON omit raw lines and filenames. Check reports before sharing.

Exit 0 means the scan completed without crossing the optional failure threshold. Exit 1 signals a critical finding for --fail-on critical, or an error or critical finding for --fail-on error. Exit 2 signals invalid usage, unreadable input or a scan limit. Stdin is intended for bounded files, not a continuous console feed.

## JavaScript and TypeScript SDK

Use the generated ES module in browsers or Node projects with ESM enabled. Point TypeScript to sdk/dist/index.d.ts when distributing the module separately. The local package manifest resolves that declaration for package imports.

```js
import { analyze, signatures, maxBytes } from './packages/sdk/dist/index.js'

const extra = [{ pattern: 'Example queue paused', severity: 'warning' }]
const report = await analyze('Example queue paused', extra)
console.log(report.findings[0].customIndex) // 0
console.log(signatures().length, maxBytes)
```

- analyze(input, extra) accepts a string or a ReadableStream of Uint8Array, such as a browser File.stream(). It consumes the stream once. Handle rejections for malformed UTF-8, binary content or limits. Use bounded, trusted streams.
- Supply at most 20 extra literal patterns, each 4–100 trimmed UTF-8 bytes. Matching is case-insensitive. Use critical, error, warning or information. Invalid input or duplicate patterns reject the request.
- Reports contain lines, possibleLoop, score, deductions, root and findings. Each finding includes id, severity, count and lines. Shipped rules include solution. Custom findings use the generic id custom and a zero-based customIndex into extra. The API does not expose excerpts or custom text. signatures() returns detached records of the shipped rule metadata.
- Input limits are 8 MiB, 200,000 lines and 65,536 UTF-16 code units per line. A cooperative elapsed-time budget of 12 seconds applies during scanning.

## Website preview

```sh
npm run build
node scripts/site.mjs
npx playwright install chromium --only-shell
node packages/site-test.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory packages/site/dist
```

Open http://127.0.0.1:8080/ in a browser. The demo uses the compiled panel frontend in an isolated frame with a policy that blocks outbound connections. The static host still receives ordinary page requests. The demo loads synthetic logs locally. History, server requests and live console access are unavailable there. Never include a real log in a website build.

The Pages workflow is manual, restricted to main. Enable GitHub Actions as the Pages source before dispatch and obtain owner approval before publishing. The coverage workflow runs on main pushes and pull requests. Its summary and LCOV artifact cover the TypeScript engine exercised by tests/engine.mjs only.

See [GitHub's Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) for artifact permissions and environment protection.
