# Standardized Consumer-Agnostic Evidence Bundle Schema

All artifacts below are written in the caller-selected working directory so any downstream consumer (standalone research, `$lca-study`, `$source-evidence-dataset-development`, or `$foundry-tidas-import`) can inspect verified sources, verbatim table/vision excerpts, basis notes, conflicts, and license boundaries without re-harvesting.

## Directory Layout

```text
<working-directory>/
├── evidence/
│   ├── sources.jsonl          # One JSON object per unique evaluated/acquired source
│   ├── chunks.jsonl           # Verbatim text/table/vision-verified excerpts + basis metadata
│   └── conflicts.jsonl        # Contradictions, 10x/100x flags, VOR mismatches, missing basis
├── evidence-summary.md        # Concise consumer-agnostic harvest & quarantine summary
├── headed-queue.json          # Optional: consolidated gated URLs awaiting human browser session
└── runtime-skills/
    └── runtime-skill-resolution.json  # Optional: external skill commit/ref provenance
```

## 1. `evidence/sources.jsonl` Schema

One compact JSON object per line:

```json
{
  "source_id": "src_001",
  "title": "Life cycle assessment of ...",
  "channel": "sci_search | web_official | patent | figshare_si | academic_pdf | headed_browser | commercial_ref",
  "evidence_shape": "unit_process_lci | lcia_benchmark_only | bom_composition_only | stoichiometry_plus_utility | patent_or_technical_spec | background_context",
  "uri_or_doi": "10.1016/j.jclepro.2020.125256",
  "local_path": "downloads/paper_001.pdf",
  "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "byte_size": 2489120,
  "access_basis": "open_access | user_authorized_browser | local_file",
  "vor_status": "verified_vor | non_vor_preprint | not_applicable | unverified",
  "license_disposition": "REMOTE_ELIGIBLE | LOCAL_COMPARISON_ONLY | UNRESOLVED",
  "geography": "CN",
  "reference_year": 2021,
  "notes": "Verified VOR PDF; includes Table 6 commercial GaBi benchmark (quarantined)."
}
```

## 2. `evidence/chunks.jsonl` Schema

Preserve verbatim `as_reported` numbers, units, and footnotes without performing implicit downstream unit conversions:

```json
{
  "chunk_id": "chk_001",
  "source_id": "src_001",
  "locator": "page 7, Table 4",
  "extraction_tier": "tier1_text | tier2_visual_png | tier3_ocr | spreadsheet_native | docx_xml | web_markdown",
  "visual_qa_passed": true,
  "visual_artifact": "qa/page_07.png",
  "verbatim_excerpt": "Na2CO3 input: 1.48 kg per 1 kg LiOH·H2O (anhydrous soda ash, dry basis).",
  "as_reported_basis": {
    "reference_quantity": "1 kg LiOH·H2O (monohydrate)",
    "concentration_or_purity": "100% dry soda ash",
    "flow_direction_note": "material input",
    "unit_footnotes": "Functional unit explicitly defines hydrated monohydrate mass."
  }
}
```

## 3. `evidence/conflicts.jsonl` Schema

```json
{
  "conflict_id": "cfl_001",
  "severity": "blocking | warning",
  "conflict_type": "body_vs_table_mismatch | magnitude_10x_100x | vor_mismatch | missing_basis_or_denominator | license_restriction | missing_critical_source",
  "summary": "Body text prose states 18.5 kWh electricity while Table 6 lists 1.85 kWh (10x discrepancy).",
  "competing_records": [
    { "chunk_id": "chk_003", "value": "18.5 kWh" },
    { "chunk_id": "chk_004", "value": "1.85 kWh" }
  ],
  "recommended_action": "Verify against supplementary spreadsheet or pause for explicit human resolution.",
  "status": "open | resolved_with_decision",
  "human_decision_ref": null
}
```

## 4. `headed-queue.json` Schema (Consolidated Blocked Targets)

```json
{
  "schemaVersion": "lca-evidence-harvest.headed-queue.v1",
  "createdAt": "2026-12-08T00:00:00Z",
  "resumeStage": "stage_3_tiered_reading",
  "instruction": "Use a single human-controlled browser session via external web-resource-acquire headed-prepare / headed-finalize or explicit user-authorized loopback --cdp-url, then resume at Stage 3 without re-running Stages 0-1.",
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

## 5. `evidence-summary.md` Template

Include at minimum:

1. **Seed & Disambiguation Summary**: Target name, CAS, excluded homonyms, geography/time scope, admission scope.
2. **Source Inventory & Objective Shape Counts**: Counts of `REMOTE_ELIGIBLE` vs `LOCAL_COMPARISON_ONLY` sources, VOR verification status, breakdown by `evidence_shape`, and any pending `headed-queue.json` items.
3. **Key Basis & Unit Notes**: Verbatim concentration, hydrate/anhydrous, make-up vs fill, and waste-direction disclosures preserved for downstream consumers.
4. **Quarantined Commercial Benchmarks**: Dedicated list of `LOCAL_COMPARISON_ONLY` sources/excerpts excluded from public or remote reuse.
5. **Unresolved Conflicts & Gaps**: Open `cfl_*` IDs requiring human confirmation or follow-up acquisition.
