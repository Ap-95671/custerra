# Phase 27.2 — Live database preservation

Status: PENDING — live backup explicitly deferred by the user; VERIFIED WITH LIMITATIONS for the current local encryption/recovery preparation. No live user records have been read or exported.

## Confirmed source and access

Render metadata was inspected using the connected account and the user's confirmed `Abhishek's workspace` on November 1, 2026. `custerra-demo-db` (`dpg-dbf42i0ae00c73emujug-a`) is Available, PostgreSQL 17, free plan, Singapore; expiry is **November 24, 2026 at 17:50 UTC**. Its two existing network allowlist entries are the documented Render Singapore ranges. Existing database access restrictions remain unchanged.

A single read-only **size metadata** query (`pg_database_size(current_database())`) through the Render connector failed during TLS/network connection setup. No user-table query was made. Database size and compressed-backup size therefore remain unknown. A 3–5 GB temporary working-space allowance was communicated as planning headroom, not as a measured backup size. Exact bytes will be recorded only after authorized export. The connector can inspect metadata/read-only SQL but does not provide a `pg_dump` export operation; its connection failure must not be worked around by disabling TLS or opening access to everyone.

## Implemented and freshly tested

`scripts/database-backup.py` preserves its custom-format archive, restrictive permissions, checksum/size manifest, verified remote TLS, non-destructive loopback-only empty restore, and refusal of incomplete/corrupt/populated/remote restores. New `scripts/encrypted-database-backup.py` wraps a verified archive plus its manifest using installed OpenSSL 3 CMS **AES-256-GCM**, **RSA-OAEP/SHA-256** and a recipient certificate with RSA ≥3072 bits. No external encryption service or new crypto dependency is used. It never connects to a database or creates production keys.

Ciphertext has an outer integrity manifest and recipient-certificate fingerprint; original archive metadata is inside the encrypted bundle. Authenticated decryption must succeed before extraction. Only the two expected ordinary members are accepted, private output files are staged, and a NEW destination is atomically accepted after the original archive checksum and PostgreSQL archive parser pass. Existing directories are never overwritten. Private keys/passphrase files must be ordinary, non-symlink mode-0600 files. Passphrases are never supplied as argument values or printed.

Six current automated tests passed, exercising real OpenSSL encryption/decryption, actual filesystem permissions, modified ciphertext with a recomputed untrusted checksum, corrupted inner content, recipient mismatch, truncation, key permissions/symlinks, and unchanged existing destinations. Only PostgreSQL archive-list parsing was mocked in these unit tests. A separate **fresh real synthetic PostgreSQL drill** exported the local fixture, encrypted/decrypted it, parsed the real archive, restored to a new loopback database, compared every public table's digest and confirmed the source unchanged. Evidence: [encrypted-recovery.json](evidence/encrypted-recovery.json). The existing eight archive/restore-safety checks were also rerun. Test recovery keys were disposable and destroyed; no production key was generated.

Encryption protects confidentiality/integrity of the bundle; it does not authenticate who supplied an artifact because anyone holding the public recipient certificate can encrypt a replacement. Use trusted artifacts, protected manifests and separately verified recipient fingerprints. Recipient/key custody, representative-scale recovery and independent security review remain required. The script does not upload or prune anything, or imply acceptance from a successful encryption alone.

## Deferred proposal — NOT AUTHORIZED; do not execute until the user resumes backup

1. Create a private backup folder **outside the source project**, proposed `/Users/abhishekprajapati/Custerra-Backups/`, with mode 0700. A private recovery-key folder is kept separately at `/Users/abhishekprajapati/.custerra-backup-keys/`. These are proposed locations, not folders already containing live data. Generating/storing the real recipient key requires the same explicit approval as the live backup. The project/source snapshot never includes keys, connection files or archives.
2. If required, temporarily add **only this Mac's current public IPv4 /32** to this database's allowlist, preserving its two existing entries. Identify the actual address at action time, record it privately, and obtain authorization before changing the rule. Keep password authentication and `sslmode=verify-full`; never add an allow-everywhere rule. The temporary rule is removed in cleanup whether export succeeds or fails.
3. Obtain the existing external database connection details privately. Keep them out of chat/tool logs, command history and argv; a mode-0600 operator connection/pass file is used. No password or other live credential is rotated.
4. Run a non-mutating custom-format `pg_dump` against **only `custerra-demo-db`** using PostgreSQL 17 client tools and verified TLS. Export takes a consistent read snapshot and briefly holds ordinary dump-read locks; it may use database CPU/I/O. There is no schema migration, record update or service deployment.
5. Encrypt the archive locally, verify size/checksum, decrypt privately and verify byte equality plus archive readability. Restore only to a newly created isolated local database, with outbound work/notifications disabled and protected owner/schema checks. Never run mutation-heavy fixture integration tests on the live-data restore.
6. Record protected evidence: source identity, UTC time, bytes, cipher/recipient fingerprint, checksums, actual durations, restore/schema/row integrity and explicit acceptance limits. Remove temporary plaintext/connection files after encrypted-copy acceptance. Preserve an accepted recovery key separately from the archive; copying both together to an untrusted destination weakens confidentiality.
7. No backup is uploaded. An encrypted copy on this Mac is independent of Render but still depends on this Mac and key recovery. A separately approved external/offline copy is a further durability step. Loss of the only recovery key makes the encrypted archive unrecoverable.

## Expected effects / rollback

The live site's code, database records, secrets, notification/polling settings, DNS and plan remain unchanged. The only possible live configuration change is the explicitly approved temporary single-address network permission, removed afterward. On failure, refuse acceptance, retain no misleading success manifest, remove the temporary network rule and unaccepted private working files created by this operation; preserve the source database and any prior accepted backups. No destructive production cleanup or SQL rollback is permitted.

## Acceptance not yet achieved

Live export authorization; real recovery-key custody; private connection access; approved temporary network access if needed; actual archive bytes; encrypted destination verification; live-data restore/schema/ownership acceptance; independent second-copy/key recovery. No phase is externally complete on the basis of the local synthetic drill.

## User decision

The user explicitly instructed: “dont do backup now we will do later.” No live backup, private-data restore, recovery-key creation or temporary database allowlist change is authorized. Preserve this deferral across later work. Continue safe CI/staging preparation; public deployment remains gated on recovery readiness or a separately explicit risk decision. The user requested minimal Mac storage impact, so further substantial build/scan jobs should favor hosted CI rather than retaining new local images or full source checkouts.

Additional hosted fixture drill at final candidate: 44,551-byte plaintext custom archive / 51,829-byte encrypted bundle, authenticated decryption and all-table digests passed, source unchanged, restore 0.924 s / drill 2.729 s. These are synthetic bytes/timings, not the live database size. All production backup operations remain deferred. Eight hosted script tests include six encryption tests plus two publication-scope tests.
