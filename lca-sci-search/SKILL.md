---
name: lca-sci-search
description: Search Tiangong KB SCI literature only for LCA process and reference-flow evidence using the @tiangong-ai/cli native TypeScript wrapper. Supports multilingual synonym queries, journal/date filters, metadata/adjacent-chunk retrieval, DOI deduplication, and Supporting Information (SI) cue detection; excludes patent, report, ESG, textbook, edu, and course KB sources.
---

# LCA SCI Search

Search Tiangong Knowledge Base **SCI scientific literature only** (`--sources sci`) when gathering Life Cycle Inventory (LCI) evidence from a Reference Flow or Process context.

## Scope and Boundaries

- **SCI channel only**: `run-lca-sci-search.ts` enforces `--sources sci` and rejects `patent`, `report`, `esg`, `textbook`, `edu`, `course`, and `all`.
- Keep external patents, general web/EPD searches, and full-text/SI file downloads as separate capabilities selected according to the task.
- Do not invent missing LCI numbers from search snippets; use returned DOIs, metadata, and SI cues to locate and verify primary papers or supplementary files when needed.

## Query Formulation for LCA

Start from the Reference Flow / Process context (product name, functional unit, route/technology, geography, time period, CAS/chemical aliases) and adapt query breadth and depth to what the case requires:

- Run a single targeted query or pass multiple `--query` flags / a `--queries-file` batch (for example English + Chinese terms, industrial synonyms, and process routes) in one call.
- Use `--ext-k` (default `2`) to inspect surrounding context around matched chunks, and keep metadata enabled (default `--get-meta`) for DOI, journal, and publication date traceability.
- With `--input`, put `filter`, `datefilter`, `topK`, `extK`, and `getMeta` in the raw payload. Combining `--input` with `--journal`, `--date-from`, `--date-to`, `--top-k`, `--ext-k`, `--get-meta`, or `--no-get-meta` returns an argument error.
- Narrow by journal (`--journal`) or publication window (`--date-from YYYY-MM-DD`, `--date-to YYYY-MM-DD`) when recent or sector-specific LCI literature is needed.

## Credentials and Concurrency Safety

- Provide credentials strictly via environment variables (`TIANGONG_SCI_APIKEY` or `TIANGONG_AI_APIKEY`) or an owner-only (`chmod 600`) non-symlink `--env-file`. Never place credentials inside JSON payloads or command arguments.
- For concurrent tasks, pass distinct per-task `--output <abs-path>` and optional `--log-file <abs-path>` paths; each CLI invocation uses an isolated temporary request file and atomic output writes. The CLI retains the caller working directory and enforces its research workspace restrictions. Follow the managed workspace entry when the CLI refuses standalone search.

## CLI Usage

Run with Node 24+ (native TypeScript, zero Python):

```bash
SKILL_DIR="/absolute/path/to/lca-sci-search"

# Single or multi-synonym SCI query (SCI only)
node "$SKILL_DIR/scripts/run-lca-sci-search.ts" \
  --query "portland cement clinker life cycle inventory energy emissions" \
  --query "水泥熟料 生命周期清单 能耗 排放" \
  --date-from 2018-01-01 \
  --top-k 8 \
  --ext-k 2 \
  --output "/abs/task/sci-hits.json" \
  --json

# Batch queries from a JSON/JSONL file with bounded parallelism
node "$SKILL_DIR/scripts/run-lca-sci-search.ts" \
  --queries-file "/abs/task/queries.json" \
  --concurrency 3 \
  --output "/abs/task/sci-batch.json" \
  --json

# Dry-run request plan inspection (no live POST)
node "$SKILL_DIR/scripts/run-lca-sci-search.ts" \
  --query "electrolytic aluminum LCI China" \
  --dry-run \
  --json
```

## Interpreting Results

The JSON output (`lca-sci-search.v1`) provides:

- `uniqueDois`: deduplicated DOIs from article metadata, citations, and source URLs. ASCII A–Z is folded to lowercase after extraction, and non-ASCII characters retain their identity. Source URLs and metadata retain their original values.
- `siCandidateDois`: DOIs whose snippets/titles mention Supporting Information, supplementary tables/data, Figshare, Zenodo, or appendices — useful signals when deciding whether to retrieve SI attachments.
- `hits`: identical chunks for the same canonical DOI merge `matchedQueries`; distinct paragraphs remain separate. The article DOI comes from its metadata or source citation. Each hit contains `doi`, `title`, `journal`, `date`, `score`, `text`, `matchedQueries`, `siCue`, and `siCueMatches`.
- `queries`: per-query execution status, duration, and hit count. Malformed source responses and source errors mark that query as failed. A valid empty result succeeds with zero hits. Dry runs validate and return SCI request plans without treating plans as literature hits.

Exit codes: `0` when all queries succeed, `1` when one or more queries fail at execution, `2` on invalid arguments, disallowed KB sources, or credential-policy errors.
