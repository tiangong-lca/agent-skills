# Document Reading Tiers & Scientific Verification Checklist

## Tiered Reading Decision Tree

Always verify file existence, byte count, SHA-256 checksum, and magic bytes before parsing. Never trust HTML wrappers masquerading as `.pdf`.

| Tier | Tools | When Mandatory | Known Failure Modes |
| --- | --- | --- | --- |
| **Tier 1 (Fast native extraction)** | `pdftotext -layout`, `xlsx`, `docx`, `web-resource-acquire --ai-targeted` (`.md`) | Always run first on text-based PDFs, spreadsheets, Word reports, and web pages | Two-column text interleaving, merged header cells dropping units, silent omission of superscripts (`kg^-1` vs `kg`) or table footnotes |
| **Tier 2 (Mandatory Visual QA)** | `pdftoppm -png -r 200` + native vision `read_file` on PNGs | **Mandatory** for every key quantitative LCI/BOM/emission PDF table, dense multi-column pages, footnote unit checks, or whenever Tier 1 yields blank/shifted/garbled text | High token cost if applied indiscriminately — render **only** located table/figure pages (`-f <page> -l <page>`) identified in Tier 1 |
| **Tier 3 (Heavy OCR fallback)** | `mineru-with-images` / `document-granular-decompose` | **Only** when Tier 1 returns near-empty text (`< 50 chars/page`) across multi-page scanned/image-only PDFs | OCR digit confusions (`1` vs `7`, `0` vs `8`, `.` vs `,`) — still spot-check extracted critical numbers via Tier 2 PNGs |

## Version of Record (VOR) Gate

For journal articles supporting quantitative LCI parameters:

1. Verify publication metadata (`journal`, `volume`, `issue`, `year`, `DOI`, page numbers or article number) on the PDF first page.
2. Explicitly check for preprint or accepted-manuscript banners (`submittedVersion`, `Author Accepted Manuscript`, `Journal Pre-proof`, unpaginated single-column preprint header).
3. Reject `submittedVersion` or unreviewed preprints as final authoritative inventory tables when a peer-reviewed VOR exists. Either mark the candidate `NON_VOR_UNVERIFIED` and queue the VOR DOI into `headed-queue.json`, or pause for explicit human approval before relying on a non-VOR source.

## Explicit Unit, Concentration & Basis Traps

Never convert properties or units implicitly. Keep exact verbatim numbers (`as_reported`) alongside an explicit, auditable mathematical formula (`explicit_formula`) for every normalized entry:

1. **Chemical concentration basis**: `30%` hydrochloric acid or `32%` caustic soda vs `100%` active substance (`amount_100pct = amount_solution * mass_fraction`). Document wet vs dry basis explicitly.
2. **Hydrate vs anhydrous molecular weight**: e.g., $\text{LiOH}\cdot\text{H}_2\text{O}$ ($41.96\text{ g/mol}$) vs anhydrous $\text{LiOH}$ ($23.95\text{ g/mol}$); state exact stoichiometric factor and whether source values refer to hydrate mass or anhydrous mass.
3. **Make-up vs circulating/fill inventory**: Distinguish annual/per-unit catalyst, coolant, or solvent *make-up* loss from total equipment *initial charge/fill*.
4. **Transport denominator traps**: Flag and reconcile `kg·km` vs `t·km` (1000×) and load-factor assumptions.
5. **Reference flow & heating value basis**: Distinguish `Nm3` ($0\,^\circ\text{C}$, $101.325\text{ kPa}$, dry vs wet) vs actual `m3`, and LHV vs HHV for fuels/steam.

## Mass Balance, Prose-vs-Table & Magnitude Checks

- **Body prose vs Table cross-check**: Always compare numerical claims in the Results/Discussion text against Table/SI values. Real VOR papers occasionally contain 10× or 100× typographical discrepancies between prose and tables; log both verbatim quotes into `evidence/conflicts.jsonl` and stop or flag for human resolution rather than silently choosing one.
- **Stoichiometric & elemental mass balance**: Check total main-material inputs vs product + byproduct + waste/emissions outputs on a dry mass or elemental (`C`, `N`, `S`, `Li`, `P`, etc.) basis; flag closure errors `> 10%` in `conflicts.jsonl`.
- **EPD LCIA-vs-LCI Guard**: If an EPD or carbon-footprint PDF reports only `GWP100`, `AP`, `EP`, `ADP`, or `PED` indicator totals across modules `A1–A3`, classify it as `LCIA_BENCHMARK_ONLY`, never as unit-process elementary-flow LCI.

## Commercial Database Quarantine (`LOCAL_COMPARISON_ONLY`)

- Any inventory values sourced from **GaBi / Sphera**, **Ecoinvent**, **ELCD/commercial derivative datasets**, or secondary papers that republish unmodified commercial background datasets **must** be tagged `license_disposition: "LOCAL_COMPARISON_ONLY"` in `evidence/sources.jsonl` and isolated in a dedicated comparison section of `modeling-brief.md`.
- Carry `LOCAL_COMPARISON_ONLY` to every dependent flow, process, or benchmark comparison; never place quarantined commercial factors into public or `REMOTE_ELIGIBLE` dataset drafts.
