---
name: dataset-fusion
description: Orchestrate end-to-end TianGong LCA dataset fusion quality assessment (D1-D9), isolated openLCA IPC benchmarking, offline pre-write admission and simulation, OAuth-safe progressive CLI writes, and bit-exact readback verification.
---

# Dataset Fusion Workflow

Use this skill to assess, upgrade, reconcile, and verify external or curated LCA datasets (such as BAFU or USLCI owner-draft collections) against the public `state_code = 100` TianGong pool and an isolated openLCA benchmark.

## Boundaries

- This skill is a thin workflow orchestrator over public `tiangong-lca` CLI commands and Foundry's strictly read-only analysis helpers (`foundry/reports/_fusion_lib` invoked through `foundry/reports/run.sh`).
- Do not bundle private database credentials, private database drivers, raw SQL write executors, or CLI internal module imports (`dist/src/*`) inside a skill or ad hoc wrapper.
- Keep **full-DB read-only service facts** (from read-only analysis helpers) separate from **current-account RLS-visible facts** (from `tiangong-lca` CLI commands) in every assessment and verification report.
- Never mutate `state_code = 100` public rows or foreign-owner rows during an owner-draft fusion workflow.
- Keep Elementary Flow and LCIA Method identities immutable; never create, rename, or re-version elementary flows or LCIA methods outside their dedicated owner governance gates.
- Keep unknown annual supply volumes unknown via explicit CLI capability opt-in (`process-metadata-unknown-annual.v1` when advertised by the installed CLI); never derive annual supply volume from a reference flow's `meanAmount` or `resultingAmount`, and never hand-fabricate an empty array or bypass a validation gate to proceed.
- Preserve one stable unpublished draft `id` and `version` across edits and resumes; never increment `version` on every edit or retry.
- Treat local workspace artifacts and checkpoints as owned task resources: never infer disposability from age alone, and retain explicit cleanup or retention receipts.

## Execution Governance Guardrails

Follow these three mandatory rules on every run:

1. **CLI verb pre-verification**: Inspect `<cmd> --help --json` on the installed `tiangong-lca` binary before writing any CLI subcommand or flag into an execution plan or invoking it. Never assume a verb or flag exists from memory or another branch; if a required capability is absent in the installed CLI, stop and report qualified adoption as incomplete.
2. **Decision-point human confirmation**: Pause and obtain explicit human confirmation at every plan-designated decision point — including during long-running autonomous runs — unless the human explicitly waives that checkpoint in advance. Passing an automated pre-check, dry-run, or pilot readback does not substitute for human sign-off.
3. **Write-channel deviation stop-and-report**: Never silently fall back from an approved CLI/RLS write channel to direct SQL, privileged database roles, raw REST endpoints, or internal CLI modules (`dist/src/*`). If the approved write channel fails or rejects a payload, stop immediately, report the exact blocker with explicit options, and obtain explicit human approval before changing write transport.

## Phase 1 — Read-Only 9-Dimension Fusion Quality Assessment (`D1`–`D9`)

Delegate read-only extraction, type-safe array queries, openLCA normalization, and stratified readback checks to Foundry's read-only library (`foundry/reports/_fusion_lib`) through `foundry/reports/run.sh` instead of duplicating query scripts or pitfall prose.

Every read-only stage must prove and record:

- Explicit `BEGIN TRANSACTION READ ONLY` with `SHOW transaction_read_only = 'on'` asserted before reading.
- TLS `sslmode=verify-full` and bounded remote read concurrency (`<= 3`).
- An audit-window zero-mutation proof recording `max(private.command_audit_log.id)` before and after extraction and verifying zero target-owner or target-scope mutations during the read window.

Assess all nine quality dimensions (`D1`–`D9`) and record concrete evidence in the task workspace report and issue ledger:

- `D1` — Source fidelity and inventory completeness against the frozen source package.
- `D2` — Dual TIDAS schema compliance (`tidas-toolkit` + `tidas-spec`), CLI `dataset <type> validate`, and complete reference closure.
- `D3` — Public `state_code = 100` canonical reuse accuracy (substance identity, compartment, flow property/unit scale, deduplication, and over-mint detection).
- `D4` — Technosphere matrix solvability, connectivity, provider bridges, and documented cut-offs.
- `D5` — Elementary flow and LCIA characterization coverage (keeping missing characterization distinct from zero).
- `D6` — Matrix vs. openLCA LCIA/LCI numerical parity and counterfactual defect attribution.
- `D7` — Naming, ISIC/CPC classification, ILCD geography, and content hygiene.
- `D8` — Provenance, metadata integrity, and protected `state_code = 100` asset boundaries.
- `D9` — Regression parity across unchanged datasets and historical fixes.

## Phase 2 — Local Headless openLCA IPC Benchmarking

Run numerical benchmarking against a fresh, isolated local openLCA database copy:

- Always pass an explicit isolated `-data <workspace-dir>` directory to **every** openLCA invocation — including `-help` probes — so the user's default openLCA data directory is never touched or polluted.
- Always pass an explicit allocation method (such as `PHYSICAL_ALLOCATION`) rather than relying on server defaults, keeping openLCA and matrix solver settings identical.
- Normalize inventory and LCIA outputs explicitly against each process's quantitative reference flow and reference flow-property unit; never convert units or flow properties implicitly.
- Use `±5%` LCIA/LCI parity against the reference openLCA benchmark as the primary acceptance metric, separating documented system cut-offs from mapping or scaling defects.

## Phase 3 — Offline Pre-Write Admission, Topology & Simulation Gates

Before requesting human write approval, run all offline admission checks on the frozen candidate set:

1. Verify `tiangong-lca dataset process admit --help --json` on the installed CLI and run `tiangong-lca dataset process admit` against candidate documents (using explicit opt-in flags only when advertised by the installed CLI). If the installed CLI does not yet expose `admit`, report the capability gap explicitly and combine `tiangong-lca dataset <type> validate` with full offline schema, hygiene, flow-name, and reference-closure checks.
2. Verify `0` dual TIDAS schema errors (`tidas-toolkit` + `tidas-spec`), `0` unresolved outbound references across all tables, and `0` content-hygiene defects.
3. Run `Sim-All` counterfactual matrix simulation against the candidate set to confirm solvability and `±5%` benchmark parity before any remote mutation.
4. Handle multi-provider and co-product topology explicitly:
   - **Multi-provider product flows**: When distinct upstream providers share a product flow identity and unambiguous matrix/provider linking is required, mint deterministic UUIDv5 provider-scoped product flows with documented source mapping (while keeping elementary flow and LCIA method identities immutable).
   - **Co-product processes**: When a multi-output process feeds a solver requiring a single quantitative reference flow, materialize explicit allocated co-product processes with documented allocation factors and provenance rather than dropping co-products silently.
5. Pause at **Decision Point 1** (assessment, issue ledger, and offline admission review) and obtain explicit human confirmation before any remote write or deletion.

## Phase 4 — OAuth Account Safety & Progressive CLI-Only Writes

All remote reads, writes, and deletions use CLI-managed OAuth under current-user RLS:

1. Run `tiangong-lca auth status --json`. When login is required, stop and hand `tiangong-lca auth login` to a human in a trusted terminal. Never request or emit a username, password, authorization code, access token, refresh token, or legacy API key.
2. Inspect `tiangong-lca auth login --help --json` and use fail-closed identity guards when supported (`tiangong-lca auth login --expect-email <email> --expect-user-id <uuid> --prompt-login`). Keep each account, project, and client isolated in its own private `TIANGONG_LCA_SESSION_FILE` (`0600`).
3. Before every account-sensitive snapshot or mutation wave, verify live identity fail-closed via `tiangong-lca auth whoami --json` and `tiangong-lca auth doctor-auth --json` (plus `tiangong-lca auth identity-receipt --json` when pinning expected project/user identity). Stop immediately on any account or environment mismatch.
4. Execute writes progressively in fixed dependency order (support rows -> flows -> processes):
   - **Rehearsal / dry-run**: Validate manifest hashes, CAS preconditions, and zero unintended mutations before committing.
   - **Small pilot wave**: Execute a bounded pilot (e.g., 20–25 rows), run exact post-pilot readback, and pause for explicit human confirmation at **Decision Point 2** before scaling.
   - **Full wave**: Inspect `tiangong-lca dataset batch-apply --help --json` and execute via `tiangong-lca dataset batch-apply` (with resumable checkpoints and server CAS) or typed `tiangong-lca dataset <type> create`/`save` when `batch-apply` is unavailable in the installed CLI. Never fall back silently to direct SQL or internal CLI modules. Stop on any unexpected error or WAF/transport block and recover unknown outcomes via exact readback rather than blind replay.
   - **Reference-safe deletions**: Run `tiangong-lca dataset maintenance plan`, verify the dry-run report and a fresh all-owner, all-state SELECT-only zero-inbound proof, pause for explicit human confirmation at the deletion **Decision Point**, then execute `tiangong-lca dataset maintenance apply --commit --approve-plan <sha256> --confirm <email>` (passing `--global-inbound-proof` and `--approve-global-inbound-proof` when applicable) and `tiangong-lca dataset maintenance verify`.

## Phase 5 — Post-Write Live Verification & Readback Proof

After all approved waves complete:

1. Run a `120`-row stratified bit-exact readback comparing live committed rows against desired canonical payloads (via CLI exact reads and Foundry `reports/_fusion_lib` read-only verification helpers).
2. Prove `0` `state_code = 100` mutations, `0` cross-owner mutations, `0` unresolved references, and derivative queue drain.
3. Re-run the read-only `D1`–`D9` post-fusion assessment and openLCA `±5%` parity verification, keeping any unresolved blockers or cut-offs recorded honestly.

See [fusion-checklist.md](references/fusion-checklist.md) for the compact stage-by-stage verification checklist.
