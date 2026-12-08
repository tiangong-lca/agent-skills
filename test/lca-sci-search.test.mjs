import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_PATH = path.join(REPO_ROOT, "lca-sci-search", "scripts", "run-lca-sci-search.ts");
const WORKSPACE_AI_CLI_MAIN = "/Users/jing/projects/ai-workspace/cli-toolkit/dist/main.js";

function runSciScript(args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SCRIPT_PATH, ...args], {
      cwd: options.cwd ?? REPO_ROOT,
      env: options.env ?? process.env,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

async function createFakeTiangongAi(dir) {
  const captureDir = path.join(dir, "captures");
  await mkdir(captureDir, { recursive: true });
  const fakeCli = path.join(dir, "fake-tiangong-ai.mjs");
  await writeFile(
    fakeCli,
    `#!/usr/bin/env node
import { appendFileSync, readFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const inputIdx = args.indexOf("--input");
const sourcesIdx = args.indexOf("--sources");
const reqPath = inputIdx !== -1 ? args[inputIdx + 1] : null;
const reqBody = reqPath ? JSON.parse(readFileSync(reqPath, "utf8")) : {};
const captureDir = process.env.FAKE_CAPTURE_DIR;
if (captureDir) {
  appendFileSync(
    path.join(captureDir, "calls.jsonl"),
    JSON.stringify({
      args,
      cwd: process.cwd(),
      sources: sourcesIdx !== -1 ? args[sourcesIdx + 1] : null,
      body: reqBody,
      hasKey: Boolean(process.env.TIANGONG_SCI_APIKEY || process.env.TIANGONG_AI_APIKEY),
    }) + "\\n",
  );
}

const q = String(reqBody.query || "");
if (q.includes("clinker")) {
  console.log(JSON.stringify({
    dryRun: false,
    responses: [{
      source: "sci",
      response: {
        data: [
          {
            score: 0.91,
            content: "Dry-process cement clinker kiln energy demand is 3.2 GJ/t. See Supporting Information Table S2 for fuel mix.",
            meta: { doi: "10.1021/acs.est.0001", title: "Cement Clinker LCI China", journal: "ENVIRONMENTAL SCIENCE & TECHNOLOGY", date: "2023-05-01" }
          },
          {
            score: 0.85,
            content: "Limestone calcination CO2 emission factor 0.525 t/t clinker.",
            meta: { doi: "10.1016/j.jclepro.2022.0002", title: "Low-carbon Cement", journal: "JOURNAL OF CLEANER PRODUCTION", date: "2022-03-10" }
          }
        ]
      }
    }]
  }));
} else {
  console.log(JSON.stringify({
    dryRun: false,
    responses: [{
      source: "sci",
      response: {
        data: [
          {
            score: 0.88,
            content: "Dry-process cement clinker kiln energy demand is 3.2 GJ/t. See Supporting Information Table S2 for fuel mix.",
            meta: { doi: "10.1021/acs.est.0001", title: "Cement Clinker LCI China", journal: "ENVIRONMENTAL SCIENCE & TECHNOLOGY", date: "2023-05-01" }
          },
          {
            score: 0.80,
            content: "Additional dataset hosted on Figshare repository.",
            meta: { doi: "10.1007/s11367-024-0003", title: "Clinker Inventory Dataset", journal: "INT J LIFE CYCLE ASSESS", date: "2024-01-15" }
          }
        ]
      }
    }]
  }));
}
`,
    { mode: 0o755 },
  );
  return { fakeCli, captureDir };
}

test("--help prints usage and exits 0", async () => {
  const res = await runSciScript(["--help"]);
  assert.equal(res.code, 0);
  assert.match(res.stdout, /lca-sci-search/);
  assert.match(res.stdout, /--sources <src>\s+Only 'sci' is permitted/);
});

test("Rejects disallowed KB sources (patent, report, esg, textbook, edu, course, all) before invoking CLI", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lca-sci-source-"));
  try {
    const { fakeCli, captureDir } = await createFakeTiangongAi(root);
    for (const badSource of ["patent", "report", "esg", "textbook", "edu", "course", "all"]) {
      const res = await runSciScript(
        ["--query", "cement", "--sources", badSource, "--ai-cli-bin", fakeCli, "--json"],
        { env: { ...process.env, FAKE_CAPTURE_DIR: captureDir } },
      );
      assert.equal(res.code, 2, `Expected exit 2 for source=${badSource}`);
      const errJson = JSON.parse(res.stderr);
      assert.equal(errJson.error.code, "DISALLOWED_KB_SOURCE");
    }
    assert.equal(existsSync(path.join(captureDir, "calls.jsonl")), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Single and multi-query batch forwards SCI filters, deduplicates hits, extracts DOIs and detects SI cues", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lca-sci-batch-"));
  try {
    const { fakeCli, captureDir } = await createFakeTiangongAi(root);
    const queriesFile = path.join(root, "queries.json");
    const outFile = path.join(root, "out", "sci-results.json");
    const logFile = path.join(root, "logs", "sci.jsonl");

    await writeFile(
      queriesFile,
      JSON.stringify([
        { label: "en", query: "clinker LCI energy" },
        { label: "zh", query: "水泥熟料 生命周期清单" },
      ]),
    );

    const res = await runSciScript(
      [
        "--queries-file",
        queriesFile,
        "--journal",
        "ENVIRONMENTAL SCIENCE & TECHNOLOGY",
        "--date-from",
        "2020-01-01",
        "--date-to",
        "2025-12-31",
        "--top-k",
        "6",
        "--ext-k",
        "3",
        "--concurrency",
        "2",
        "--ai-cli-bin",
        fakeCli,
        "--output",
        outFile,
        "--log-file",
        logFile,
        "--json",
      ],
      {
        env: {
          ...process.env,
          FAKE_CAPTURE_DIR: captureDir,
          TIANGONG_SCI_APIKEY: "secret-test-key-9999",
        },
      },
    );

    assert.equal(res.code, 0, res.stderr);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.schemaVersion, "lca-sci-search.v1");
    assert.equal(parsed.source, "sci");
    assert.equal(parsed.queryCount, 2);
    assert.equal(parsed.succeededCount, 2);
    assert.equal(parsed.failedCount, 0);
    assert.equal(parsed.hits.length, 3);
    assert.deepEqual(parsed.uniqueDois.sort(), [
      "10.1007/s11367-024-0003",
      "10.1016/j.jclepro.2022.0002",
      "10.1021/acs.est.0001",
    ]);
    assert.deepEqual(parsed.siCandidateDois.sort(), [
      "10.1007/s11367-024-0003",
      "10.1021/acs.est.0001",
    ]);
    const sharedHit = parsed.hits.find((h) => h.doi === "10.1021/acs.est.0001");
    assert.equal(sharedHit.matchedQueries.length, 2);
    assert.equal(sharedHit.siCue, true);

    assert.ok(existsSync(outFile));
    assert.ok(existsSync(logFile));

    const callsRaw = await readFile(path.join(captureDir, "calls.jsonl"), "utf8");
    const calls = callsRaw.trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(calls.length, 2);
    for (const c of calls) {
      assert.equal(c.sources, "sci");
      assert.deepEqual(c.body.filter, { journal: ["ENVIRONMENTAL SCIENCE & TECHNOLOGY"] });
      assert.equal(c.body.datefilter.date.gte, Math.floor(Date.UTC(2020, 0, 1, 0, 0, 0) / 1000));
      assert.equal(c.body.datefilter.date.lte, Math.floor(Date.UTC(2025, 11, 31, 23, 59, 59) / 1000));
      assert.equal(c.body.topK, 6);
      assert.equal(c.body.extK, 3);
      assert.equal(c.body.getMeta, true);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Credential hygiene: rejects embedded secrets, enforces chmod-600 env-file, never leaks secret", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lca-sci-cred-"));
  try {
    const { fakeCli, captureDir } = await createFakeTiangongAi(root);
    const badInput = path.join(root, "bad-input.json");
    await writeFile(badInput, JSON.stringify({ query: "cement", api_key: "leaked" }));
    const badRes = await runSciScript(["--input", badInput, "--ai-cli-bin", fakeCli, "--json"]);
    assert.equal(badRes.code, 2);
    assert.equal(JSON.parse(badRes.stderr).error.code, "EMBEDDED_CREDENTIAL_REJECTED");

    const envFile = path.join(root, "owner.env");
    const secret = "owner-sci-secret-12345";
    await writeFile(envFile, `TIANGONG_SCI_APIKEY=${secret}\n`, { mode: 0o644 });
    if (process.platform !== "win32") {
      const permRes = await runSciScript(["--query", "clinker", "--env-file", envFile, "--ai-cli-bin", fakeCli]);
      assert.equal(permRes.code, 2);
      assert.equal(JSON.parse(permRes.stderr).error.code, "ENV_FILE_INSECURE_PERMISSIONS");
    }

    const linkEnv = path.join(root, "link.env");
    let symlinkCreated = false;
    try {
      await symlink(envFile, linkEnv);
      symlinkCreated = true;
    } catch (err) {
      if (process.platform !== "win32" || (err?.code !== "EPERM" && err?.code !== "EACCES")) {
        throw err;
      }
    }
    if (symlinkCreated) {
      const symRes = await runSciScript(["--query", "clinker", "--env-file", linkEnv, "--ai-cli-bin", fakeCli]);
      assert.equal(symRes.code, 2);
      assert.equal(JSON.parse(symRes.stderr).error.code, "ENV_FILE_INVALID_TYPE");
    }

    await chmod(envFile, 0o600);
    const okRes = await runSciScript(
      ["--query", "clinker", "--env-file", envFile, "--ai-cli-bin", fakeCli, "--json"],
      { env: { ...process.env, FAKE_CAPTURE_DIR: captureDir } },
    );
    assert.equal(okRes.code, 0, okRes.stderr);
    assert.doesNotMatch(okRes.stdout + okRes.stderr, new RegExp(secret));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Runs cleanly even when invoked inside an ancestor .tiangong-research directory", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lca-sci-isolated-cwd-"));
  try {
    const { fakeCli, captureDir } = await createFakeTiangongAi(root);
    const researchDir = path.join(root, ".tiangong-research");
    const workSubdir = path.join(root, "subtask");
    await mkdir(researchDir, { recursive: true });
    await mkdir(workSubdir, { recursive: true });
    await writeFile(path.join(researchDir, "runtime-lock.json"), "{}\n");

    const res = await runSciScript(
      ["--query", "clinker", "--ai-cli-bin", fakeCli, "--json"],
      { cwd: workSubdir, env: { ...process.env, FAKE_CAPTURE_DIR: captureDir } },
    );
    assert.equal(res.code, 0, res.stderr);
    const calls = (await readFile(path.join(captureDir, "calls.jsonl"), "utf8"))
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    assert.notEqual(calls[0].cwd, workSubdir);
    assert.ok(path.basename(calls[0].cwd).startsWith("lca-sci-search-"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("High-concurrency parallel runs (10 simultaneous processes) isolate outputs cleanly", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lca-sci-concurrent-"));
  try {
    const { fakeCli, captureDir } = await createFakeTiangongAi(root);
    const sharedLog = path.join(root, "shared.jsonl");

    const runIds = await Promise.all(
      Array.from({ length: 10 }, async (_, idx) => {
        const outPath = path.join(root, `out-${idx}.json`);
        const res = await runSciScript(
          [
            "--query",
            `clinker process variant ${idx}`,
            "--ai-cli-bin",
            fakeCli,
            "--output",
            outPath,
            "--log-file",
            sharedLog,
            "--json",
          ],
          { env: { ...process.env, FAKE_CAPTURE_DIR: captureDir } },
        );
        assert.equal(res.code, 0, `Process ${idx} failed: ${res.stderr}`);
        const parsed = JSON.parse(await readFile(outPath, "utf8"));
        assert.equal(parsed.succeededCount, 1);
        return parsed.runId;
      }),
    );

    assert.equal(new Set(runIds).size, 10);
    const logLines = (await readFile(sharedLog, "utf8")).trim().split("\n");
    assert.equal(logLines.length, 10);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Dry-run compatibility smoke with local @tiangong-ai/cli dist when present", async (t) => {
  if (!existsSync(WORKSPACE_AI_CLI_MAIN)) {
    t.skip("Local ai-workspace/cli-toolkit/dist/main.js not present");
    return;
  }
  const root = await mkdtemp(path.join(os.tmpdir(), "lca-sci-realcli-"));
  try {
    const wrapper = path.join(root, "tiangong-ai-local");
    await writeFile(
      wrapper,
      `#!/usr/bin/env bash\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(WORKSPACE_AI_CLI_MAIN)} "$@"\n`,
      { mode: 0o755 },
    );
    const res = await runSciScript(
      [
        "--query",
        "clinker cement LCI",
        "--date-from",
        "2020-01-01",
        "--dry-run",
        "--ai-cli-bin",
        wrapper,
        "--json",
      ],
      {
        env: { ...process.env, TIANGONG_SCI_APIKEY: "dry-run-dummy-key-0000" },
      },
    );
    assert.equal(res.code, 0, res.stderr + res.stdout);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.dryRun, true);
    assert.equal(parsed.succeededCount, 1);
    const dryPayload = parsed.queries[0].raw;
    assert.equal(dryPayload.dryRun, true);
    assert.equal(dryPayload.requests[0].source, "sci");
    assert.equal(dryPayload.requests[0].request.headers["x-api-key"], "****");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Parses live @tiangong-ai/cli Markdown citation format [{ content, source }] cleanly", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lca-sci-livefmt-"));
  try {
    const fakeCli = path.join(root, "fake-live-cli.mjs");
    await writeFile(
      fakeCli,
      `#!/usr/bin/env node
console.log(JSON.stringify([
  {
    content: "Energy, GHG, and water results compare with cited work (doi: 10.1000/cited-other). Details in section 4 of the supporting information.",
    source: "[Energy, greenhouse gas, and water life cycle analysis of lithium hydroxide, RESOURCES, CONSERVATION AND RECYCLING. Jarod C. Kelly, Michael Wang, Qiang Dai. 2021-11.](https://doi.org/10.1016/j.resconrec.2021.105762)"
  },
  {
    content: "Geothermal lithium extraction electricity demand is 18 kWh/kg LiOH.",
    source: "[Is lithium from geothermal brines the sustainable solution for Li-ion batteries?, RENEWABLE AND SUSTAINABLE ENERGY REVIEWS. Vanessa Schenker, Peter Bayer, Stephan Pfister. 2024-07.](https://doi.org/10.1016/j.rser.2024.114456)"
  },
  {
    content: "Catalytic decomposition of N2O over Fe-zeolite.",
    source: "[Catalytic removal of N2O in model flue gases of a nitric acid plant using a promoted Fe zeolite, APPLIED CATALYSIS B: ENVIRONMENTAL. R.W van den Brink, S Booneveld. 2001-07.](https://doi.org/10.1016/s0926-3373(00)00294-0)"
  }
]));
`,
      { mode: 0o755 },
    );

    const res = await runSciScript(
      ["--query", "lithium hydroxide causticization", "--ai-cli-bin", fakeCli, "--json"],
      { env: { ...process.env, TIANGONG_SCI_APIKEY: "test-key-0000" } },
    );
    assert.equal(res.code, 0, res.stderr + res.stdout);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.succeededCount, 1);
    assert.equal(parsed.uniqueDoiCount, 3);
    assert.deepEqual(parsed.uniqueDois, [
      "10.1016/j.resconrec.2021.105762",
      "10.1016/j.rser.2024.114456",
      "10.1016/s0926-3373(00)00294-0",
    ]);
    assert.deepEqual(parsed.siCandidateDois, ["10.1016/j.resconrec.2021.105762"]);

    assert.equal(
      parsed.hits[0].title,
      "Energy, greenhouse gas, and water life cycle analysis of lithium hydroxide",
    );
    assert.equal(parsed.hits[0].journal, "RESOURCES, CONSERVATION AND RECYCLING");
    assert.equal(parsed.hits[0].authors, "Jarod C. Kelly, Michael Wang, Qiang Dai");
    assert.equal(parsed.hits[0].date, "2021-11");
    assert.equal(parsed.hits[0].sourceUrl, "https://doi.org/10.1016/j.resconrec.2021.105762");

    assert.equal(
      parsed.hits[1].title,
      "Is lithium from geothermal brines the sustainable solution for Li-ion batteries?",
    );
    assert.equal(parsed.hits[1].journal, "RENEWABLE AND SUSTAINABLE ENERGY REVIEWS");
    assert.equal(parsed.hits[1].date, "2024-07");

    assert.equal(
      parsed.hits[2].title,
      "Catalytic removal of N2O in model flue gases of a nitric acid plant using a promoted Fe zeolite",
    );
    assert.equal(parsed.hits[2].journal, "APPLIED CATALYSIS B: ENVIRONMENTAL");
    assert.equal(parsed.hits[2].authors, "R.W van den Brink, S Booneveld");
    assert.equal(parsed.hits[2].date, "2001-07");
    assert.equal(parsed.hits[2].sourceUrl, "https://doi.org/10.1016/s0926-3373(00)00294-0");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
