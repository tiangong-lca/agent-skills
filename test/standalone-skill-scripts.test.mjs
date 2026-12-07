import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const bundledCliSkills = [
  'current-account-dataset-review',
  'embedding-ft',
  'flow-governance-review',
  'flow-hybrid-search',
  'lca-publish-executor',
  'lca-study',
  'lifecycleinventory-review',
  'lifecyclemodel-automated-builder',
  'lifecyclemodel-hybrid-search',
  'lifecyclemodel-recursive-orchestrator',
  'lifecyclemodel-resulting-process-builder',
  'process-automated-builder',
  'process-dedup-review',
  'process-hybrid-search',
  'process-scope-statistics',
  'tiangong-lca-remote-ops',
];

const standaloneWrapperCases = [
  ['current-account-dataset-review', 'run-current-account-dataset-review.mjs', ['process', 'get', '--id', 'id-1'], ['dataset', 'process', 'get', '--id', 'id-1']],
  ['embedding-ft', 'run-embedding-ft.mjs', ['--input', 'custom-jobs.json', '--dry-run'], ['admin', 'embedding-run', '--input', 'custom-jobs.json', '--dry-run']],
  ['flow-governance-review', 'run-flow-governance-review.mjs', ['validate', '--input', 'flow.json'], ['dataset', 'flow', 'validate', '--input', 'flow.json']],
  ['lca-publish-executor', 'run-lca-publish-executor.mjs', ['submit', '--input', 'review.json'], ['review', 'submit', '--input', 'review.json']],
  ['lifecycleinventory-review', 'run-review.mjs', ['--profile', 'flow', '--input', 'flow.json'], ['dataset', 'flow', 'validate', '--input', 'flow.json']],
  ['lifecycleinventory-review', 'run-remote-process-review.mjs', ['get', '--id', 'id-1'], ['dataset', 'process', 'get', '--id', 'id-1']],
  ['lifecyclemodel-automated-builder', 'run-lifecyclemodel-automated-builder.mjs', ['graph', '--input', 'model.json'], ['dataset', 'model', 'graph', '--input', 'model.json']],
  ['lifecyclemodel-recursive-orchestrator', 'run-lifecyclemodel-recursive-orchestrator.mjs', ['validate', '--input', 'model.json'], ['dataset', 'model', 'validate', '--input', 'model.json']],
  ['lifecyclemodel-resulting-process-builder', 'run-lifecyclemodel-resulting-process-builder.mjs', ['--input', 'projection.json'], ['dataset', 'model', 'build-resulting-process', '--input', 'projection.json']],
  ['process-automated-builder', 'run-process-automated-builder.mjs', ['save', '--input', 'save.json'], ['dataset', 'process', 'save', '--input', 'save.json']],
  ['process-dedup-review', 'run-process-dedup-review.mjs', ['--input', 'diff.json'], ['dataset', 'process', 'diff', '--input', 'diff.json']],
  ['process-scope-statistics', 'run-process-scope-statistics.mjs', ['--scope', 'current-user'], ['dataset', 'process', 'statistics', '--scope', 'current-user']],
  ['tiangong-lca-remote-ops', 'update-process-references.mjs', ['--input', 'patch.json'], ['dataset', 'process', 'patch', '--input', 'patch.json']],
  ['tiangong-lca-remote-ops', 'verify-process-rows.mjs', ['--input', 'process.json'], ['dataset', 'process', 'validate', '--input', 'process.json']],
];

function createMockCliFixture(t) {
  const sandbox = mkdtempSync(path.join(os.tmpdir(), 'skills-standalone-'));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  const binDir = path.join(sandbox, 'mock-bin');
  mkdirSync(binDir, { recursive: true });
  const entry = path.join(binDir, 'entry.mjs');
  writeFileSync(
    entry,
    `#!${process.execPath}\nprocess.stdout.write(JSON.stringify(process.argv.slice(2)));\nprocess.exitCode = Number(process.env.MOCK_CLI_EXIT || 0);\n`,
    'utf8',
  );
  const command = path.join(binDir, 'tiangong-lca');
  writeFileSync(command, readFileSync(entry));
  chmodSync(command, 0o755);
  writeFileSync(command + '.cmd', '@ECHO off\r\n"%~dp0\\node.exe" "%~dp0\\entry.mjs" %*\r\n', 'utf8');
  if (process.platform === 'win32') {
    cpSync(process.execPath, path.join(binDir, 'node.exe'));
  }
  const baseEnv = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !key.startsWith('TIANGONG_LCA_CLI_') && key.toLowerCase() !== 'path',
    ),
  );
  return {
    sandbox,
    envWithCli: { ...baseEnv, PATH: binDir },
    envWithoutCli: { ...baseEnv, PATH: '' },
  };
}

function listSkillScriptMjs(rootDir) {
  const results = [];
  for (const entry of readdirSync(rootDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || ['scripts', 'test', 'docs', 'node_modules'].includes(entry.name)) {
      continue;
    }
    const scriptsDir = path.join(rootDir, entry.name, 'scripts');
    if (!existsSync(scriptsDir)) continue;
    const walk = (dir) => {
      for (const child of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, child.name);
        if (child.isDirectory()) walk(full);
        else if (child.name.endsWith('.mjs')) results.push(full);
      }
    };
    walk(scriptsDir);
  }
  return results.sort();
}

test('no skill script imports from repository-root ../../scripts/', () => {
  const files = listSkillScriptMjs(repoRoot);
  assert.ok(files.length > 0);
  for (const filePath of files) {
    const content = readFileSync(filePath, 'utf8');
    assert.doesNotMatch(
      content,
      /['"]\.\.\/\.\.\/scripts\//u,
      `${path.relative(repoRoot, filePath)} must not escape its skill directory`,
    );
  }
});

test('all bundled skill CLI launchers and direct entries remain byte-identical to root authority', () => {
  const authoritativeFiles = [
    'scripts/run-cli.mjs',
    'scripts/lib/cli-launcher.mjs',
    'scripts/lib/cli-command.mjs',
    'scripts/lib/cli-installed.mjs',
    'scripts/lib/cli-development.mjs',
  ];
  for (const skill of bundledCliSkills) {
    for (const rel of authoritativeFiles) {
      assert.deepEqual(
        readFileSync(path.join(repoRoot, skill, rel)),
        readFileSync(path.join(repoRoot, rel)),
        `${skill}/${rel} must match root ${rel} byte-for-byte`,
      );
    }
  }
  assert.deepEqual(
    readFileSync(path.join(repoRoot, 'foundry-tidas-import/scripts/lib/cli-command.mjs')),
    readFileSync(path.join(repoRoot, 'scripts/lib/cli-command.mjs')),
    'foundry-tidas-import/scripts/lib/cli-command.mjs must match root scripts/lib/cli-command.mjs',
  );
});

test('copied standalone skill packages run without repo-root scripts/', (t) => {
  const { sandbox, envWithCli, envWithoutCli } = createMockCliFixture(t);
  const copiedBySkill = new Map();

  for (const [skill, scriptName, args, expectedArgv] of standaloneWrapperCases) {
    let copiedSkill = copiedBySkill.get(skill);
    if (!copiedSkill) {
      copiedSkill = path.join(sandbox, skill);
      cpSync(path.join(repoRoot, skill), copiedSkill, { recursive: true });
      copiedBySkill.set(skill, copiedSkill);

      const directHelp = spawnSync(
        process.execPath,
        [path.join(copiedSkill, 'scripts', 'run-cli.mjs'), '--help'],
        { cwd: sandbox, env: envWithoutCli, encoding: 'utf8', shell: false },
      );
      assert.ifError(directHelp.error);
      assert.equal(directHelp.status, 0, `${skill}/scripts/run-cli.mjs --help failed: ${directHelp.stderr}`);
      assert.match(directHelp.stdout, /tiangong-lca/u);
    }

    const scriptPath = path.join(copiedSkill, 'scripts', scriptName);
    const okResult = spawnSync(process.execPath, [scriptPath, ...args], {
      cwd: sandbox,
      env: { ...envWithCli, MOCK_CLI_EXIT: '13' },
      encoding: 'utf8',
      shell: false,
    });
    assert.ifError(okResult.error);
    assert.equal(okResult.status, 13, `${skill}/${scriptName}: ${okResult.stderr}`);
    assert.deepEqual(JSON.parse(okResult.stdout), expectedArgv, `${skill}/${scriptName}`);

    const missingResult = spawnSync(process.execPath, [scriptPath, ...args], {
      cwd: sandbox,
      env: envWithoutCli,
      encoding: 'utf8',
      shell: false,
    });
    assert.notEqual(missingResult.status, 0);
    assert.doesNotMatch(missingResult.stderr, /ERR_MODULE_NOT_FOUND/u);
    assert.match(missingResult.stderr, /tiangong-lca was not found/u, `${skill}/${scriptName}`);
  }

  assert.equal(existsSync(path.join(sandbox, 'scripts')), false, 'sandbox must not have repo-root scripts/');
});

test('run-embedding-ft.mjs injects default example input when omitted and honors explicit --input and --help', (t) => {
  const { sandbox, envWithCli } = createMockCliFixture(t);
  const copiedSkill = path.join(sandbox, 'embedding-ft');
  cpSync(path.join(repoRoot, 'embedding-ft'), copiedSkill, { recursive: true });
  const scriptPath = path.join(copiedSkill, 'scripts', 'run-embedding-ft.mjs');
  const expectedDefaultInput = realpathSync(path.join(copiedSkill, 'assets', 'example-jobs.json'));

  const run = (args) =>
    spawnSync(process.execPath, [scriptPath, ...args], {
      cwd: sandbox,
      env: envWithCli,
      encoding: 'utf8',
      shell: false,
    });

  // 1. Default invocation injects assets/example-jobs.json
  const defaultRun = run(['--dry-run']);
  assert.equal(defaultRun.status, 0, defaultRun.stderr);
  assert.deepEqual(JSON.parse(defaultRun.stdout), [
    'admin',
    'embedding-run',
    '--input',
    expectedDefaultInput,
    '--dry-run',
  ]);

  // 2. Explicit --input <path> does not inject default input
  const explicitSeparated = run(['--input', '/abs/custom-jobs.json', '--dry-run']);
  assert.equal(explicitSeparated.status, 0, explicitSeparated.stderr);
  assert.deepEqual(JSON.parse(explicitSeparated.stdout), [
    'admin',
    'embedding-run',
    '--input',
    '/abs/custom-jobs.json',
    '--dry-run',
  ]);

  // 3. Explicit --input=<path> does not inject default input
  const explicitInline = run(['--input=/abs/inline-jobs.json']);
  assert.equal(explicitInline.status, 0, explicitInline.stderr);
  assert.deepEqual(JSON.parse(explicitInline.stdout), [
    'admin',
    'embedding-run',
    '--input=/abs/inline-jobs.json',
  ]);

  // 4. --help and -h do not inject default input
  for (const helpFlag of ['--help', '-h']) {
    const helpRun = run([helpFlag]);
    assert.equal(helpRun.status, 0, helpRun.stderr);
    assert.deepEqual(JSON.parse(helpRun.stdout), ['admin', 'embedding-run', helpFlag]);
  }

  // 5. Missing value after --input exits with code 2
  const missingInputValue = run(['--input']);
  assert.equal(missingInputValue.status, 2);
  assert.match(missingInputValue.stderr, /--input requires a value/u);
});
