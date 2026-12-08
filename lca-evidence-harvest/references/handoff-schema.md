# Standardized Handoff Contract & File Schemas

All artifacts below are written in the caller-selected working directory under `evidence/` and root workspace files so downstream `$source-evidence-dataset-development` (Step 4–5 onward) or `$foundry-tidas-import` can consume them deterministically without re-harvesting.

## Directory Layout

```text
<working-directory>/
├── evidence/
│   ├── sources.jsonl          # One JSON object per unique acquired/evaluated source
│   ├── chunks.jsonl           # One JSON object per verified quote, table slice, or visual QA snippet
│   ├── field-evidence.jsonl   # Normalized candidate fields with explicit conversion formulas
│   └── conflicts.jsonl        # Contradictions, magnitude flags, VOR mismatches, unresolved gaps
├── modeling-brief.md          # Human- & downstream-agent readable synthesis + route classification
├── headed-queue.json          # Optional: consolidated gated URLs awaiting human browser session
└── runtime-skills/
    └── runtime-skill-resolution.json  # Optional: resolved external skill commit/ref provenance
```

## 1. `evidence/sources.jsonl` Schema

One compact JSON object per line:

```json
{
  "source_id": "src_001",
  "title": "Life cycle assessment of ...",
  "channel": "sci_search | web_official | patent | figshare_si | academic_pdf | headed_browser | commercial_ref",
  "uri_or_doi": "10.1016/j.jclepro.2020.125256",
  "local_path": "downloads/paper_001.pdf",
  "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "byte_size": 2489120,
  "access_basis": "open_access | user_authorized_browser | local_file",
  "vor_status": "verified_vor | non_vor_preprint | not_applicable | unverified",
  "license_disposition": "REMOTE_ELIGIBLE | LOCAL_COMPARISON_ONLY | UNRESOLVED",
  "geography": "CN",
  "reference_year": 2021,
  "technology_route": "calcination-causticization",
  "notes": "Verified VOR PDF; includes Table 6 commercial GaBi benchmark (quarantined)."
}
```

## 2. `evidence/chunks.jsonl` Schema

```json
{
  "chunk_id": "chk_001",
  "source_id": "src_001",
  "locator": "page 7, Table 4",
  "extraction_tier": "tier1_text | tier2_visual_png | tier3_ocr | web_markdown",
  "visual_qa_passed": true,
  "visual_artifact": "qa/page_07.png",
  "verbatim_excerpt": "Na2CO3 input: 1.48 kg per 1 kg LiOH·H2O (anhydrous soda ash, dry basis).",
  "unit_footnotes": "Functional unit: 1 kg battery-grade LiOH·H2O (56.5% LiOH eq)."
}
```

## 3. `evidence/field-evidence.jsonl` Schema

Every quantitative candidate must separate raw source data (`as_reported`) from any documented normalization (`explicit_formula` + `normalized`):

```json
{
  "evidence_id": "fe_001",
  "target_entity": "Lithium hydroxide monohydrate production",
  "exchange_name": "Sodium carbonate (soda ash)",
  "direction": "Input",
  "flow_type": "Product | Elementary | Waste",
  "technology_cluster": "Spodumene sulfuric acid + causticization",
  "as_reported": {
    "amount": 1.48,
    "unit": "kg",
    "basis": "1 kg LiOH·H2O (monohydrate)",
    "concentration": "100% dry soda ash"
  },
  "explicit_formula": "1.48 * (41.96 / 23.95) for anhydrous LiOH target basis",
  "normalized": {
    "amount": 2.593,
    "unit": "kg",
    "basis": "1 kg anhydrous LiOH"
  },
  "uncertainty_range": {
    "min": 2.41,
    "median": 2.593,
    "max": 2.85,
    "unit": "kg/kg",
    "sample_sources": ["src_001", "src_004"]
  },
  "chunk_ids": ["chk_001"],
  "admission_disposition": "REMOTE_ELIGIBLE | LOCAL_COMPARISON_ONLY",
  "confidence": "high | medium | low"
}
```

## 4. `evidence/conflicts.jsonl` Schema

```json
{
  "conflict_id": "cfl_001",
  "severity": "blocking | warning",
  "conflict_type": "body_vs_table_mismatch | magnitude_10x_100x | vor_mismatch | mass_balance_gap | license_restriction | missing_critical_input",
  "summary": "Body text prose states 18.5 kWh electricity while Table 6 lists 1.85 kWh (10x discrepancy).",
  "competing_records": [
    { "chunk_id": "chk_003", "value": "18.5 kWh" },
    { "chunk_id": "chk_004", "value": "1.85 kWh" }
  ],
  "recommended_action": "Pause for human confirmation or check supplementary spreadsheet Table S2.",
  "status": "open | resolved_with_decision",
  "human_decision_ref": null
}
```

## 5. `headed-queue.json` Schema (Consolidated Blocked Targets)

```json
{
  "schemaVersion": "lca-evidence-harvest.headed-queue.v1",
  "createdAt": "2026-12-08T00:00:00Z",
  "instruction": "Use a single human-controlled browser session via external web-resource-acquire headed-prepare / headed-finalize or explicit user-authorized loopback --cdp-url.",
  "items": [
    {
      "queue_id": "hq_001",
      "url": "https://doi.org/10.1016/j.apenergy.2023.122267",
      "expected_artifact": "VOR full-text PDF + SI archive",
      "reason": "paywall_or_bot_gate",
      "priority": "high",
      "status": "pending | acquired | skipped"
    }
  ]
}
```

## 6. `modeling-brief.md` Template

Include at minimum:

1. **Seed & Disambiguation Summary**: Canonical name, CAS, excluded homonyms, target reference flow, geography, time scope, admission scope.
2. **Source Coverage & Quarantine Summary**: Count of `REMOTE_ELIGIBLE` sources vs `LOCAL_COMPARISON_ONLY` commercial benchmarks, VOR verification status, pending `headed-queue.json` items.
3. **Technology Route Clustering**: Cluster comparison table (`[min, median, max]`, sample count, mass balance closure).
4. **Canonical Modeling Route Decision**: Exact selection among `direct_unit_process`, `multi_route_synthesis`, `bom_to_model_then_process`, `waste_treatment_or_recycling`, or `stoichiometry_plus_industrial_fallback`, with rationale.
5. **Unresolved Conflicts & Human Decision Gates**: Bullet list of `cfl_*` IDs requiring human confirmation before downstream dataset authoring.
6. **Downstream Handoff**: Exact command/skill target (`$source-evidence-dataset-development` Step 5, `$lifecyclemodel-automated-builder`, or `$foundry-tidas-import`), explicitly excluding quarantined commercial objects from remote writes.
