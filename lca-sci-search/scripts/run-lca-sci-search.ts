#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { appendFile, lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import {
  assertSciOnlySource,
  buildSciPayload,
  executeSciQuery,
  resolveTiangongAiCli,
} from "./lib/cli-runner.ts";
import {
  assertNoEmbeddedSecrets,
  collectConfiguredSecrets,
  loadOwnerEnvFile,
  redactSecrets,
  SciPolicyError,
} from "./lib/env.ts";
import { collectAndNormalizeHits } from "./lib/normalize.ts";
import type {
  LcaSciSearchResult,
  QueryExecutionSummary,
  SciQueryPayload,
  SciQuerySpec,
} from "./lib/types.ts";

function printHelp(): void {
  console.log(
    `lca-sci-search — LCA-oriented SCI retrieval over @tiangong-ai/cli (SCI source only)

Usage:
  run-lca-sci-search.ts --query <text> [--query <text> ...] [options]
  run-lca-sci-search.ts --input <sci-request.json> [options]
  run-lca-sci-search.ts --queries-file <queries.json|jsonl> [options]

Options:
  --query <text>           Query text (repeatable for multilingual/synonym queries)
  --input <file.json>      Raw sci_search JSON payload (query settings belong in this file)
  --queries-file <file>    JSON array or JSONL of query strings or query spec objects
  --sources <src>          Only 'sci' is permitted (default: sci)
  --journal <name>         Filter by exact journal name (repeatable)
  --date-from <YYYY-MM-DD> Publication date lower bound (or UNIX seconds)
  --date-to <YYYY-MM-DD>   Publication date upper bound (or UNIX seconds)
  --top-k <n>              Results per query (default: 8)
  --ext-k <n>              Adjacent chunk expansion per hit (default: 2)
  --get-meta               Include article metadata (default: true)
  --no-get-meta            Omit article metadata
  --concurrency <n>        Max parallel queries for batch runs (1..8, default: 3)
  --env-file <path>        Owner-only (chmod 600) dotenv file with SCI credentials
  --ai-cli-bin <path>      Explicit tiangong-ai executable path
  --api-base-url <url>     Override Tiangong search API base URL
  --region <name>          Override x-region header
  --timeout <sec>          Request timeout in seconds
  --output <abs-path>      Atomically write full JSON output to file
  --log-file <abs-path>    Append non-secret JSONL execution log
  --dry-run                Forward --dry-run to tiangong-ai (masked headers, no live POST)
  --json                   Output structured JSON envelope
  --help, -h               Show help

Environment:
  TIANGONG_SCI_APIKEY or TIANGONG_AI_APIKEY (via process env or chmod-600 --env-file).
  Credentials are never accepted in JSON payloads or CLI flags.
`.trim(),
  );
}

function takeValue(argv: string[], idx: number, flag: string): [string, number] {
  const eq = argv[idx]!.indexOf("=");
  if (eq !== -1) {
    return [argv[idx]!.slice(eq + 1), idx];
  }
  const next = argv[idx + 1];
  if (next === undefined) {
    throw new SciPolicyError(`Missing value for ${flag}`, "INVALID_ARGS", 2);
  }
  return [next, idx + 1];
}

function parsePositiveInt(raw: string, flag: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new SciPolicyError(`${flag} must be a positive integer (got: ${raw})`, "INVALID_ARGS", 2);
  }
  return n;
}

function parseNonNegativeInt(raw: string, flag: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) {
    throw new SciPolicyError(`${flag} must be a non-negative integer (got: ${raw})`, "INVALID_ARGS", 2);
  }
  return n;
}

async function readRegularJsonFile(filePath: string): Promise<string> {
  const resolved = path.resolve(filePath);
  const st = await lstat(resolved);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new SciPolicyError(`Input file must be a regular non-symlink file: ${resolved}`, "INVALID_INPUT_FILE", 2);
  }
  return await readFile(resolved, "utf8");
}

async function loadQueriesFile(filePath: string): Promise<SciQuerySpec[]> {
  const raw = await readRegularJsonFile(filePath);
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new SciPolicyError(`queries-file is empty: ${filePath}`, "EMPTY_QUERIES_FILE", 2);
  }

  let items: unknown[];
  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) {
      throw new SciPolicyError("JSON queries-file must be an array.", "INVALID_QUERIES_FILE", 2);
    }
    items = parsed;
  } else {
    items = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  }

  assertNoEmbeddedSecrets(items);

  return items.map((item, idx) => {
    if (typeof item === "string") {
      return { label: `q${idx + 1}`, query: item };
    }
    if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      if (typeof obj.sources === "string") {
        assertSciOnlySource(obj.sources);
      }
      return {
        label: typeof obj.label === "string" ? obj.label : `q${idx + 1}`,
        query: typeof obj.query === "string" ? obj.query : undefined,
        journals: Array.isArray(obj.journals)
          ? obj.journals.filter((x): x is string => typeof x === "string")
          : typeof obj.journal === "string"
            ? [obj.journal]
            : undefined,
        dateFrom: typeof obj.dateFrom === "string" ? obj.dateFrom : undefined,
        dateTo: typeof obj.dateTo === "string" ? obj.dateTo : undefined,
        topK: typeof obj.topK === "number" ? obj.topK : typeof obj.top_k === "number" ? obj.top_k : undefined,
        extK: typeof obj.extK === "number" ? obj.extK : typeof obj.ext_k === "number" ? obj.ext_k : undefined,
        getMeta: typeof obj.getMeta === "boolean" ? obj.getMeta : typeof obj.get_meta === "boolean" ? obj.get_meta : undefined,
        filter: obj.filter && typeof obj.filter === "object" ? (obj.filter as Record<string, string[]>) : undefined,
        datefilter: obj.datefilter && typeof obj.datefilter === "object" ? (obj.datefilter as SciQuerySpec["datefilter"]) : undefined,
      };
    }
    throw new SciPolicyError(`Invalid query entry at index ${idx}`, "INVALID_QUERIES_FILE", 2);
  });
}

async function runPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIdx = 0;
  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= items.length) return;
        results[idx] = await fn(items[idx]!, idx);
      }
    }),
  );
  return results;
}

async function writeAtomicJson(outputPath: string, content: string, runId: string): Promise<string> {
  const resolved = path.resolve(outputPath);
  const dir = path.dirname(resolved);
  await mkdir(dir, { recursive: true });
  const tmpPath = path.join(dir, `.tmp-${runId}-${path.basename(resolved)}`);
  try {
    await writeFile(tmpPath, content, "utf8");
    await rename(tmpPath, resolved);
    return resolved;
  } catch (err) {
    await rm(tmpPath, { force: true }).catch(() => undefined);
    throw err;
  }
}

async function main(): Promise<void> {
  const startedAtMs = Date.now();
  const runId = randomUUID();
  const argv = process.argv.slice(2);

  const cliQueries: string[] = [];
  const journals: string[] = [];
  const queryOptionFlags: string[] = [];
  let inputFile: string | undefined;
  let queriesFile: string | undefined;
  let dateFrom: string | undefined;
  let dateTo: string | undefined;
  let topK = 8;
  let extK = 2;
  let getMeta = true;
  let concurrency = 3;
  let envFile: string | undefined;
  let aiCliBin: string | undefined;
  let apiBaseUrl: string | undefined;
  let region: string | undefined;
  let timeoutSec: number | undefined;
  let outputPath: string | undefined;
  let logFile: string | undefined;
  let dryRun = false;
  let asJson = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const flag = arg.includes("=") ? arg.slice(0, arg.indexOf("=")) : arg;
    if (["--journal", "--date-from", "--date-to", "--top-k", "--ext-k", "--get-meta", "--no-get-meta"].includes(flag)) {
      queryOptionFlags.push(flag);
    }
    if (flag === "--help" || flag === "-h") {
      printHelp();
      process.exitCode = 0;
      return;
    } else if (flag === "--query") {
      const [val, nextIdx] = takeValue(argv, i, flag);
      i = nextIdx;
      cliQueries.push(val);
    } else if (flag === "--input") {
      [inputFile, i] = takeValue(argv, i, flag);
    } else if (flag === "--queries-file") {
      [queriesFile, i] = takeValue(argv, i, flag);
    } else if (flag === "--sources") {
      const [val, nextIdx] = takeValue(argv, i, flag);
      i = nextIdx;
      assertSciOnlySource(val);
    } else if (flag === "--journal") {
      const [val, nextIdx] = takeValue(argv, i, flag);
      i = nextIdx;
      journals.push(val);
    } else if (flag === "--date-from") {
      [dateFrom, i] = takeValue(argv, i, flag);
    } else if (flag === "--date-to") {
      [dateTo, i] = takeValue(argv, i, flag);
    } else if (flag === "--top-k") {
      const [val, nextIdx] = takeValue(argv, i, flag);
      i = nextIdx;
      topK = parsePositiveInt(val, flag);
    } else if (flag === "--ext-k") {
      const [val, nextIdx] = takeValue(argv, i, flag);
      i = nextIdx;
      extK = parseNonNegativeInt(val, flag);
    } else if (flag === "--get-meta") {
      getMeta = true;
    } else if (flag === "--no-get-meta") {
      getMeta = false;
    } else if (flag === "--concurrency") {
      const [val, nextIdx] = takeValue(argv, i, flag);
      i = nextIdx;
      concurrency = parsePositiveInt(val, flag);
      if (concurrency > 8) concurrency = 8;
    } else if (flag === "--env-file") {
      [envFile, i] = takeValue(argv, i, flag);
    } else if (flag === "--ai-cli-bin") {
      [aiCliBin, i] = takeValue(argv, i, flag);
    } else if (flag === "--api-base-url") {
      [apiBaseUrl, i] = takeValue(argv, i, flag);
    } else if (flag === "--region") {
      [region, i] = takeValue(argv, i, flag);
    } else if (flag === "--timeout") {
      const [val, nextIdx] = takeValue(argv, i, flag);
      i = nextIdx;
      timeoutSec = parsePositiveInt(val, flag);
    } else if (flag === "--output") {
      [outputPath, i] = takeValue(argv, i, flag);
    } else if (flag === "--log-file") {
      [logFile, i] = takeValue(argv, i, flag);
    } else if (flag === "--dry-run") {
      dryRun = true;
    } else if (flag === "--json") {
      asJson = true;
    } else {
      throw new SciPolicyError(`Unknown option: ${arg}`, "INVALID_ARGS", 2);
    }
  }

  if (inputFile && queryOptionFlags.length > 0) {
    throw new SciPolicyError(
      `--input cannot be combined with ${Array.from(new Set(queryOptionFlags)).join(", ")}; put those query settings in the raw JSON payload.`,
      "RAW_INPUT_OPTION_CONFLICT",
      2,
    );
  }

  let effectiveEnv: NodeJS.ProcessEnv = { ...process.env };
  let extraSecrets: string[] = [];

  if (envFile) {
    const loaded = await loadOwnerEnvFile(envFile, effectiveEnv);
    effectiveEnv = loaded.env;
    extraSecrets = loaded.secretValues;
  }

  const querySpecs: SciQuerySpec[] = [];

  if (inputFile) {
    const rawText = await readRegularJsonFile(inputFile);
    const rawJson = JSON.parse(rawText) as Record<string, unknown>;
    assertNoEmbeddedSecrets(rawJson);
    if (typeof rawJson.sources === "string") {
      assertSciOnlySource(rawJson.sources);
    }
    querySpecs.push({
      label: "input",
      query: typeof rawJson.query === "string" ? rawJson.query : "",
      rawPayload: rawJson,
    });
  }

  for (let i = 0; i < cliQueries.length; i++) {
    querySpecs.push({ label: `q${i + 1}`, query: cliQueries[i]! });
  }

  if (queriesFile) {
    const loadedSpecs = await loadQueriesFile(queriesFile);
    querySpecs.push(...loadedSpecs);
  }

  if (querySpecs.length === 0) {
    throw new SciPolicyError(
      "Provide at least one --query, --input, or --queries-file.",
      "MISSING_QUERY",
      2,
    );
  }

  const payloads: Array<{ label: string; payload: SciQueryPayload }> = querySpecs.map(
    (spec, idx) => ({
      label: spec.label ?? `q${idx + 1}`,
      payload: buildSciPayload(spec, {
        journals,
        dateFrom,
        dateTo,
        topK,
        extK,
        getMeta,
      }),
    }),
  );

  const cli = resolveTiangongAiCli(aiCliBin, effectiveEnv);

  const execResults = await runPool(payloads, concurrency, async (item) => {
    const res = await executeSciQuery({
      cli,
      payload: item.payload,
      env: effectiveEnv,
      extraSecrets,
      dryRun,
      apiBaseUrl,
      region,
      timeoutSec,
    });
    return { item, res };
  });

  const successfulRuns: Array<{ query: string; parsed: unknown }> = [];
  const querySummaries: QueryExecutionSummary[] = [];

  for (const { item, res } of execResults) {
    if (res.ok && res.parsed !== undefined) {
      if (!dryRun) successfulRuns.push({ query: item.payload.query, parsed: res.parsed });
      const singleNorm = dryRun ? { hits: [] } : collectAndNormalizeHits([{ query: item.payload.query, parsed: res.parsed }]);
      querySummaries.push({
        label: item.label,
        query: item.payload.query,
        ok: true,
        durationMs: res.durationMs,
        hitCount: singleNorm.hits.length,
        ...(dryRun ? { raw: res.parsed } : {}),
      });
    } else {
      querySummaries.push({
        label: item.label,
        query: item.payload.query,
        ok: false,
        durationMs: res.durationMs,
        hitCount: 0,
        errorCode: res.errorCode ?? "SCI_CLI_FAILED",
        error: res.error ?? "Unknown SCI search failure",
      });
    }
  }

  const { hits, uniqueDois, siCandidateDois } = collectAndNormalizeHits(successfulRuns);
  const succeededCount = querySummaries.filter((q) => q.ok).length;
  const failedCount = querySummaries.length - succeededCount;

  const envelope: LcaSciSearchResult = {
    schemaVersion: "lca-sci-search.v1",
    runId,
    source: "sci",
    dryRun,
    cli: {
      mode: cli.mode,
      display: cli.display,
    },
    queryCount: querySummaries.length,
    succeededCount,
    failedCount,
    uniqueDoiCount: uniqueDois.length,
    uniqueDois,
    siCandidateDois,
    hits,
    queries: querySummaries,
    timingsMs: {
      total: Date.now() - startedAtMs,
    },
  };

  if (logFile) {
    const resolvedLog = path.resolve(logFile);
    await mkdir(path.dirname(resolvedLog), { recursive: true });
    const logLine = {
      timestamp: new Date().toISOString(),
      runId,
      source: "sci",
      dryRun,
      queryCount: envelope.queryCount,
      succeededCount,
      failedCount,
      uniqueDoiCount: envelope.uniqueDoiCount,
      siCandidateCount: siCandidateDois.length,
      durationMs: envelope.timingsMs.total,
    };
    await appendFile(resolvedLog, JSON.stringify(logLine) + "\n", "utf8");
  }

  const serialized = JSON.stringify(envelope, null, 2);
  if (outputPath) {
    await writeAtomicJson(outputPath, serialized + "\n", runId);
  }

  if (asJson || !outputPath) {
    console.log(serialized);
  } else {
    console.log(
      `[lca-sci-search] runId=${runId} queries=${succeededCount}/${envelope.queryCount} hits=${hits.length} uniqueDois=${uniqueDois.length} siCandidates=${siCandidateDois.length} output=${path.resolve(outputPath)}`,
    );
  }

  process.exitCode = failedCount > 0 ? 1 : 0;
}

main().catch((err) => {
  const secrets = collectConfiguredSecrets(process.env);
  if (err instanceof SciPolicyError) {
    console.error(
      JSON.stringify({
        error: {
          code: err.code,
          message: redactSecrets(err.message, secrets),
        },
      }),
    );
    process.exitCode = err.exitCode;
    return;
  }
  const msg = err instanceof Error ? err.message : String(err);
  console.error(
    JSON.stringify({
      error: {
        code: "UNEXPECTED_ERROR",
        message: redactSecrets(msg, secrets),
      },
    }),
  );
  process.exitCode = 1;
});
