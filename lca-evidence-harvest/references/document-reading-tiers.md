# Document Reading Tiers & Verbatim Evidence QA Checklist

## Tiered Reading Decision Tree

Always verify file existence, byte count, SHA-256 checksum, and magic bytes before parsing. Never trust HTML error/challenge wrappers masquerading as `.pdf`.

| Format / Tier | Tools | When Mandatory | Known Failure Modes & Guardrails |
| --- | --- | --- | --- |
| **Spreadsheets (`.xlsx` / `.csv` / `.tsv`)** | `openpyxl` / native spreadsheet & CSV parsers (`xlsx` skill) | **Always** for tabular Supplementary Information workbooks | Never convert `.xlsx` SI workbooks to PDF or send them to MinerU; preserve raw formulas and precision |
| **Word docs (`.docx` — simple vs complex)** | Python `zipfile` + XML or `python-docx`; `soffice --headless --convert-to pdf` → `pdftoppm -png` | Direct XML/`python-docx` for simple text/tables; `soffice` → PNG visual inspection for complex merged tables | Merged spans or embedded graphics drop alignment in flat text extraction |
| **Tier 1 (Fast digital PDF & web)** | `pdftotext -layout`, `web-resource-acquire --ai-targeted` (`.md`) | Always run first on digital PDFs and HTML pages for structure and page locators | Two-column interleaving, embedded figure-tables returning blank rows, dropped superscripts or table footnotes |
| **Tier 2 (Mandatory Visual QA)** | `pdftoppm -png -r 200` + native vision `read_file` on target-page PNGs | **Mandatory** for every key quantitative LCI/BOM/emission PDF table, dense multi-column pages, footnote unit checks, or whenever Tier 1 yields blank/garbled/shifted cells | Render **only** located table/figure pages (`-f <page> -l <page>`) identified in Tier 1 to keep vision inspection focused |
| **Tier 3 (Heavy OCR fallback)** | `mineru-with-images` / `document-granular-decompose` | **Only** when Tier 1 returns near-empty text (`< 50 chars/page`) across multi-page scanned/image-only PDFs | OCR digit confusions (`1` vs `7`, `0` vs `8`, `.` vs `,`) — spot-check critical tables via Tier 2 PNGs |

## Version of Record (VOR) Gate

For peer-reviewed articles supporting quantitative inventory claims:

1. Verify publication metadata (`journal`, `volume`, `issue`, `year`, `DOI`, page numbers or article number) on the PDF first page.
2. Explicitly check for preprint or accepted-manuscript markers (`submittedVersion`, `Author Accepted Manuscript`, `Journal Pre-proof`, unpaginated single-column preprint header).
3. Reject `submittedVersion` or unreviewed preprints as authoritative inventory sources when a peer-reviewed VOR exists. Either mark the source `non_vor_preprint` and queue the VOR DOI into `headed-queue.json`, or record the VOR mismatch in `evidence/conflicts.jsonl` for explicit downstream/human confirmation.

## Verbatim Unit, Concentration & Basis Capture

Never convert properties or units implicitly. Preserve exact verbatim `as_reported` numbers and basis notes in `evidence/chunks.jsonl` so downstream normalization remains fully auditable:

1. **Chemical concentration basis**: Record exact purity or aqueous solution strength (`30%` HCl, `32%` NaOH, `88 wt%` lactic acid vs `100%` active basis) and wet vs dry basis verbatim.
2. **Hydrate vs anhydrous state**: Record exact molecular form cited (e.g., $\text{LiOH}\cdot\text{H}_2\text{O}$, $M=41.96\text{ g/mol}$ vs anhydrous $\text{LiOH}$, $M=23.95\text{ g/mol}$) alongside source numbers.
3. **Make-up vs circulating/fill inventory**: Note explicitly whether catalyst, working-solution, coolant, or solvent quantities represent continuous *make-up* loss or one-time equipment *initial charge/fill*.
4. **Transport denominator traps**: Record exact denominator (`kg·km` vs `t·km`), vehicle capacity, and empty-return assumptions verbatim.
5. **Reference conditions & heating value**: Record `Nm3` ($0\,^\circ\text{C}$, $101.325\text{ kPa}$, dry vs wet) vs actual `m3`, and LHV vs HHV for fuels/steam verbatim.

## Prose-vs-Table Verification, EPD Guard & Commercial Quarantine

- **Body prose vs Table cross-check**: Compare numerical statements in Results/Discussion prose against Table/SI figures on critical flows. Real VOR papers occasionally exhibit 10× or 100× typographical contradictions between prose and tables; log both verbatim excerpts into `evidence/conflicts.jsonl` rather than silently choosing one.
- **EPD LCIA-vs-LCI Guard**: If an EPD or carbon-footprint PDF reports only aggregated impact indicators (`GWP100`, `AP`, `EP`, `ADP`, `PED`) across modules `A1–A3`, classify `evidence_shape` as `lcia_benchmark_only`, never as elementary-flow unit-process LCI.
- **Commercial Database Quarantine (`LOCAL_COMPARISON_ONLY`)**: Tag any figures sourced from **GaBi / Sphera**, **Ecoinvent**, or licensed commercial derivatives as `license_disposition: "LOCAL_COMPARISON_ONLY"` in `evidence/sources.jsonl` and isolate them inside a dedicated comparison section of `evidence-summary.md` so downstream workflows exclude them from `REMOTE_ELIGIBLE` drafts.
