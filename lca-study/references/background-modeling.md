# Match the demand, then connect its provider

Choose foreground Flows and background candidates together. Start from the real input requirement: material or service, physical state/grade, geography, technology, time and reference quantity. Search candidate state-100 Processes early enough to reuse an appropriate existing Flow identity. Availability alone does not justify changing the requirement.

## Inspect the reference basis

Inspect the full projected exchange list (`library inspect` for indexed local libraries, or `dataset process get` / `dataset process results/get-result` for remote TianGong datasets) **before** linking any background Process; never select or link a background solely from a search title or summary label. For each selected exact Process version, read its quantitative reference and the selected exchange: Flow ID/version, direction, amount and unit. Read the complete published LCI through `dataset process results/get-result` (or `library export-lci` for local indexed libraries). Check its source Process identity and published reference Flow/version/direction. Quantities may differ: a Process originally producing 10 kg may have a published inventory normalized to 1 kg. Scale from that published quantity; do not normalize it twice or expand its original upstream exchanges again.

## Multi-library and mixed-library comparison discipline

When comparing alternative background libraries (such as TianGong, BAFU, ecoinvent or USLCI), compile each background scenario as an independent Model rather than mixing incompatible background identities in one unlabelled run. Respect dataset licenses: never bundle or re-export non-redistributable commercial or terms-restricted background records inside shared TIDAS ZIP archives or public reports.

Distinguish true zero characterization factors from unmapped external elementary flows: when an external library contains elementary flows that lack a verified mapping into the selected LCIA method, surface those `mappingGaps` explicitly and mark cross-library comparability incomplete (`comparableComplete = false`) rather than presenting unmapped flows as zero impact. Where native method totals are shown alongside harmonized EF 3.1 results, keep the 16 primary categories separate from the 9 sub-categories and do not sum them as additive totals.

Use matching ports for a direct connection. Resolve multiple exchanges of the same Flow with the supported explicit exchange selectors. A similar label is only a discovery hint. Different identity, physical meaning, unit or reference basis needs a modeling decision before connection. An unknown or contradictory reference basis needs clarification or another suitable candidate; a conversion coefficient cannot supply missing meaning.

## Check signed balance before connecting

Two different checks apply. The selected Process and its published LCI must agree on reference Flow/version and direction; the published quantity supplies the normalization basis. Across a connection, the two ports must have matching Flow/version and supported units, but **opposite nonzero signed coefficients**. Direction labels alone are insufficient:

```text
Input coefficient  = -amount
Output coefficient = +amount
```

| Modeled exchange | Balancing reference exchange | Coefficients | Connection |
| --- | --- | --- | --- |
| Material demand: Input +2 | Supply: Output +1 | -2 and +1 | Opposite; ordinary supply. |
| Waste release: Output +2 | Treatment: Input +1 | +2 and -1 | Opposite; treatment reference. |
| Output +2 | Output -1 | +2 and -1 | Opposite despite identical direction labels. |
| Input +2 | Output -1 | -2 and -1 | Same sign; cannot balance. |

These are numerical examples, not evidence that a real substitution is appropriate. Reference quantities must be finite and nonzero. Reference normalization uses the absolute magnitude while retaining its sign; it does not turn negative quantities into positive supplies. A zero demand has no nonzero balance requirement, but a zero reference remains invalid. Preserve original amounts, directions and inventory signs. Do not take absolute values, reverse directions or negate values simply to pass a connection check.

The Model source contract uses `connections.outputExchange` and `downstreamProcess` as connection fields. Without explicit exchange selectors, the compiler looks for an Output port on the supplying instance and an Input port on the dependent instance. For treatment inputs, signed outputs or ambiguous matching ports, select the actual exchanges with `@exchangeId` on both sides, keeping the declared Flow/version exact. An explicit selector identifies the port; it does not bypass balance, reference or unit checks. Read the current CLI/Model contract when constructing the connection.

On `study_connection_direction_mismatch`, inspect both named instances/exchanges, directions, amounts and coefficients. Correct a demonstrated input mistake or choose a genuinely suitable process. If meaning is unresolved, retain the question; do not infer that the solver lacks multiple-instance support or change a quantity's sign by guesswork.

## Use an ordinary Process for an explicit adaptation

When a justified relationship exists, insert an ordinary Process between the selected background and the foreground demand:

```text
Background output B → adaptation Process input B
Adaptation Process output A → foreground input A
```

Each edge still matches the exact Flow/version and supported unit basis and balances opposite nonzero signed coefficients. The diagram above illustrates ordinary positive-quantity material supply; treatment and negative-quantity cases follow the same signed rule. A and B can be different because the relationship is expressed inside the intermediate Process's exchanges. No special proxy entity, automatic matching rule or solver mode is needed.

Distinguish three decisions in the Process description and research brief:

- **Equivalent representation:** evidence establishes the same physical requirement under two identities. State the basis and ratio, including unit/quantity conversion when needed.
- **Proxy substitution:** the available background approximates the actual requirement. Record why it is usable, the important differences and the adopted ratio; assess its influence where material.
- **Physical transformation:** an actual operation changes the material/service. Include yield, energy, auxiliaries, transport, emissions and waste as applicable. A unit conversion alone does not represent those burdens.

Set quantities on a clear output basis, for example 1 kg of A requiring 1.2 kg of B. A 1:1 ratio is an assumption unless supported; zero added burden is appropriate only for a representation mapping or a justified omission, not an unmeasured physical operation. Use known data or an explicitly adopted assumption, and request critical missing information before calculating a purported company result.

Keep original background documents and inventories intact. Record evidence and assumptions in ordinary Process descriptions and the research brief; use existing report node details and limitations to make adaptations visible. For a material proxy, compare an alternative or plausible ratio range in separate Runs when the evidence supports it. Do not add rigid proposal/revision/hash schemas for this reasoning.

The [synthetic calculation example](../assets/proxy-example/README.md) demonstrates scaling and added burdens. It does not establish that a specific real-world substitution is valid.
