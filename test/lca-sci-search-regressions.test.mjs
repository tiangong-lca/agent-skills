import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { resolveTiangongAiCli } from "../lca-sci-search/scripts/lib/cli-runner.ts";
import { collectAndNormalizeHits } from "../lca-sci-search/scripts/lib/normalize.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "lca-sci-search/scripts/run-lca-sci-search.ts");

function invoke(args, cwd = ROOT) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args, "--json"], {
    cwd,
    env: {},
    encoding: "utf8",
    shell: false,
    timeout: 10000,
  });
  assert.ifError(result.error);
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

async function withFixture(run) {
  const directory = await realpath(
    await mkdtemp(path.join(os.tmpdir(), "lca-sci-regression-")),
  );
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function responseCli(directory, response) {
  const file = path.join(directory, "fixture-cli.mjs");
  await writeFile(
    file,
    `console.log(${JSON.stringify(JSON.stringify(response))});\n`,
  );
  return file;
}

test("DOI identity folds ASCII only, merges matching paragraphs, and retains distinct paragraphs", () => {
  const url = "https://doi.org/10.1234/AbC-Ä中文";
  const meta = { doi: "10.1234/AbC-Ä中文" };
  const result = collectAndNormalizeHits([
    {
      query: "English",
      parsed: [
        { content: "Supporting Information Table S1.", source: url, meta },
      ],
    },
    {
      query: "中文",
      parsed: [
        {
          content: "Supporting Information Table S1.",
          source: "https://doi.org/10.1234/aBc-Ä中文",
        },
      ],
    },
    {
      query: "Second paragraph",
      parsed: [
        {
          content: "A distinct inventory paragraph.",
          doi: "10.1234/ABC-Ä中文",
        },
      ],
    },
    {
      query: "Different Unicode identifier",
      parsed: [{ content: "Another article.", doi: "10.1234/abc-ä中文" }],
    },
  ]);
  assert.deepEqual(result.uniqueDois, [
    "10.1234/abc-Ä中文",
    "10.1234/abc-ä中文",
  ]);
  assert.deepEqual(result.siCandidateDois, ["10.1234/abc-Ä中文"]);
  assert.equal(result.hits.length, 3);
  assert.deepEqual(result.hits[0].matchedQueries, ["English", "中文"]);
  assert.equal(result.hits[0].sourceUrl, url);
  assert.equal(result.hits[0].meta.doi, meta.doi);
});

test("DOI extraction preserves decoded Unicode suffixes and does not claim a body citation", () => {
  const url = "https://doi.org/10.1234/%C3%84%E4%B8%AD%E6%96%87-ABC";
  const result = collectAndNormalizeHits([
    {
      query: "query",
      parsed: [
        { content: "Primary paper paragraph.", source: url },
        {
          content:
            "A comparison cites another article DOI 10.9999/other-paper.",
          title: "Article with no DOI metadata",
        },
      ],
    },
  ]);
  assert.equal(result.hits[0].doi, "10.1234/Ä中文-abc");
  assert.equal(result.hits[0].sourceUrl, url);
  assert.equal(result.hits[1].doi, null);
  assert.deepEqual(result.uniqueDois, ["10.1234/Ä中文-abc"]);
});

test("explicit DOI values retain literal escapes and legal suffix punctuation", () => {
  const sici = "10.1002/(SICI)1099-114X(199708)21:8<637::AID-ER302>3.0.CO;2-E";
  const result = collectAndNormalizeHits([
    { query: "explicit", parsed: [
      { content: "Same paragraph.", doi: "10.1234/A%2FB." },
      { content: "Different DOI.", doi: "10.1234/A/B." },
      { content: "SICI article.", doi: sici },
      { content: "Closing punctuation.", doi: "10.1234/ABC;)>]}" },
    ] },
    { query: "URL", parsed: [{ content: "Same paragraph.", source: "https://doi.org/10.1234/A%252FB." }] },
    { query: "free citation", parsed: [{ content: "Citation article.", source: "An article, DOI 10.1234/XYZ." }] },
  ]);
  assert.deepEqual(result.uniqueDois, [
    "10.1234/a%2fb.",
    "10.1234/a/b.",
    "10.1002/(sici)1099-114x(199708)21:8<637::aid-er302>3.0.co;2-e",
    "10.1234/abc;)>]}",
    "10.1234/xyz",
  ]);
  assert.deepEqual(result.hits[0].matchedQueries, ["explicit", "URL"]);
});

test("normal CLI entry merges ASCII-case DOI variants across a query batch", async () => {
  await withFixture(async (directory) => {
    const cli = path.join(directory, "case-cli.mjs");
    await writeFile(
      cli,
      `
import { readFileSync } from 'node:fs';
const args = process.argv.slice(2);
const input = JSON.parse(readFileSync(args[args.indexOf('--input') + 1], 'utf8'));
const doi = input.query === 'English' ? '10.1234/AbC-Ä' : '10.1234/aBc-Ä';
console.log(JSON.stringify({dryRun:false,responses:[{source:'sci',response:[{content:'Supporting Information Table S1.',doi}]}]}));
`,
    );
    const result = invoke([
      "--query",
      "English",
      "--query",
      "中文",
      "--ai-cli-bin",
      cli,
    ]);
    assert.equal(result.code, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.deepEqual(output.uniqueDois, ["10.1234/abc-Ä"]);
    assert.equal(output.hits.length, 1);
    assert.deepEqual(output.hits[0].matchedQueries, ["English", "中文"]);
  });
});

test("rejects malformed or failed SCI responses instead of reporting a successful empty query", async () => {
  await withFixture(async (directory) => {
    for (const response of [
      {
        dryRun: false,
        responses: [
          { source: "sci", response: "<html>Service unavailable</html>" },
        ],
      },
      {
        dryRun: false,
        responses: [{ source: "sci", response: { error: "quota exceeded" } }],
      },
      { dryRun: false, responses: [{ source: "sci", response: null }] },
      { dryRun: false, responses: [{ source: "report", response: [] }] },
      {
        dryRun: false,
        responses: [{ source: "sci", response: [{ unrelated: "metadata" }] }],
      },
      null,
    ]) {
      const cli = await responseCli(directory, response);
      const result = invoke(["--query", "cement", "--ai-cli-bin", cli]);
      assert.equal(result.code, 1, JSON.stringify(response));
      const output = JSON.parse(result.stdout);
      assert.equal(output.failedCount, 1);
      assert.equal(output.succeededCount, 0);
      assert.equal(output.queries[0].errorCode, "INVALID_SCI_RESPONSE");
    }
  });
});

test("accepts valid empty SCI results and distinguishes dry-run plans from live results", async () => {
  await withFixture(async (directory) => {
    for (const response of [
      [],
      { data: [] },
      { dryRun: false, responses: [{ source: "sci", response: [] }] },
    ]) {
      const cli = await responseCli(directory, response);
      const result = invoke(["--query", "cement", "--ai-cli-bin", cli]);
      assert.equal(result.code, 0, result.stderr);
      assert.equal(JSON.parse(result.stdout).succeededCount, 1);
    }
    const plan = {
      dryRun: true,
      requests: [
        {
          source: "sci",
          request: {
            method: "POST",
            url: "https://example.invalid/sci_search",
            body: { query: "cement" },
          },
        },
      ],
    };
    const cli = await responseCli(directory, plan);
    const dry = invoke(["--query", "cement", "--dry-run", "--ai-cli-bin", cli]);
    assert.equal(dry.code, 0, dry.stderr);
    assert.equal(JSON.parse(dry.stdout).dryRun, true);
    const live = invoke(["--query", "cement", "--ai-cli-bin", cli]);
    assert.equal(live.code, 1);
    const invalidPlanCli = await responseCli(directory, {
      dryRun: true,
      requests: [],
    });
    assert.equal(
      invoke(["--query", "cement", "--dry-run", "--ai-cli-bin", invalidPlanCli])
        .code,
      1,
    );
    const liveCli = await responseCli(directory, []);
    assert.equal(
      invoke(["--query", "cement", "--dry-run", "--ai-cli-bin", liveCli]).code,
      1,
    );
  });
});

test("rejects raw-input query options that would be silently ignored", async () => {
  await withFixture(async (directory) => {
    const cli = await responseCli(directory, []);
    const input = path.join(directory, "input.json");
    await writeFile(input, JSON.stringify({ query: "cement", topK: 7 }));
    for (const options of [
      ["--journal", "A Journal"],
      ["--date-from", "2020-01-01"],
      ["--date-to", "2025-12-31"],
      ["--top-k=5"],
      ["--ext-k", "1"],
      ["--get-meta"],
      ["--no-get-meta"],
    ]) {
      const result = invoke([
        "--input",
        input,
        ...options,
        "--ai-cli-bin",
        cli,
      ]);
      assert.equal(result.code, 2, options.join(" "));
      assert.equal(
        JSON.parse(result.stderr).error.code,
        "RAW_INPUT_OPTION_CONFLICT",
      );
    }
    assert.equal(invoke(["--input", input, "--ai-cli-bin", cli]).code, 0);
  });
});

test("preserves caller CWD and lets the CLI enforce an ancestor research workspace restriction", async () => {
  await withFixture(async (directory) => {
    const cli = path.join(directory, "workspace-cli.mjs");
    await writeFile(
      cli,
      `
import { existsSync } from 'node:fs';
import path from 'node:path';
let current = process.cwd();
while (true) {
  if (existsSync(path.join(current, '.tiangong-research'))) {
    console.error(JSON.stringify({error:{code:'WORKSPACE_RESTRICTION',message:'Use the managed research workspace entry.'}}));
    process.exit(1);
  }
  const parent = path.dirname(current);
  if (parent === current) break;
  current = parent;
}
console.log(JSON.stringify([{content:'caller=' + process.cwd(),source:'https://doi.org/10.1234/caller'}]));
`,
    );
    const subdirectory = path.join(directory, "subtask");
    await mkdir(subdirectory);
    const plain = invoke(
      ["--query", "cement", "--ai-cli-bin", cli],
      subdirectory,
    );
    assert.equal(plain.code, 0, plain.stderr);
    assert.equal(
      JSON.parse(plain.stdout).hits[0].text,
      `caller=${subdirectory}`,
    );
    await mkdir(path.join(directory, ".tiangong-research"));
    const blocked = invoke(
      ["--query", "cement", "--ai-cli-bin", cli],
      subdirectory,
    );
    assert.equal(blocked.code, 1);
    assert.equal(
      JSON.parse(blocked.stdout).queries[0].errorCode,
      "WORKSPACE_RESTRICTION",
    );
  });
});

test("resolves Windows .cmd names through PATH and refuses unsupported shell shims", async () => {
  await withFixture(async (directory) => {
    const target = path.join(directory, "cli.mjs");
    const shim = path.join(directory, "tiangong-ai.cmd");
    await writeFile(target, "// Node fixture entry\n");
    await writeFile(shim, '@"%~dp0/cli.mjs" %*\n');
    const invocation = resolveTiangongAiCli(
      undefined,
      { Path: directory, TIANGONG_AI_CLI: "tiangong-ai.cmd" },
      "win32",
    );
    assert.equal(invocation.command, process.execPath);
    assert.deepEqual(invocation.prefixArgs, [target]);
    await writeFile(shim, "@echo unsupported shell command\n");
    assert.throws(
      () =>
        resolveTiangongAiCli(
          undefined,
          { Path: directory, TIANGONG_AI_CLI: "tiangong-ai.cmd" },
          "win32",
        ),
      (error) => error.code === "UNSUPPORTED_CLI_SHIM",
    );
  });
});
