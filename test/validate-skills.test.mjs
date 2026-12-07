import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  assertAgentMetadata,
  assertSkillFrontmatter,
  normalizeSkillTarget,
  runDocGuards,
  runRepoWideDocGuards,
  warmUpLocalCli,
} from '../scripts/validate-skills.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sanitizedGitEnv() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^GIT_/iu.test(name)),
  );
}

function createTempSkill(root, name, { skillMd, openaiYaml, scriptBody } = {}) {
  const skillDir = path.join(root, name);
  mkdirSync(path.join(skillDir, 'agents'), { recursive: true });
  if (skillMd !== undefined) {
    writeFileSync(path.join(skillDir, 'SKILL.md'), skillMd, 'utf8');
  }
  if (openaiYaml !== undefined) {
    writeFileSync(path.join(skillDir, 'agents', 'openai.yaml'), openaiYaml, 'utf8');
  }
  if (scriptBody !== undefined) {
    mkdirSync(path.join(skillDir, 'scripts'), { recursive: true });
    writeFileSync(path.join(skillDir, 'scripts', 'run-demo.mjs'), scriptBody, 'utf8');
  }
  return skillDir;
}

const validSkillMd = `---
name: temp-demo-skill
description: Valid synthetic skill for validator testing.
---

# Temp Demo Skill
`;

const validOpenaiYaml = `interface:
  display_name: "Temp demo"
  short_description: "Validate synthetic temp skill metadata."
  default_prompt: "Use $temp-demo-skill to verify validation."
`;

test('assertSkillFrontmatter enforces SKILL.md existence, YAML frontmatter, name, and description', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'skills-val-frontmatter-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const valid = createTempSkill(dir, 'valid', { skillMd: validSkillMd });
  assert.doesNotThrow(() => assertSkillFrontmatter(valid, dir));

  const missingFile = createTempSkill(dir, 'missing-file', {});
  assert.throws(() => assertSkillFrontmatter(missingFile, dir), /Missing SKILL\.md/u);

  const noFrontmatter = createTempSkill(dir, 'no-fm', { skillMd: '# No frontmatter\n' });
  assert.throws(() => assertSkillFrontmatter(noFrontmatter, dir), /must start with YAML frontmatter/u);

  const noName = createTempSkill(dir, 'no-name', {
    skillMd: '---\ndescription: Only description\n---\n',
  });
  assert.throws(() => assertSkillFrontmatter(noName, dir), /missing a frontmatter name/u);

  const noDesc = createTempSkill(dir, 'no-desc', {
    skillMd: '---\nname: only-name\n---\n',
  });
  assert.throws(() => assertSkillFrontmatter(noDesc, dir), /missing a frontmatter description/u);
});

test('assertAgentMetadata enforces agents/openai.yaml existence and required interface keys', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'skills-val-openai-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const valid = createTempSkill(dir, 'valid', { openaiYaml: validOpenaiYaml });
  assert.doesNotThrow(() => assertAgentMetadata(valid, dir));

  const missingYaml = createTempSkill(dir, 'missing-yaml', {});
  assert.throws(() => assertAgentMetadata(missingYaml, dir), /Missing agents\/openai\.yaml/u);

  for (const missingKey of ['interface:', 'display_name:', 'short_description:', 'default_prompt:']) {
    const partial = validOpenaiYaml
      .split('\n')
      .filter((line) => !line.includes(missingKey))
      .join('\n');
    const skillDir = createTempSkill(dir, `missing-${missingKey.replace(':', '')}`, {
      openaiYaml: partial,
    });
    assert.throws(() => assertAgentMetadata(skillDir, dir), new RegExp(`missing required key ${missingKey}`, 'u'));
  }
});

test('runRepoWideDocGuards rejects forbidden auth and legacy published CLI text in tracked Markdown', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'skills-val-repowide-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = sanitizedGitEnv();
  const git = (args) => {
    const res = spawnSync('git', args, { cwd: dir, env, encoding: 'utf8', shell: false });
    assert.equal(res.status, 0, res.stderr);
  };

  git(['init', '--quiet']);
  writeFileSync(path.join(dir, 'CLEAN.md'), '# Clean doc\nUse `tiangong-lca auth status --json`.\n', 'utf8');
  git(['add', '--', 'CLEAN.md']);
  assert.doesNotThrow(() => runRepoWideDocGuards(dir));

  writeFileSync(path.join(dir, 'BAD_AUTH.md'), 'Run `TIANGONG_LCA_API_KEY=secret tiangong-lca`.\n', 'utf8');
  git(['add', '--', 'BAD_AUTH.md']);
  assert.throws(() => runRepoWideDocGuards(dir), /password-equivalent API-key/u);

  rmSync(path.join(dir, 'BAD_AUTH.md'));
  git(['rm', '--quiet', '--cached', 'BAD_AUTH.md']);

  writeFileSync(path.join(dir, 'BAD_NPX.md'), 'Run `npx @tiangong-lca/cli --help`.\n', 'utf8');
  git(['add', '--', 'BAD_NPX.md']);
  assert.throws(() => runRepoWideDocGuards(dir), /package-download fallback/u);
});

test('runDocGuards rejects forbidden migration text in guarded files', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'skills-val-docguards-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'process-hybrid-search', 'references'), { recursive: true });
  writeFileSync(
    path.join(dir, 'process-hybrid-search', 'references', 'env.md'),
    'Use the old shell wrapper here.\n',
    'utf8',
  );
  assert.throws(() => runDocGuards(dir), /Use Node `\.mjs` wrapper wording/u);
});

test('normalizeSkillTarget resolves valid directories and rejects missing paths', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'skills-val-target-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const existing = createTempSkill(dir, 'existing', {});
  assert.equal(normalizeSkillTarget('existing', dir), existing);
  assert.equal(normalizeSkillTarget(existing, dir), existing);
  assert.throws(() => normalizeSkillTarget('nonexistent', dir), /Skill path not found: nonexistent/u);
});

test('warmUpLocalCli runs one synchronous warm-up only for local cliDir before concurrent workers', () => {
  const calls = [];
  const okExec = (args, runtime) => {
    calls.push({ args, runtime });
    return { status: 0, stdout: 'help', stderr: '' };
  };

  assert.equal(warmUpLocalCli({ cliCommand: 'tiangong-lca', cliDir: null }, okExec), false);
  assert.equal(warmUpLocalCli({ cliDir: '/tmp/cli', cliInstallation: '/tmp/installed' }, okExec), false);
  assert.equal(calls.length, 0);

  assert.equal(warmUpLocalCli({ cliDir: '/tmp/cli' }, okExec), true);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].args, ['--help']);

  assert.throws(
    () => warmUpLocalCli({ cliDir: '/tmp/cli' }, () => ({ status: 1, stdout: '', stderr: 'build boom' })),
    /Local CLI warm-up failed: build boom/u,
  );

  const source = readFileSync(path.join(repoRoot, 'scripts', 'validate-skills.mjs'), 'utf8');
  const warmupIndex = source.indexOf('warmUpLocalCli(runtime)');
  const poolIndex = source.indexOf('await runPool(subprocessTasks');
  assert.ok(warmupIndex > 0 && poolIndex > warmupIndex, 'warmUpLocalCli must execute before runPool');
});

test('validate-skills.mjs CLI accepts valid temp skill and rejects missing frontmatter or bad openai.yaml', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'skills-val-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const mockCli = path.join(dir, 'mock-cli.mjs');
  writeFileSync(mockCli, 'process.exit(0);\n', 'utf8');
  const validator = path.join(repoRoot, 'scripts', 'validate-skills.mjs');
  const cleanEnv = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('TIANGONG_LCA_CLI_')),
  );
  const runValidator = (targetDir) =>
    spawnSync(process.execPath, [validator, '--cli-command', mockCli, targetDir], {
      cwd: repoRoot,
      env: cleanEnv,
      encoding: 'utf8',
      shell: false,
    });

  const validSkill = createTempSkill(dir, 'valid-skill', {
    skillMd: validSkillMd,
    openaiYaml: validOpenaiYaml,
    scriptBody: 'console.log("ok");\n',
  });
  const ok = runValidator(validSkill);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Validated 1 skill directories, 1 wrapper scripts/u);

  const badFrontmatter = createTempSkill(dir, 'bad-fm', {
    skillMd: '# Missing frontmatter\n',
    openaiYaml: validOpenaiYaml,
  });
  const fmFail = runValidator(badFrontmatter);
  assert.notEqual(fmFail.status, 0);
  assert.match(fmFail.stderr, /must start with YAML frontmatter/u);

  const badYaml = createTempSkill(dir, 'bad-yaml', {
    skillMd: validSkillMd,
    openaiYaml: 'interface:\n  display_name: "Missing fields"\n',
  });
  const yamlFail = runValidator(badYaml);
  assert.notEqual(yamlFail.status, 0);
  assert.match(yamlFail.stderr, /missing required key short_description:/u);
});

test('all checked-in openai.yaml short_description values are complete non-truncated sentences', () => {
  const skillDirs = readdirSync(repoRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .filter((name) => {
      try {
        readFileSync(path.join(repoRoot, name, 'agents', 'openai.yaml'), 'utf8');
        return true;
      } catch {
        return false;
      }
    });
  assert.ok(skillDirs.length >= 26);

  for (const skill of skillDirs) {
    const yaml = readFileSync(path.join(repoRoot, skill, 'agents', 'openai.yaml'), 'utf8');
    const match = yaml.match(/^\s*short_description:\s*(['"])(.*)\1\s*$/mu);
    assert.ok(match, `${skill}/agents/openai.yaml must have a quoted single-line short_description`);
    const desc = match[2];
    assert.equal(desc, desc.trim(), `${skill} short_description must not have leading/trailing whitespace`);
    assert.doesNotMatch(
      desc,
      /\b(?:typ|validatio|dra|curr|statistic|the|same)$/u,
      `${skill} short_description appears truncated: ${desc}`,
    );
  }
});
