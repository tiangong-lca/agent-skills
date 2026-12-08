import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  assertAgentMetadata,
  assertSkillFrontmatter,
} from "../scripts/validate-skills.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILL_DIR = path.join(REPO_ROOT, "lca-evidence-harvest");

function read(relativePath) {
  return readFileSync(path.join(REPO_ROOT, relativePath), "utf8");
}

function listMarkdownFiles(relativeDir) {
  const results = [];
  const walk = (rel) => {
    for (const entry of readdirSync(path.join(REPO_ROOT, rel), { withFileTypes: true })) {
      const next = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(next);
      else if (entry.name.endsWith(".md")) results.push(next);
    }
  };
  walk(relativeDir);
  return results.sort();
}

test("lca-evidence-harvest package structure, frontmatter, and openai.yaml are valid", () => {
  const requiredFiles = [
    "lca-evidence-harvest/SKILL.md",
    "lca-evidence-harvest/agents/openai.yaml",
    "lca-evidence-harvest/references/channel-routing-matrix.md",
    "lca-evidence-harvest/references/document-reading-tiers.md",
    "lca-evidence-harvest/references/handoff-schema.md",
  ];
  for (const rel of requiredFiles) {
    assert.ok(existsSync(path.join(REPO_ROOT, rel)), `Missing required file: ${rel}`);
  }

  assert.doesNotThrow(() => assertSkillFrontmatter(SKILL_DIR, REPO_ROOT));
  assert.doesNotThrow(() => assertAgentMetadata(SKILL_DIR, REPO_ROOT));

  const skillText = read("lca-evidence-harvest/SKILL.md");
  assert.match(skillText, /^name:\s*lca-evidence-harvest$/mu);

  const openaiYaml = read("lca-evidence-harvest/agents/openai.yaml");
  assert.match(openaiYaml, /\$lca-evidence-harvest/u);
});

test("relative Markdown links inside lca-evidence-harvest resolve to real package files", () => {
  const mdFiles = listMarkdownFiles("lca-evidence-harvest");
  const linkPattern = /\[[^\]]+\]\(([^)#]+)(?:#[^)]+)?\)/gu;

  for (const rel of mdFiles) {
    const absFile = path.join(REPO_ROOT, rel);
    const dir = path.dirname(absFile);
    const text = read(rel);
    let match;
    while ((match = linkPattern.exec(text)) !== null) {
      const target = match[1].trim();
      if (!target || /^(?:https?:|mailto:|file:)/iu.test(target)) continue;
      const resolved = path.resolve(dir, target);
      assert.ok(
        resolved.startsWith(SKILL_DIR + path.sep),
        `Link ${target} in ${rel} escapes lca-evidence-harvest/`,
      );
      assert.ok(existsSync(resolved), `Broken relative link ${target} in ${rel}`);
    }
  }
});

test("lca-evidence-harvest enforces read-only boundaries, governance guardrails, VOR gate, visual QA, quarantine, routes, and handoff schema", () => {
  const skill = read("lca-evidence-harvest/SKILL.md");
  const matrix = read("lca-evidence-harvest/references/channel-routing-matrix.md");
  const tiers = read("lca-evidence-harvest/references/document-reading-tiers.md");
  const schema = read("lca-evidence-harvest/references/handoff-schema.md");
  const combined = `${skill}\n${matrix}\n${tiers}\n${schema}`;

  const requiredPatterns = [
    /strictly read-only/iu,
    /never write database rows/iu,
    /never copy external `tiangong-ai\/skills` packages/iu,
    /--help --json/u,
    /explicit human confirmation[\s\S]{0,160}decision point/iu,
    /never silently fall back[\s\S]{0,120}(direct sql|internal cli modules)/iu,
    /never bypass CAPTCHAs/iu,
    /Version of Record \(VOR\) gate/iu,
    /submittedVersion/u,
    /pdftotext -layout/u,
    /pdftoppm -png/u,
    /LOCAL_COMPARISON_ONLY/u,
    /GaBi[\s\S]{0,40}Ecoinvent/iu,
    /direct_unit_process/u,
    /multi_route_synthesis/u,
    /bom_to_model_then_process/u,
    /waste_treatment_or_recycling/u,
    /stoichiometry_plus_industrial_fallback/u,
    /evidence\/sources\.jsonl/u,
    /evidence\/chunks\.jsonl/u,
    /evidence\/field-evidence\.jsonl/u,
    /evidence\/conflicts\.jsonl/u,
    /modeling-brief\.md/u,
    /headed-queue\.json/u,
    /7782-42-5/u,
    /web-resource-acquire/u,
    /\$lca-sci-search/u,
    /\$source-evidence-dataset-development/u,
  ];

  for (const pattern of requiredPatterns) {
    assert.match(combined, pattern, `lca-evidence-harvest docs must cover ${pattern}`);
  }
});

test("lca-evidence-harvest stays client-agnostic and free of personal absolute paths", () => {
  const mdAndYamlFiles = [
    ...listMarkdownFiles("lca-evidence-harvest"),
    "lca-evidence-harvest/agents/openai.yaml",
  ];
  const forbidden = /\/goal\b|\bask_question\b|\/Users\//iu;
  for (const rel of mdAndYamlFiles) {
    assert.doesNotMatch(read(rel), forbidden, `${rel} contains harness-specific or personal path text`);
  }
});

test("source-evidence-dataset-development links upstream lca-evidence-harvest while preserving Managed Foundry and OAuth contracts", () => {
  const downstream = read("source-evidence-dataset-development/SKILL.md");
  assert.match(downstream, /\$lca-evidence-harvest/u);
  assert.match(downstream, /## Managed Foundry tasks\n[\s\S]+## Boundaries\n/u);
  assert.match(downstream, /tiangong-kb-sci-search/u);
  assert.match(downstream, /tiangong-lca auth status --json/u);
  assert.match(downstream, /auth login/u);
});
