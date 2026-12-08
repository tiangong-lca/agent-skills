---
name: lca-evidence-harvest
description: Orchestrate strictly read-only upstream multi-channel LCA/LCI evidence harvesting, progressive document acquisition, mandatory visual PDF table QA, scientific normalization, commercial-DB quarantine, and modeling-route classification before $source-evidence-dataset-development or $foundry-tidas-import.
---

# LCA Evidence Harvest

Use this read-only upstream orchestration skill before creating or updating TIDAS Flow, Process, Source, or LifeCycleModel datasets when evidence must first be discovered, acquired, visually verified, Scientifically reconciled, and classified from heterogeneous sources.

This skill produces a reusable evidence dossier and modeling brief (`evidence/*.jsonl`, `modeling-brief.md`, and optional `headed-queue.json`) consumed downstream by `$source-evidence-dataset-development`, `$process-automated-builder`, `$lifecyclemodel-automated-builder`, or `$foundry-tidas-import`.

## Hard Boundaries & Execution Governance

- **Strictly read-only**: Never write database rows, create remote drafts, submit reviews, or mutate dataset persistence. Leave all dataset mutations to downstream workflows after explicit admission and validation gates pass.
- **Zero vendoring**: Never copy external `tiangong-ai/skills` packages (such as `tiangong-kb-sci-search` or `web-resource-acquire`) into this repository. Resolve external skills at runtime with `npx skills use` and log provenance in `runtime-skills/runtime-skill-resolution.json`.
- **Zero credential collection**: Never request, parse, log, or emit usernames, passwords, authorization codes, cookies, access tokens, refresh tokens, or legacy API keys.
- **Zero security/bot bypass**: Never bypass CAPTCHAs, Cloudflare Turnstile, paywalls, SSRF private-IP guards, or login walls. Never probe or discover sibling checkouts.
- **Optional remote seed lookup (CLI OAuth)**: If you read an existing Flow/Process seed from a remote environment, pre-verify every CLI verb with `tiangong-lca <cmd> --help --json` first, check `tiangong-lca auth status --json` (and `tiangong-lca auth doctor-auth --json` when account-sensitive), and use a dedicated private `TIANGONG_LCA_SESSION_FILE` per account/project/client. When `login-required` is returned, stop and hand `tiangong-lca auth login` to a human-controlled trusted terminal.
- **Client-agnostic execution governance guardrails**:
  1. **CLI verb pre-verification**: Always inspect `<cmd> --help --json` on the installed `tiangong-lca` CLI before planning or invoking any command; if a required capability is absent, stop and report qualified adoption as incomplete.
  2. **Decision-point human confirmation**: Always pause for explicit human confirmation at every plan-designated decision point — even during autonomous runs — unless the human explicitly waives that checkpoint.
  3. **Channel deviation stop-and-report**: Never silently fall back from approved CLI/RLS or sanctioned acquisition channels to direct SQL, privileged roles, or internal CLI modules (`dist/src/*`). Stop immediately, report the blocker and options, and await explicit human approval.

## 7-Stage Pipeline

### Stage 0: Target Seed & Disambiguation

Before running retrieval:

1. Record the target seed in ordinary working notes: product/process/material name, CAS number, chemical formula or specification grade, reference unit and basis (e.g., `100%` active ingredient vs `30%` aqueous solution, anhydrous vs hydrate, `kg·km` vs `t·km`, waste-treatment input direction), geography/time window, and data-admission / license scope (`local-only` vs `remote-eligible`).
2. Build multilingual synonym sets (`EN`, `ZH`, and domain `DE`/`JA` equivalents where standard) and **explicit same-CAS homonym exclusions** (for example, CAS `7782-42-5` must separate *graphite electrodes* from *natural flake graphite* before query execution).
3. If both target identity and discovery scope are missing or unexecutable, stop and request clarification before retrieval.

### Stage 1: Multi-Channel Retrieval Routing

Select channels dynamically using [references/channel-routing-matrix.md](references/channel-routing-matrix.md):

- **Channel A — SCI Literature**: Prefer `$lca-sci-search` (`--sources sci` only) with short non-Boolean EN+ZH keyword queries, DOI deduplication, and Supporting Information (SI) cue extraction; or resolve `tiangong-kb-sci-search` via `npx skills use https://github.com/tiangong-ai/skills --skill tiangong-kb-sci-search --full-depth` and log exact resolved ref/commit in `runtime-skills/runtime-skill-resolution.json`.
- **Channel B — Official, Regulatory, Industry & EPD**: Use `web-search` + `extract` for EU BREF/BAT, US EPA AP-42, EU JRC, IBU/EPD declarations, Chinese pollutant emission/discharge coefficient manuals, and Chinese completion environmental acceptance monitoring reports (`竣工环境保护验收监测报告`) whenever EIA drafts redact numeric inventory tables.
- **Channel C — Patents**: Use `google-patents-fetch`; if rate-limited (`429` / `rate-limited`), switch immediately to `web-search` + `site:patentimages.storage.googleapis.com` or Google Patents URL extraction rather than polling repeatedly.
- **Channel D — Paper PDFs & Supplementary Datasets**: Use `academic-paper-download` and `figshare-data-download` with a mandatory **Version of Record (VOR) gate**: reject `submittedVersion`, accepted-manuscript/pre-proof PDFs, or unreviewed preprints as authoritative inventory sources when the published VOR differs or lacks peer-reviewed SI verification.

### Stage 2: Progressive Acquisition & Consolidated Headed Queue

Delegate web pages, HTML tables, and attachment downloads to external `web-resource-acquire` (`npx skills use https://github.com/tiangong-ai/skills --skill web-resource-acquire --full-depth`):

1. Progress from `http` → `headless` (enable `--ai-targeted` to strip hidden DOM / prompt-injection chrome and emit clean Markdown `.md`, and `--capture-network` to sniff XHR/fetch attachment URLs; keep the default SSRF private/loopback IP guard enabled).
2. Whenever targets hit Cloudflare challenges, publisher paywalls, or institutional logins, do not bypass gates or repeatedly spawn interactive popups. Queue all blocked URLs into one consolidated `headed-queue.json` for a single batched human-controlled session (`headed-prepare` / `headed-finalize` or an explicit user-authorized loopback `--cdp-url`).
3. Verify SHA-256 digest, byte count, and file magic header (e.g., `%PDF-`) for every acquired binary before Stage 3 parsing.

### Stage 3: Tiered Document Reading & Mandatory Visual QA

Follow [references/document-reading-tiers.md](references/document-reading-tiers.md):

- **Tier 1 (Fast native extraction)**: `pdftotext -layout`, `xlsx`, `docx`, or `--ai-targeted` `.md` for clean digital text and initial page/table locator sweeps.
- **Tier 2 (Mandatory Visual QA)**: Render key LCI/BOM/emission PDF table pages via `pdftoppm -png -r 200` and inspect rendered PNGs directly with native vision on **all** key quantitative tables, footnote units, multi-column layouts, or whenever Tier 1 returns blank, garbled, or column-shifted cells. Never rely on raw `pdftotext` alone for final quantitative table transcription.
- **Tier 3 (Heavy OCR fallback)**: Invoke `mineru-with-images` / `document-granular-decompose` only for multi-page scanned/image-only PDFs where native text is absent.

### Stage 4: Scientific Verification, Explicit Normalization & Commercial Quarantine

- **Never convert properties or units implicitly**: Never apply hidden unit, concentration, or default-property assumptions. Record verbatim source value, unit, and basis (`as-reported`), then show the explicit documented conversion formula and physical conditions (e.g., `30%` NaOH solution vs `100%` active NaOH, anhydrous vs hydrate mass ratio, make-up vs initial fill, `t·km` vs `kg·km`) in `field-evidence.jsonl`.
- **Technology clustering & uncertainty**: Group multi-source inventories by distinct industrial route, compute `[min, median, max]` ranges per exchange, verify elemental/mass/energy balances, and cross-check main-body prose against tables. Record 10×/100× typos or body-vs-table contradictions explicitly in `conflicts.jsonl` rather than silently picking one figure.
- **EPD LCIA-vs-LCI guard**: Keep cradle-to-gate EPD LCIA impact indicator totals (`A1–A3` GWP, AP, EP, etc.) strictly separate from unit-process elementary-flow LCI exchanges; never write LCIA totals into LCI exchange rows.
- **Commercial DB quarantine (`LOCAL_COMPARISON_ONLY`)**: Classify GaBi / Sphera, Ecoinvent, or other licensed commercial derivatives as `LOCAL_COMPARISON_ONLY` in `evidence/sources.jsonl` and `modeling-brief.md`. Carry that non-exportable disposition to every derived or dependent object and never admit them into public or remote draft scopes.

### Stage 5: Modeling Route Classification

Assign each target to one of five canonical modeling routes in `modeling-brief.md`:

| Route | Trigger Pattern | Recommended Downstream Handoff |
| --- | --- | --- |
| `direct_unit_process` | Clean single-technology gate-to-gate unit LCI with verified reference flow | `$source-evidence-dataset-development` / `$process-automated-builder` |
| `multi_route_synthesis` | Multiple viable routes or multi-plant literature requiring weighted/archetype synthesis | `$source-evidence-dataset-development` (plus human route confirmation) |
| `bom_to_model_then_process` | Assembled equipment/machinery/electronics BOM requiring foreground product system | `$lifecyclemodel-automated-builder` + `$process-automated-builder` |
| `waste_treatment_or_recycling` | End-of-life treatment, recycling, or multi-output substitution/allocation boundary | `$source-evidence-dataset-development` (with explicit allocation/sign record) |
| `stoichiometry_plus_industrial_fallback` | Scarce direct LCI requiring stoichiometric backbone + BREF/industry utility proxies | `$source-evidence-dataset-development` (explicit proxy & uncertainty notes) |

### Stage 6: Standardized Handoff Contract

Emit the normalized workspace bundle defined in [references/handoff-schema.md](references/handoff-schema.md):

- `evidence/sources.jsonl` — source registry, VOR status, license/admission scope, SHA-256 checksum
- `evidence/chunks.jsonl` — extracted text/table/vision-verified snippets with exact page/table locators
- `evidence/field-evidence.jsonl` — normalized exchange/field candidates linking `as_reported` → `explicit_formula` → `[min, median, max]`
- `evidence/conflicts.jsonl` — unresolved contradictions, 10×/100× anomalies, VOR discrepancies, missing critical inputs
- `modeling-brief.md` — synthesized route classification, boundary, quarantined commercial comparisons, open human decisions, and downstream target
- `headed-queue.json` — optional consolidated human-assisted acquisition queue (whenever gated targets remain)
- `runtime-skills/runtime-skill-resolution.json` — optional provenance log whenever external skills (`npx skills use`) were resolved

Downstream handoff: pass this verified bundle directly to `$source-evidence-dataset-development` (resuming at contract/validation/authoring with all admission and conflict flags preserved) or return it to `$foundry-tidas-import` as requested read-only input.

## Stop Rules

Stop immediately and report to the human caller when:

- The target seed lacks executable identity or both source starting points and discovery scope;
- Mandatory VOR verification fails on critical tables with no approved open/editorial fallback;
- Blocked high-value sources await human completion in `headed-queue.json`;
- Critical mass-balance errors or order-of-magnitude conflicts remain unresolved without an explicit human decision;
- Optional remote CLI inspection encounters `login-required` or a missing CLI capability (`<cmd> --help --json`).

## Done Criteria

- Every captured source in `evidence/sources.jsonl` carries verified digest, VOR status, and explicit admission disposition (`REMOTE_ELIGIBLE` or `LOCAL_COMPARISON_ONLY`);
- Key PDF quantitative tables are visually verified via Tier 2 PNG inspection (`visual_qa_passed: true`) or explicitly marked unverified;
- All unit/concentration conversions are documented explicitly without implicit assumptions;
- `modeling-brief.md` records technology clustering, modeling route, commercial-DB quarantine boundaries, unresolved `conflicts.jsonl` IDs, and downstream handoff target.
