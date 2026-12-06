# Full-Context Localization Gates & QA Reference

This reference defines the boundary matrix, pre-write gates, checkpoint invariants, and cross-model QA rubric for `full-context-localization/SKILL.md`.

## 1. Boundary Matrix (`full-context-localization` vs `tidas-bilingual-transcreation`)

| Concern | `tidas-bilingual-transcreation` | `full-context-localization` |
| --- | --- | --- |
| Primary unit of work | One local canonical TIDAS dataset file | Authorized post-import batch across multi-table owner-draft datasets (`processes`, `flows`, `sources`, `contacts`, support refs) |
| CLI extract/apply mechanics | Owns `dataset <type> translations extract` / `apply` usage and field rules | Delegates single-dataset extract/apply rules to `tidas-bilingual-transcreation` |
| Batch orchestration | Out of scope | Owns read-only snapshot profiling, glossary/geography locking, deduplication, ISIC family clustering, SQLite checkpoints |
| Semantic & structural gates | Single-file `dataset <type> validate` + diff inspection | 100% non-target-language byte-exact immutability, dual TIDAS schemas, hygiene, reference sync, independent cross-model QA |
| Remote persistence | None (local only) | OAuth-safe governed rollout (rehearsal -> pilot -> wave -> 120-row bit-exact readback) under explicit human decision points |

## 2. External-Model Data-Processing Registration

Record the following fields in the task delivery record before sending any owner-draft content to external model providers:

- `task_id` and authorizing human decision date/reference
- `target_scope`: owner identity, `state_code = 0`, table list, exact row count
- `source_license_and_profile_check`: verification that source license and import profile permit post-import localization
- `external_providers`: primary translator provider/model(s) and independent cross-model QA provider/model(s)
- `data_minimization`: confirmation that credentials, session tokens, and non-localized private attachments are excluded from prompts

## 3. Glossary, Geography, Deduplication & Family Clustering

- **Locked domain glossary**: Build from official `state_code = 100` bilingual records plus human-reviewed dataset terms; freeze a digest before batch translation starts.
- **Locked geography table**: Freeze ISO country/region, sub-national, and electricity grid code mappings deterministically before inference.
- **Deterministic templates**: Recombine recurring structured patterns (e.g., `dataCollectionPeriod`, standardized exchange comment templates) deterministically so LLM capacity focuses on domain prose.
- **ISIC family clustering**: Group processes by ISIC classification family and pair each process with its quantitative reference flow so terminology remains consistent across sibling activities and reference descriptions.

## 4. Resumable SQLite Checkpoint Invariants

Store batch state in a local SQLite database inside the git-ignored task workspace:

- Key each translation unit by `(entity_type, entity_id, entity_version, json_path, source_digest, glossary_digest)`.
- Store `source_text`, `translated_text`, `context_hash`, `model_id`, `status` (`pending`, `translated`, `qa_passed`, `manual_review`, `blocked`), and UTC timestamps.
- Resume idempotently on restart: never re-translate completed units whose `source_digest` and `glossary_digest` are unchanged, and invalidate units whose upstream source text changed.

## 5. Five Mandatory Pre-Write Verification Gates

1. **Gate 1 — Non-target-language byte-exact immutability (100% required)**:
   - Strip only the newly added/updated target-language (`@xml:lang=<target>`) entries from assembled JSON and assert exact canonical equality against the pre-localization snapshot for every row.
   - Zero mutations allowed on non-target languages, numeric values, units, CAS numbers, UUIDs, versions, timestamps, or structural keys.
2. **Gate 2 — Dual TIDAS schema compliance (100% required)**:
   - Pass both `tidas-toolkit` and `tidas-spec` schemas plus `tiangong-lca dataset <type> validate` with `0` schema errors.
3. **Gate 3 — Content hygiene (100% required)**:
   - Verify unique `@xml:lang` per multilingual array, zero deleted required keys, zero placeholder/literal-artifact strings, and preserved scientific notation.
4. **Gate 4 — Global reference bilingual sync (100% required)**:
   - Confirm localized `shortDescription` entries on cross-references match their localized target entities without modifying any `refObjectId`, `type`, or `version`.
5. **Gate 5 — Independent cross-model semantic QA sampling**:
   - Draw a stratified sample (e.g., 100 records stratified by table, ISIC family, and source complexity).
   - Audit with an independent model family distinct from the primary translator across four axes: technical accuracy, glossary/geography adherence, natural target-language phrasing (non-literal), and zero hallucinated facts.
   - Remediate or hold every flagged defect and re-run Gates 1–4 before presenting **Decision Point 2**.

## 6. Governed Delivery & Post-Commit Readback Proof

- Pre-verify every CLI verb and flag with `<cmd> --help --json`.
- Verify OAuth identity fail-closed (`auth status`, human `auth login --expect-email/--expect-user-id`, `auth whoami`, `auth doctor-auth`) using a separate private `TIANGONG_LCA_SESSION_FILE`.
- Execute dry-run rehearsal -> small pilot wave (e.g., 25 rows) -> **Decision Point 3** human confirmation -> bounded full waves via the approved CLI/RLS write channel (zero silent fallback to SQL or internal CLI modules).
- Close with a `120`-row stratified bit-exact live readback proof across tables, proving `0` `state_code = 100` mutations, `0` cross-owner mutations, `0` non-target-language drift, and derivative queue drain.
