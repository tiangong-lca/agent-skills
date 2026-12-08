import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { collectConfiguredSecrets, redactSecrets, SciPolicyError } from "./env.ts";
import type { CliInvocationSpec, SciDateRange, SciQueryPayload, SciQuerySpec } from "./types.ts";

const DEFAULT_NPX_CLI_VERSION = "0.0.63";

function splitCommandLine(raw: string): string[] {
  const parts: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        parts.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);
  return parts;
}

/**
 * Resolve the @tiangong-ai/cli executable safely without shell interpolation.
 */
export function resolveTiangongAiCli(
  explicitBin?: string,
  env: NodeJS.ProcessEnv = process.env,
): CliInvocationSpec {
  const binPath = explicitBin ?? env.TIANGONG_AI_CLI_BIN;
  if (binPath && binPath.trim()) {
    const resolved = path.resolve(binPath.trim());
    if (!existsSync(resolved)) {
      throw new SciPolicyError(
        `Configured tiangong-ai binary does not exist: ${resolved}`,
        "CLI_BIN_NOT_FOUND",
        2,
      );
    }
    return {
      mode: "explicit-bin",
      command: resolved,
      prefixArgs: [],
      display: resolved,
    };
  }

  const cmdOverride = env.TIANGONG_AI_CLI;
  if (cmdOverride && cmdOverride.trim()) {
    const tokens = splitCommandLine(cmdOverride.trim());
    if (tokens.length === 0) {
      throw new SciPolicyError("TIANGONG_AI_CLI cannot be empty.", "INVALID_CLI_OVERRIDE", 2);
    }
    return {
      mode: "explicit-cmd",
      command: tokens[0]!,
      prefixArgs: tokens.slice(1),
      display: tokens.join(" "),
    };
  }

  const probe = spawnSync("tiangong-ai", ["research", "--help"], {
    encoding: "utf8",
    shell: false,
    timeout: 5000,
    env,
  });
  if (!probe.error && probe.status === 0) {
    return {
      mode: "path",
      command: "tiangong-ai",
      prefixArgs: [],
      display: "tiangong-ai",
    };
  }

  const version = env.TIANGONG_AI_CLI_VERSION?.trim() || DEFAULT_NPX_CLI_VERSION;
  const pkg = `@tiangong-ai/cli@${version}`;
  return {
    mode: "npx",
    command: "npx",
    prefixArgs: ["--yes", "--package", pkg, "--", "tiangong-ai"],
    display: `npx --yes --package ${pkg} -- tiangong-ai`,
  };
}

/**
 * Enforce SCI-only constraint; fail fast if any non-sci source is requested.
 */
export function assertSciOnlySource(source?: string | null): void {
  if (source === undefined || source === null || source === "") return;
  const normalized = source.trim().toLowerCase();
  if (normalized !== "sci") {
    throw new SciPolicyError(
      `lca-sci-search allows only source 'sci' (got '${source}'). Other Tiangong KB sources (patent, report, esg, textbook, edu, course) are excluded by design.`,
      "DISALLOWED_KB_SOURCE",
      2,
    );
  }
}

export function isoDateToUnixSeconds(raw: string, bound: "start" | "end"): number {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    throw new SciPolicyError(
      `Invalid date '${raw}'. Expected YYYY-MM-DD or UNIX timestamp seconds.`,
      "INVALID_DATE_FORMAT",
      2,
    );
  }
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const ms =
    bound === "start"
      ? Date.UTC(year, month, day, 0, 0, 0)
      : Date.UTC(year, month, day, 23, 59, 59);
  const dt = new Date(ms);
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month ||
    dt.getUTCDate() !== day
  ) {
    throw new SciPolicyError(`Calendar date out of range: ${raw}`, "INVALID_DATE_FORMAT", 2);
  }
  return Math.floor(ms / 1000);
}

export function buildSciPayload(
  spec: SciQuerySpec,
  defaults: {
    journals?: string[];
    dateFrom?: string;
    dateTo?: string;
    topK: number;
    extK: number;
    getMeta: boolean;
  },
): SciQueryPayload {
  if (spec.rawPayload) {
    const raw = { ...spec.rawPayload };
    if (typeof raw.sources === "string") {
      assertSciOnlySource(raw.sources);
      delete raw.sources;
    }
    if (typeof raw.query !== "string" || !raw.query.trim()) {
      throw new SciPolicyError("Raw SCI payload must include non-empty 'query'.", "MISSING_QUERY", 2);
    }
    return raw as SciQueryPayload;
  }

  const query = spec.query?.trim();
  if (!query) {
    throw new SciPolicyError("Query text cannot be empty.", "MISSING_QUERY", 2);
  }

  const payload: SciQueryPayload = {
    query,
    topK: spec.topK ?? defaults.topK,
    extK: spec.extK ?? defaults.extK,
    getMeta: spec.getMeta ?? defaults.getMeta,
  };

  const mergedJournals = [
    ...(defaults.journals ?? []),
    ...(spec.journals ?? []),
  ].filter(Boolean);

  if (spec.filter || mergedJournals.length > 0) {
    const filterObj: Record<string, string[]> = { ...(spec.filter ?? {}) };
    if (mergedJournals.length > 0) {
      filterObj.journal = Array.from(
        new Set([...(filterObj.journal ?? []), ...mergedJournals]),
      );
    }
    payload.filter = filterObj;
  }

  const effectiveFrom = spec.dateFrom ?? defaults.dateFrom;
  const effectiveTo = spec.dateTo ?? defaults.dateTo;
  if (spec.datefilter || effectiveFrom || effectiveTo) {
    const datefilter: Record<string, SciDateRange> = { ...(spec.datefilter ?? {}) };
    const dateRange: SciDateRange = { ...(datefilter.date ?? {}) };
    if (effectiveFrom) {
      dateRange.gte = isoDateToUnixSeconds(effectiveFrom, "start");
    }
    if (effectiveTo) {
      dateRange.lte = isoDateToUnixSeconds(effectiveTo, "end");
    }
    datefilter.date = dateRange;
    payload.datefilter = datefilter;
  }

  return payload;
}

export async function executeSciQuery(input: {
  cli: CliInvocationSpec;
  payload: SciQueryPayload;
  env: NodeJS.ProcessEnv;
  extraSecrets?: string[];
  dryRun: boolean;
  apiBaseUrl?: string;
  region?: string;
  timeoutSec?: number;
}): Promise<{ ok: boolean; durationMs: number; parsed?: unknown; errorCode?: string; error?: string }> {
  const startMs = Date.now();
  const secrets = collectConfiguredSecrets(input.env, input.extraSecrets);
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "lca-sci-search-"));

  try {
    const reqPath = path.join(tmpDir, "sci-request.json");
    await writeFile(reqPath, JSON.stringify(input.payload, null, 2) + "\n", {
      encoding: "utf8",
      mode: 0o600,
    });

    const args = [
      ...input.cli.prefixArgs,
      "research",
      "search",
      "--input",
      reqPath,
      "--sources",
      "sci",
      "--json",
    ];
    if (input.dryRun) args.push("--dry-run");
    if (input.apiBaseUrl) args.push("--api-base-url", input.apiBaseUrl);
    if (input.region) args.push("--region", input.region);
    if (input.timeoutSec !== undefined) args.push("--timeout", String(input.timeoutSec));

    const result = await new Promise<{
      code: number | null;
      stdout: string;
      stderr: string;
      spawnError?: string;
    }>((resolve) => {
      // Run inside tmpDir so ancestor .tiangong-research dirs do not trigger standalone workspace locks
      const child = spawn(input.cli.command, args, {
        cwd: tmpDir,
        env: input.env,
        stdio: ["ignore", "pipe", "pipe"],
        shell: false,
      });
      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      child.on("error", (err) => {
        resolve({ code: 1, stdout, stderr, spawnError: err.message });
      });
      child.on("close", (code) => resolve({ code, stdout, stderr }));
    });

    const durationMs = Date.now() - startMs;

    if (result.spawnError) {
      return {
        ok: false,
        durationMs,
        errorCode: "CLI_SPAWN_ERROR",
        error: redactSecrets(result.spawnError, secrets),
      };
    }

    const safeStdout = redactSecrets(result.stdout.trim(), secrets);
    const safeStderr = redactSecrets(result.stderr.trim(), secrets);

    let parsed: unknown;
    if (safeStdout) {
      try {
        parsed = JSON.parse(safeStdout);
      } catch {
        parsed = undefined;
      }
    }

    if (result.code !== 0) {
      let errorCode = "SCI_CLI_FAILED";
      let errorMsg = safeStderr || safeStdout || `tiangong-ai exited with code ${result.code}`;
      if (parsed && typeof parsed === "object" && "error" in parsed) {
        const errObj = (parsed as { error?: { code?: string; message?: string } }).error;
        if (errObj?.code) errorCode = errObj.code;
        if (errObj?.message) errorMsg = errObj.message;
      }
      return {
        ok: false,
        durationMs,
        parsed,
        errorCode,
        error: redactSecrets(errorMsg, secrets),
      };
    }

    if (parsed === undefined) {
      return {
        ok: false,
        durationMs,
        errorCode: "INVALID_CLI_JSON",
        error: `tiangong-ai exited 0 but stdout was not valid JSON: ${safeStdout.slice(0, 300)}`,
      };
    }

    return { ok: true, durationMs, parsed };
  } finally {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
