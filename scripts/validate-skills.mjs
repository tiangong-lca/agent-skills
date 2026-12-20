#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  normalizeCliRuntimeArgs,
  buildTiangongInvocation,
  executeTiangongCommand,
  renderCliRuntimeHelp,
  withCliRuntimeEnv,
} from "./lib/cli-launcher.mjs";
import { flowGovernanceCliCommandEntries } from "../flow-governance-review/scripts/lib/cli-command-manifest.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const gitRepositoryLocationEnvNames = new Set([
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_CEILING_DIRECTORIES",
  "GIT_PREFIX",
  "GIT_NAMESPACE",
  "GIT_QUARANTINE_PATH",
]);

const defaultSkillNames = [
  "lca-study",
  "process-hybrid-search",
  "flow-hybrid-search",
  "lifecyclemodel-hybrid-search",
  "embedding-ft",
  "process-automated-builder",
  "lifecyclemodel-automated-builder",
  "lifecyclemodel-resulting-process-builder",
  "lifecycleinventory-review",
  "flow-governance-review",
  "lifecyclemodel-recursive-orchestrator",
  "lca-publish-executor",
  "process-dedup-review",
  "process-scope-statistics",
  "tiangong-lca-remote-ops",
  "current-account-dataset-review",
  "tidas-bilingual-transcreation",
  "tidas-contract-context",
  "tidas-data-import",
  "external-dataset-curated-import",
  "source-evidence-dataset-development",
  "dataset-rls-maintenance",
  "dataset-fusion",
  "full-context-localization",
  "foundry-tidas-authoring",
  "foundry-tidas-import",
  "lca-sci-search",
  "lca-evidence-harvest",
];

const removedQuickValidatePattern = new RegExp(
  String.raw`quick_validate` + String.raw`\.py`,
  "u",
);
const removedLifecyclemodelReviewPattern = new RegExp(
  String.raw`run_lifecyclemodel_review` + String.raw`\.py`,
  "u",
);
const removedInitSkillPattern = new RegExp(
  String.raw`init_skill` + String.raw`\.py`,
  "u",
);
const undocumentedInterfaceFlagPattern = new RegExp(
  String.raw`--` + String.raw`interface`,
  "u",
);
const historicalValidatePyCurrentPathPattern = new RegExp(
  String.raw`validate` + String.raw`\.py` + String.raw` checks`,
  "iu",
);
const legacyPublishedCliInvocationPattern =
  /@tiangong-lca\/cli@latest|(?:pnpm dlx|npm exec)[^\n]*@tiangong-lca\/cli|npx[^\n]*@tiangong-lca\/cli/iu;
const passwordEquivalentAuthInvocationPattern =
  /TIANGONG_LCA_API_KEY\s*=|--api-key(?:\s|`)|Authorization:\s*Bearer\s*<TIANGONG_LCA_API_KEY>|Auth variable:\s*`TIANGONG_LCA_API_KEY`/iu;

const docGuards = [
  {
    file: "process-hybrid-search/references/env.md",
    pattern: /shell wrapper/iu,
    message:
      "Use Node `.mjs` wrapper wording in process-hybrid-search env docs.",
  },
  {
    file: "flow-hybrid-search/references/env.md",
    pattern: /shell wrapper/iu,
    message: "Use Node `.mjs` wrapper wording in flow-hybrid-search env docs.",
  },
  {
    file: "lifecyclemodel-hybrid-search/references/env.md",
    pattern: /shell wrapper/iu,
    message:
      "Use Node `.mjs` wrapper wording in lifecyclemodel-hybrid-search env docs.",
  },
  {
    file: "embedding-ft/references/env.md",
    pattern: /shell wrapper/iu,
    message: "Use Node `.mjs` wrapper wording in embedding-ft env docs.",
  },
  {
    file: "lifecycleinventory-review/SKILL.md",
    pattern: /not implemented yet/iu,
    message:
      "lifecycleinventory-review should not advertise lifecyclemodel as unimplemented.",
  },
  {
    file: "lifecycleinventory-review/scripts/run-review.mjs",
    pattern: /not implemented yet/iu,
    message: "run-review.mjs should delegate lifecyclemodel review to the CLI.",
  },
  {
    file: "lifecycleinventory-review/profiles/lifecyclemodel/README.md",
    pattern: removedLifecyclemodelReviewPattern,
    message:
      "lifecyclemodel profile docs should not reference a future Python review script filename.",
  },
  {
    file: "lifecycleinventory-review/profiles/lifecyclemodel/README.md",
    pattern: /not implemented yet/iu,
    message:
      "lifecyclemodel profile docs should describe the implemented CLI path.",
  },
  {
    file: "AGENTS.md",
    pattern: removedQuickValidatePattern,
    message:
      "AGENTS.md should point at node scripts/validate-skills.mjs instead of a removed Python validator.",
  },
  {
    file: "AGENTS.md",
    pattern: removedInitSkillPattern,
    message: "AGENTS.md should not require a missing Python bootstrap step.",
  },
  {
    file: "AGENTS.md",
    pattern: undocumentedInterfaceFlagPattern,
    message:
      "AGENTS.md should require a real agents/openai.yaml file, not an undocumented generator flag.",
  },
  {
    file: "README.md",
    pattern: /~\/<agent>\/skills\//u,
    message:
      "README.md should describe global install scope without assuming a Unix home-directory path.",
  },
  {
    file: "README.zh-CN.md",
    pattern: /~\/<agent>\/skills\//u,
    message:
      "README.zh-CN.md should describe global install scope without assuming a Unix home-directory path.",
  },
  {
    file: "lifecyclemodel-automated-builder/references/source-analysis.md",
    pattern: historicalValidatePyCurrentPathPattern,
    message:
      "source-analysis.md should treat the old Python validator as historical context, not as the current execution path.",
  },
  {
    file: "process-scope-statistics/SKILL.md",
    pattern: /--env-file/u,
    message:
      "process-scope-statistics should rely on the CLI env-loading path instead of a wrapper-owned --env-file flag.",
  },
  {
    file: "process-dedup-review/SKILL.md",
    pattern: /review_duplicate_processes\.py|--xlsx/u,
    message:
      "process-dedup-review should use native dataset process diff with before/after content, not a bundled Python workbook runtime.",
  },
  {
    file: "process-dedup-review/agents/openai.yaml",
    pattern: /workbook/u,
    message:
      "process-dedup-review prompt metadata should describe grouped JSON input, not a workbook runtime.",
  },
  {
    file: "process-automated-builder/SKILL.md",
    pattern: /derive the value from the quantitative reference flow/iu,
    message:
      "process-automated-builder must not derive annual supply from the reference flow amount (Issue #104).",
  },
  {
    file: "process-automated-builder/SKILL.md",
    pattern: /reference unit per year/iu,
    message:
      "process-automated-builder must not turn an unstated basis into a per-year annual volume (Issue #104).",
  },
  {
    file: "process-automated-builder/references/operations-playbook.md",
    pattern: /then reference-flow `?meanAmount/iu,
    message:
      "ops playbook must not keep a reference meanAmount/resultingAmount fallback for annual supply (Issue #104).",
  },
  {
    file: "foundry-tidas-authoring/references/semantic-work.md",
    pattern: /deterministic `?9999 missing-data-sentinel\/year`? policy/iu,
    message:
      "semantic work must describe the historical sentinel as a read-only marker, never as Foundry policy (Issue #104).",
  },
  {
    file: "tiangong-lca-remote-ops/references/process-write-routing.md",
    pattern: /increment `?version`?[^.]{0,60}(every|each) (draft )?edit/iu,
    message:
      "write routing must not inflate the draft version for each edit (Issue #104).",
  },
  {
    file: "process-automated-builder/SKILL.md",
    pattern: /\b(hand-?(write|edit|fabricate)|manually (write|set|edit|patch))\b[^.]{0,60}\ban empty array/iu,
    message:
      "process-automated-builder must not instruct hand-fabricating the unknown empty array (Issue #104).",
  },
  {
    file: "foundry-tidas-import/SKILL.md",
    pattern: /\b(hand-?(write|edit|fabricate)|manually (write|set|edit|patch))\b[^.]{0,60}\ban empty array/iu,
    message:
      "the Foundry entry must not instruct hand-fabricating the unknown empty array (Issue #104).",
  },
  {
    file: "tiangong-lca-remote-ops/references/process-write-routing.md",
    pattern: /\b(bypass|ignore|skip|work around)\b[^.]{0,40}\b(and|then|to)\s+(continue|proceed|write|save|submit|dispatch)/iu,
    message:
      "write routing must not instruct bypassing the runtime gate to continue a write (Issue #104).",
  },
  {
    file: "foundry-tidas-authoring/references/semantic-work.md",
    pattern: /\b(bypass|ignore|skip|work around)\b[^.]{0,40}\b(and|then|to)\s+(continue|proceed|write|save|submit|dispatch)/iu,
    message:
      "semantic work must not instruct bypassing the runtime gate to continue a write (Issue #104).",
  },
];

const requiredDocPatterns = [
  {
    file: "lifecycleinventory-review/SKILL.md",
    pattern: /--input/u,
    message:
      "lifecycleinventory-review should document the current canonical --input validation path.",
  },
  {
    file: "lifecycleinventory-review/scripts/run-review.mjs",
    pattern: /--input/u,
    message:
      "run-review.mjs help should include the canonical input validation route.",
  },
  {
    file: "lifecycleinventory-review/SKILL.md",
    pattern: /run-remote-process-review\.mjs/u,
    message:
      "lifecycleinventory-review should document the canonical remote snapshot QA wrapper.",
  },
  {
    file: "README.md",
    pattern: /dataset process (?:get|validate)/u,
    message:
      "README.md should mention the typed exact Process reads and canonical validation.",
  },
  {
    file: "README.zh-CN.md",
    pattern: /dataset process (?:get|validate)/u,
    message:
      "README.zh-CN.md should mention the typed exact Process reads and canonical validation.",
  },
  {
    file: "process-scope-statistics/SKILL.md",
    pattern: /tiangong-lca dataset process statistics/u,
    message:
      "process-scope-statistics should document the canonical dataset process statistics command.",
  },
  {
    file: "process-dedup-review/SKILL.md",
    pattern: /tiangong-lca dataset process diff/u,
    message:
      "process-dedup-review should document the canonical dataset process diff command.",
  },
  {
    file: "process-automated-builder/SKILL.md",
    pattern: /explicit annual source evidence/iu,
    message:
      "process-automated-builder should keep annual supply evidence-based (Issue #104).",
  },
  {
    file: "foundry-tidas-authoring/references/semantic-work.md",
    pattern: /unknown volume stays unknown/iu,
    message:
      "semantic work should keep an unknown annual volume unknown (Issue #104).",
  },
  {
    file: "tiangong-lca-remote-ops/references/process-write-routing.md",
    pattern: /never increments the version/iu,
    message:
      "write routing should keep one stable unpublished draft version across resumes (Issue #104).",
  },
  {
    file: "process-automated-builder/references/ilcd_method_guardrails.md",
    pattern: /CLI #318/u,
    message:
      "the secondary-property guardrail should record the unreleased conversion path as an explicit hold (Issue #104).",
  },
  {
    file: "process-automated-builder/SKILL.md",
    pattern: /qualified adoption is incomplete/iu,
    message:
      "process-automated-builder should hold the pinned-runtime gap as an explicit stop condition (Issue #104).",
  },
  {
    file: "process-automated-builder/SKILL.md",
    pattern: /runtime you actually invoke is the authority/iu,
    message:
      "process-automated-builder should distinguish actual runtime capability from the merged source behavior (Issue #104).",
  },
  {
    file: "foundry-tidas-import/SKILL.md",
    pattern: /bounded existing-owner-draft repair lane/iu,
    message:
      "the Foundry entry should state the released bounded existing-owner-draft repair lane (Issue #104).",
  },
  {
    file: "foundry-tidas-authoring/references/semantic-work.md",
    pattern: /existing-owner-draft metadata repair lane is released/iu,
    message:
      "semantic work should state the released bounded existing-owner-draft repair lane (Issue #104).",
  },
  {
    file: "process-automated-builder/SKILL.md",
    pattern: /existing-owner-draft metadata repair lane is released/iu,
    message:
      "process-automated-builder should state the released bounded existing-owner-draft repair lane (Issue #104).",
  },
  {
    file: "foundry-tidas-import/SKILL.md",
    pattern: /qualified adoption (as )?incomplete/iu,
    message:
      "the Foundry entry should hold the pinned-runtime gap as an explicit stop condition (Issue #104).",
  },
  {
    file: "foundry-tidas-authoring/references/semantic-work.md",
    pattern: /qualified adoption incomplete/iu,
    message:
      "semantic work should hold the pinned-runtime gap as an explicit stop condition (Issue #104).",
  },
  {
    file: "tiangong-lca-remote-ops/references/process-write-routing.md",
    pattern: /qualified adoption as incomplete/iu,
    message:
      "write routing should hold the pinned-runtime gap as an explicit stop condition (Issue #104).",
  },
];

const repoWideDocGuards = [
  {
    pattern: legacyPublishedCliInvocationPattern,
    message:
      "Skill docs should use the configured CLI entry, never a package-download fallback.",
  },
  {
    pattern: passwordEquivalentAuthInvocationPattern,
    message:
      "Active skill docs must use CLI OAuth status/login/doctor handoff instead of password-equivalent API-key invocation examples.",
  },
];

const targetedSmokeChecks = [
  ...flowGovernanceCliCommandEntries.map(({ wrapperCommand }) => ({
    skill: "flow-governance-review",
    script: "flow-governance-review/scripts/run-flow-governance-review.mjs",
    args: [wrapperCommand, "--help"],
    description: `flow-governance-review ${wrapperCommand} manifest help`,
  })),
  {
    skill: "flow-governance-review",
    script:
      "flow-governance-review/scripts/run-flow-governance-review-fixture.mjs",
    args: [],
    description: "flow-governance-review end-to-end fixture",
  },
  {
    skill: "lifecycleinventory-review",
    script: "lifecycleinventory-review/scripts/run-review.mjs",
    args: ["--profile", "process", "--help"],
    description: "process QA profile help",
  },
  {
    skill: "lifecycleinventory-review",
    script: "lifecycleinventory-review/scripts/run-review.mjs",
    args: ["--profile", "model", "--help"],
    description: "lifecyclemodel QA profile help",
  },
  {
    skill: "lifecycleinventory-review",
    script: "lifecycleinventory-review/scripts/run-remote-process-review.mjs",
    args: ["--help"],
    description: "remote process QA wrapper help",
  },
];

function fail(message) {
  throw new Error(message);
}

function parseArgs(rawArgs) {
  const { args, ...runtime } = normalizeCliRuntimeArgs(rawArgs, { repoRoot });

  if (args.includes("-h") || args.includes("--help")) {
    printHelp();
    process.exit(0);
  }

  return {
    runtime,
    targets: args,
  };
}

function printHelp() {
  console.log(
    `Usage:
  pnpm validate [--cli-dir <dir>] [skill-path ...]

Examples:
  pnpm validate
  pnpm validate lifecycleinventory-qa process-hybrid-search
  pnpm validate --cli-dir ../cli lifecycleinventory-review

What this validates:
  - SKILL.md frontmatter presence
  - agents/openai.yaml interface keys
  - Node syntax for skill wrapper .mjs files
  - wrapper --help smoke checks through the TianGong CLI
  - targeted doc guards that prevent stale shell/Python migration wording

CLI runtime:
  - selected entry: ${renderCliRuntimeHelp()}
  - source development is opt-in only through --cli-dir or TIANGONG_LCA_CLI_DIR
  - configure the installed CLI once, or explicitly select a source checkout; no package is downloaded by default
`.trim(),
  );
}

function runAsync(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      ...options,
      stdio: "pipe",
      shell: false,
    });
    let stdout = "";
    let stderr = "";
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status, signal) => {
      if (signal) {
        reject(new Error(`${command} ${args.join(" ")} terminated by signal ${signal}`));
        return;
      }
      if (typeof status === "number" && status !== 0) {
        const detail = stderr.trim() || stdout.trim() || `exit code ${status}`;
        reject(new Error(`${command} ${args.join(" ")} failed: ${detail}`));
        return;
      }
      resolve();
    });
  });
}

async function runPool(tasks, concurrency) {
  const errors = new Array(tasks.length);
  let nextIndex = 0;
  let failed = false;
  const workerCount = Math.min(concurrency, tasks.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        if (failed) {
          return;
        }
        const index = nextIndex;
        nextIndex += 1;
        if (index >= tasks.length) {
          return;
        }
        try {
          await tasks[index]();
        } catch (error) {
          errors[index] = error;
          failed = true;
          return;
        }
      }
    }),
  );
  const firstError = errors.find(Boolean);
  if (firstError) {
    throw firstError;
  }
}

export function normalizeSkillTarget(target, rootDir = repoRoot) {
  const directPath = path.isAbsolute(target)
    ? target
    : path.join(rootDir, target);
  if (existsSync(directPath) && statSync(directPath).isDirectory()) {
    return directPath;
  }

  fail(`Skill path not found: ${target}`);
}

function collectWrapperScripts(skillDir) {
  const scriptsDir = path.join(skillDir, "scripts");
  if (!existsSync(scriptsDir)) {
    return [];
  }

  return readdirSync(scriptsDir)
    .filter((entry) => entry.endsWith(".mjs"))
    .sort()
    .map((entry) => path.join(scriptsDir, entry));
}

export function assertSkillFrontmatter(skillDir, rootDir = repoRoot) {
  const skillFile = path.join(skillDir, "SKILL.md");
  if (!existsSync(skillFile)) {
    fail(`Missing SKILL.md in ${path.relative(rootDir, skillDir)}`);
  }

  const text = readFileSync(skillFile, "utf8");
  const frontmatterMatch = text.match(/^---\r?\n([\s\S]*?)\r?\n---/u);
  if (!frontmatterMatch) {
    fail(
      `SKILL.md in ${path.relative(rootDir, skillDir)} must start with YAML frontmatter.`,
    );
  }
  if (!/^\s*name:\s*.+$/mu.test(frontmatterMatch[1])) {
    fail(
      `SKILL.md in ${path.relative(rootDir, skillDir)} is missing a frontmatter name.`,
    );
  }
  if (!/^\s*description:\s*.+$/mu.test(frontmatterMatch[1])) {
    fail(
      `SKILL.md in ${path.relative(rootDir, skillDir)} is missing a frontmatter description.`,
    );
  }
}

export function assertAgentMetadata(skillDir, rootDir = repoRoot) {
  const agentFile = path.join(skillDir, "agents", "openai.yaml");
  if (!existsSync(agentFile)) {
    fail(`Missing agents/openai.yaml in ${path.relative(rootDir, skillDir)}`);
  }

  const text = readFileSync(agentFile, "utf8");
  for (const key of [
    "interface:",
    "display_name:",
    "short_description:",
    "default_prompt:",
  ]) {
    if (!text.includes(key)) {
      fail(
        `${path.relative(rootDir, agentFile)} is missing required key ${key}`,
      );
    }
  }
}

function buildNodeCheckTasks(scriptFiles) {
  return scriptFiles.map((scriptFile) => () =>
    runAsync(process.execPath, ["--check", scriptFile], {
      cwd: repoRoot,
    }),
  );
}

function buildHelpSmokeTasks(scriptFiles, runtime) {
  const env = withCliRuntimeEnv(process.env, runtime.cliDir, runtime);
  return scriptFiles.map((scriptFile) => () =>
    runAsync(process.execPath, [scriptFile, "--help"], {
      cwd: repoRoot,
      env,
    }),
  );
}

function buildTargetedSmokeTasks(skillDirs, runtime) {
  const tasks = [];
  const selectedSkills = new Set(
    skillDirs.map((skillDir) => path.basename(skillDir)),
  );
  const env = withCliRuntimeEnv(process.env, runtime.cliDir, runtime);

  targetedSmokeChecks.forEach((check) => {
    if (!selectedSkills.has(check.skill)) {
      return;
    }

    const scriptFile = path.join(repoRoot, check.script);
    if (!existsSync(scriptFile)) {
      fail(
        `Targeted smoke script is missing for ${check.description}: ${check.script}`,
      );
    }

    tasks.push(() =>
      runAsync(process.execPath, [scriptFile, ...check.args], {
        cwd: repoRoot,
        env,
      }),
    );
  });

  return tasks;
}

export function runDocGuards(rootDir = repoRoot) {
  docGuards.forEach((guard) => {
    const filePath = path.join(rootDir, guard.file);
    if (!existsSync(filePath)) {
      fail(`Guarded file is missing: ${guard.file}`);
    }
    const text = readFileSync(filePath, "utf8");
    if (guard.pattern.test(text)) {
      fail(`${guard.message} (${guard.file})`);
    }
  });
}

export function runRequiredDocPatterns(rootDir = repoRoot) {
  requiredDocPatterns.forEach((guard) => {
    const filePath = path.join(rootDir, guard.file);
    if (!existsSync(filePath)) {
      fail(`Required-doc file is missing: ${guard.file}`);
    }
    const text = readFileSync(filePath, "utf8");
    if (!guard.pattern.test(text)) {
      fail(`${guard.message} (${guard.file})`);
    }
  });
}

export function collectRepoDocFiles(rootDir) {
  const sanitizedEnv = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !gitRepositoryLocationEnvNames.has(name.toUpperCase()),
    ),
  );
  const result = spawnSync("git", ["-C", rootDir, "ls-files", "-z", "--", "*.md"], {
    cwd: rootDir,
    env: sanitizedEnv,
    stdio: "pipe",
    encoding: "utf8",
    shell: false,
  });
  if (result.error) {
    fail(`Cannot inventory root Git-tracked Markdown: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = result.stderr?.trim() || result.stdout?.trim() || `exit code ${result.status}`;
    fail(`Cannot inventory root Git-tracked Markdown: ${detail}`);
  }

  return result.stdout
    .split("\0")
    .filter(Boolean)
    .map((relativePath) => path.join(rootDir, relativePath));
}

export function runRepoWideDocGuards(rootDir = repoRoot) {
  const docFiles = collectRepoDocFiles(rootDir);

  repoWideDocGuards.forEach((guard) => {
    docFiles.forEach((filePath) => {
      const text = readFileSync(filePath, "utf8");
      if (guard.pattern.test(text)) {
        fail(`${guard.message} (${path.relative(rootDir, filePath)})`);
      }
    });
  });
}

export function warmUpLocalCli(runtime, executeImpl = executeTiangongCommand) {
  if (!runtime.cliDir || runtime.cliInstallation) {
    return false;
  }
  const warmup = executeImpl(["--help"], runtime);
  if (warmup.status !== 0) {
    const detail = warmup.stderr?.trim() || warmup.stdout?.trim() || `exit code ${warmup.status}`;
    fail(`Local CLI warm-up failed: ${detail}`);
  }
  return true;
}

async function main() {
  const { runtime, targets } = parseArgs(process.argv.slice(2));
  runDocGuards();
  runRepoWideDocGuards();
  runRequiredDocPatterns();

  if (!warmUpLocalCli(runtime)) {
    buildTiangongInvocation([], runtime);
  }
  const skillDirs = (targets.length ? targets : defaultSkillNames)
    .map((target) => normalizeSkillTarget(target))
    .sort((left, right) => left.localeCompare(right));
  const skillPlans = skillDirs.map((skillDir) => ({
    skillDir,
    scriptFiles: collectWrapperScripts(skillDir),
  }));
  let scriptCount = 0;
  const subprocessTasks = [];
  skillPlans.forEach(({ skillDir, scriptFiles }) => {
    assertSkillFrontmatter(skillDir);
    assertAgentMetadata(skillDir);
    scriptCount += scriptFiles.length;
    subprocessTasks.push(...buildNodeCheckTasks(scriptFiles));
    subprocessTasks.push(...buildHelpSmokeTasks(scriptFiles, runtime));
  });
  const targetedSmokeTasks = buildTargetedSmokeTasks(skillDirs, runtime);
  subprocessTasks.push(...targetedSmokeTasks);

  const concurrency = process.platform === "win32" ? 4 : 6;
  await runPool(subprocessTasks, concurrency);

  console.log(
    `Validated ${skillDirs.length} skill directories, ${scriptCount} wrapper scripts, ${targetedSmokeTasks.length} targeted smokes, ${docGuards.length} negative doc guards, ${repoWideDocGuards.length} repo-wide doc guards, and ${requiredDocPatterns.length} required doc patterns.`,
  );
}

if (
  process.argv[1] &&
  realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])
) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Validation failed: ${message}`);
    process.exit(1);
  });
}
