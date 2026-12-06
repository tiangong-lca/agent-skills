---
name: full-context-localization
description: Orchestrate authorized post-import batch localization across multi-table TianGong owner-draft datasets with glossary locking, ISIC family clustering, full-record context assembly, resumable SQLite checkpoints, byte-exact non-target immutability, dual-schema/hygiene gates, cross-model semantic QA, and governed rollout.
---

# Full-Context Batch Localization

Use this skill only for **authorized post-import batch localization** across multi-table owner-draft datasets (`processes`, `flows`, `sources`, `contacts`, and authorized support references). Source-language imports remain import-ready without localization; run this workflow only after explicit human authorization.

## Non-Overlapping Boundary vs `tidas-bilingual-transcreation`

- **`tidas-bilingual-transcreation`** handles **single-dataset local bilingual transcreation** through typed `tiangong-lca dataset <type> translations extract` and `translations apply` operations (no batch orchestration, no remote writes).
- **`full-context-localization`** orchestrates **multi-table batch localization** across an authorized owner-draft scope (snapshot profiling, deterministic glossary and geography locking, deduplication, ISIC family clustering, full-record context assembly, resumable SQLite checkpoints, byte-exact immutability and dual-schema/hygiene verification, independent cross-model semantic QA, external-model data-processing registration, and governed pilot -> wave -> bit-exact readback delivery).
- Delegate single-dataset canonical extract/apply mechanics and field-level semantic transcreation rules (preserving numbers, units, CAS numbers, standards, UUIDs, geography codes, dates, and narrower-than-style source fidelity) to `tidas-bilingual-transcreation` rather than duplicating them.

## Execution Governance Guardrails

Follow these three mandatory rules on every run:

1. **CLI verb pre-verification**: Inspect `<cmd> --help --json` on the installed `tiangong-lca` binary before writing any CLI subcommand or flag into an execution plan or invoking it. Never assume a verb or flag exists from memory or another branch; if a required capability is absent in the installed CLI, stop and report qualified adoption as incomplete.
2. **Decision-point human confirmation**: Pause and obtain explicit human confirmation at every plan-designated decision point — including during long-running autonomous runs — unless the human explicitly waives that checkpoint in advance. Passing an automated pre-check, semantic QA audit, or pilot readback does not substitute for human sign-off.
3. **Write-channel deviation stop-and-report**: Never silently fall back from an approved CLI/RLS write channel to direct SQL, privileged database roles, raw REST endpoints, or internal CLI modules (`dist/src/*`). If the approved write channel fails or rejects a payload, stop immediately, report the exact blocker with explicit options, and obtain explicit human approval before changing write transport.

## Phase 1 — Scope, Authorization & External-Model Data-Processing Registration

1. Freeze the target owner, `state_code = 0` scope, authorized tables, source language(s), and target language (for example `zh`). Explicitly exclude all `state_code = 100` public rows and foreign-owner rows.
2. **External-model data-processing registration**: Before transmitting any owner-draft dataset text to external LLM providers:
   - Check the dataset's import profile and source license constraints; if an import profile restricts processing to source-language-only handling, update and obtain approval for the clarifying policy before transmission.
   - Record an explicit external-model data-processing entry in the task delivery record naming the dataset scope, row counts, data classification, external model provider(s)/model identifiers (both translator and independent QA auditor), and authorizing human approval.
   - Pause at **Decision Point 1** for explicit human confirmation before transmitting dataset content to external models.

## Phase 2 — Read-Only Snapshot & Multilingual Path Profiling

1. Capture a read-only snapshot across all authorized owner-draft tables plus referenced `state_code = 100` public assets and the official `state_code = 100` bilingual glossary corpus (via Foundry read-only helpers using `BEGIN TRANSACTION READ ONLY`, `SHOW transaction_read_only = 'on'`, `sslmode=verify-full`, concurrency `<= 3`, and an audit-window zero-mutation proof, or via exact `tiangong-lca dataset <type> list`/`get` reads).
2. Profile 100% of multilingual JSON paths across all target tables and record source text digests before generating any candidate translations.
3. Never commit raw private owner-draft payloads, credentials, or personal paths into Git or GitHub comments; keep snapshots and checkpoints in the git-ignored task workspace.

## Phase 3 — Deterministic Glossary Locking, Deduplication & ISIC Family Clustering

1. **Deterministic glossary & geography locking**: Freeze a canonical domain glossary (derived from the official `state_code = 100` bilingual corpus plus dataset-approved domain terms) and a complete ISO/region/grid geography mapping before LLM generation.
2. **Deduplication & structured templates**: Deduplicate identical source segments across rows and render deterministic structured templates (such as `dataCollectionPeriod` or standardized exchange comment templates) deterministically rather than through free-form LLM text.
3. **ISIC family clustering & paired bundles**: Cluster processes by ISIC classification family and pair processes with their quantitative reference flows so shared technology terms, product names, and treatment steps translate consistently across sibling records.

## Phase 4 — Full-Context Translation & Resumable SQLite Checkpoints

1. **Full-record context assembly**: Assemble full-record context for every translation unit (process name, quantitative reference flow, technology/geography/time context, locked glossary entries, and sibling ISIC family context) — never perform literal field-by-field translation out of context.
2. **Single-dataset fidelity rules**: Apply `tidas-bilingual-transcreation` rules for every unit: preserve numeric values, units, CAS numbers, standards, UUID-like identifiers, geography codes, dates, and named methods; keep source meaning narrower than style preference; record unresolved ambiguities as `manual_review` blockers rather than guessing.
3. **Resumable SQLite checkpoints**: Persist every translated unit, source digest, locked glossary version, model provenance, and verification status in a local SQLite checkpoint database inside the git-ignored task workspace so interrupted batch runs resume idempotently without duplicating model calls or dropping audit evidence.

## Phase 5 — Pre-Write Verification Gates & Independent Cross-Model Semantic QA

Assemble full target records and pass all pre-write gates at 100% before requesting write approval:

1. **Non-target-language byte-exact immutability gate**: Prove 100% byte-for-byte identity of every non-target-language string (for example all existing `en`/`de`/`fr` fields) and every numeric value, unit, reference UUID, version, and scientific structure before vs. after localization. Any unintended byte change blocks the record.
2. **Dual TIDAS schema & content hygiene gate**: Validate 100% of assembled records against dual TIDAS schemas (`tidas-toolkit` + `tidas-spec`), CLI `tiangong-lca dataset <type> validate`, and content hygiene checks (unique `@xml:lang` entries, no deleted required keys, no literal fragments or encoding corruption).
3. **Global reference bilingual sync**: Ensure localized `shortDescription` entries on process/flow/source/contact references stay synchronized with their localized targets without mutating any `refObjectId` or `version`.
4. **Independent cross-model semantic QA sampling**: Audit a stratified sample (e.g., 100 records across tables and ISIC families) using an independent model family distinct from the primary translator to catch subtle semantic drift, terminology inconsistency, or hallucinated technical claims. Resolve all material findings and re-run the automated gates before commit.
5. Pause at **Decision Point 2** (presenting all gate reports, the cross-model semantic QA report, and the external-model processing log) and obtain explicit human confirmation before any remote write.

## Phase 6 — OAuth-Safe Governed Pilot -> Wave -> Bit-Exact Readback Delivery

1. Run `tiangong-lca auth status --json`. When login is required, stop and hand `tiangong-lca auth login` to a human in a trusted terminal (using `--expect-email` / `--expect-user-id` / `--prompt-login` when advertised by `tiangong-lca auth login --help --json`). Never request or emit a username, password, authorization code, access token, refresh token, or legacy API key.
2. Isolate each account, project, and client in its own private `TIANGONG_LCA_SESSION_FILE` (`0600`). Verify live identity fail-closed via `tiangong-lca auth whoami --json` and `tiangong-lca auth doctor-auth --json` before every snapshot and write wave.
3. Deliver through the approved write channel (default: CLI `tiangong-lca dataset batch-apply` after verifying `dataset batch-apply --help --json`, or typed `tiangong-lca dataset <type> save` under current-user RLS with CAS preconditions and preserved draft `id`/`version`). Never increment `version` per edit and never silently fall back to direct SQL or internal CLI modules. Any separately authorized non-CLI channel requires explicit prior human approval and merged policy governance before live writes begin.
4. Execute progressively:
   - **Dry-run / rehearsal**: Confirm manifest digests, CAS preconditions, and zero unintended mutations.
   - **Small pilot wave** (e.g., 25 rows): Commit pilot, run exact readback, and pause at **Decision Point 3** for explicit human confirmation before scaling.
   - **Full bounded waves**: Commit remaining approved shards serially or within approved bounded concurrency, stopping immediately on drift, lock conflict, or transport failure without blind replay.
5. **Post-commit live verification**: Run a `120`-row stratified bit-exact readback proof across tables, confirm `0` `state_code = 100` or cross-owner mutations, confirm `0` non-target-language drift on live rows, verify derivative queue drain, and generate the final QA summary report.

See [localization-gates.md](references/localization-gates.md) for gate schemas, boundary details, and the cross-model QA rubric.
