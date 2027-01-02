---
title: skills Validation Guide
docType: guide
scope: repo
status: active
authoritative: true
owner: skills
language: en
whenToUse:
  - when validating changed skills, wrappers, packaging rules, or documentation governance
  - when selecting proof for a skills repository PR
whenToUpdate:
  - when skill validation commands change
  - when wrapper or packaging proof expectations change
  - when docpact governance rules or CI behavior change
checkPaths:
  - .claude-plugin/marketplace.json
  - .gitattributes
  - .gitignore
  - AGENTS.md
  - .docpact/config.yaml
  - .github/workflows/ai-doc-lint.yml
  - scripts/validate-skills.mjs
  - scripts/check-toolchain.mjs
  - scripts/inspect-local-cli.mjs
  - scripts/qualify-ci-cli.mjs
  - scripts/lib/**
  - scripts/run-cli.mjs
  - scripts/sync-tidas-public-rules.mjs
  - package.json
  - pnpm-lock.yaml
  - test/**
  - "*/SKILL.md"
  - "*/agents/openai.yaml"
  - .githooks/pre-push
  - scripts/docpact
  - scripts/docpact-gate.sh
  - scripts/install-git-hooks.sh
lastReviewedAt: 2026-12-30
lastReviewedCommit: 03898a6ab73cbbfe4a9268058589e868630f3488
lastReviewedNote: "Recorded updated authoring-guidance contract checks for runtime discovery (--help --json / runtime describe --json), semantic bounded-repair next_actions without hardcoded PR #283, and single-task managed Foundry vs batch/direct-CLI boundaries (#201, resolves #199); CI and bootstrap fixtures remain unchanged."
related:
  - AGENTS.md
  - .docpact/config.yaml
  - docs/agents/repo-architecture.md
---

# skills Validation Guide

Install and validate with the exact repository toolchain:

```bash
pnpm install --frozen-lockfile
pnpm prepush:gate
```

The local `pre-push` hook runs docpact first, validates Node `24.19.0` / pnpm `11.24.0`, installs Skills from its frozen lockfile, and uses the installed PATH CLI or an explicit runtime selection. A matching-release local `tiangong-lca/cli` is installed/built only when explicitly selected and only after package/engine/lock/source-manifest evidence succeeds. A different candidate must already be prepared and pass the reviewed file/digest qualification before execution; the hook does not eagerly reinstall it. The hook then runs the repository test/validation gate. The GitHub `validate-skills` workflow classifies pull requests fail-closed via its `plan` job: pure skill-instruction/reference/metadata PRs run the Linux x64 `pr-fast` lane, while asset/runtime/launcher/inspection/script/test/dependency/configuration/Actions/`.gitattributes` pull requests, `push` to `main`, `ci:full`, and manual dispatch run the complete four-platform contract matrix; its exact CLI release pin remains independent of local candidates (with `node scripts/qualify-ci-cli.mjs` verifying the pinned CLI build in every consuming `contracts` job, or an unsharded fallback job). The three dedicated copied-Foundry suites skip that unrelated source checkout/install/build/qualification and retain their own empty-cache, immutable published Foundry/CLI/Node/TIDAS verification. When `scripts/validate-skills.mjs` runs with a local `--cli-dir`, it executes a single synchronous warm-up invocation before launching concurrent `runPool` workers so local dependency installation and build steps never race.

You may pass one or more skill directories to validate only the touched skill packages.

## Required Validation Shape

- Skill instruction changes require validating the touched skill package.
- Public-rule asset changes require `node scripts/sync-tidas-public-rules.mjs` verification and `node --test test/public-rules-package.test.mjs`; the latter checks isolated copies and rejects altered index/source identity.
- Wrapper contract changes require checking the paired `agents/openai.yaml` and `SKILL.md` together.
- Validation-script or test changes require running the full `pnpm prepush:gate` command when feasible.
- New CLI-backed skills must be added to the default validation list when they are intended to ship as part of the standard checked-in skill set.
- Wrapper-launcher changes require `pnpm test:launcher`, the pnpm consumer contract tests, missing-command guidance and retired-selection cases, source-manifest identity checks, and full skill validation against frozen, built CLI release merge `955642482771a270fd49a199d1d7c86fcccc9ce2` from canonical `tiangong-lca/cli`. The published Foundry bootstrap/provenance remains bound to its own qualified release source (0.1.15, bundled CLI 0.1.24).
- Local-candidate changes additionally require the qualification and original-consumer acceptance below; passing published-release checks does not qualify a separate candidate.
- Validate the pinned installed-consumer regression fixture's Process/Flow context packs (and the selected installed CLI's advertised contract/validation capabilities via `--help --json`) with the retired mixed SDK JSON/schema absent, and reject altered public-rule source identity. The earlier SDK 0.2.2 static-import limitation is historical evidence, not an active requirement.
- Launcher filesystem fixtures and expected paths must use the host `node:path` implementation. A test that passes a synthetic `platform` may validate executable dispatch, but must not combine that target platform with host-resolved fake paths.
- Repo-wide Markdown guards inventory only root-repository Git-tracked `*.md` paths through argv-based `git -C <root> ls-files -z`. Fixture and validator Git children remove inherited repository-location `GIT_*` variables first, so hook context cannot redirect their index or worktree; untracked or nested CI checkouts are not part of the Skills documentation contract.
- Documentation-governance changes require docpact validation.
- Remote-auth instruction changes require `test/oauth-skill-contract.test.mjs`, the repository-wide password-equivalent doc guard, validation against the exact OAuth-capable local CLI, and the full `pnpm prepush:gate` against the selected CLI with the required public capabilities.
- First-install bootstrap changes require `test/installed-hybrid-bootstrap.test.mjs`: copy each of the three hybrid-search skill directories into a fresh isolated directory, clear public auth/CLI overrides and executable search paths, prove a missing PATH command fails with setup guidance and offline help remains available, and prove no session file or outside repository launcher is used. Bundled launchers must match the root authority byte-for-byte. A separate human-controlled fresh browser login plus live redacted doctor/read-only search remains release acceptance, never a repository test credential.

## Installed consumer regression

`test/installed-cli-selection.test.mjs` runs a real isolated official CLI 0.2.0 install. The test-owned expected package digest is fixed independently of the consumer observation; the Node digest comes from the test host. This regression fixture is not production qualification. It copies QA and all three hybrid packages, removes executable search paths, compares a nonempty canonical Flow validation result against the shared direct entry (excluding only `context.observation.time`), checks unchanged input bytes and reads actual CLI version/selection provenance. No credentials or production data are used; search tests inspect native help and reject retired flags before transport.

Synthetic public-owner fixtures exercise changed internal asset/layout identities without Skills edits, native nonzero stdout/stderr and UNKNOWN byte preservation, no replay, incomplete/ambiguous selection, changed expectation bytes, owner identity drift and missing installations. Dedicated standalone native binary regressions additionally verify `<binary> runtime describe --json` dispatch with zero `@tiangong-lca/cli/runtime` import, direct binary path selection, rejection of Node-bound expectations, descriptor spoofing, and pre-dispatch refusal on tampered on-disk binary bytes. Existing source-candidate regressions remain mandatory. Both copied installed selection and missing/retired-selection regressions run on the existing four-platform matrix. All library bundles and the direct entry must be byte-identical to their root authority.

## Local Candidate Qualification and Acceptance

The caller must obtain the expected canonical commit and literal package version from the authorized assignment, preserve a clean isolated checkout, and verify frozen installation and build with Node `24.19.0` / pnpm `11.24.0` before inspection. The inspection output is an observation, not a qualification result. Review source/package/lock/TIDAS/dependency/build identities against that evidence and independently bind the exact inventory-file bytes. Keep the inventory and private operational evidence out of public Issues/PRs.

`test/local-cli-candidate.test.mjs` must exercise a real clean Git checkout and content inventories, rather than substituting a caller-created qualification object or mocked identity reader. Positive coverage must prove a different approved literal version can run with its reviewed file and external digest, and that matching-release `--cli-dir` without a candidate retains its original behavior. Required negative coverage includes:

- no qualification, one missing candidate flag, wrong file-byte digest, changed schema/expected commit/version/toolchain, and changed canonical source/package repository;
- dirty source, altered tracked source outside the entrypoint, package/lock/manifest or any actual pinned TIDAS schema mutation;
- missing or changed `dist/src/main.js`, `node_modules/.modules.yaml`, `node_modules/.pnpm/lock.yaml`, and changes anywhere in the qualified `dist`/`node_modules` trees;
- rejection before any automatic repair or CLI dispatch, rejection after preparation introduces identity drift, and qualification checks even with internal `prepareLocalCli: false`;
- preserved frozen-install-before-build ordering after successful preflight when mtimes require preparation, plus rechecking every identity before command dispatch.

Consumer tests must prove paired flag and `=value` forms, same-invocation environment selection, paths containing spaces, isolated copies of all three byte-identical hybrid-search bundles, nested wrapper propagation of the full directory/file/digest selection, and retired `--published-cli` rejection without fallback. A fixture-only pass cannot replace validation of the approved current-assignment CLI checkout and the original wrapper consumer that encountered the failure. Keep the rollout local until those checks and original-consumer validation have concrete evidence; report any FAILED/UNKNOWN original task unchanged and do not claim data/scientific acceptance or deployed behavior from repository tests.

Recovery must use another writable isolated checkout, fixed-toolchain frozen dependencies/build, a new observation, independent review and a new bound file digest. Changing the package version to bypass qualification, rewriting an old qualification, auto-repairing a preflight failure, and silent published fallback are not recovery paths. Foundry bootstrap/runtime qualification and task/attempt single-writer authorization remain separate acceptance boundaries.

## Docpact Validation

Run these commands for governance changes:

```bash
scripts/docpact validate-config --root . --strict
scripts/docpact lint --root . --base origin/main --head HEAD --mode enforce
```

During local implementation, use `--worktree` or an explicit `--files` list to include changes not yet committed. `.gitignore` excludes local generated reports under `.docpact/runs/`; that exclusion does not turn a saved report into public delivery evidence or authorize runtime work.

The manual `ai-doc-lint` workflow delegates to the same local docpact gate when remote reproduction is needed.

## Local Docpact Push Gate

Install the versioned local hook once per checkout:

```bash
./scripts/install-git-hooks.sh
```

The `pre-push` hook runs `scripts/docpact-gate.sh`, which delegates CLI lookup to `scripts/docpact` and performs strict config validation plus enforced lint before the push leaves the machine. It then runs `pnpm check:toolchain`, installs Skills with `pnpm install --frozen-lockfile`, and uses the PATH CLI or an explicit runtime selection. If `TIANGONG_LCA_CLI_DIR` is explicitly set, `scripts/check-toolchain.mjs --cli-dir` verifies the matching-release package/name/version/engine/lock evidence or, when both candidate variables are set, the complete reviewed candidate qualification. The hook eagerly prepares only matching-release checkouts; candidate wrappers retain the post-preflight preparation and identity recheck contract. It finishes with `pnpm prepush:gate`. The wrapper checks `DOCPACT_BIN`, Cargo install locations, Homebrew install locations, and then `PATH`, so local agent shells should not fail only because bare `docpact` is unavailable. The default comparison base is `origin/main`. Override it for unusual stacks with `DOCPACT_BASE_REF=<ref>` or `scripts/docpact-gate.sh --base <ref>`. The gate writes its detailed report to a temporary file so normal pushes do not create `.docpact/runs/` artifacts.

The semantic-only Foundry authoring package is included in default validation. Validate a copied isolated package for its entry metadata and local reference closure; it intentionally has no wrapper script or bootstrap runtime. Runtime/F1 and ordinary entry bootstrap qualification remain separate requirements of the full migration.

Default validation now includes 28 skill directories (the previous 27 plus `lca-evidence-harvest`). `test/lca-evidence-harvest.test.mjs` verifies package closure, relative Markdown links, pure-English/consumer-agnostic `SKILL.md` boundaries, CRLF normalization, read-only/VOR/visual-QA/quarantine/bundle-schema contracts, client-agnostic hygiene, and loose optional reuse by `source-evidence-dataset-development`, while `test/authoring-guidance-contract.test.mjs` and `test/oauth-skill-contract.test.mjs` scan `lca-evidence-harvest` as well. `test/lca-sci-search.test.mjs` covers `lca-sci-search`'s SCI-only enforcement, owner-only `env-file` loading, isolated child CWD, DOI/SI normalization, and multi-process concurrency. Validate the entry after an isolated copy and check its task/semantic field contracts against the selected Foundry source. Source validation is supplemented by original-script equality, the independently verified final Foundry 0.1.15 lock and the four-platform copied public cold/warm/bootstrap test. Both `dataset-fusion` and `full-context-localization` are covered by `test/authoring-guidance-contract.test.mjs` (including client-agnostic execution governance guardrails and boundary checks against `tidas-bilingual-transcreation`) and `test/oauth-skill-contract.test.mjs`. `test/authoring-guidance-contract.test.mjs` also enforces runtime capability discovery (`--help --json` / `runtime describe --json`) without stale CLI/Foundry version targets or historical PR numbers (`#171`/`#185`/`#283`) in active `SKILL.md` / `agents/openai.yaml` files, semantic bounded-repair `next_actions` guidance, and the single-task interactive managed Foundry vs multi-worker batch/direct-CLI boundary.

`test/foundry-bootstrap-package.test.mjs` checks both script SHA-256 values against the immutable C1 source and executes an isolated host bootstrap without its lock to prove refusal before installation or application launch. POSIX syntax is checked with `sh -n`; Run the PowerShell execution case on Windows without execution-policy bypass. These negative/source checks do not count as final public bootstrap qualification.

Marketplace changes must resolve every listed skill to a real package, preserve existing group memberships, and list the ordinary Foundry entry before its internal semantic role. Check the two-language installation guidance together. Catalogue presence alone does not qualify a missing F1 lock or replace four-platform public bootstrap tests.

For retained import/source-evidence helpers, review both invocation contexts: an independent CLI workflow keeps its original command/evidence capabilities, while a registered Foundry task consumes only current work items/actions and cannot enter the independent atomic workflow. Validate the changed skill and paired prompt together; this instruction review does not replace runtime no-replay tests.

`test/foundry-public-install.test.mjs` executes an isolated copy of the shipped Foundry entry against its adjacent final release lock. It begins with an empty private home/cache and a system-only PATH, verifies the downloaded manifest and actual Foundry/CLI/Node/TIDAS identities, performs a local cleanup task through start/status/resume, and rejects developer commands, changed scripts, a missing lock, changed cached manifests and changed base inventories. It restores the isolated altered bytes and verifies the runtime again. This credential-free installation proof is separate from the final live account RC01–RC06 evidence.

For Skills #118, the copied entry's type-wide Process interaction and dual-Process object-scope fixtures were delivered under the qualified 0.1.13 lock and remain mandatory under the current adjacent qualified 0.1.15 lock. They must prove a brief, a clear question, `investigate` retaining the original words, a superseding decision, fresh-process persistence, current row and interaction hashes, P2 work while P1 waits, exact per-object decision IDs, indexed adoption, P1-only correction and an honest partial recap. The earlier Foundry #197 read-only mine-water replay used 0.1.12 to expose a real source ambiguity and missing references; it does not validate or deliver the separate `tiangong-lca/data#33` XML repair. No synthetic or read-only result supplies scientific measurements or write permission.

The relevant pull-request/manual matrix runs the same test on all four supported native platforms and retains one `tiangong-skills.foundry-public-install.v1` report per platform. `FOUNDRY_INSTALL_PROOF_DIR` optionally selects an absolute output directory for these test reports; it is not forwarded to the installed runtime and cannot select its manifest or credentials. The report binds the independently qualified release expectation, shipped lock digest, observed runtime identity and individual check outcomes.

The Windows matrix partitions all repository tests deterministically through `scripts/lib/ci-test-shard.mjs` across four balanced shards (`foundry-core`, `foundry-interaction`, `foundry-object-scope`, and `contracts`, with `pnpm validate` on `contracts`), running `node --test --test-concurrency=1` in every shard so each test file retains exclusive scheduling, process isolation, complete test discovery and every existing timeout/assertion. All four platforms use the same four file partitions in the current matrix; the unsharded fallback retains `pnpm test`. Use `pnpm test --test-concurrency=1` for local Windows reproduction. This limits test-file interference with the private PowerShell and copied native consumers; it does not claim a runtime or operating-system root cause. Skills #144's source-bound sequential controls passed every environment group and the original public consumer, while adding private-profile, OS or module variables did not materially change the approximately 22.5-second steady startup cost. The two original 90-second startup failures and the second attempt's unlocated EPERM remain historical observations; diagnostic success alone does not resolve their cause or replace the full matrix.

For Skills #144 investigation, manual dispatch with `windows_diagnostics=true` selects a separate bounded Windows job. Its independent private-profile, OS and system-only module-path controls keep the original 90-second startup/refusal deadlines, immutable bootstrap hash and fresh private trees; a final original-environment probe checks ordering. It then runs the normal public-install path once without concurrent repository test files, retaining its 30-minute test timeout. Only after an actual Windows assessment failure, the explicit diagnostic guard adds a manifest-bound copied-native execution and immediate-removal control; code/syscall/path observations are limited to its owned temporary directory. This instrumentation is diagnostic only and does not change normal qualification execution. The 60-minute diagnostic job retains control, raw test and cleanup/owned-process termination evidence. This opt-in observation is separate from normal qualification: default dispatch and pull requests retain the complete four-platform matrix, and diagnostic success alone does not qualify a correction or waive a failed assertion.

The copied entry must execute an exact returned command action in a new process and retain ready runtime qualification. Its independent manifest digest must also reject a changed action-cache snapshot. These checks protect the managed-context correction from Foundry #151; running every continuation through the bootstrap alone cannot prove the returned-action contract. The relevant PR matrix also covers `.gitattributes` changes, because newline conversion must not alter the original final lock bytes.

The copied `lca-study` package is covered by installed-selection tests for byte-identical launcher closure, offline wrapper help/missing command, original argv/UNKNOWN preservation and refusal after expectation drift. For hosted calculation workflow guidance, trace the calculation-only request through the documented steps and installed CLI help: one baseline, current V2 capabilities, one completed run and its coverage. Use the base preparation’s reference Flow and unit, the frozen Scenario preparation’s input hash, and the run’s exact result and preparation artifacts to verify the documented bindings, impact axes and coverage. Check that an unmatched artifact cannot label results and that missing characterization remains distinct from zero. Review the case where V3–V6 are unavailable and confirm no optional capability is needed to reach the stop point. Separately trace a requested analysis or report to its explicit capability check and check that the original-intent recovery path is available in both cases. Repository tests use an explicitly synthetic owner and do not establish API or numerical execution. Actual installed CLI/auth/DB/native Worker numerical proof and optional report verification are separate runtime qualifications.

For the P3 Study extension, copied-wrapper tests preserve explicit v4 argv and original inputs, UNKNOWN and delegation-denial results without replay or fallback. Independent forward evaluation must exercise new-report approval, an ambiguous pending decision, original finalization versus later current state, and revoked/withdrawn sharing. Synthetic fixtures and instruction review do not replace the installed Skill/CLI/Platform actual flow under workspace #2180.

Study research changes must review representative cases: product-only goals, conflicting denominators, missing critical data, explicit state-100 background selection, complete aggregate LCI without double expansion, normal sparse LCIA applicability, and an installed CLI lacking new commands. Verify current command help and preserve existing hosted recovery and disclosure behavior. Instruction review is separate from autonomous Agent scenario evaluation; synthetic wrapper tests do not prove scientific modeling or hosted service completion.

The CI test source is fixed in the workflow and qualification script. Only after frozen installation and build does the script inspect that exact source and bind its ephemeral inventory for the validation job. This is a reviewed test policy, not approval for production data. Public installed regressions independently fix the package content identity.

Report guidance requires current `report render --help --json` capability checks, copied-wrapper argv/no-replay tests and an actual installed or reviewed source-candidate render. Inspect bilingual content and graph/result/source fidelity; browser/PDF qualification belongs to CLI. Do not claim autonomous scientific report correctness from a wrapper test.

## Measured CI fixture preparation (Skills #189)

[Full main run 48213871885](https://github.com/tiangong-lca/agent-skills/actions/runs/48213871885), attempt 1, source `a05374601996eba738e6c69b3128920b3f03a82c`, ran sixteen validation jobs. Each checked out, installed, built and qualified CLI source `955642482771a270fd49a199d1d7c86fcccc9ce2` (0.2.0), although only the four `contracts` jobs need that fixture for repository contracts and `pnpm validate`. The three copied-Foundry files use their private system-only environment and independently verified Foundry 0.1.15 / CLI 0.1.24 / Node 24.19.0 / TIDAS 0.3.3; they cannot consume the 0.2.0 candidate environment. Keep their original checks and empty caches.

The source CLI checkout, install/build and qualification steps now use the same `!matrix.shard || matrix.shard == 'contracts'` condition as their consumer. This reduces a full run from sixteen to four source fixture preparations, and `pr-fast` from four to one. An unsharded job still prepares the fixture. No artifact relay, cache trust, dependency pin, test partition, timeout, private home/cache, assertion, supported platform or public wrapper changed.

| Platform | Source fixture steps removed across its three Foundry jobs | Original test steps: core / interaction / object scope / contracts |
| --- | --- | --- |
| Linux x64 | 15 s | 52 / 145 / 145 / 57 s |
| Linux ARM64 | 16 s | 62 / 132 / 165 / 50 s |
| macOS ARM64 | 36 s | 117 / 225 / 289 / 78 s |
| Windows x64 | 34 s | 314 / 528 / 466 / 206 s |

These are measured baseline step intervals, rounded by GitHub to seconds. Removing the unused steps projects 101 summed job-seconds saved (75% fewer source fixture preparations); it is not an observed post-change P95 or a 101-second critical-path improvement. The slowest Windows interaction job had eleven seconds of those source fixture steps. Sharing a built source fixture would add producer scheduling and artifact transfer to avoid only 3–9 seconds of per-job install/build, so this change removes unused work directly. The long Foundry files remain indivisible single workflow assertions. Its Windows interaction report records a 62.455-second cold install plus fourteen later public-entry operations, mostly 28–46 seconds each; that startup cost remains observable and is not attributed to a proven OS fault.

Reproduce the baseline read-only with `gh api repos/tiangong-lca/agent-skills/actions/runs/48213871885/jobs --paginate`, select the sixteen `validate (` jobs and sum only `Checkout tiangong-lca-cli`, `Install and build CLI`, and `Qualify the pinned CLI test fixture` intervals in the twelve non-`contracts` jobs. Their job IDs are `147996681450`, `147996681476`, `147996681496`, `147996681538`, `147996681544`, `147996681562`, `147996681581`, `147996681585`, `147996681592`, `147996681605`, `147996681664`, and `147996681676`. The unchanged source/qualification pins and shard-inventory regression protect consumer coverage. Actual post-change four-platform timing remains a required PR observation; no hosted workflow was started by this local change. Local validation on macOS ARM64 passed the exact-toolchain `pnpm prepush:gate` against that freshly frozen-installed, built and qualified source fixture: 177 tests, 174 passed, zero failed, and the two Windows-only plus optional upstream-CLI smoke skipped; all 27 skill directories, 37 wrapper scripts and 16 targeted smokes validated. The three original public-install suites completed against their own immutable published runtime. Actionlint, strict Docpact configuration and changed-document lint passed.

## Local Study case acceptance

Evaluate the Study workflow with an explicitly qualified CLI and a fresh Model
runtime configuration. Preserve original materials and trace extracted quantities
to their source and denominator. Label task-authored synthetic records separately
from real read-only background data. Check exact state-100 background selection,
complete published LCI acquisition, explicit connections, local preparation and
actual native execution. Compare inventory and LCIA against an independent numeric
expectation, then vary the functional amount and an explicit foreground input.
Verify saved result reads, old Run preservation, the copied Skill launcher,
single-language report switching, graph interactions and PDF output.

Run computation without network access or developer native-library/cache paths.
Retain redacted validation and resource disposition in the delivery record; private
acquisition wrappers stay outside Git. Agent-guided execution proves that case,
not autonomous-agent reliability, other operating systems or scientific approval.

Study first-use guidance must cover an empty environment, reuse of a configured installation, a missing qualified CLI or native package, and login-required discovery. Check package-relative reference closure, the paired Agent prompt, copied-package offline setup behavior and the selected CLI command help. These checks do not prove public cold installation or native calculation; report those acceptance results separately.

Skills #142 adds copied Study V5 regression cases for explicit versioned argv, unchanged canonical configuration/input bytes, UNKNOWN preservation and denial without replay or authority changes. These are synthetic installed-owner boundary tests. Validate the touched package and canonical gate against the environment-selected qualified installation; actual V5 CLI/service/native/report qualification remains separate under workspace #2181. Preserve P2/P3 package, journal and launcher tests.

For the V6 Study method extension, copied-wrapper checks preserve explicit evidence/assessment/typed-task/report/review/export4 argv, exact original evidence and UNKNOWN state, no replay, and refusal before dispatch after expectation drift. Independently qualified installed-package offline help/schema and malformed-input checks supplement those synthetic owner fixtures. Independent forward testing should cover a missing product/phase declaration, recorded-unverified evidence, an ambiguous mutation, unavailable complete-sixteen N/W and current versus historical report/share authority. These checks do not replace the actual authorized non-production installed Skill/CLI→Edge/Database/native Worker/Storage/report flow, a real complete industry case or professional qualification under workspace #2181.

## Ordinary command regression

Default consumers call `tiangong-lca` without runtime expectation variables. Test PATH discovery in copied packages, explicit executable override, nested propagation, paths/spaces/Unicode and shell metacharacters as unchanged argv, ordinary CLI replacement without requalification, missing commands and nonzero/UNKNOWN preservation with one dispatch. Windows CI must execute npm/pnpm-style Node shims and preserve arguments without cmd.exe interpolation. Retain opt-in installed identity and explicit source tests; they are separate contracts.

Run `node --test test/cli-stdio.test.mjs` to verify exact stdout and stderr bytes beyond the default capture limit, stdin and native exit status through the shared entry and four standalone copies. The same regression checks explicit capture with its 64 MiB default `maxBuffer` and explicit overrides, caller-supplied input and writers, and the POSIX signal diagnostic. Run `node --test test/standalone-skill-scripts.test.mjs test/validate-skills.test.mjs` to verify standalone isolation and byte-equality across all 16 CLI-wrapper skill packages, `run-embedding-ft.mjs` `--input` behavior, `validate-skills.mjs` frontmatter/`openai.yaml`/doc-guard checks, and synchronous `--cli-dir` warm-up ordering.

Study instruction evaluation uses [representative prompts](../../test/fixtures/study/behavior-cases.md) for conversation-language selection/switching, product-specific material requests with purpose/source, unavailable-record alternatives, batch feedback, evidence-led progression, direct CLI discovery and upgrade advice, foreground/background iteration, explicit ordinary proxy Processes, signed supply/treatment and same-sign rejection without altering evidence, sparse characterization, precise input-error recovery and report correction. Keep instruction review, actual Agent traces and numerical verification separate. The shipped `lca-study/assets/proxy-example/request.json` supplies an offline calculation projection with an independently derived inventory of 14 kg fossil CO₂ per kg product (42 at demand 3), including a differently normalized aggregate background and an ordinary conversion's direct burden. Verify it through public prepare/calculate/result commands with a qualified method cache; no synthetic result establishes a real substitution's applicability.

## Foundry environment selection

`test/foundry-installed-entry.test.mjs` copies the complete skill, removes its historical bootstrap lock, and invokes two environment-selected entries through the same copied launcher. It verifies unchanged Unicode/shell-metacharacter argv, one dispatch, native UNKNOWN/exit/stderr preservation, missing-command guidance and the byte-identical shared command adapter. Installed Foundry package and actual managed-runtime checks remain owned by Foundry. The existing fixed-release bootstrap tests retain historical installation/returned-action coverage and cannot substitute for the environment-selection test.

Skills #159 extends copied-entry tests to the explicit CLI-managed mode with no Foundry PATH command. The regression binds exact runtime exec argv, manifest/digest/cache selection, caller CWD, a caller-relative file read, one native UNKNOWN/nonzero dispatch and pre-dispatch refusal of invalid configuration or unavailable discovery. The ordinary command regression reads a caller-relative local validation input with one dispatch and fails if authentication is attempted. These synthetic owners verify the adapter boundary; installed managed CLI/Foundry behavior and release/protocol qualification require their own owner evidence.

Review the import, curated-import and source-development instructions against an allowed scoped unit process, a restricted local-comparison background with supporting objects, unresolved mass-only scientific evidence and a project-specific geographic requirement. Check that local-only status reaches Process/Flow/Source/Model handoffs, unclear permission stays unresolved, and approved material still follows native validation and explicit write authorization.

The public-task reference also covers protocol-detected interaction/semantic draft preparation. Check its draft examples against the selected runtime's published schemas, the returned `prepared_task_input.value` handoff, ordered question/answer registration and separate semantic/approval stages. A 0.1.19 task retains the original strict descriptor path. Scientific repair guidance requires its own exposed protocol and current task-start lane, trusted deployment diagnostic and public owner contract. A default upgrade cannot replace an existing task's runtime or attempts.

## LCA SCI retrieval regression coverage

Run `node --test test/lca-sci-search.test.mjs test/lca-sci-search-regressions.test.mjs` for SCI payload, evidence identity, caller context and safe Windows dispatch changes. The tests use constructed child environments and synthetic credentials. Regression cases cover valid empty results versus provider errors, dry-run plan separation, ASCII-only DOI identity across query batches, distinct paragraph retention, Unicode and Wiley SICI suffixes, literal percent escapes, DOI URL decoding exactly once, source metadata fidelity, raw-input conflicts and preserved workspace refusal codes.

Set `TIANGONG_AI_CLI_SMOKE_ENTRY` to an already prepared public `tiangong-ai` JavaScript entry when running the same suites to include the real CLI dry-run contract. The smoke supplies a synthetic key, performs no search POST, and uses the public JavaScript executable on every supported host. Without that explicit entry, only this optional local smoke is skipped.
