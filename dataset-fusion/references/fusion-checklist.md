# Dataset Fusion Verification Checklist

Use this checklist alongside `dataset-fusion/SKILL.md` to verify every gate before advancing between phases.

## 0. Governance Pre-Checks

- [ ] Every planned CLI command and flag was inspected via `tiangong-lca <cmd> --help --json` on the installed binary.
- [ ] Missing CLI capabilities are recorded as explicit blockers (qualified adoption incomplete); no verb or flag was assumed from memory.
- [ ] Plan-designated human decision points (DP1 assessment/admission, DP2 post-pilot scale-up, deletion DP) are explicit hard pauses unless waived in writing by the human operator.
- [ ] Approved write channel is documented; any transport blocker triggers an immediate stop-and-report with options rather than a silent SQL or internal-module fallback.

## 1. Read-Only Assessment (`D1`–`D9`)

- [ ] Extraction runs through Foundry's read-only library (`foundry/reports/_fusion_lib` via `foundry/reports/run.sh`) with no private credentials stored in skills or Git.
- [ ] Every read-only query session executes inside `BEGIN TRANSACTION READ ONLY` with `SHOW transaction_read_only = 'on'` asserted, `sslmode=verify-full`, and concurrency `<= 3`.
- [ ] Audit-window proof records `max(private.command_audit_log.id)` before and after the run with zero mutations in target owner/scope.
- [ ] Full-DB service facts and current-account RLS-visible facts are reported separately.
- [ ] All nine dimensions (`D1`–`D9`) are graded with an issue ledger and prioritized remediation themes.

## 2. Local Headless openLCA IPC Benchmark

- [ ] Every openLCA invocation (including `-help` probes) passes an explicit isolated `-data <workspace-dir>` directory; the user's default openLCA data directory is untouched.
- [ ] Explicit allocation method (e.g., `PHYSICAL_ALLOCATION`) is passed and matched between openLCA and matrix calculations.
- [ ] Outputs are normalized explicitly against each process's quantitative reference flow and reference flow-property unit (no implicit unit/property conversion).
- [ ] LCIA and key LCI parity are evaluated against the `±5%` acceptance threshold with counterfactual defect attribution separating cut-offs from mapping/scaling errors.

## 3. Offline Pre-Write Admission & Topology

- [ ] `tiangong-lca dataset process admit` (or equivalent documented offline gate when `admit` is absent in the installed CLI) passes across the candidate set.
- [ ] Dual TIDAS schemas (`tidas-toolkit` + `tidas-spec`) report `0` errors.
- [ ] Outbound reference closure reports `0` unresolved references across processes, flows, sources, contacts, flowproperties, and unitgroups.
- [ ] `Sim-All` counterfactual matrix simulation passes solvability and `±5%` parity checks.
- [ ] Multi-provider product flows use deterministic UUIDv5 provider-scoped identities where required; immutable elementary flows and LCIA methods are untouched.
- [ ] Multi-output co-product processes required by single-reference solvers are materialized as explicit allocated co-product processes with documented factors.
- [ ] Unknown annual supply volumes stay unknown (`process-metadata-unknown-annual.v1` when supported); no values derived from reference `meanAmount`/`resultingAmount`, no hand-fabricated empty arrays.
- [ ] **Decision Point 1**: Explicit human confirmation recorded before any remote mutation.

## 4. OAuth Identity & Progressive CLI Execution

- [ ] `tiangong-lca auth status --json` checked; human completed `tiangong-lca auth login` (with `--expect-email` / `--expect-user-id` / `--prompt-login` when supported) in a trusted terminal.
- [ ] Distinct private `TIANGONG_LCA_SESSION_FILE` (`0600`) configured for the target account/project/client.
- [ ] Live identity verified fail-closed via `tiangong-lca auth whoami --json` and `tiangong-lca auth doctor-auth --json` before every snapshot and write wave.
- [ ] Rehearsal / dry-run completed with manifest SHA-256 and CAS preconditions verified.
- [ ] Small pilot wave (e.g., 20–25 rows) committed and verified via exact readback.
- [ ] **Decision Point 2**: Explicit human confirmation recorded after pilot readback before full wave.
- [ ] Full wave executed in dependency order (support -> flows -> processes) via `tiangong-lca dataset batch-apply` (or typed `dataset <type> create`/`save` with CAS and resumable checkpoints); stable draft `id` and `version` preserved.
- [ ] Deletions executed via `tiangong-lca dataset maintenance plan` -> explicit human confirmation -> `dataset maintenance apply --commit --approve-plan <sha256> --confirm <email>` (with fresh all-owner, all-state zero-inbound proof) -> `dataset maintenance verify`.

## 5. Post-Write Live Verification

- [ ] `120`-row stratified bit-exact readback passes 100% against desired canonical payloads.
- [ ] `0` `state_code = 100` mutations and `0` foreign-owner mutations proven.
- [ ] `0` unresolved references and derivative queue drain verified.
- [ ] Post-fusion `D1`–`D9` assessment and openLCA `±5%` parity check recorded, with any remaining blockers (e.g., WAF blocks or source cut-offs) documented honestly.
