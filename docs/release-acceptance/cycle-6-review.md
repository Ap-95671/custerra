# Review branch and pull request description

Start the review from the local `review/cycle-6-operational-beta` branch. After authorization, compare the branch against GitHub's current `development/custerra` tip and open a draft PR against that branch. Compare `development/custerra` against `main` after the private review and required checks. Preserve prior commit history. Renew the read-only base check before any authorized push or merge.

## Suggested title

Advance Custerra operational hazard intelligence and controlled beta readiness

## Description

- Add fractional WorldPop exposure for India, retain Nepal and Bhutan, and expose geographical discovery, per-source completeness, maps and export.
- Add digest-pinned Copernicus flood vectors, time-matched historical route checks, current NHC advisories and Beryl replay with separate observed and forecast positions.
- Add employee-consented travel portfolios, tenant-scoped leased assessments, aggregate exports and workspace alerts. Add independent live and sandbox API policies, usage accounting and internal invoice drafts.
- Add expiring native account sessions, watchlist controls and original-text bulletins. Add audited moderator operations, airport exposure and additional climate indicators.
- Record request correlation through the web proxy and backend. Fix the scheduled travel worker status constraint with V32. Add localization, time-based capacity and operational alert checks in the [Cycle 6 report](../custerra-cycle-6-2026-11-28.md).

Review the migrations, tenant boundaries, native bearer authorization and archival scientific limitations. Keep staging private through the [acceptance sequence](cycle-6-staging.md). External push delivery, qualified bilingual and scientific review, hosted capacity and incident exercises remain release gates where the corresponding capability is enabled.

## Private source recovery

A local owner-readable Git bundle outside `tmp` preserves the full branch ancestry, and the durable checkout can be opened directly as a Codex project. The original checkout and prior reports remain intact. Verify a bundle using `git bundle verify <bundle>`, check its SHA-256 manifest and restore through `git clone -b development/custerra <bundle> <new-directory>` followed by `git fsck --full`. Record the verified head and confirm the five historical reports before resuming. Keep the bundle separate from any runtime secret files or database backups.

The local `cycle-6-native-sources.tar.gz` holds the generated Android and iOS project sources without signing keys or local toolchain settings. Verify its checksum before unpacking into `mobile/` in a fresh checkout. Use the project's Expo prebuild workflow to regenerate platform files for a clean build. Replace the generated Android debug signing configuration for a release build and follow the [platform requirements](cycle-6-provider-actions.md).

For independent recovery, copy an encrypted source bundle and its checksum to an owner-approved private destination outside this device, using an approved recipient or encryption key. Confirm restore from that copy. Use the existing authenticated database backup workflow for data. A same-disk copy does not cover device loss.
