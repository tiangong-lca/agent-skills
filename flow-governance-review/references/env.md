# Env

## Local-First Mode

Prefer local canonical JSON inputs when inspecting, diffing, patching, or validating Flow datasets. Local-only operations do not require remote credentials or login.

## Wrapper Resolution

Call `tiangong-lca` directly on `PATH`, or use the skill's bundled Node `.mjs` wrappers (`scripts/run-flow-governance-review.mjs` and `scripts/run-cli.mjs`), which default to `tiangong-lca` from `PATH`.

- Pass `--cli-command <executable>` or set `TIANGONG_LCA_CLI_COMMAND` to select another executable.
- Set `TIANGONG_LCA_CLI_DIR` or pass `--cli-dir` only when selecting an explicit local CLI working tree for dev/CI.

## Optional CLI Read / Write Inputs

Official Production public configuration belongs to the CLI and needs no Skills environment setup. Override it only with a complete custom environment tuple documented by CLI help:

- `TIANGONG_LCA_API_BASE_URL`
- `TIANGONG_LCA_SUPABASE_PUBLISHABLE_KEY`
- `TIANGONG_LCA_OAUTH_CLIENT_ID`
- `TIANGONG_LCA_REGION` (optional)

Run `tiangong-lca auth status --json` before remote reads and `tiangong-lca auth doctor-auth --json` before authorized writes. A `login-required` result is a human handoff to `tiangong-lca auth login` in a trusted terminal; the skill must not collect credentials, authorization codes, or tokens. For headless work, the orchestrator may inject one short-lived `TIANGONG_LCA_ACCESS_TOKEN` bound to an explicit target without exposing it to prompts, argv, logs, or artifacts. Use a separate private `TIANGONG_LCA_SESSION_FILE` for separate accounts.

Current wrapper actions (`dataset flow <action>`) that interact with remote datasets:

- Read actions: `search`, `get`, `list`, `versions`, `list-references`
- Authorized write actions: `create`, `save`, `delete`

Local-only commands that do not require remote credentials:

- `contract` (`dataset flow contract`)
- `validate` (`dataset flow validate`)
- `diff` (`dataset flow diff`)
- `patch` (`dataset flow patch`)
- `node scripts/read-public-rule.mjs --rule-id <id>`
- `node scripts/run-flow-governance-review-fixture.mjs`

## Notes

- Keep long-lived machine artifacts under an explicit output root such as `/abs/path/artifacts/<case_slug>/flow-processing/`.
- Read `tiangong-lca dataset flow <action> --help --json` before constructing request payloads.
- The Node `.mjs` wrapper does not load `.env` files; it forwards the current process environment to `tiangong-lca`.
