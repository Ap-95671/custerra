# Custerra source-publication audit

Updated November 2, 2026. **Recommendation: do not change visibility yet.** This is a bounded internal audit, not independent certification or permission to publish. Security gates, owner licensing/metadata decisions, asset rights and distribution review remain unresolved.

## History and source scope

A private temporary `git clone --mirror` captured every advertised ref: three branches and PR #1 head/merge at the starting snapshot. The initial snapshot contained 15 reachable commits, 421 unique blobs and 741 commit/tree/blob object entries. After the documentation branch and PR #12 existed, the refreshed eight advertised refs contained 17 reachable commits, 441 unique blobs and 769 object entries. The full redacted history scan was rerun with the same one manually classified false positive; all 20 remote documentation blobs matched the local manifest. No reachable Git LFS pointers or submodule gitlinks were found. `git fsck --full` passed. No shallow limit was used. Unadvertised/deleted remote refs, GitHub caches, forks, external logs/artifacts and provider accounts are not accessible through this mirror and are not certified clean.

The official Gitleaks 8.30.1 macOS arm64 archive was verified against its published SHA-256 before execution. `gitleaks git ... --log-opts=--all --redact=100` scanned full reachable history locally; no source was uploaded to a scanner service. Raw redacted reports remain private in temporary storage. Additional all-blob patterns examined email-like strings, local home paths, credentialed URLs, private keys and provider-token forms; a historical path inventory examined environment/export/key filenames.

Gitleaks returned one historical generic-api-key finding in `frontend/public/offline-store.js`: the literal public localStorage namespace `custerra.journey-copies.v1`. Manual source review established that it is a storage identifier with no authentication capability. Current source already has a narrow explanatory annotation. The raw history scan remains exit 1; it was not relabelled as zero raw findings or bypassed with a broad allowlist. Additional credential/email-like candidates were explicit negative-test URLs and example.test fixtures. **No live credential was confirmed in this scope.** This is not proof no secret exists.

Historical paths contain example environment files, not a real .env/export/private key. The initial history had two distinct author/committer email identities; the final snapshot has 3. The owner must review/accept this exposure before public release; raw addresses are intentionally omitted here. No history rewrite, credential rotation or production-data access was performed. The new public profile commit uses a noreply address.

The documentation branch adds a reviewed explicit file allowlist; internal acceptance/audit reports, private configuration, account evidence, CI binary artifacts and database material are excluded. New files were scanned separately with zero findings. Final reachable history was refreshed after the branch/PR existed; repeat that review immediately before any eventual publication.

## Assets, dependencies and data

- **Logo:** owner-supplied provenance is recorded, but originality/ownership/third-party/trademark rights are not independently established. Do not assume code-licence coverage.
- **Screenshots:** authentic staging captures, public cities and synthetic account only; no sessions, keys or private journeys. OSM/USGS/route attribution accompanies viewport images. No fake notice, forecast or native push screenshot.
- **Fonts:** system font stacks; no bundled external font was identified in the current interface review.
- **Software:** 372 npm entries have declared terms, including LGPL-related native bundles and MPL. 144 Maven coordinates inventoried; inherited licence/NOTICE resolution incomplete. Python transitive and container OS distribution require further review. Exact license inventory is evidence, not an approval to redistribute every binary.
- **Research data:** unchanged UCI Algerian Forest Fires CSV, stated SHA-256 and CC BY 4.0 attribution. Derived artifacts must retain provenance/change descriptions; the dataset licence is separate from application software.
- **Providers:** NASA product-specific clearance, GDACS downstream rights and intended commercial access remain unresolved. Open-Meteo free hosted access is non-commercial; routing/tile policies impose separate identification/caching/rate constraints. No paid entitlement was bought.
- **Private records:** no production rows, real user locations, live push subscriptions or exports were copied. Internal deployment/reviewer reports remain local. Publishing a public application does not authorize publishing private backend credentials or history.

## Safe preparation and remaining remediation

The reviewed README, setup/architecture/limitations, templates, policies and safe screenshots are suitable for private review and prospective publication subject to their stated rights gates. A current source scan/history review does not clear open security vulnerabilities or establish legal rights. No final application licence, external contributor agreement or private reporting contact has been adopted.

Before visibility change: resolve or explicitly accept all relevant security findings; obtain qualified rights/review decisions; choose the licence scope; review Git metadata; verify private reporting; rerun exact-final-ref/source/artifact scans; review every intended doc and CI artifact; and obtain explicit owner publication authorization. If a true secret is later found, prepare source removal and appropriate rotation/revocation with authorization; deleting a current file alone does not remove history or revoke a credential. Never rewrite history or rotate live secrets automatically.

See [licensing options](licensing-options.md), [account audit](account-audit.md), local evidence and the prospective [public-release checklist](../public-release-checklist.md). No Custerra visibility change is recommended or performed.
