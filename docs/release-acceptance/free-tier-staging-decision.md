# Free-tier staging recommendation and current authorization

November 1, 2026. **Neon Free selected and separate free staging resources provisioned; bounded HTTPS/browser acceptance completed with limitations.**

Current provisioning supersedes the preparatory wording below: the owner selected **Neon Free in Singapore**. A new project `icy-base-04799922`, root branch `br-purple-tooth-aofp76sn`, database `custerra_v2_staging`, role `custerra_staging`, PostgreSQL 17, was created in `aws-ap-southeast-1`. Organization plan was checked as Free before and after creation. Compute is capped at 0.25 CU. Free accounts reject explicit suspend-interval changes; the first rejected request created no project, and the successful request preserved platform defaults. API endpoint suspend value is `0`; this is not represented as a demonstrated five-minute idle-suspension test.

New Render web service `srv-dbjnfis9v7es73akgs50` is named `custerra-v2-staging`, explicitly **free**, Singapore, manual deploy, fresh independent secrets and `/health`. URL: [custerra-v2-staging.onrender.com](https://custerra-v2-staging.onrender.com). Initial deploy `dep-dbjnfj49v7es73akgtdg` uses exact source `9d044676b7abda01b68024ba9b12aadc9e323596`. Deployment is live; startup logs and independent Flyway checksum queries confirm V1–V11 on the new database. Actual HTTPS checks: 40 passed / 1 failed (weather 502); focused remaining-route and browser offline-copy/sign-out checks pass. See [provisioning evidence](evidence/staging-provisioning.json) and [the acceptance report](final-report.md).

Render billing was inspected without modification: Hobby, **no card on file**, current charges/projected charges $0, 0/500 pipeline minutes and 0 MB/5 GB included bandwidth at inspection. No payment method, paid plan/add-on, trial, subscription, upgrade or billing setting was added. All resources use free plans. Production Render resources and the existing Neon AbhiAI project are unchanged. Backup remains explicitly deferred.

The user approved preparing `custerra-v2-staging`, prefers free resources, forbids charges without explicit approval, and requires a free PostgreSQL comparison before provisioning. A subsequent explicit **“do not do backup”** restores the backup deferral and controls the current scope. No live export, recovery key, restore, network-rule change or production-data mutation occurred.

## Selected option: a new Neon Free project in Singapore

The existing Render web/demo/database and Neon AbhiAI project were kept unchanged. A new independent root project was created, with synthetic staging data only. Preserve Spring/JDBC/Flyway and Custerra's authentication; Neon Auth, Functions, Data API, object storage, paid plans and add-ons are not needed.

| Option | Current free allowance / constraint | Assessment for Custerra staging |
| --- | --- | --- |
| [Neon Free](https://neon.com/docs/introduction/plans) | 1 GB/project; 100 CU-hours/project/month; 5 GB network transfer/project/month; compute sleeps after 5 idle minutes. Exhausted compute/transfer suspends rather than automatically buying more | Recommended for bounded tests. Dedicated new project, standard PostgreSQL 17, no expiring 30-day Render database |
| [Supabase Free](https://supabase.com/pricing) | 500 MB DB; 5 GB egress; 2 active free projects; pauses after one inactive week | Viable fallback. Extra platform services are unnecessary for this app; IPv4-only clients need the session pooler unless using a paid IPv4 add-on |
| [Render Free PostgreSQL](https://render.com/docs/free) | One active free database/workspace; 1 GB; expires after 30 days | Existing Custerra database occupies the slot. Cannot create a second free instance here or reuse the live one for staging |

Neon recommendation is an engineering fit judgment, not an uptime guarantee. Its [supported PostgreSQL versions](https://neon.com/docs/reference/compatibility) include 17 and [available regions](https://neon.com/docs/introduction/regions) include Singapore. Match the existing Render application's region. Account-specific quota, plan, capacity and project identity must be checked again at creation.

## Account discovery before provisioning (historical)

The Neon integration became available and read-only calls succeeded. Sole returned organization: `Abhishek`, `org-purple-grass-54359929`, **plan `free`**. Authenticated region discovery includes `aws-ap-southeast-1`. Existing project discovery returned AbhiAI, PostgreSQL 17, in Frankfurt; no `custerra-v2-staging` project exists. No existing Neon setting, schema, endpoint or credential was changed.

Render read-only discovery reconfirmed only the existing Custerra demo/database, with no staging service. Draft PR #1 remains open and unmerged at candidate `9d044676b7abda01b68024ba9b12aadc9e323596`. Security/production acceptance gates from the final report remain unchanged.

## Approved free provisioning configuration and actual limitations

- Neon organization: the confirmed Free organization above; verify Free immediately before create. No plan upgrade, payment method, paid feature, gateway or automatic purchase.
- New project: `custerra-v2-staging`; new root branch `staging`; database `custerra_v2_staging`; independent role `custerra_staging`; PostgreSQL 17; Singapore `aws-ap-southeast-1`.
- Bounded database compute: 0.25 CU minimum/maximum and 300-second idle suspension where supported; no always-on endpoint. No production cloning or logical replication.
- Use the direct database endpoint for Flyway/JDBC startup, since migrations run in the current application's startup. Validate verified TLS and hostname using the existing production guard. A small application pool avoids retaining idle database connections; prepared limits are three connections, minimum idle zero and idle timeout 60 seconds. Actual deployment startup took 166.597 seconds for Spring; all eleven migrations and secure-session checks pass. Database idle-suspension behavior remains unverified.
- New Render Docker web service: exact name `custerra-v2-staging`, `free`, Singapore, manual deploy from the approved candidate branch; dependency-aware `/health`, secure cookies, separate operations token. No production credentials or environment group copied.
- FIRMS/VAPID blank, workers/notification dispatch disabled. Scheduled maintenance still exists in the app; measure its effect on free database sleep/usage during bounded testing.
- Render free web services share workspace hours/build/bandwidth allowances. A free compute plan does not guarantee every account-level overage is free. Check the existing spending controls and remaining included usage before a build; stop if zero-charge operation cannot be established. Do not change billing settings or accept an upgrade silently.

Prepared service configuration: [staging-blueprint.yaml](staging-blueprint.yaml). Neon connection values were injected privately after project identity checks. No credential goes into this report or Git. Actual staging revision, migrations, HTTPS workflows and bounded browser results are recorded in the acceptance report; full production acceptance remains blocked.

## Backup status: deferred by latest user instruction

A single read-only database-size query through the Render connector failed during TLS/network setup; no user table query or export ran. The connector cannot perform `pg_dump`. Local `.env` points to loopback, not hosted Custerra, so it is not a valid production export source. No production credentials were fetched through a browser. No local folder/key was created.

PostgreSQL 17.10 client and OpenSSL 3.6.3 are installed. Existing authenticated-encryption/recovery tooling remains available, but no backup work will continue without a new user instruction. Database expiry remains **November 24, 2026 at 23:20 IST**. No live-backup protection is claimed.

## Next decision

Provider choice is resolved: Neon Free in Singapore. Exact-deploy verification and bounded synthetic staging checks are complete with the reported limitations; do not treat these as full production acceptance. No paid service is authorized. Backup remains deferred, independently of staging progress.
