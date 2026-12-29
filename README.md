---
docType: guide
scope: repo
status: active
authoritative: false
owner: skills
language: en
whenToUse:
  - when installing TianGong LCA skills
  - when checking wrapper execution expectations
whenToUpdate:
  - when skill installation guidance changes
  - when the unified CLI wrapper contract changes
checkPaths:
  - .claude-plugin/marketplace.json
  - README.md
  - README.zh-CN.md
  - scripts/lib/cli-launcher.mjs
  - scripts/inspect-local-cli.mjs
  - scripts/validate-skills.mjs
  - "*/SKILL.md"
  - "*/scripts/**"
lastReviewedAt: 2026-12-29
lastReviewedCommit: 9499c374b01bb545890698817e0e96799009f2e0
lastReviewedNote: "Removed stale CLI 0.1.24/0.2.0 and Foundry 0.1.15 runtime target claims, distinguished pinned historical CI/bootstrap fixtures from installed runtime discovery (--help --json / runtime describe --json), and documented the single-task managed Foundry vs batch/direct-CLI boundary (#201, resolves #199)."
---

# Tiangong LCA Skills

Repository: https://github.com/tiangong-lca/agent-skills

Use the `skills` CLI from https://github.com/vercel-labs/skills to install, update, and manage these skills.

## Install the CLI

```bash
npm i skills@latest -g
```

## Install

- List available skills (no install):
  ```bash
  npx skills add https://github.com/tiangong-lca/agent-skills --list
  ```
- Install all skills (project scope by default):
  ```bash
  npx skills add https://github.com/tiangong-lca/agent-skills
  ```
- Install specific skills:
  ```bash
  npx skills add https://github.com/tiangong-lca/agent-skills --skill flow-hybrid-search --skill process-hybrid-search
  ```

## Target agents and scope

- Target specific agents:
  ```bash
  npx skills add https://github.com/tiangong-lca/agent-skills -a codex -a claude-code
  ```
- Install globally (user scope):
  ```bash
  npx skills add https://github.com/tiangong-lca/agent-skills -g
  ```
- Scope notes:
  - Project scope installs into `./<agent>/skills/`.
  - Global scope installs into the per-agent user skills directory resolved by the `skills` CLI on the current platform. Use `npx skills list` to inspect the exact path on macOS, Linux, or Windows.

## Install method

- Interactive installs let you choose:
  - Symlink (recommended)
  - Copy

## Update and verify

- List installed skills:
  ```bash
  npx skills list
  ```
- Check for updates:
  ```bash
  npx skills check
  ```
- Update all skills:
  ```bash
  npx skills update
  ```

## External runtime skills

This repository owns checked-in TianGong LCA workflow skills. Fast-moving Tiangong KB research skills are consumed from their owning repositories at runtime instead of being mirrored here.

For source-evidence dataset development that needs SCI paper evidence, resolve the latest external skill from `tiangong-ai/skills`:

```bash
npx skills use https://github.com/tiangong-ai/skills --skill tiangong-kb-sci-search --full-depth
```

Optional local project install:

```bash
npx skills add https://github.com/tiangong-ai/skills --skill tiangong-kb-sci-search --agent '*' --yes --full-depth
npx skills update --project --yes
```

Consuming projects should record the resolved upstream ref and command in task artifacts. Do not copy `tiangong-kb-*` skill folders into this repository unless the ownership boundary changes deliberately.

For lightweight LCA-oriented SCI retrieval (`--sources sci` only, excluding non-SCI KB sources), use `$lca-sci-search`, which runs native Node TypeScript over the `@tiangong-ai/cli` binary with DOI deduplication and SI cue extraction.

## TianGong Foundry

Use `$foundry-tidas-import` as the ordinary managed Foundry entry for **single-task interactive lifecycles** (external dataset packages, source-evidence development, and continuing an existing Foundry task). It uses the managed runtime selected by the installation environment and keeps task outputs in a separate writable workspace. For **multi-worker high-concurrency batch authoring, full-library matrix regression, and bulk governance/publication**, use direct `tiangong-lca` CLI commands (inspecting `<cmd> --help --json`) or an external batch orchestrator instead of single-task managed Foundry workspaces.

```bash
npx skills add https://github.com/tiangong-lca/agent-skills --skill foundry-tidas-import
```

The `lca-foundry-workflows` marketplace package lists this entry first. `foundry-tidas-authoring` is an internal role loaded only for a current semantic work item; it is not a second task entry. The ordinary entry can use the runtime's work-item instructions when that internal role is not installed.

The ordinary entry uses the environment-configured managed `tiangong-foundry` through `scripts/run-foundry.mjs`. Follow [runtime setup](foundry-tidas-import/references/runtime-setup.md) for installation, manifest selection and read-only capability discovery. Deployment can adopt a compatible successor without changing skill files. Existing tasks continue their returned commands and exact runtime bindings. Retained bootstrap assets provide a fixed historical standalone-install compatibility path; current installation assets are maintained by Foundry releases.

### Specialized workflows

The existing skills retain their independent uses:

- `$external-dataset-curated-import`: BAFU, USLCI, and other structured LCA package imports through CLI conversion, canonical validation, evidence-led review and separate authorized create/save/review.
- `$lca-evidence-harvest`: strictly read-only, consumer-agnostic 5-stage multi-channel LCA evidence harvesting (parallel `$lca-sci-search`, regulatory/web search, patents, SI/Figshare, external `web-resource-acquire`), Tier-2 PNG visual table QA, Version of Record gating, commercial-DB `LOCAL_COMPARISON_ONLY` quarantine, and verbatim basis packaging into `evidence/{sources,chunks,conflicts}.jsonl` and `evidence-summary.md`.
- `$source-evidence-dataset-development`: evidence-driven data creation or update from PDFs, Word files, URLs, APIs, reports, database references, or scientific literature.
- `$dataset-rls-maintenance`: current-user RLS-scoped cleanup, delete/retire, reference repair, and redo planning for previously imported rows; orchestrates CLI maintenance plans and readback verification without private database access.
- `$dataset-fusion`: end-to-end fusion quality assessment (`D1`–`D9`), isolated openLCA IPC benchmarking, offline pre-write admission and simulation, OAuth-safe progressive CLI writes/deletions, and 120-row bit-exact readback; delegates read-only analysis to Foundry helpers (`foundry/reports/_fusion_lib` via `foundry/reports/run.sh`) and all mutations to public CLI commands.
- `$full-context-localization`: authorized post-import multi-table batch localization with glossary/geography locking, ISIC family clustering, full-record context assembly, resumable SQLite checkpoints, non-target-language byte-exact immutability, dual-schema/hygiene gates, independent cross-model semantic QA, and external-model processing registration; delegates single-dataset local extract/apply mechanics to `$tidas-bilingual-transcreation`.

## Call the CLI directly

Install the CLI using its [official instructions](https://github.com/tiangong-lca/cli#readme), make `tiangong-lca` available on the Agent's PATH, and start:

```sh
tiangong-lca --help
tiangong-lca auth status --json
tiangong-lca dataset process validate --input /absolute/path/process.json --json
```

Ordinary Skills need no installation directory, runtime expectation file or hash environment variables. Inspect the required command's `--help --json`; use the official update procedure when a capability is missing. Installation owns package integrity, and the CLI checks its own runtime compatibility.

Optional Node wrappers call the same PATH command. `--cli-command <executable>` or `TIANGONG_LCA_CLI_COMMAND` selects a custom location, including paths with spaces. Wrappers preserve argv, output and exit status without installing, building or replaying requests. Source development and opt-in runtime locking are described under [explicit runtime selection](docs/agents/repo-architecture.md#explicit-runtime-selection). Existing managed tasks retain owner-returned commands.

## Remote authentication

Remote skills use the CLI-owned Supabase OAuth session. Official Production requires no public environment setup or dashboard/client-ID handoff. The published CLI owns its public URL/key/client/callback profile; Skills do not copy it. Start with:

```bash
tiangong-lca auth status --json
```

If the result is `login-required`, stop the agent workflow and let the human user run `tiangong-lca auth login` in a trusted terminal. Skills and agents must never request a username, password, authorization code, access token, refresh token, or the deprecated encoded API key. Use `tiangong-lca auth doctor-auth --json` before account-sensitive reads or commits.

Only custom environments need a complete matching `TIANGONG_LCA_API_BASE_URL`, `TIANGONG_LCA_SUPABASE_PUBLISHABLE_KEY`, and registered `TIANGONG_LCA_OAUTH_CLIENT_ID` plus its exact callback. Partial custom settings must not inherit Production fields. Use a separate private `TIANGONG_LCA_SESSION_FILE` for each account/project/client context. Approved headless automation must explicitly set its destination/key and `TIANGONG_LCA_AUTH_MODE=access-token` before the orchestrator injects one short-lived `TIANGONG_LCA_ACCESS_TOKEN`; a token alone never selects Production and must never enter argv, prompts, logs, or artifacts. No legacy API-key mode exists.

The three hybrid-search skill folders are independently installable: each includes the same byte-checked launcher and explicit query guidance, without a Skills/CLI/Data Foundry checkout. The CLI remains the authentication authority.

## Validation

- Repository validation requires Node `24.19.0` and pnpm `11.24.0`; install the pinned validation package from `pnpm-lock.yaml` first:
  ```bash
  pnpm install --frozen-lockfile
  ```
- Validate the canonical CLI-backed wrappers and migration doc guards locally:
  ```bash
  pnpm validate
  ```
- Validate a reviewed local CLI source candidate with all three selection fields:
  ```bash
  TIANGONG_LCA_CLI_DIR=/path/to/tiangong-lca-cli \
  TIANGONG_LCA_CLI_CANDIDATE_FILE=/path/to/reviewed-candidate.json \
  TIANGONG_LCA_CLI_CANDIDATE_SHA256='<approved-sha256>' \
  pnpm validate
  ```
- Validate only the skills you changed:
  ```bash
  pnpm validate lifecycleinventory-review process-hybrid-search
  ```
- CI runs the same validation in `.github/workflows/validate-skills.yml` against its pinned CI test fixture (currently CLI 0.2.0 commit `955642482771a270fd49a199d1d7c86fcccc9ce2`, qualified after frozen installation and build strictly for CI fixture testing — not a target user CLI version). Likewise, the retained historical Foundry standalone-bootstrap compatibility path is tested against its own pinned 0.1.15 release lock and bundled CLI 0.1.24 fixture; active users and agents should target the installed runtime and discover capabilities through `tiangong-lca --help --json` for independent CLI use, `runtime describe --json` on the public installed Foundry entry, or verified deployment-owner release/protocol evidence and managed `doctor` in CLI-only Foundry deployments.
- A different local candidate requires the reviewed inventory and independent digest described below. Local candidate acceptance also requires real qualification failures, isolated bundled and nested-wrapper propagation, and validation by the original consumer; a generated inventory or fixture-only result does not complete that acceptance.

## Execution note

Skills in this repository are expected to be thin wrappers over the unified `tiangong-lca` CLI.

Current rules:

- active wrappers use the installed CLI's typed `dataset <type> <action>` and `review` interfaces (inspect `<cmd> --help --json` on the installed CLI; for managed Foundry, use `runtime describe --json` on the public installed entry or verified deployment-owner release/protocol evidence and managed `doctor` in CLI-only mode); retired command families are not aliases. Study setup/prepare/calculation extensions require their advertised capability in the selected runtime

- ordinary wrappers call tiangong-lca from PATH; a missing command returns installation guidance without package download or request replay
- source-development execution is opt-in only through `--cli-dir` or `TIANGONG_LCA_CLI_DIR`
- direct and nested wrappers propagate the same configured installation; retired published selection is rejected
- for legacy source-launcher compatibility only, a matching-release local checkout using `--cli-dir` alone is gated to the historical `@tiangong-lca/cli@0.1.24` source-manifest fixture (exact Node/pnpm engines, v9 `pnpm-lock.yaml`, and published TIDAS source manifest); all newer or other local CLI checkouts use the reviewed three-field candidate selection below, and ordinary use calls `tiangong-lca` from PATH
- that retained launcher qualification does not make retired CLI commands compatible with current Skills; use the required current capabilities
- other local package versions require the reviewed candidate file and externally supplied digest below; an explicit local failure never silently falls back to the published package
- the local pre-push hook validates local release or candidate evidence first; wrapper preparation installs with `pnpm install --frozen-lockfile` before `pnpm run build` when source mtimes require it and rechecks candidate identity before dispatch
- launcher execution uses argv arrays with `shell: false`, so paths containing spaces remain one argument and child exit/stdout/stderr are preserved
- for Process review, use `dataset process list`/`get` for discovery and exact canonical content, then `dataset process validate --input process.json`; semantic review remains Agent work
- call `tiangong-lca` directly; optional cross-platform Node wrappers forward to the same command
- skill wrappers should not bundle business-specific Python runtimes, shell shims, MCP transports, or private env parsers
- remote skill instructions must use CLI OAuth status/login/doctor handoff and must not add API-key flags or bearer examples
- if an atomic business capability is missing, add a native `tiangong-lca <noun> <verb>` command first, then update the skill to call it

### Reviewed local CLI candidates

Prepare a writable, isolated canonical `tiangong-lca/cli` checkout at the commit and literal package version approved for the assignment. Preserve its verified Node `24.19.0` / pnpm `11.24.0` frozen-install and build evidence. The checkout must be clean and already contain `dist/src/main.js`, `node_modules/.modules.yaml` and `node_modules/.pnpm/lock.yaml`.

The repository inspection tool observes that prepared checkout against caller-supplied expectations. Write a new file outside the CLI checkout:

```bash
node scripts/inspect-local-cli.mjs \
  --cli-dir /path/to/prepared-cli \
  --expected-commit "$APPROVED_CLI_COMMIT" \
  --expected-version "$APPROVED_CLI_VERSION" \
  --out /path/to/new-cli-inventory.json
```

The tool checks canonical source/package repository identity, clean tracked source content, all 18 pinned TIDAS schemas, package/lock/manifest identity and the complete prepared `dist` and `node_modules` content trees. Its inventory and printed digest are observations. Review them against the approved assignment and verified install/build evidence, then independently bind the exact inventory-file bytes before selecting the candidate. Inspection does not approve itself or grant execution or data-write permission.

Pass all three selections in one wrapper invocation:

```bash
node process-hybrid-search/scripts/run-process-hybrid-search.mjs \
  --cli-dir /path/to/prepared-cli \
  --cli-candidate-file /path/to/reviewed-cli-inventory.json \
  --cli-candidate-sha256 "$REVIEWED_CANDIDATE_SHA256" \
  --help
```

Both candidate flags also support `--flag=value`. Repository validation and nested wrappers propagate the same directory, file and digest through `TIANGONG_LCA_CLI_DIR`, `TIANGONG_LCA_CLI_CANDIDATE_FILE` and `TIANGONG_LCA_CLI_CANDIDATE_SHA256` in the same invocation:

```bash
TIANGONG_LCA_CLI_DIR=/path/to/prepared-cli \
TIANGONG_LCA_CLI_CANDIDATE_FILE=/path/to/reviewed-cli-inventory.json \
TIANGONG_LCA_CLI_CANDIDATE_SHA256="$REVIEWED_CANDIDATE_SHA256" \
pnpm validate
```

Missing or changed qualified artifacts are rejected before any automatic preparation. Once candidate preflight passes, the existing mtime-based frozen-install/build path remains available when needed; every recorded identity is checked again before the CLI command starts. Any drift stops dispatch. There is no public no-install switch, and an internal preparation skip cannot bypass qualification.

On failure, retain the original failed or UNKNOWN task and its recovery evidence. Prepare another isolated writable checkout, generate a new observation, review it and bind a new digest. Do not falsify the package version, edit the old qualification to fit changed files, or silently retry with the published CLI. This selection does not replace the retained historical Foundry standalone-bootstrap lock (0.1.15), update installed skills/runtimes, or change task/attempt ownership and single-writer data authorization.

## Foundry semantic work

`foundry-tidas-authoring` is an internal on-demand role for a concrete Foundry work item. It reads the supplied full context and returns evidence-backed decisions or patch files to the invoking workflow. It does not install a runtime, manage authentication, apply rows or perform database operations.

## LCA Study

For a first-time Agent with no Study installation, use the [getting-started guide](lca-study/references/getting-started.md). Copy this prompt after the guide is published on `main`:

```text
Read https://raw.githubusercontent.com/tiangong-lca/agent-skills/main/lca-study/references/getting-started.md, follow its setup instructions, and guide me through starting an LCA study.
```

The guide covers Skill installation, CLI installation and command checks, local engine readiness, human login when needed and the first research question. It reports unavailable release artifacts explicitly; it does not turn source availability into an installation guarantee.

Install `lca-study` to guide goal definition, evidence intake/extraction, explicit foreground/background Model construction, calculation and reporting. It is independently copyable and calls the installed tiangong-lca command above. For local reporting the Skill composes editable JSON and calls `report render`; the CLI generates a self-contained HTML report with an embedded model, language switching and browser PDF printing. Local research requires neither a hosted Study nor signed-export configuration.

Optional hosted Study, scenario comparison, review/finalization and named sharing use the selected service’s admitted commands and independently configured export trust anchors. These paths preserve original mutation recovery, one-use delegation and UNKNOWN recovery boundaries. P2 exports remain unreviewed historical copies; neither a signature nor actor approval proves current access or independent scientific certification. Dataset authoring and publication remain separate workflows.

For a calculation-only request, reuse the selected Model and return its actual results without requiring a report. Hosted V2 calculation and optional V3 analysis/reporting, V4 review/sharing, V5 sensitivity/uncertainty and V6 method assessment remain available through the [hosted reference](lca-study/references/hosted-study.md), subject to installed commands and service admission.
