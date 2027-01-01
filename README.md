# FeatherSuite · LogLens

![License](https://img.shields.io/badge/license-Apache--2.0-blue)
![Target](https://img.shields.io/badge/FeatherPanel-1.5.7%20%2F%201.6.0-1765ce)
![Version](https://img.shields.io/badge/LogLens-0.3.0-blue)

Independent, free FeatherPanel extensions by **nexciq**. Diagnose Minecraft failures in your browser without uploading logs to an analysis service. No paid API or companion plugin.

![LogLens showing repeated memory failures and a tick delay](docs/loglens.png)

Actual Chromium capture of the built component with synthetic input and a simulated panel. See [verification status](PROGRESS.md) before installation.

## 0.3.0

Account → Language opens FeatherPanel's native language preferences. LogLens starts in the panel's saved language when supported (EN, PL, DE, ES, FR). Its own selector only changes the current view.

Optional panel translations: upload `locales/en.json` only if no English file is installed, then `locales/pl.json` in Admin → Translations. Back up and merge any existing translations first. Enable both locales and allow user selection. The English file keeps the built-in fallback selectable. Polish covers 153 navigation, dashboard, appearance and common interface strings. Other text falls back to English. Installing the plugin alone does not change global settings.

Explore the [rule catalog and community packs](docs/RULES.md), [CLI, SDK and sandbox demo](packages/README.md). Compare changes in score and match counts with saved summaries. Inspect likely causes, version clues, plugin conflicts, exception chains and a timeline. Scores describe the matched signatures only. The network overview compares up to eight authorized servers and groups shared signatures and clock minutes. Verify dates and time zones independently.

## What you can do

- Discover logs and crash reports. Automatically scan /logs/latest.log when available. Choose another listed text file, paste UTF-8 or import a .log or .txt file.
- Inspect 168 literal signatures, four severity levels, a distribution chart, repeated matches, line numbers, first-match context, plugin clues and remediation. Filter by level or search. One line can match multiple rules.
- Detect possible repeated starts with failure markers. Examine Java, proxy, plugin, mod, storage and network symptoms. These are hypotheses, not confirmed causes.
- Opt in to a rolling Wings console view over WSS with bounded reconnects and a 15-minute chart. See [alert settings](addons/loglens/README.md) for optional Discord delivery.
- Export the full analysis as JSON, TXT or via Print → Save as PDF. Reports exclude excerpts, filenames, plugin clues and custom rule text. The visible details still contain raw log content.
- Switch English, Polish, German, Spanish and French. The component follows panel light and dark themes. Maintain [custom rules](addons/loglens/README.md) through panel settings.
- Keep up to 50 summaries per user and server in local browser storage. Choose 0, 1, 7 or 30 days. Age is checked on access. No raw log history.

## Compatibility

Native panel and Wings results below refer to 0.1.1. The 0.2.0 archive passed host class checks on both versions. See PROGRESS.md for remaining tests.

| Component | Target | Verification |
|---|---|---|
| FeatherPanel | v1.5.7 and v1.6.0, PHP 8.5, v2 sidebar | Native installation and server views tested on 1.5.7. Host class tests on both releases |
| FeatherWings | Panel-managed node with WSS | WSS authentication and live output tested on 1.5.7 |
| Minecraft Vanilla, Paper, Spigot, Purpur | Plain UTF-8 logs | Synthetic fixtures |
| Velocity, BungeeCord, Waterfall | Plain UTF-8 logs | Synthetic fixtures |
| Forge, Fabric, NeoForge | Plain UTF-8 logs | Synthetic fixtures |
| Client | Modern browser with streams, ES2022, print support | Chromium desktop and narrow viewport |

[Download LogLens 0.1.1 and SHA256SUMS](https://github.com/nexciq/FeatherSuite/releases/tag/loglens-v0.1.1)

## Installation in a disposable lab

1. See [lab setup and upstream research](docs/RESEARCH.md). Use a separate test panel and a disposable node. No panel source edits.
2. Place the .fpa and SHA256SUMS in one directory and run `sha256sum -c SHA256SUMS`. Verify the expected digest independently.
3. As a plugin administrator, upload the verified `.fpa` in Admin → Plugins. Check plugin status. Open a server and choose LogLens. Opening the page attempts to read latest.log.
4. Test with file.read and file.read-content. Live mode additionally needs websocket.connect and TLS. Use synthetic data before handling real logs.

**Update** — Back up panel data and custom rules, verify the newer archive, install it over the same identifier using the plugin manager and repeat the acceptance checks. Keep the prior archive. Test rollback in a separate lab.

**Remove** — Stop live mode, clear history and remove LogLens in Admin → Plugins. The removal hook preserves settings. Use panel cleanup only if intentional. Close any remaining tabs. No server files are changed.

## Development

Use Node 22.16+ (22.x), npm, PHP 8.5 with zip, PDO SQLite, XML, DOM and mbstring, Composer 2, Python 3.10+, Bash, coreutils and Chromium runtime libraries. Docker Compose v2 and OpenSSL are needed only for the lab.

```sh
scripts/setup.sh
git clone --depth 1 --branch v1.6.0 https://github.com/MythicalLTD/FeatherPanel.git ../fp160
PANEL_ROOT="$(realpath ../fp160)" scripts/test.sh
```

Use a clean checkout, never production. Without PANEL_ROOT the host contract test is skipped. For a build alone run scripts/build.sh followed by scripts/package.sh. Outputs are under releases/. See [contributor guide](CONTRIBUTING.md), [architecture](docs/ARCHITECTURE.md), [release process](docs/RELEASE.md), [roadmap](ROADMAP.md) and [security](SECURITY.md).

## FAQ and troubleshooting

**Does a clean result mean a healthy server?** No. A symptom may be missing, translated or outside this catalog. Inspect the original logs locally.

**No files?** Check node connectivity, both file permissions, custom rule JSON and directory limits. Only supported filenames up to 8 MiB are listed. Decompress archives locally. Split files exceeding 200,000 lines, 65,536 characters per line or the 12-second scan budget.

**Live view stops?** Verify the panel JWT request, WSS certificate and reverse proxy. Reconnect after token expiry. Never post tokens in issues.

**Can I share a screenshot?** Review it first. Screen details can include secrets. Prefer a reviewed metadata export. Disable URL headers in print settings.

[Support](SUPPORT.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Apache License 2.0](LICENSE)
