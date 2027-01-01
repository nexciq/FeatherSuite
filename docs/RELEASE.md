# Release checklist

1. Complete the lab checklist in RESEARCH.md. Record actual results in PROGRESS.md. Verify the archive with the native upload flow and test restoration before a public listing.
2. Review git status including ignored paths. Track only source, documentation and lockfiles. Run scripts/setup.sh and PANEL_ROOT=/absolute/clean/FeatherPanel scripts/test.sh. Review dependency audits, changelog, manifest version, contract filename and artifact contents.
3. With explicit owner approval, create an empty GitHub repository under the approved account. Use main as default branch. Configure branch protection and required Verify checks, private security reporting, Discussions, a loglens-v* tag ruleset and required reviewers on the release-approval environment. Set ENABLE_RELEASE_DRAFTS to true only after configuring approvals. Otherwise the draft job stays disabled.
4. Review the staged diff and make a real local commit. Add the approved repository URL as origin and push main only after approval. Verify Actions results. For an approved release create a signed loglens-v0.1.1 tag on the reviewed commit and push that tag. The workflow verifies the name and creates only a draft with the FPA and SHA256SUMS. Check the digest, installation instructions and known limits. Obtain separate explicit approval before publishing or submitting to FeatherCloud.

## Marketplace copy for review

**LogLens — local Minecraft diagnostics for FeatherPanel** by nexciq. Inspect repeated Java, plugin and proxy failures with line context and offline suggestions. Uses panel file permissions. Optional WSS console monitoring. No paid AI service. Apache-2.0. Include the tested compatibility matrix and docs/loglens.png with its synthetic-data caption. Confirm current marketplace packaging and listing requirements before submission.
