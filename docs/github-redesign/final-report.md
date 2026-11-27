# GitHub redesign and Custerra publication report

November 2, 2026 · Asia/Kolkata

**Profile redesign: live. Custerra product documentation: merged on main. Custerra source publication: blocked by the required security gate; visibility remains private.** The owner already authorized publication once the security/privacy/IP/licensing conditions pass. That authorization is recorded; a further generic publication-permission request is unnecessary.

## 1. Profile redesign

[Live profile](https://github.com/Ap-95671) · [Profile repository](https://github.com/Ap-95671/Ap-95671)

Replaced the simple text presentation with custom navy/neutral/orange SVG artwork: a 32-second rotating typewriter header, 19 verified technology logos on consistent contrast tiles, three project covers, the owner-created Custerra logo, an authentic staging-map preview, readable native project descriptions, qualified research/current-focus text and verified contact links. C/C++, TensorFlow/PyTorch, invented publications/patents and unsupported expertise were not added. The Custerra source link is withheld from the public profile while it would return a private-repository 404; its reachable staging preview is linked and labelled.

Existing public pins remain AbhiAI backend, AbhiAI frontend and Atomic Model. No other private repository was published, deleted, renamed or archived. Descriptions/topics prepared in the previous task remain relevant; the new README improves presentation without fabricating feature completion.

## 2. Custerra README and documentation

[Merged PR #13](https://github.com/Ap-95671/custerra/pull/13) · [Repository](https://github.com/Ap-95671/custerra)

Merged 39 documentation/template/visual files, including a navy/orange banner, truthful status badges, grouped capabilities, authentic screenshots, architecture, technology logos, provider roles/verification, setup/API examples, dated engineering checks, capability progress, roadmap, scientific limits and contribution/security/licensing references. The main README has **zero milestone-oriented wording**; historical records are preserved.

Main documentation commit: `5bf5235b5a8e666d22380d3953e1fbc4f98765f1`. The default-branch application runtime is unchanged from the earlier release. A clearly named `release/v2-candidate` branch (`7093d1de6ca3bb7c8e87e919812e01fdec6cd0af`) pairs the tested V2 implementation with the same documentation; setup selects it explicitly. V2 application code remains identical to tested baseline `9d044676b7abda01b68024ba9b12aadc9e323596`. PR #12 was closed as superseded, with its branch/history preserved. Technical PR #1 remains unmerged.

Both the documentation commit and merge message explicitly skip CI/Render. Post-merge Render inspection confirms the original demo and V2 staging still run their previous exact deploys; no production or staging application deployment occurred.

## 3. Publication status and security

The repository is **still PRIVATE**. The latest completed application security run [41329771068](https://github.com/Ap-95671/custerra/actions/runs/41329771068) remains failed with an unresolved critical container finding and other high/dependency findings. No accepted fix or conclusive qualified clearance has been established. A fresh expensive application/image rebuild was not run for documentation-only changes, and the failed gate was not suppressed or represented as passing.

The final local history review includes all advertised branches/PR refs and retained earlier captured refs: **20 reachable commits**. Gitleaks 8.30.1 retained one raw historical finding, manually verified as the public localStorage namespace, with **no confirmed credential leak** in scope. New profile/presentation files scan with zero findings. No history rewrite, credential rotation, live data export or production-data copy occurred. Internal audit/reviewer/account evidence remains local and was not uploaded. Unadvertised/deleted server refs and every external artifact/cache are not certified by this bounded scan.

The user's explicit condition prohibits publishing while a critical security issue remains unresolved. Public anonymous repository access, supported private vulnerability reporting and public branch protections cannot be marked completed while visibility is intentionally held. Their current settings were inspected read-only; no paid security feature or plan upgrade was activated. See [settings evidence](evidence/settings-review.json).

## 4. Licensing and asset rights

The owner explicitly confirmed creation and ownership of the Custerra logo. Devicon icons are pinned to an immutable revision with their MIT notice retained. Custom artwork contains no scripts, remote fonts or external resources. Screenshots use public test coordinates/synthetic data and retain USGS/OSM/routing attribution. Research-data provenance and separate upstream terms remain documented.

**No application open-source licence was selected or applied.** The new authorization expressly permits eventual public source without an open-source grant; absence of a software licence is not silently treated as permission for broad reuse or commercial redistribution. The previous [MIT/Apache/GPL/proprietary options](../github-portfolio/licensing-options.md) remain available for an owner decision. Dependency/native/container distribution and provider commercial entitlements require their own review; source publication is separate from distributing binaries or buying API access. No independent legal certification is claimed.

## 5. Issues and governance

No duplicate or cosmetic issues were created. Existing ten meaningful issues (#2–#11) remain open for actual security, staging, devices, FIRMS, recovery, independent review, rollout, weather, distributed budgets and scientific validation. Issue #7 was updated with logo ownership, conditional publication authorization, the refreshed audit and merged documentation. Contributions, security, conduct, PR and bug/feature/documentation/research templates are now on main. A working public reporting flow is not claimed before it is enabled and tested.

## 6. Assets and animation workflow

The profile contains 27 SVG visual assets: the animated/static header pair, 19 skill-logo tiles, three project covers and three generated calendar SVGs. A logo and real staging screenshot are separate JPEG assets. All are local repository files; no fragile statistics-card image service or paid API is required.

[Contribution workflow run 41373102245](https://github.com/Ap-95671/Ap-95671/actions/runs/41373102245) **passed both generation and publication jobs**. It published actual GitHub calendar assets and a dated static snapshot (119 contributions reported in that snapshot, not an expertise score). The reviewed immutable `Platane/snk/svg-only` action runs with `contents: read`; a separate trusted allowlisted publisher has `contents: write`. No personal access token or Custerra/private-project credentials are provided to the workflow. Actual job logs showed no unredacted credential-pattern finding in the bounded review.

The public profile uses only standard free Ubuntu runners, with a small artifact retained one day. Refresh is weekly Monday 09:53 IST (04:23 UTC), plus manual dispatch. No larger runner, new subscription, paid infrastructure or billing setting was introduced. Default Custerra workflows were unchanged. Motion has static links and reduced-motion media/CSS alternatives; no essential information depends on animation.

## 7. Rendering and links

| Check | Actual result |
| --- | --- |
| Live GitHub profile | Header, logos, project covers and contribution images load; no missing image in the final observed page |
| Header motion | Read-only browser computed styles show different active phrases/clip states over time on the same public SVG; not inferred solely from SVG syntax |
| Live Custerra main README | Logo, banner, badges, screenshots and 13 stack-logo tiles load; Mermaid diagram renders actual expected nodes |
| Narrow GitHub profile | Observed 319px document width/scroll width match; no page overflow or missing images |
| Light/dark/360px controlled preview | GitHub-rendered Markdown and exact assets checked in local containers; no broken/unnamed images or horizontal overflow |
| Native GitHub dark-theme switch | Not completed: controls did not confirm a change; original auto/light-default/dark-default settings remained unchanged. Dark palette was checked in the controlled preview instead |
| Reduced-motion/physical devices | Static alternatives implemented and viewable; no physical-device or system-preference-switch test claimed |
| Internal links | All 29 Markdown files in merged main have zero missing internal targets |
| External links | 51 checked: 43 reachable, four expected private GitHub responses, two local-development examples, one historical free-demo timeout and one LinkedIn HEAD restriction; no unrelated public 404 was left |
| Source/asset checks | SVG XML/safety, local link targets, YAML/permission boundaries, git whitespace, generated assets and no-application-code diff verified |

GitHub app/phone/browser behavior beyond the observed desktop/narrow layout is not certified. The temporary local QA server is stopped after verification. Screenshots and sanitized evidence are under `evidence/`; previews are not mislabeled as production or native-device acceptance.

## 8. Remaining limitations and next publication action

Resolve the critical security gate and any remaining actual privacy/IP/licensing publication conditions, then re-scan the exact final refs/artifacts. Once those checks genuinely pass, the existing authorization covers making only Custerra public, verifying anonymous access and configuring/verifying suitable free public security/reporting/branch settings. No new blanket publication permission is needed. A software licence grant, live credential rotation/history cleanup, production deployment and paid services remain separate decisions.

Live backup remains deferred under the owner's explicit **do not do backup** instruction. Native notification delivery, live FIRMS, weather/recovery/independent review and production acceptance remain accurately tracked; the portfolio redesign does not close them.
