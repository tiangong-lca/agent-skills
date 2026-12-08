# Multi-Channel LCA Retrieval Routing Matrix

Select retrieval channels by target flow archetype rather than running blind single-channel searches. Always expand `EN` + `ZH` (+ `DE`/`JA` for European EPDs or Japanese materials/electronics) terms and declare same-CAS homonym exclusions before firing queries.

## Archetype Routing Table

| Flow Archetype | Primary Channels | Secondary / Verification Channels | Common Traps & Exclusions |
| --- | --- | --- | --- |
| **Bulk Chemicals & Petrochemicals** | EU BREF (`web-search` + `extract`), `$lca-sci-search`, Chinese pollutant discharge manuals | Patents (`google-patents-fetch` + image-CDN fallback), completion environmental acceptance reports (`竣工环境保护验收监测报告`) | Solution concentration (`30%` HCl / `50%` NaOH vs `100%` active basis); co-product allocation vs byproduct credit |
| **Specialty / Electronic Chemicals** | Patents (`google-patents-fetch` + `site:patentimages.storage.googleapis.com`), Chinese completion acceptance reports, `$lca-sci-search` | SDS/TDS for purity & grade, Figshare/Zenodo/ACS SI via `web-resource-acquire --capture-network` | Multi-step purification solvent make-up vs circulating fill volume; unpublished semiconductor fab specifics |
| **Minerals, Metals & Carbon/Graphite** | Chinese EIA / completion acceptance reports, EU BREF (Non-Ferrous / Iron & Steel), `$lca-sci-search` | USGS / Worldsteel / IAI reports via `web-search` + `extract` | **Same-CAS homonym trap** (e.g., CAS `7782-42-5` graphite electrodes vs natural flake graphite); ore grade (% Cu/Li) |
| **Machinery & Industrial Equipment (BOM)** | Manufacturer spare-parts / weight specs (`web-search` + `extract`), `$lca-sci-search` (bill-of-materials LCAs) | Patent structural breakdowns, Figshare Excel BOMs (`figshare-data-download`) | Classify as `bom_to_model_then_process`; avoid fabricating foreground manufacturing electricity if only material weights exist |
| **Electronics & Displays** | Academic tear-down / BOM SI (`$lca-sci-search` + `figshare-data-download` + `--capture-network`), IBU/product EPDs | Official RoHS/EPEAT/IEC material declarations | Confusing per-display area (`1 m2`) vs per-unit mass (`1 kg`) or packaged weight |
| **Construction Materials & EPDs** | IBU / Environdec / EPD China (`web-search` + `extract` + PDF Tier 2 PNG) | EN 15804 / GCCA / Chinese cement-steel norms | **EPD LCIA-vs-LCI trap**: A1–A3 GWP/AP/EP numbers are LCIA impacts, never elementary-flow LCI inputs |
| **Energy, Heat & Fuels** | National energy yearbooks, GREET/IEA/EPA eGRID/AP-42 (`web-search` + `extract`) | `$lca-sci-search` for regional CHP/boiler efficiencies | Lower vs higher heating value (LHV vs HHV); gross vs net generation; `Nm3` moisture/temperature reference |
| **Transport & Logistics** | European HBEFA / GLEC / SmartWay / EPA MOVES (`web-search` + `extract`), `$lca-sci-search` | Official vehicle/vessel technical specs for payload/load factor | **`kg·km` vs `t·km` 1000× trap**; empty-return backhaul factor double-counting; gross vehicle weight vs payload |
| **Agriculture & Bio-based** | FAOSTAT / IPCC 2019 Tier 1–2 / Chinese agricultural pollutant manuals, `$lca-sci-search` | Regional yield & fertilizer application surveys | Fresh-weight vs dry-matter basis; direct vs indirect $\text{N}_2\text{O}$ emission boundaries; land-use change isolation |
| **Waste Treatment & Recycling** | EU Waste Incineration/Treatment BREF, `$lca-sci-search`, municipal/industrial acceptance reports | National hazardous-waste / slag treatment standards | **Waste flow direction**: negative vs positive sign conventions, net calorific credit, slag/ash disposal secondary chains |

## Closed-Access & Rate-Limit Fallbacks

1. **Elsevier / Springer / ACS / Wiley VOR Paywalls**:
   - Do not treat `submittedVersion`, accepted manuscripts, or AI-summarized snippets as equivalent to the Version of Record (VOR).
   - First attempt OA/SI discovery (`academic-paper-download`, `figshare-data-download`, publisher OA check via `web-resource-acquire --headless --capture-network`).
   - If gated by publisher paywall or Cloudflare challenge, queue every pending DOI/URL into a single **`headed-queue.json`** and pause once for human-authorized acquisition (`headed-prepare` / `headed-finalize` or explicit user-authorized loopback `--cdp-url`).
2. **Patent Rate Limits**:
   - On `google-patents-fetch` `rate-limited` / `429`, pivot immediately to `web-search` targeting the publication number and `site:patentimages.storage.googleapis.com` PDFs rather than retrying in a tight loop.
3. **Chinese Industrial Data Precedence**:
   - When public EIA (`环评报告`) files redact quantitative material/pollutant tables (`***`), search for the paired **completion environmental protection acceptance monitoring report (`竣工环境保护验收监测报告`)** or provincial pollutant-discharge permits (`排污许可证`), which frequently retain measured mass balances and stack-monitoring flows.
4. **Short Query Discipline for SCI Search**:
   - Keep `$lca-sci-search` queries concise and non-Boolean (avoid long `AND`/`OR` strings that dilute vector/hybrid ranking); run multiple focused EN and ZH sub-queries with `--queries-file` and deduplicate by normalized DOI.
