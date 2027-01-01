# LogLens community rules

Open [the searchable catalog](rules.html) in a browser. It works offline and contains only bundled rules and synthetic examples. Search for a component, rule ID, symptom or exception. Select the platform and severity to narrow results. The catalog is for human review. It does not execute community code, download rule packs or install anything automatically.

The Community packs section includes two optional JSON downloads for manual installation. Review the rules and back up your configuration before merging. Contribute changes through pull requests with synthetic fixtures.

## Evidence and limits

The catalog contains 168 case-insensitive literals. Each rule has a positive example and a counterexample. These test mechanics and expected signatures. They do not measure real-world precision. Neither a Java exception nor a platform tag establishes a definitive root cause.

- The original 62 entries use synthetic fixtures. Some counterexamples alter a single signature. Independent source citations for these entries remain a contribution opportunity.
- 50 additional signatures were matched to log messages or exception text in source checkouts of [Velocity](https://github.com/PaperMC/Velocity/tree/e1dd10a395fbdc6b5f0b9335472167bff90383ff), [BungeeCord](https://github.com/SpigotMC/BungeeCord/tree/0ae6defe611722ceaadb47397a6dcc39a3484c4d), [Paper](https://github.com/PaperMC/Paper/tree/23082d181ae3e615cec1f7d85ea9f5b8c4ddb82f), [Fabric Loader](https://github.com/FabricMC/fabric-loader/tree/cb9523bc29ef775c50b6aef5e43bc56927cd8e67) and [Mixin](https://github.com/SpongePowered/Mixin/tree/4053421aa10aaac6127d969028a29c94fe3054f6). Each source link pins a commit and line. Forks and older versions may use different words.
- 56 additional Java signature names were checked against the [Java SE 21 API index](https://docs.oracle.com/en/java/javase/21/docs/api/allclasses-index.html). A class reference only establishes the exception or error exists. Read the surrounding trace to determine whether it was fatal.
- Synthetic examples are shortened and do not contain actual player data. Localized diagnostics use shared advice by category for the additions. English remedies are specific to each rule.

## Contribute

1. Open a diagnostic rule issue with the software version, a minimal synthetic match and a similar non-match. Never post raw logs, server addresses or credentials.
2. Add one object to [rules.json](../addons/loglens/rules.json). Choose a stable lowercase ID, name, category, severity, literal pattern, description, cause, solution, platform list, example and negative. Use critical, error, warning or information. Prefer complete exception class names or stable message fragments. Avoid short ambiguous text. Include a pinned GitHub source link or Java SE 21 class reference where available. To support a new reference host, update the URL allowlists in the test and public catalog together after review.
3. Add name, description, cause and solution for the new ID to every language in [diagnostics.json](../addons/loglens/diagnostics.json).
4. Run the following in the repository root with development dependencies available.

```sh
python3 tests/rules.py --refresh
node --experimental-strip-types tests/engine.mjs
scripts/test.sh
```

5. Commit the regenerated docs/rules.html alongside changes and submit a pull request. Confirm the search results, mobile layout and source link. Report which platforms and versions you tested.

For a private literal, follow the [administrator guide](../addons/loglens/README.md) instead of submitting it publicly. Never put secrets in panel rule definitions.
