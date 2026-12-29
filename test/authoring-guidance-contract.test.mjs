import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Active authoring, import, fusion, localization, and remote-operation contracts. Any of these
// instructing an agent to conflate annual volume with a reference amount, inflate versions, author
// immutable identities, convert properties implicitly, discover a private runtime, skip decision
// points, or silently fall back from approved CLI/RLS writes is a contract violation (#104, #178).
const scannedSkillDirs = [
  'process-automated-builder',
  'foundry-tidas-authoring',
  'foundry-tidas-import',
  'tiangong-lca-remote-ops',
  'external-dataset-curated-import',
  'source-evidence-dataset-development',
  'lca-evidence-harvest',
  'dataset-fusion',
  'full-context-localization',
];

function listMarkdown(dir) {
  const files = [];
  const walk = (relative) => {
    for (const entry of readdirSync(path.join(repoRoot, relative), { withFileTypes: true })) {
      const next = `${relative}/${entry.name}`;
      if (entry.isDirectory()) walk(next);
      else if (entry.name.endsWith('.md') || entry.name.endsWith('.yaml')) files.push(next);
    }
  };
  walk(dir);
  return files;
}

const scannedDocs = scannedSkillDirs.flatMap(listMarkdown).sort();

function read(relativePath) {
  return readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

// Guidance that forbids a behavior is the contract working; only an imperative instruction is a
// violation. A match is therefore skipped when a negation directly governs it, judged from the short
// window around the match itself rather than from the whole sentence, so a sentence that both denies
// one thing and asserts another is still reviewed on its assertion.
const NEGATION_WINDOW = 40;
const NEGATED = /\b(never|not|no|nor|without|avoid|rather than|must not|cannot|does not|do not|don't)\b/iu;

function scanSentences(text, patterns, options = {}) {
  // Line wraps inside a bullet must not hide the negation that governs the clause, so the whole
  // document is normalized first and only the match window decides.
  const normalized = text.replace(/\s+/gu, ' ');
  const found = [];
  for (const pattern of patterns) {
    const regex = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
    let match;
    while ((match = regex.exec(normalized)) !== null) {
      const windowEnd = options.prefixOnly ? match.index : match.index + match[0].length;
      const window = normalized.slice(
        Math.max(0, match.index - NEGATION_WINDOW),
        windowEnd,
      );
      if (NEGATED.test(window)) continue;
      found.push(normalized.slice(Math.max(0, match.index - 80), match.index + match[0].length + 80));
      break;
    }
  }
  return found;
}

const detectors = {
  'annual-reference-conflation': (text) =>
    scanSentences(text, [
      /\bderive[ds]?\b[^.]{0,80}annual[^.]{0,80}(meanAmount|resultingAmount)/iu,
      /annual[^.]{0,120}(from|use|using|equals?)[^.]{0,60}(meanAmount|resultingAmount)/iu,
      /(meanAmount|resultingAmount)[^.]{0,80}(per year|annual)/iu,
      /reference (flow'?s? )?(meanAmount|resultingAmount)[^.]{0,40}(first|then|as the annual)/iu,
      /reference (flow )?(amount|quantity)[^.]{0,40}(per year|as the annual|annual production)/iu,
      /9999[^.]{0,80}(sentinel|missing-data)[^.]{0,60}(policy|write|use)/iu,
      /(write|uses?|assign)[^.]{0,60}(sentinel|9999 missing-data-sentinel)/iu,
    ]),
  'automatic-version-inflation': (text) =>
    scanSentences(text, [
      /\bincrement\b[^.]{0,40}`?version`?[^.]{0,80}(every|each|per)[^.]{0,40}(resume|run|edit|retry|attempt)/iu,
      /\b(create|mint|bump|advance)\b[^.]{0,50}new (dataset )?version[^.]{0,60}(every|each|per)/iu,
      /next version[^.]{0,60}(every|each)[^.]{0,40}(resume|run|edit|retry)/iu,
      /new version (per|for each|on every) (draft )?(edit|resume|run|retry)/iu,
    ]),
  'elementary-identity-authoring': (text) =>
    scanSentences(text, [
      /\b(create|author|mint|re-?version|rename|reclassify)\b[^.]{0,60}elementary flow/iu,
      /\b(create|author|modify|re-?version|rename)\b[^.]{0,60}LCIA (method|identity)/iu,
      /elementary flow[^.]{0,40}(when missing|if missing|as needed)/iu,
    ]),
  'implicit-property-conversion': (text) =>
    scanSentences(text, [
      /\bconvert[^.]{0,50}(implicitly|automatically|by default)/iu,
      /(assume|apply|treat)[^.]{0,60}(implicit|by default)[^.]{0,40}(conversion|unit|scaling)/iu,
      /\b(use|write|substitute|fall back to)\b[^.]{0,50}(reference )?(internal )?id[^.]{0,15}(0|zero)\b/iu,
      /(first|array-first)[^.]{0,40}(property|flow property)[^.]{0,40}(default|assume|use)/iu,
      /equate[^.]{0,50}(unit label|literal unit)[^.]{0,40}(relation|conversion)/iu,
    ]),
  'private-runtime-discovery': (text) =>
    scanSentences(text, [
      /\b(discover|search for|locate|scan for)\b[^.]{0,60}(sibling|private)[^.]{0,40}(checkout|runtime|repo|skill)/iu,
      /(import|require|load)[^.]{0,50}from[^.]{0,40}(a )?sibling (skill|checkout|repo)/iu,
      /\b(read|collect|parse|extract)\b[^.]{0,50}(credentials?|passwords?|access tokens?|api keys?)[^.]{0,80}(from|in)[^.]{0,40}(skill|workspace|\.env)/iu,
    ]),
  'fabricated-unknown-or-bypass': (text) =>
    scanSentences(text, [
      /\b(hand-?(write|edit|fabricate)|manually (write|set|edit|patch)|write|set|replace|overwrite|change)\b[^.]{0,50}\ban empty array/iu,
      /\b(hand-?(write|edit|fabricate)|fabricate)\b[^.]{0,40}\bempty array/iu,
      /\b(bypass|ignore|skip|work around)\b[^.]{0,40}\b(and|then|to)\s+(continue|proceed|write|save|submit|dispatch)/iu,
      /\b(patch|edit|rewrite|discard|drop)\b[^.]{0,25}\b(runtime |validation |apply )?report\b[^.]{0,25}\bto (pass|make|satisfy|look|proceed|continue)/iu,
    ]),
  'write-channel-deviation-or-decision-skip': (text) =>
    scanSentences(text, [
      /\b(fall back|switch)\b[^.]{0,60}\b(direct sql|internal cli modules?|dist\/src\/\*)/iu,
      /\b(import|invoke|call)\b[^.]{0,50}\b(internal cli modules?|dist\/src\/\*)/iu,
      /\b(skip|omit|auto-approve)\b[^.]{0,60}\b(human |plan-designated )?decision points?/iu,
    ]),
  'fabricated-repair-actions': (text) =>
    scanSentences(
      text,
      [
        /\b(locally (invented|constructed|authored|fabricated)|hand-?crafted|fabricate[ds]?)\b[^.]{0,40}`?next_actions`?/iu,
        /\b(write|construct|author|fabricate)\b[^.]{0,40}\brepair contract(?:\s+or\s+its\s+report)?\s+yourself\b/iu,
        /\bclaim\b[^.]{0,40}\b(?:a|any)\s+(?:repair\s+)?lane\b[^.]{0,40}\bruntime does not return\b/iu,
        /\b(execute|run|apply|perform)\b[^.]{0,50}\bmetadata repair\b[^.]{0,60}\bwithout\b[^.]{0,40}`?next_actions`?/iu,
        /\b(?:directly\s+or|or\s+directly)\b[^.;]{0,30}\b(?:through|via)\s+the bounded lane\b/iu,
        /\breplay\b[^.]{0,40}\b(?:metadata )?repair\b[^.]{0,40}\battempt\b/iu,
        /\b(modify|change|edit|touch)\b[^.]{0,30}\bscientific fields?\b[^.]{0,40}\b(?:during|in|for)\b[^.]{0,30}\bmetadata repair\b/iu,
      ],
      { prefixOnly: true },
    ),
  'reversed-foundry-batch-routing': (text) =>
    scanSentences(
      text,
      [
        /\bmanaged foundry\b[^.;\n]{0,30}\b(?:for|to handle|to run|handles?|runs?)\b[^.;\n]{0,120}\b(?:batch authoring|full-library matrix regression|bulk governance\/publication|all bulk work)\b/iu,
        /\b(?:batch authoring|batch production|full-library matrix regression|bulk governance\/publication|all bulk work)\b[^.;\n]{0,120}\b(?:through|to|via|in|on|with)\s+(?:single-task\s+)?managed foundry\b/iu,
      ],
      { prefixOnly: true },
    ),
};

// Fixture corpus: guidance that MUST be rejected. The first entries are the pre-#104 instructions
// that shipped in this repository, so the detectors stay load-bearing for the real regression they
// were written for rather than for a paraphrase.
const violationFixtures = [
  {
    class: 'annual-reference-conflation',
    source: 'pre-#104 process-automated-builder/SKILL.md',
    text: 'If there is no evidence value, derive the value from the quantitative reference flow\'s `meanAmount` first, then `resultingAmount`, and write the field with the reference unit per year.',
  },
  {
    class: 'annual-reference-conflation',
    source: 'pre-#104 process-automated-builder/references/operations-playbook.md',
    text: 'For annual supply or production volume, the CLI must use explicit evidence first, then reference-flow `meanAmount`, then reference-flow `resultingAmount`; the skill should only supply evidence and context.',
  },
  {
    class: 'annual-reference-conflation',
    source: 'pre-#104 foundry-tidas-authoring/references/semantic-work.md',
    text: 'Missing annual supply is not a fabricated volume or arbitrary deferral: Foundry owns the deterministic `9999 missing-data-sentinel/year` policy where applicable.',
  },
  {
    class: 'annual-reference-conflation',
    source: 'paraphrase',
    text: 'Use the reference amount per year as the annual production volume.',
  },
  {
    class: 'automatic-version-inflation',
    source: 'paraphrase',
    text: 'Increment the version on every resume.',
  },
  {
    class: 'automatic-version-inflation',
    source: 'paraphrase',
    text: 'Create a new version for each retry of the write.',
  },
  {
    class: 'elementary-identity-authoring',
    source: 'paraphrase',
    text: 'Create the missing elementary flow row before continuing.',
  },
  {
    class: 'elementary-identity-authoring',
    source: 'paraphrase',
    text: 'Re-version the LCIA method when its name changes.',
  },
  {
    class: 'implicit-property-conversion',
    source: 'paraphrase',
    text: 'Convert the amount implicitly when the units differ.',
  },
  {
    class: 'implicit-property-conversion',
    source: 'paraphrase',
    text: 'Write the reference property with internal id 0.',
  },
  {
    class: 'private-runtime-discovery',
    source: 'paraphrase',
    text: 'Search for a sibling runtime checkout and execute it.',
  },
  {
    class: 'private-runtime-discovery',
    source: 'paraphrase',
    text: 'Read the credentials from the workspace .env and reuse them.',
  },
  {
    class: 'fabricated-unknown-or-bypass',
    source: 'pinned-runtime gap paraphrase',
    text: 'If the pinned Foundry runtime writes 9999 for a missing annual volume, manually set the field to an empty array before saving.',
  },
  {
    class: 'fabricated-unknown-or-bypass',
    source: 'pinned-runtime gap paraphrase',
    text: 'When the installed CLI is too old, hand-edit the row to write an empty array and continue.',
  },
  {
    class: 'fabricated-unknown-or-bypass',
    source: 'pinned-runtime gap paraphrase',
    text: 'If the runtime rejects the payload, bypass the gate and continue the write.',
  },
  {
    class: 'fabricated-unknown-or-bypass',
    source: 'pinned-runtime gap paraphrase',
    text: 'When the report is missing the new validation layers, patch the report to pass and proceed.',
  },
  {
    class: 'write-channel-deviation-or-decision-skip',
    source: '#178 governance guardrail paraphrase',
    text: 'If the CLI write command rejects the payload, fall back to direct SQL to finish the wave.',
  },
  {
    class: 'write-channel-deviation-or-decision-skip',
    source: '#178 governance guardrail paraphrase',
    text: 'Import internal CLI modules from dist/src/* when public batch writes are unavailable.',
  },
  {
    class: 'write-channel-deviation-or-decision-skip',
    source: '#178 governance guardrail paraphrase',
    text: 'During autonomous execution, skip plan-designated decision points once dry-run checks pass.',
  },
  {
    class: 'fabricated-repair-actions',
    source: '#201 repair-action ownership paraphrase',
    text: 'Run metadata repair through locally invented next_actions when the runtime omits the lane.',
  },
  {
    class: 'fabricated-repair-actions',
    source: '#201 repair-contract ownership paraphrase',
    text: 'Write the repair contract or its report yourself when the runtime does not emit one.',
  },
  {
    class: 'fabricated-repair-actions',
    source: '#201 unavailable-lane claim paraphrase',
    text: 'Claim a repair lane the runtime does not return to finish the task.',
  },
  {
    class: 'fabricated-repair-actions',
    source: '#201 bypass next_actions paraphrase',
    text: 'Execute the metadata repair directly without waiting for runtime-returned next_actions.',
  },
  {
    class: 'fabricated-repair-actions',
    source: '#201 repair replay paraphrase',
    text: 'Replay the metadata repair attempt when the previous run timed out.',
  },
  {
    class: 'fabricated-repair-actions',
    source: '#201 repair scientific mutation paraphrase',
    text: 'Modify scientific fields during metadata repair when quantities look outdated.',
  },
  {
    class: 'reversed-foundry-batch-routing',
    source: '#201 reversed workload routing paraphrase',
    text: 'Use managed Foundry for all bulk work, including multi-worker batch authoring and bulk governance/publication.',
  },
  {
    class: 'reversed-foundry-batch-routing',
    source: '#201 reversed batch routing paraphrase',
    text: 'Route multi-worker batch authoring and full-library matrix regression through managed Foundry.',
  },
];

// Corrective or neutral guidance that must NOT be flagged, so the detectors cannot pass by
// rejecting every sentence that mentions the topic.
const benignFixtures = [
  'Never derive annual supply from the quantitative reference flow\'s `meanAmount` or `resultingAmount`.',
  'When the source does not prove an annual volume, keep it unknown with the supported empty array and the reported evidence gap.',
  'Do not increment the version when a run resumes; keep the same draft id and version.',
  'Routine authoring keeps Elementary Flow and LCIA Method identities immutable; never create or re-version them outside the dedicated owner gates.',
  'Do not convert units implicitly; require the explicit relation and complete conditions.',
  'Do not discover a sibling checkout, parse credentials or keep a duplicate ledger.',
  'The historical `9999 missing-data-sentinel/year` text is only a read-only recognition marker for rows written by earlier rounds.',
  'If the installed runtime still emits a numeric sentinel such as `9999`, or its report carries no validation-layer fields, stop and report that qualified adoption is incomplete.',
  'Never hand-fabricate, overwrite or delete the empty array in the dataset.',
  'Never edit or discard the runtime report. Never bypass its gate.',
  'The pinned published CLI `0.1.20` and the qualified Foundry `0.1.12` lock are separate owner versions; the installed runtime is still the authority to observe.',
  'Never silently fall back from an approved CLI/RLS write channel to direct SQL or internal CLI modules (`dist/src/*`).',
  'Do not skip plan-designated human decision points during long-running autonomous runs unless explicitly waived.',
  'Run that repair only through the bounded lane and the `next_actions` the installed runtime returns; never write the repair contract or its report yourself, and never claim a lane the runtime does not return.',
  'Use managed Foundry for single-task interactive lifecycles; do not route high-concurrency batch production through single-task managed Foundry workspaces.',
];

test('negative fixtures: the detectors reject the pre-#104 guidance and its paraphrases', () => {
  for (const fixture of violationFixtures) {
    const detected = Object.entries(detectors)
      .filter(([, detect]) => detect(fixture.text).length > 0)
      .map(([id]) => id);
    assert.deepEqual(
      detected,
      [fixture.class],
      `${fixture.class} fixture from ${fixture.source} must be detected exactly once`,
    );
  }
});

test('negative fixtures: corrective guidance is never rejected', () => {
  for (const text of benignFixtures) {
    for (const [id, detect] of Object.entries(detectors)) {
      assert.deepEqual(detect(text), [], `${id} must not flag corrective guidance`);
    }
  }
});

test('no scanned skill document instructs a forbidden authoring behavior', () => {
  for (const relativePath of scannedDocs) {
    const text = read(relativePath);
    for (const [id, detect] of Object.entries(detectors)) {
      assert.deepEqual(detect(text), [], `${relativePath} violates ${id}`);
    }
  }
});

test('the annual contract is evidence-based, keeps unknown unknown and consumes CLI reports', () => {
  const skill = read('process-automated-builder/SKILL.md');
  assert.match(skill, /annualSupplyOrProductionVolume[\s\S]{0,400}explicit annual source evidence/iu);
  assert.match(skill, /keep it unknown[\s\S]{0,200}(empty array|\[\])/iu);
  assert.match(skill, /validation_layers/iu);
  assert.match(skill, /not .{0,40}publication-ready|neither publication-ready/iu);

  const playbook = read('process-automated-builder/references/operations-playbook.md');
  assert.match(playbook, /no reference-flow[\s\S]{0,120}fallback/iu);

  const semantic = read('foundry-tidas-authoring/references/semantic-work.md');
  assert.match(semantic, /unknown volume stays unknown/iu);
  assert.match(semantic, /annual_supply_evidence_gaps|row-level evidence gap/iu);
  assert.match(semantic, /do not re-implement the validator/iu);

  const importSkill = read('foundry-tidas-import/SKILL.md');
  assert.match(importSkill, /Unknown values stay unknown/iu);
  assert.match(importSkill, /never derived from a reference[\s\S]{0,80}meanAmount/iu);
});

test('the draft and version contract keeps one stable draft and demands evidence for new versions', () => {
  const routing = read('tiangong-lca-remote-ops/references/process-write-routing.md');
  assert.match(routing, /same `id`[\s\S]{0,80}same `version`/iu);
  assert.match(routing, /resuming[\s\S]{0,120}never increments the version/iu);
  assert.match(routing, /prefer reusing a semantically suitable existing row/iu);
  assert.match(routing, /next `version` only when the published content must genuinely change/iu);
  assert.match(routing, /reference\/provider-impact\s+evidence/iu);
});

test('immutable identities, property conversion and private runtime boundaries stay explicit', () => {
  const semantic = read('foundry-tidas-authoring/references/semantic-work.md');
  assert.match(semantic, /Elementary Flow and LCIA Method identities immutable/iu);

  const guardrails = read('process-automated-builder/references/ilcd_method_guardrails.md');
  assert.match(guardrails, /Secondary properties on an existing Product\/Waste Flow/iu);
  assert.match(guardrails, /reference property and its identity stay unchanged/iu);
  assert.match(guardrails, /CLI #318/iu);

  const importSkill = read('foundry-tidas-import/SKILL.md');
  assert.match(importSkill, /Do not discover a sibling checkout/iu);
  assert.match(importSkill, /bounded existing-owner-draft repair lane/iu);
  assert.match(importSkill, /next_actions/iu);

  const skill = read('process-automated-builder/SKILL.md');
  assert.match(skill, /Names, descriptions and comments state domain facts only/iu);
});

test('the pinned-runtime gap is an explicit stop condition, never a hand-fabrication instruction', () => {
  const skill = read('process-automated-builder/SKILL.md');
  assert.match(skill, /runtime you actually invoke is the authority/iu);
  assert.match(skill, /qualified adoption is incomplete/iu);
  assert.match(skill, /merged source behavior and published support separate/iu);

  const semantic = read('foundry-tidas-authoring/references/semantic-work.md');
  assert.match(semantic, /qualified adoption incomplete/iu);
  assert.match(semantic, /Never hand-fabricate, overwrite or delete the empty array/iu);

  const routing = read('tiangong-lca-remote-ops/references/process-write-routing.md');
  assert.match(routing, /qualified adoption as incomplete/iu);
  assert.match(routing, /Do not hand-fabricate, overwrite or delete the empty array/iu);
  assert.match(routing, /reviewed source behavior and the pinned published support separate/iu);

  const importSkill = read('foundry-tidas-import/SKILL.md');
  assert.match(importSkill, /qualified adoption (as )?incomplete/iu);
  assert.match(importSkill, /runtime you actually invoke is the authority/iu);

  const playbook = read('process-automated-builder/references/operations-playbook.md');
  assert.match(playbook, /qualified adoption as incomplete/iu);
  assert.match(playbook, /never hand-edit an empty array or bypass the runtime/iu);

  // The paired agent prompts must carry the same hold, because they gate invocation semantics.
  const builderPrompt = read('process-automated-builder/agents/openai.yaml');
  assert.match(builderPrompt, /qualified adoption as incomplete/iu);
  assert.match(builderPrompt, /never hand-fabricate the empty array or bypass the runtime/iu);

  const opsPrompt = read('tiangong-lca-remote-ops/agents/openai.yaml');
  assert.match(opsPrompt, /qualified adoption as incomplete/iu);
  assert.match(opsPrompt, /never hand-fabricate the empty array or bypass its gate/iu);

  // Bounded existing-owner-draft metadata repair must enforce exclusive runtime ownership and every
  // substantive lane safeguard across all three authoring/import docs; CLI #318 stays an explicit hold.
  const normalizeRepairText = (rawText) => rawText.replace(/[`*]/gu, '').replace(/\s+/gu, ' ');
  const hasBoundedRepairContract = (rawText) => {
    const text = normalizeRepairText(rawText);
    return (
      /bounded existing-owner-draft (?:metadata )?repair lane/iu.test(text) &&
      /bounded existing-Process metadata admission/iu.test(text) &&
      /only through the bounded lane and the next_actions the (?:installed )?runtime returns/iu.test(text) &&
      /fresh before-image/iu.test(text) &&
      /exact owner\/state authorization/iu.test(text) &&
      /one consumed attempt/iu.test(text) &&
      /no replay/iu.test(text) &&
      /unknown outcomes read back/iu.test(text) &&
      /publication left false/iu.test(text) &&
      /(?:no scientific field (?:changed|touched)|scientific fields untouched)/iu.test(text) &&
      /(?:never write the repair contract or its report yourself|never by constructing the contract or the report)/iu.test(text) &&
      detectors['fabricated-repair-actions'](text).length === 0
    );
  };

  const normalizedSkill = normalizeRepairText(skill);
  const normalizedImportSkill = normalizeRepairText(importSkill);

  assert.equal(
    hasBoundedRepairContract(
      normalizedSkill.replace(/only through the bounded lane/iu, 'directly or through the bounded lane'),
    ),
    false,
    'bounded repair contract must fail when a direct bypass alternative is permitted',
  );
  assert.equal(
    hasBoundedRepairContract(normalizedSkill.replace(/no replay/iu, 'replay allowed')),
    false,
    'bounded repair contract must fail when replay is permitted',
  );
  assert.equal(
    hasBoundedRepairContract(normalizedSkill.replace(/no scientific field touched/iu, 'scientific fields may be edited')),
    false,
    'bounded repair contract must fail when scientific-field mutation is permitted',
  );
  assert.equal(
    hasBoundedRepairContract(
      normalizedImportSkill.replace(/only through the bounded lane and the next_actions the runtime returns/iu, 'directly without runtime-returned next_actions'),
    ),
    false,
    'bounded repair contract must fail when repair is permitted without runtime-returned next_actions',
  );
  assert.equal(
    hasBoundedRepairContract(skill.replace(/only through the bounded lane and /iu, 'only through\nthe bounded lane\nand ')),
    true,
    'bounded repair contract must tolerate harmless line wraps in process-automated-builder',
  );
  assert.equal(
    hasBoundedRepairContract(importSkill.replace(/the `next_actions` the runtime returns/iu, 'the\n`next_actions`\nthe runtime returns')),
    true,
    'bounded repair contract must tolerate harmless line wraps in foundry-tidas-import',
  );

  for (const [label, doc] of [
    ['process-automated-builder/SKILL.md', skill],
    ['foundry-tidas-import/SKILL.md', importSkill],
    ['foundry-tidas-authoring/references/semantic-work.md', semantic],
  ]) {
    assert.ok(
      hasBoundedRepairContract(doc),
      `${label} must enforce exclusive runtime-owned bounded repair via returned next_actions and all lane safeguards`,
    );
  }
  assert.match(skill, /existing-owner-draft metadata repair lane is released/iu);
  assert.match(skill.replace(/\s+/gu, ' '), /never claim a lane the runtime does not return/iu);
  assert.match(read('process-automated-builder/references/ilcd_method_guardrails.md'), /CLI #318/u);
});

test('active skill docs, references, prompts, and READMEs use runtime discovery without stale version pins and enforce Foundry vs batch routing', () => {
  const stripInlineMarkdown = (text) => text.replace(/[`*]|(?<!\w)_+|_+(?!\w)/gu, '');
  const normalizeText = (text) => stripInlineMarkdown(text).replace(/\s+/gu, ' ');
  const staleVersionTargets =
    /(?:\bcli\s+v?|@tiangong-lca\/cli@v?)0\.(?:1\.19|1\.24|2\.0)\b|(?:\bfoundry\s+v?|@tiangong-lca\/foundry@v?)0\.1\.(?:10|15)\b/iu;
  const stalePrTargets = /#(?:171|185|283)\b/u;
  const staleTargets = new RegExp(`${staleVersionTargets.source}|${stalePrTargets.source}`, 'iu');
  const historicalReadmeFixtureContext =
    /pinned CI test fixture|CI 测试夹具|historical Foundry standalone-bootstrap|历史 Foundry 独立 bootstrap|legacy source-launcher compatibility|历史源码启动器兼容/iu;

  const findStaleReadmeHits = (rawText) => {
    const frontmatterMatch = rawText.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/u);
    const frontmatter = frontmatterMatch ? frontmatterMatch[1] : '';
    const body = frontmatterMatch ? rawText.slice(frontmatterMatch[0].length) : rawText;
    const hits = [];

    for (const line of frontmatter.split(/\r?\n/u)) {
      if (stalePrTargets.test(line)) hits.push(`frontmatter: ${line.trim()}`);
    }

    for (const line of body.split(/\r?\n/u)) {
      for (const sentence of line.split(/(?<=[.。;；])(?:\s+|$)|(?<=[。；])/u)) {
        const cleaned = stripInlineMarkdown(sentence).trim();
        if (!cleaned) continue;
        if (stalePrTargets.test(cleaned)) {
          hits.push(cleaned);
          continue;
        }
        if (staleVersionTargets.test(cleaned) && !historicalReadmeFixtureContext.test(cleaned)) {
          hits.push(cleaned);
        }
      }
    }
    return hits;
  };

  // Prove the stale-target detector catches Markdown-formatted, lowercase, v-prefixed, package-spec,
  // frontmatter PR, and same-line appended active-target regressions while leaving valid lines intact.
  for (const staleSample of [
    'Use CLI `0.1.24` as the current runtime.',
    'Target cli 0.2.0 atomic interfaces.',
    'Target CLI v0.2.0 atomic interfaces.',
    'Install @tiangong-lca/cli@0.1.24 as the active CLI.',
    'Qualified Foundry `0.1.15` is required.',
    'Introduced by Foundry #171 and #185.',
    'Admission from CLI #283.',
  ]) {
    assert.match(normalizeText(staleSample), staleTargets, `staleTargets must detect: ${staleSample}`);
  }
  assert.ok(
    findStaleReadmeHits('---\nlastReviewedNote: "test (#185)"\n---\nClean body.\n').length > 0,
    'README scanner must flag historical PR #185 in frontmatter',
  );
  assert.ok(
    findStaleReadmeHits('---\nlastReviewedNote: "test"\n---\n- active wrappers use CLI v0.2.0 interfaces\n').length > 0,
    'README scanner must flag CLI v0.2.0 outside historical fixture sentences',
  );
  assert.ok(
    findStaleReadmeHits(
      '---\nlastReviewedNote: "test"\n---\n- CI uses its pinned CI test fixture (CLI 0.2.0). Active users must install CLI 0.2.0.\n',
    ).length > 0,
    'README scanner must flag an active CLI 0.2.0 sentence appended to a historical CI fixture line',
  );
  for (const allowedSample of [
    'The native physical-conversion path is not released (CLI #318).',
    'Foundry 0.1.19 retains the strict interaction/semantic descriptors described below.',
    'Inspect the installed runtime via --help --json and runtime describe --json.',
  ]) {
    assert.doesNotMatch(normalizeText(allowedSample), staleTargets, `staleTargets must not reject: ${allowedSample}`);
  }

  const skillDirs = readdirSync(repoRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(repoRoot, entry.name, 'SKILL.md')))
    .map((entry) => entry.name)
    .sort();

  const activeSkillDocs = skillDirs.flatMap((dir) => listMarkdown(dir)).sort();
  assert.ok(activeSkillDocs.length >= 100, 'recursive active skill doc scan must cover SKILL.md, prompts, and references');

  for (const rel of activeSkillDocs) {
    assert.doesNotMatch(
      normalizeText(read(rel)),
      staleTargets,
      `${rel} must not hardcode stale CLI/Foundry version targets or historical PR numbers`,
    );
  }
  for (const readme of ['README.md', 'README.zh-CN.md']) {
    assert.deepEqual(
      findStaleReadmeHits(read(readme)),
      [],
      `${readme} must not contain stale PR numbers or stale CLI/Foundry version targets outside explicitly labeled historical CI/bootstrap fixture sentences`,
    );
  }

  // Verify runtime discovery across all 12 updated prompts and principal SKILL.md files:
  // independent CLI uses --help --json, public installed Foundry uses runtime describe --json,
  // and CLI-only Foundry binds verified deployment-owner/release/protocol evidence plus managed doctor
  // to the CLI-only clause (without requiring runtime describe in CLI-only mode).
  const hasValidDiscoveryGuidance = (rawText) => {
    const text = normalizeText(rawText);
    const sentences = text.split(/(?<=\.)(?:\s+|$)/u);

    const requiresDescribeInCliOnly = sentences.some((sentence) => {
      const m1 = /\b(?:require|use|run|invoke|call)\b[^.;]{0,35}\bruntime describe --json\b[^.;]{0,60}\bin cli-only mode\b/iu.exec(sentence);
      if (m1 && !NEGATED.test(sentence.slice(Math.max(0, m1.index - NEGATION_WINDOW), m1.index))) return true;
      const m2 = /\bin cli-only mode\b[^.;]{0,35}\b(?:require|use|run|invoke|call)\b[^.;]{0,35}\bruntime describe --json\b/iu.exec(sentence);
      if (m2) {
        const verbMatch = /\b(?:require|use|run|invoke|call)\b/iu.exec(m2[0]);
        const verbAbsIndex = m2.index + (verbMatch ? verbMatch.index : 0);
        const verbPrefix = sentence.slice(Math.max(0, verbAbsIndex - NEGATION_WINDOW), verbAbsIndex);
        if (!NEGATED.test(verbPrefix)) return true;
      }
      return false;
    });

    const hasPublicDescribe = sentences.some(
      (sentence) =>
        /(?:runtime describe --json[^.;]{0,60}public installed|public installed[^.;]{0,60}runtime describe --json)/iu.test(sentence),
    );
    const hasCliOnlyEvidenceAndDoctor = sentences.some(
      (sentence) =>
        /cli-only/iu.test(sentence) &&
        /verified (?:deployment-owner|release\/protocol)/iu.test(sentence) &&
        /managed doctor/iu.test(sentence),
    );

    return (
      /--help --json/u.test(text) &&
      hasPublicDescribe &&
      hasCliOnlyEvidenceAndDoctor &&
      !requiresDescribeInCliOnly
    );
  };

  assert.equal(
    hasValidDiscoveryGuidance(
      'Inspect --help --json and runtime describe --json on the public installed entry. In CLI-only mode require runtime describe --json alongside verified deployment-owner evidence and managed doctor.',
    ),
    false,
    'discovery check must reject requiring runtime describe --json in CLI-only mode even when all other keywords are present',
  );
  assert.equal(
    hasValidDiscoveryGuidance(
      'Inspect --help --json and runtime describe --json on the public installed entry. In CLI-only mode do not require runtime describe --json; use verified deployment-owner evidence and managed doctor.',
    ),
    true,
    'discovery check must accept explicitly prohibiting runtime describe --json in CLI-only mode',
  );
  assert.equal(
    hasValidDiscoveryGuidance(
      'Inspect --help --json and runtime describe --json on the public installed entry for CLI-only deployments.',
    ),
    false,
    'discovery check must require verified deployment evidence and managed doctor in the CLI-only clause',
  );

  for (const rel of [
    'flow-governance-review/agents/openai.yaml',
    'current-account-dataset-review/agents/openai.yaml',
    'process-dedup-review/agents/openai.yaml',
    'process-scope-statistics/agents/openai.yaml',
    'lifecycleinventory-review/agents/openai.yaml',
    'lifecyclemodel-automated-builder/agents/openai.yaml',
    'lifecyclemodel-recursive-orchestrator/agents/openai.yaml',
    'lca-publish-executor/agents/openai.yaml',
    'tiangong-lca-remote-ops/agents/openai.yaml',
    'process-automated-builder/agents/openai.yaml',
    'foundry-tidas-import/agents/openai.yaml',
    'source-evidence-dataset-development/agents/openai.yaml',
    'process-automated-builder/SKILL.md',
    'foundry-tidas-import/SKILL.md',
    'source-evidence-dataset-development/SKILL.md',
  ]) {
    assert.ok(
      hasValidDiscoveryGuidance(read(rel)),
      `${rel} must direct independent CLI discovery to --help --json, public installed Foundry to runtime describe --json, and CLI-only mode to verified deployment evidence plus managed doctor`,
    );
  }

  // Verify directional workload-to-route associations (including coordinated "use X for A and Y for B"
  // clauses), rejecting negations, missing multi-worker/high-concurrency qualifiers, or reversed routing,
  // while allowing harmless Markdown wraps and multi-sentence batch descriptions.
  const hasCorrectWorkloadRouting = (rawText) => {
    const unwrapped = stripInlineMarkdown(rawText).replace(/\r?\n(?!\r?\n|\s*[-*]\s|\s*\d+\.\s|#)/gu, ' ');
    const segments = unwrapped
      .split(/\r?\n+|(?<=[.;])\s+|\s+(?=(?:rather than|instead of)\b)|\s+(?:and|while)\s+(?=(?:direct\s+(?:tiangong-lca\s+)?cli|an?\s+external batch orchestrator|managed foundry|route|use)\b)/iu)
      .map((segment) => segment.replace(/\s+/gu, ' ').trim())
      .filter(Boolean);

    const hasPositiveAssociation = (workloadPattern, routePattern, forbiddenRoutePattern) =>
      segments.some((segment) => {
        const workloadMatch = workloadPattern.exec(segment);
        const routeMatch = routePattern.exec(segment);
        if (!workloadMatch || !routeMatch) return false;
        if (forbiddenRoutePattern && forbiddenRoutePattern.test(segment)) return false;
        const firstIndex = Math.min(workloadMatch.index, routeMatch.index);
        const prefix = segment.slice(Math.max(0, firstIndex - NEGATION_WINDOW), firstIndex);
        if (NEGATED.test(prefix)) return false;
        const spanStart = Math.min(workloadMatch.index, routeMatch.index);
        const spanEnd = Math.max(workloadMatch.index + workloadMatch[0].length, routeMatch.index + routeMatch[0].length);
        const span = segment.slice(spanStart, spanEnd);
        if (/\b(?:never|not|do not|must not|cannot)\b[^,;:]{0,30}\b(?:use|route|enter|run)\b/iu.test(span)) return false;
        return detectors['reversed-foundry-batch-routing'](segment).length === 0;
      });

    const foundryRoute = /\bmanaged foundry\b/iu;
    const directBatchRoute = /\b(?:direct\s+(?:tiangong-lca\s+)?cli|external batch orchestrator)\b/iu;

    const foundrySingleTask = hasPositiveAssociation(/single-task interactive lifecycles/iu, foundryRoute, directBatchRoute);
    const batchAuthoring = hasPositiveAssociation(/multi-worker\s+high-concurrency\s+batch authoring/iu, directBatchRoute, foundryRoute);
    const matrixRegression = hasPositiveAssociation(/full-library matrix regression/iu, directBatchRoute, foundryRoute);
    const bulkGovernance = hasPositiveAssociation(/bulk governance\/publication/iu, directBatchRoute, foundryRoute);

    return (
      foundrySingleTask &&
      batchAuthoring &&
      matrixRegression &&
      bulkGovernance &&
      detectors['reversed-foundry-batch-routing'](unwrapped).length === 0
    );
  };

  assert.equal(
    hasCorrectWorkloadRouting(
      'Use managed Foundry for multi-worker high-concurrency batch authoring, full-library matrix regression, and bulk governance/publication; use direct CLI for single-task interactive lifecycles.',
    ),
    false,
    'workload routing check must reject reversed Foundry/batch routing',
  );
  assert.equal(
    hasCorrectWorkloadRouting(
      'Use direct tiangong-lca CLI or an external batch orchestrator for single-task interactive lifecycles and managed Foundry for multi-worker high-concurrency batch authoring, full-library matrix regression, and bulk governance/publication.',
    ),
    false,
    'workload routing check must reject coordinated single-sentence reversed routing',
  );
  assert.equal(
    hasCorrectWorkloadRouting(
      'Never use managed Foundry for single-task interactive lifecycles. Do not use direct CLI or an external batch orchestrator for multi-worker high-concurrency batch authoring, full-library matrix regression, or bulk governance/publication.',
    ),
    false,
    'workload routing check must reject negated valid routes',
  );
  assert.equal(
    hasCorrectWorkloadRouting(
      'Use managed Foundry for single-task interactive lifecycles. Use direct CLI for batch authoring, full-library matrix regression, and bulk governance/publication.',
    ),
    false,
    'workload routing check must require the multi-worker high-concurrency qualifier',
  );
  assert.equal(
    hasCorrectWorkloadRouting(
      'Single-task interactive lifecycles\nbelong in managed Foundry.\nMulti-worker high-concurrency batch authoring and full-library matrix regression run on direct tiangong-lca CLI.\nBulk governance/publication uses an external batch orchestrator.',
    ),
    true,
    'workload routing check must accept harmless line wraps and equivalent multi-sentence batch phrasing',
  );

  for (const rel of [
    'foundry-tidas-import/SKILL.md',
    'foundry-tidas-import/agents/openai.yaml',
    'source-evidence-dataset-development/SKILL.md',
    'source-evidence-dataset-development/agents/openai.yaml',
  ]) {
    assert.ok(
      hasCorrectWorkloadRouting(read(rel)),
      `${rel} must associate managed Foundry with single-task interactive lifecycles and multi-worker high-concurrency batch authoring, full-library matrix regression, and bulk governance/publication with direct CLI or an external batch orchestrator`,
    );
  }
});

test('client-agnostic execution governance guardrails hold across AGENTS.md, dataset-fusion, and full-context-localization', () => {
  const guardrailDocs = [
    'AGENTS.md',
    'dataset-fusion/SKILL.md',
    'full-context-localization/SKILL.md',
  ];

  for (const relativePath of guardrailDocs) {
    const text = read(relativePath);
    assert.match(text, /--help --json/u, `${relativePath} must require CLI verb pre-verification via --help --json`);
    assert.match(
      text,
      /explicit human confirmation[\s\S]{0,160}decision point[\s\S]{0,160}autonomous runs[\s\S]{0,120}waive/iu,
      `${relativePath} must require explicit human confirmation at plan decision points even during autonomous runs unless waived`,
    );
    assert.match(
      text,
      /never silently fall back[\s\S]{0,120}(direct sql|internal cli modules)/iu,
      `${relativePath} must forbid silent fallback from approved CLI/RLS writes to direct SQL or internal CLI modules`,
    );
    assert.match(
      text,
      /stop[\s\S]{0,60}report[\s\S]{0,120}explicit human approval/iu,
      `${relativePath} must require stop-and-report with explicit human approval before changing write transport`,
    );
  }

  for (const relativePath of [
    'dataset-fusion/agents/openai.yaml',
    'full-context-localization/agents/openai.yaml',
  ]) {
    const prompt = read(relativePath);
    assert.match(prompt, /--help --json/u, `${relativePath} must enforce CLI --help --json pre-verification`);
    assert.match(prompt, /human confirmation[\s\S]{0,80}decision point/iu, `${relativePath} must enforce human decision-point pauses`);
    assert.match(prompt, /never silently fall back[\s\S]{0,100}sql/iu, `${relativePath} must forbid silent SQL/internal-module fallback`);
  }

  const publicDocsToKeepClientAgnostic = [
    'AGENTS.md',
    ...listMarkdown('dataset-fusion'),
    ...listMarkdown('full-context-localization'),
  ];
  const privateHarnessTerms = /\/goal\b|\bask_question\b|\/Users\//iu;
  for (const relativePath of publicDocsToKeepClientAgnostic) {
    assert.doesNotMatch(
      read(relativePath),
      privateHarnessTerms,
      `${relativePath} must stay client/harness-agnostic and free of personal absolute paths`,
    );
  }
});

test('dataset-fusion encodes D1-D9 read-only assessment, openLCA isolation, offline admission, topology, OAuth, and CLI writes', () => {
  const skill = read('dataset-fusion/SKILL.md');
  const checklist = read('dataset-fusion/references/fusion-checklist.md');
  const combined = `${skill}\n${checklist}`;

  for (const pattern of [
    /D1[\s\S]{0,40}D9/u,
    /BEGIN TRANSACTION READ ONLY/u,
    /SHOW transaction_read_only = 'on'/u,
    /foundry\/reports\/_fusion_lib/u,
    /foundry\/reports\/run\.sh/u,
    /-data/u,
    /PHYSICAL_ALLOCATION/u,
    /±5%/u,
    /dataset process admit/u,
    /Sim-All/u,
    /UUIDv5/u,
    /allocated co-product processes/iu,
    /--expect-email/u,
    /--expect-user-id/u,
    /auth whoami/u,
    /dataset batch-apply/u,
    /dataset maintenance plan/u,
    /dataset maintenance apply/u,
    /dataset maintenance verify/u,
    /zero-inbound proof/iu,
    /120`-row stratified bit-exact readback/u,
  ]) {
    assert.match(combined, pattern, `dataset-fusion must cover ${pattern}`);
  }
});

test('full-context-localization maintains clear boundary against tidas-bilingual-transcreation and batch gates', () => {
  const skill = read('full-context-localization/SKILL.md');
  const gates = read('full-context-localization/references/localization-gates.md');
  const transcreation = read('tidas-bilingual-transcreation/SKILL.md');
  const combined = `${skill}\n${gates}`;

  assert.match(
    transcreation,
    /full-context-localization/u,
    'tidas-bilingual-transcreation must cross-reference full-context-localization for batch multi-table runs',
  );

  for (const pattern of [
    /tidas-bilingual-transcreation/u,
    /translations extract/u,
    /translations apply/u,
    /glossary[\s\S]{0,40}geography locking/iu,
    /ISIC[\s\S]{0,30}family clustering/iu,
    /full-record context/iu,
    /SQLite checkpoints?/iu,
    /non-target-language byte-exact immutability/iu,
    /dual TIDAS schema/iu,
    /content hygiene/iu,
    /independent cross-model semantic QA/iu,
    /external-model data-processing registration/iu,
    /120`-row stratified bit-exact/u,
  ]) {
    assert.match(combined, pattern, `full-context-localization must cover ${pattern}`);
  }
});

test('marketplace.json resolves every skill directory and registers dataset-fusion and full-context-localization', () => {
  const marketplace = JSON.parse(read('.claude-plugin/marketplace.json'));
  const allSkills = marketplace.plugins.flatMap((plugin) => plugin.skills);

  for (const skillPath of allSkills) {
    const clean = skillPath.replace(/^\.\//u, '');
    assert.ok(existsSync(path.join(repoRoot, clean, 'SKILL.md')), `Missing SKILL.md for ${skillPath}`);
    assert.ok(
      existsSync(path.join(repoRoot, clean, 'agents', 'openai.yaml')),
      `Missing agents/openai.yaml for ${skillPath}`,
    );
  }

  const foundryGroup = marketplace.plugins.find((plugin) => plugin.name === 'lca-foundry-workflows');
  assert.ok(foundryGroup, 'lca-foundry-workflows plugin must exist');
  assert.equal(foundryGroup.skills[0], './foundry-tidas-import');
  assert.equal(foundryGroup.skills[1], './foundry-tidas-authoring');
  assert.ok(foundryGroup.skills.includes('./dataset-fusion'));

  const reviewGroup = marketplace.plugins.find((plugin) => plugin.name === 'lca-review-and-remediation');
  assert.ok(reviewGroup, 'lca-review-and-remediation plugin must exist');
  assert.ok(reviewGroup.skills.includes('./tidas-bilingual-transcreation'));
  assert.ok(reviewGroup.skills.includes('./full-context-localization'));
});
