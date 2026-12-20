# Multi-Channel LCA Retrieval Routing Matrix

Select retrieval channels by target flow archetype and execute independent channels in parallel rather than serially. Always expand `EN` + target regional terms and declare same-CAS homonym exclusions before firing queries.

## Brave `web-search` Operational Rules

- Respect free-tier pacing (`<= 1 req/s`) to avoid HTTP `429 RATE_LIMITED`.
- Do not call `llm-context` on free-tier keys (unsupported option; keep retrieval on standard `web-search` + `extract` + `web-resource-acquire`).
- **Multi-mirror WAF fallback**: Whenever a primary government or institutional host (such as EU JRC or ANL) raises a WAF challenge, check alternate public mirrors returned alongside it in `web-search` results (such as INERIS or university mirrors) using `acquire.ts fetch --timeout-sec 30 --max-total-sec 90` before queueing `headed-queue.json`, so trickling mirrors fail fast instead of waiting `900s`.

## Archetype Routing Table

| Flow Archetype | Primary Parallel Channels | Secondary / Verification Channels | Common Traps & Exclusions |
| --- | --- | --- | --- |
| **Bulk Chemicals & Petrochemicals** | EU BREF (`web-search` + `extract`), `$lca-sci-search`, regional emission factor manuals | Patents (`google-patents-fetch` + `patentimages` fallback), regional acceptance monitoring reports | Solution concentration (`30%` HCl / `50%` NaOH vs `100%` active basis); co-product vs byproduct boundary notes |
| **Specialty / Electronic Chemicals** | Patents (`google-patents-fetch` + `site:patentimages.storage.googleapis.com`), regional acceptance monitoring reports, `$lca-sci-search` | SDS/TDS for purity & grade, Figshare/Zenodo/ACS SI via `web-resource-acquire --capture-network` | Multi-step purification solvent make-up vs circulating fill volume; redacted EIA tables |
| **Minerals, Metals & Carbon/Graphite** | Regional EIA / acceptance monitoring reports, EU BREF (Non-Ferrous / Iron & Steel), `$lca-sci-search` | USGS / Worldsteel / IAI reports via `web-search` + `extract` | **Same-CAS homonym trap** (e.g., CAS `7782-42-5` graphite electrodes vs natural flake graphite); ore grade (% Cu/Li) |
| **Machinery & Industrial Equipment (BOM)** | Manufacturer spare-parts / weight specs (`web-search` + `extract`), `$lca-sci-search` (bill-of-materials LCAs) | Patent structural breakdowns, Figshare Excel BOMs (`figshare-data-download`) | Tag `evidence_shape` as `bom_composition_only`; do not fabricate foreground manufacturing energy when only material weights exist |
| **Electronics & Displays** | Academic tear-down / BOM SI (`$lca-sci-search` + `figshare-data-download` + `--capture-network`), IBU/product EPDs | Official RoHS/EPEAT/IEC material declarations | Confusing per-display area (`1 m2`) vs per-unit mass (`1 kg`) or packaged weight |
| **Construction Materials & EPDs** | IBU / Environdec / national EPD libraries (`web-search` + `extract` + PDF Tier 2 PNG) | EN 15804 / GCCA / national material energy norms | **EPD LCIA-vs-LCI trap**: A1–A3 GWP/AP/EP numbers are `lcia_benchmark_only`, never elementary-flow LCI inputs |
| **Energy, Heat & Fuels** | National energy yearbooks, GREET/IEA/EPA eGRID/AP-42 (`web-search` + `extract`) | `$lca-sci-search` for regional CHP/boiler efficiencies | Lower vs higher heating value (LHV vs HHV); gross vs net generation; `Nm3` moisture/temperature reference |
| **Transport & Logistics** | European HBEFA / GLEC / SmartWay / EPA MOVES (`web-search` + `extract`), `$lca-sci-search` | Official vehicle/vessel technical specs for payload/load factor | **`kg·km` vs `t·km` 1000× trap**; empty-return backhaul double-counting; gross vehicle weight vs payload |
| **Agriculture & Bio-based** | FAOSTAT / IPCC 2019 Tier 1–2 / national agricultural emission manuals, `$lca-sci-search` | Regional yield & fertilizer application surveys | Fresh-weight vs dry-matter basis; direct vs indirect $\text{N}_2\text{O}$ boundaries; co-product gypsum/stillage boundary |
| **Waste Treatment & Recycling** | EU Waste Incineration/Treatment BREF, `$lca-sci-search`, municipal/industrial acceptance reports | National hazardous-waste / slag treatment standards | **Waste flow direction**: input vs treatment-service sign conventions, net calorific credit, sorted vs unsorted yield |

## Regional & Multilingual Query Terms (Use Only When Target Geography Matches)

Apply geographic query expansions only to match the declared target region:

- **China (`CN`)**: When public environmental impact assessment reports (`环评报告`) redact material or pollutant tables, query paired completion environmental acceptance monitoring reports (`竣工环境保护验收监测报告`) or provincial discharge permits (`排污许可证`), which frequently retain measured mass balances and stack-monitoring flows.
- **Europe / DACH (`RER` / `DE`)**: Expand native technical terms alongside English (e.g., `Steinwolle`, `Graphitelektrode`, `IBU EPD`), target EU BREF / JRC repositories, and check INERIS mirrors when EU portals raise WAF challenges.
- **United States (`US`)**: Target `EPA AP-42`, `eGRID`, `GREET`, USGS commodity summaries, and university mirrors (e.g., Stanford) when agency gateways return WAF challenges.

## Closed-Access & Rate-Limit Fallbacks

1. **Elsevier / Springer / ACS / Wiley VOR Paywalls**:
   - Do not treat `submittedVersion`, accepted manuscripts, or AI-summarized snippets as equivalent to the Version of Record (VOR).
   - Attempt OA/SI discovery first (`academic-paper-download`, `figshare-data-download`, publisher OA check via `web-resource-acquire --headless --capture-network`).
   - If gated by publisher paywall or Cloudflare Turnstile, queue every pending DOI/URL into a single **`headed-queue.json`**, pause once for human-authorized acquisition (`headed-prepare` / `headed-finalize` or explicit user-authorized loopback `--cdp-url`), and resume directly at Stage 3.
2. **Patent CLI Capability Preflight & Rate-Limit Fallback**:
   - Pre-verify the resolved `tiangong-ai` binary with `tiangong-ai data describe google-patents.patents --json` first (confirming `data` exists on that binary rather than assuming PATH parity), and always pass a `tiangong.data.run-request.v1` JSON file via `--input <abs-file>`.
   - If `data` is unavailable on PATH or `google-patents.patents` returns `rate-limited` / `429`, stop retrying immediately and pivot to `web-search` targeting the publication number and `site:patentimages.storage.googleapis.com` PDFs.
3. **Short Query Discipline for SCI Search**:
   - Keep `$lca-sci-search` queries concise and non-Boolean (avoid long `AND`/`OR` strings that dilute hybrid ranking); run focused EN and target-language sub-queries via `--queries-file` and deduplicate by normalized DOI.
