# Env (caller side)

- Default CLI runtime: `tiangong-lca` from `PATH` (optional `--cli-command <executable>` or `TIANGONG_LCA_CLI_COMMAND`)
- Local dev/CI override: `TIANGONG_LCA_CLI_DIR` or `--cli-dir`
- Official Production public configuration belongs to the CLI; configure custom environments only with the complete matching tuple:
  - `TIANGONG_LCA_API_BASE_URL`
  - `TIANGONG_LCA_SUPABASE_PUBLISHABLE_KEY`
  - `TIANGONG_LCA_OAUTH_CLIENT_ID`
  - Optional `--base-url` override as documented by `tiangong-lca admin embedding-run --help --json`

Wrapper behavior:

- the Node `.mjs` wrapper uses the configured CLI and injects the example `--input` file when none is provided
- set `TIANGONG_LCA_CLI_DIR` or pass `--cli-dir` only when you need a local CLI working tree
- all other flags are the standard `tiangong-lca admin embedding-run` flags
- internally it forwards to `tiangong-lca admin embedding-run`
- run `tiangong-lca auth doctor-auth --json` before queue mutation
- use a separate private `TIANGONG_LCA_SESSION_FILE` for each account/project/client context
- headless automation may receive only a short-lived `TIANGONG_LCA_ACCESS_TOKEN` bound to an explicit target from an approved orchestrator secret path
- never request, decode, print, or forward `TIANGONG_LCA_API_KEY`, a password, authorization code, access token, or refresh token
