---
name: lca-evidence-harvest
description: Orchestrate strictly read-only, consumer-agnostic multi-channel LCA/LCI evidence harvesting, progressive document acquisition, tiered reading with mandatory visual PDF table QA, verbatim basis/conflict logging, and commercial-database quarantine.
---

# LCA Evidence Harvest

Use this strictly read-only upstream orchestration skill to discover, acquire, visually verify, and package primary LCA/LCI source evidence into a portable, consumer-agnostic evidence bundle (`evidence/{sources,chunks,conflicts}.jsonl`, `evidence-summary.md`, and optional `headed-queue.json`).

## Hard Boundaries & Execution Governance

- **Strictly read-only & consumer-agnostic**: Never write database rows, create remote drafts, submit reviews, synthesize downstream LCI datasets, or choose downstream modeling routes. Do not couple this skill to any single downstream consumer; standalone research, `$lca-study`, `$source-evidence-dataset-development`, and `$foundry-tidas-import` may consume the emitted bundle on their own terms.
- **Zero vendoring**: Never copy external `tiangong-ai/skills` packages (such as `tiangong-kb-sci-search` or `web-resource-acquire`) into this repository. Resolve external skills at runtime with `npx skills use` and log provenance in `runtime-skills/runtime-skill-resolution.json`.
- **Zero credential collection**: Never request, parse, log, or emit usernames, passwords, authorization codes, cookies, access tokens, refresh tokens, or legacy API keys.
- **Zero security/bot bypass**: Never bypass CAPTCHAs, Cloudflare Turnstile, paywalls, SSRF private-IP guards, or login walls. Never probe or discover sibling checkouts.
- **Optional remote seed lookup (CLI OAuth)**: When reading an existing Flow/Process seed from a remote environment, pre-verify every CLI verb with `tiangong-lca <cmd> --help --json` first, check `tiangong-lca auth status --json` (and `tiangong-lca auth doctor-auth --json` when account-sensitive), and use a dedicated private `TIANGONG_LCA_SESSION_FILE` per account/project/client. When `login-required` is returned, stop and hand `tiangong-lca auth login` to a human-controlled trusted terminal.
- **Client-agnostic execution governance guardrails**:
  1. **CLI verb pre-verification**: Always inspect `<cmd> --help --json` on the installed `tiangong-lca` CLI before planning or invoking any command; if a required capability is absent, stop and report qualified adoption as incomplete.
  2. **Decision-point human confirmation**: Always pause for explicit human confirmation at every plan-designated decision point — even during autonomous runs — unless the human explicitly waives that checkpoint.
  3. **Channel deviation stop-and-report**: Never silently fall back from approved CLI/RLS or sanctioned acquisition channels to direct SQL, privileged roles, or internal CLI modules (`dist/src/*`). Stop immediately, report the blocker and options, and await explicit human approval.

## 5-Stage Pipeline

### Stage 0: Target Seed & Disambiguation

Before firing queries:

1. Record the target seed in ordinary working notes: product/process/material name, CAS number, chemical formula or specification grade, reference unit and basis notes (e.g., `100%` active ingredient vs solution percentage, anhydrous vs hydrate, `kg·km` vs `t·km`, waste-treatment input direction), target geography/time window, and data-admission / license scope (`local-only` vs `remote-eligible`).
2. Plan multilingual synonyms (`EN`, plus target regional terms from [references/channel-routing-matrix.md](references/channel-routing-matrix.md)) and declare **explicit same-CAS homonym exclusions** (for example, CAS `7782-42-5` must separate *graphite electrodes* from *natural flake graphite* before query execution).
3. If both target identity and discovery scope are missing or unexecutable, stop and request clarification before retrieval.

### Stage 1: Multi-Channel Parallel Retrieval

Select channels dynamically by flow archetype using [references/channel-routing-matrix.md](references/channel-routing-matrix.md), and **run independent channels in parallel** rather than serially blocking on one channel:

- **Channel A — SCI Literature**: Prefer `$lca-sci-search` (`--sources sci` only) with concise non-Boolean EN and target-language sub-queries via `--queries-file`, DOI deduplication, and `siCandidateDois` extraction; or resolve `tiangong-kb-sci-search` via `npx skills use https://github.com/tiangong-ai/skills --skill tiangong-kb-sci-search --full-depth` and log exact resolved ref/commit in `runtime-skills/runtime-skill-resolution.json`.
- **Channel B — Official, Regulatory, Industry & EPD**: Use `web-search` + `extract` for EU BREF/BAT, US EPA AP-42, EU JRC, EPDs, emission factor manuals, and regional environmental acceptance or compliance monitoring reports whenever environmental impact assessments redact numeric tables. When using Brave `web-search` free tier, pace requests to `<= 1 req/s`, do not invoke paid `llm-context`, and prefer alternate public mirrors returned in search results whenever primary portals raise WAF challenges.
- **Channel C — Patents**: Pre-verify the resolved `tiangong-ai` binary with `tiangong-ai data describe google-patents.patents --json` to confirm the `data` command exists and inspect its operation contract, then invoke `tiangong-ai data run google-patents.patents <operation> --input <abs-request.json> --json` using a schema-bound `tiangong.data.run-request.v1` JSON file (never pass inline JSON strings to `--input`). If `data` is unavailable on PATH, or returns `429` / `rate-limited` / blocked, stop retrying immediately and pivot to `web-search` + `site:patentimages.storage.googleapis.com` direct PDF discovery.
- **Channel D — Paper PDFs & Supplementary Datasets**: Use `academic-paper-download` and `figshare-data-download` with a mandatory **Version of Record (VOR) gate**: reject `submittedVersion`, accepted manuscripts, pre-proofs, or unreviewed preprints as authoritative inventory evidence when the published VOR differs or lacks peer-reviewed SI verification.

### Stage 2: Progressive Acquisition & Consolidated Headed Queue

Delegate web pages, HTML tables, and attachment downloads to external `web-resource-acquire` (`npx skills use https://github.com/tiangong-ai/skills --skill web-resource-acquire --full-depth`):

1. Invoke `acquire.ts fetch --url <url> --out-dir <abs-dir> --timeout-sec 30 --max-total-sec 90` (progressing from `http` to `headless`; enable `--ai-targeted` to strip hidden DOM / prompt-injection chrome and emit clean Markdown `.md`, and `--capture-network` to sniff XHR/fetch attachment URLs; keep the default SSRF private/loopback IP guard enabled). Pass `--max-total-sec` on slow mirrors so trickling downloads fail fast instead of stalling a batch at the default `900s` hard cap.
2. Whenever targets hit Cloudflare Turnstile, WAF challenges, publisher paywalls, or institutional logins, never bypass gates or interrupt the batch with one-off popups. Queue every blocked URL into one consolidated `headed-queue.json` for a single batched human-controlled session (`headed-prepare` / `headed-finalize` or an explicit user-authorized loopback `--cdp-url`), then resume directly at Stage 3 without re-running Stages 0–1.
3. Verify SHA-256 digest, byte count, and file magic header (e.g., `%PDF-`) for every acquired binary before Stage 3 parsing.

### Stage 3: Tiered Document Reading & Mandatory Visual QA

Follow [references/document-reading-tiers.md](references/document-reading-tiers.md):

- **Tier 1 (Fast native extraction)**: Run `pdftotext -layout` for digital PDFs; native spreadsheet parsing (`xlsx` / `openpyxl` / CSV — never convert `.xlsx` SI workbooks to PDF or send them to MinerU); XML / `python-docx` for simple `.docx` tables; `--ai-targeted` `.md` for web pages.
- **Tier 2 (Mandatory Visual QA)**: Render key quantitative PDF table pages via `pdftoppm -png -r 200` and inspect rendered PNGs directly with native vision on **all** critical inventory, BOM, or emission tables, footnote units, and multi-column layouts, or whenever Tier 1 returns blank, garbled, or column-shifted cells. For complex merged-table `.docx` files, convert via `soffice --headless --convert-to pdf` and inspect via `pdftoppm -png` + native vision. Never rely on raw `pdftotext` alone for final numeric table transcription.
- **Tier 3 (Heavy OCR fallback)**: Invoke `mineru-with-images` / `document-granular-decompose` only for multi-page scanned or image-only PDFs lacking a readable text layer.

### Stage 4: Evidence Packaging, Basis Tagging & Commercial Quarantine

Emit the consumer-agnostic evidence bundle specified in [references/handoff-schema.md](references/handoff-schema.md) without modifying downstream datasets:

- **Verbatim basis preservation (no implicit conversion)**: Never convert units, concentrations, or reference properties implicitly and never overwrite source figures with downstream target units. Record verbatim `as_reported` numbers, units, denominators, solution concentrations, hydrate vs anhydrous state, make-up vs initial fill, `kg·km` vs `t·km`, and waste-flow direction in `evidence/chunks.jsonl`.
- **Objective `evidence_shape` classification**: Tag each source in `evidence/sources.jsonl` with one objective morphological label (`unit_process_lci`, `lcia_benchmark_only`, `bom_composition_only`, `stoichiometry_plus_utility`, `patent_or_technical_spec`, `background_context`), enforcing the EPD LCIA-vs-LCI separation so aggregated A1–A3 impact indicators are flagged `lcia_benchmark_only`.
- **Commercial DB quarantine (`LOCAL_COMPARISON_ONLY`)**: Tag any GaBi / Sphera, Ecoinvent, or licensed commercial background material as `LOCAL_COMPARISON_ONLY` in `evidence/sources.jsonl` and isolate it in `evidence-summary.md` so downstream workflows exclude it from public or remote drafts.
- **Explicit conflict logging**: Record main-body vs table contradictions (such as 10×/100× discrepancies), VOR mismatches, and missing denominator/basis definitions verbatim in `evidence/conflicts.jsonl`.
- **Bundle deliverables**:
  - `evidence/sources.jsonl` — source registry, SHA-256 checksum, VOR status, `evidence_shape`, and `LOCAL_COMPARISON_ONLY` / `REMOTE_ELIGIBLE` admission tag
  - `evidence/chunks.jsonl` — verbatim excerpts, exact page/table locators, extraction tier, `visual_qa_passed`, and `as_reported` unit/basis metadata
  - `evidence/conflicts.jsonl` — unresolved contradictions, 10×/100× magnitude flags, VOR discrepancies, and missing basis/denominator items
  - `evidence-summary.md` — concise consumer-agnostic harvest summary (source counts, basis traps, quarantined commercial comparisons, open questions, and pending `headed-queue.json` items)
  - `headed-queue.json` — optional consolidated human-assisted acquisition queue (whenever gated targets remain)
  - `runtime-skills/runtime-skill-resolution.json` — optional provenance log whenever external skills (`npx skills use`) were resolved

Downstream workflows (standalone research, `$lca-study`, `$source-evidence-dataset-development`, or `$foundry-tidas-import`) may consume this verified bundle for downstream extraction, normalization, and modeling on their own terms.

## Stop Rules

Stop immediately and report to the human caller when:

- The target seed lacks executable identity or both source starting points and discovery scope;
- Mandatory VOR verification fails on critical tables with no approved open/editorial fallback;
- Blocked high-value sources await human completion in `headed-queue.json`;
- Critical prose-vs-table contradictions or order-of-magnitude conflicts remain unresolved and block trustworthy reporting;
- Optional remote CLI inspection encounters `login-required` or a missing CLI capability (`<cmd> --help --json`).

## Done Criteria

- Every acquired source in `evidence/sources.jsonl` carries verified SHA-256 digest, VOR status, objective `evidence_shape`, and explicit admission disposition (`REMOTE_ELIGIBLE` or `LOCAL_COMPARISON_ONLY`);
- Critical PDF and complex `.docx` quantitative tables are visually verified via Tier 2 PNG inspection (`visual_qa_passed: true`) or explicitly marked unverified;
- All verbatim `as_reported` unit/concentration/basis metadata and contradictions are preserved in `evidence/chunks.jsonl` and `evidence/conflicts.jsonl`;
- `evidence-summary.md` summarizes harvest coverage, commercial-DB quarantine boundaries, unresolved `conflicts.jsonl` IDs, and any pending `headed-queue.json` items without performing downstream writes or modeling decisions.
