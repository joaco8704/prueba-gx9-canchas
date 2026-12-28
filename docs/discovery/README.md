# convert.ia — artifact contracts for the discovery phase

Four artifacts: **screen catalog** (crawler output / UI evidence), **source inventory** (output of source code reading), **database snapshot** (output of introspecting the real physical schema — optional/exception, complements the inventory), **cross-reference matrix** (backlog output, consuming catalog + inventory). The first three run in parallel; the matrix depends on the catalog and the inventory. The snapshot cross-references the inventory by table name and mainly feeds section 7 ("Data") of the spec.

Principle: the **legacy code** is the truth about the rules. The catalog describes the navigable surface; the new system's tests come from the **extracted rules** (inventory → spec section 6), not from mandatory live replay. `replay_cases` in the schema is **optional/exception**.

**Control descriptions (option C):** preserve the source's Description/Caption **and** the label seen in the UI. Inventory: `controls[]` per object (`name`, `description` required). Rich catalog (stage 4): in `fields`/`actions`, `ui_label` required and `source_name` optional; grid columns enter as fields with `type: "grid_column"`. Source rules; UI is evidence; **never invent** `description` or `ui_label`. In the spec (section 2), divergence = `yes` when both exist and differ after normalizing whitespace/case.

Operational path of the crawl — menu discovery → score → backlog → cross-reference with granularity criterion → (optional) UI detail/replay — in [`crawl-strategy.md`](./crawl-strategy.md). Skill: [`.claude/skills/screen-crawler/`](../../.claude/skills/screen-crawler/SKILL.md).

> **Environment:** never production. Identity in the UI (footer/banner/build) before any write — not just the hostname.

## Files

- [`crawl-strategy.md`](./crawl-strategy.md) — crawl stages and the stopping criterion for the transitive closure.
- [`genexus-notes.md`](./genexus-notes.md) — KB/branch/src checklist for GeneXus legacy.
- [`schemas/screen-catalog.schema.json`](./schemas/screen-catalog.schema.json) — catalog schema; `ui_label`/`source_name` in fields/actions; `replay_cases` optional.
- [`schemas/source-inventory.schema.json`](./schemas/source-inventory.schema.json) — inventory; `controls[]`; rules with stable id (`BR-xxxx`).
- [`db-snapshot-strategy.md`](./db-snapshot-strategy.md) — capture of the real physical schema by introspection (optional/exception); cross-references `source-inventory.objects[].tables[]`.
- [`schemas/db-snapshot.schema.json`](./schemas/db-snapshot.schema.json) — database snapshot; columns, FKs, indexes, triggers, observed conventions.
- [`schemas/decisions.schema.json`](./schemas/decisions.schema.json) — registry of the framework's typed decisions (link confidence, granularity, triage, rule decision, divergence classification); `value` + optional `score` + `evidence` + `decided_by`.
- [`schemas/cross-reference-matrix.schema.json`](./schemas/cross-reference-matrix.schema.json) — machine equivalent of the matrix; `confidence_threshold` and `confidence` per link.
- [`examples/screen-catalog.example.json`](./examples/screen-catalog.example.json) — complete valid document (includes replay only as an example of the exception).
- [`examples/source-inventory.example.json`](./examples/source-inventory.example.json) — filled-in inventory (with `controls`).
- [`examples/db-snapshot.example.json`](./examples/db-snapshot.example.json) — filled-in snapshot, cross-referencing the inventory example (`SALESORDER`, `SALESORDERITEM`, `INVOICE`).
- [`examples/cross-reference-matrix.example.md`](./examples/cross-reference-matrix.example.md) — matrix → example spec [`CONV-0001`](../specs/examples/CONV-0001.md).
- [`examples/cross-reference-matrix.example.json`](./examples/cross-reference-matrix.example.json) — same matrix in machine form, with scores and threshold.
- Design: [`docs/superpowers/specs/2026-08-03-control-descriptions-design.md`](../superpowers/specs/2026-08-03-control-descriptions-design.md) (control descriptions) and [`2026-09-19-typed-decisions-design.md`](../superpowers/specs/2026-09-19-typed-decisions-design.md) (typed decisions and confidence).

## Cross-reference matrix (backlog output)

One row per confirmed screen↔object link **that deserves a backlog item**, plus orphans on both sides. Not one row per node of the transitive closure — see granularity in [`crawl-strategy.md`](./crawl-strategy.md).

The `Confidence` column uses the enum from [`decisions.schema.json`](./schemas/decisions.schema.json) (`exact` · `normalized` · `ambiguous` · `not_found`); the score in parentheses is optional and only appears when the decision was calibrated.

| Screen (id) | Object (id) | Rules (ids) | Status | Confidence | Notes |
|---|---|---|---|---|---|
| SCR-0032 | OBJ-0014 | BR-01, BR-02 | confirmed | exact (0.97) | — |
| SCR-0033 | OBJ-0015 | BR-03 | to confirm | ambiguous (0.41) | likely_program does not match the observed flow |

**Escalation threshold.** A link with a score below `confidence_threshold` (framework default: **0.85**) goes to a human checkpoint before becoming a spec. The project may override the value — and then must record it in the artifact, so the review knows which cutoff was applied. A link **without** a score also falls to the checkpoint: absence of calibration promotes nothing. The score **orders** what the human looks at first (most ambiguous on top); it replaces no gate — `discard`, environment identity, destructive migration and spec batches remain human decisions whatever the number.

**Orphans — screens without a clear object**

| Screen (id) | Hypothesis | Suggested action | Confidence |
|---|---|---|---|
| SCR-0041 | screen generated by a generic wrapper | investigate before refinement | not_found (0.22) |

**Orphans — objects without a screen (job/batch/dead code candidates)**

| Object (id) | Observed trigger | Suggested action |
|---|---|---|
| OBJ-0022 | job (name in the KB suggests a nightly routine) | confirm with business users; if unused, candidate for `discard` |
| OBJ-0031 | unknown | highest risk — investigate before discarding |

## How this feeds the next phases

- Confirmed row → spec frontmatter ([full](../specs/template.md) or [light](../specs/template-light.md)) via [`spec-generator`](../../.claude/skills/spec-generator/SKILL.md), after the granularity checkpoint.
- `controls[]` (inventory) × `ui_label`/`source_name` (catalog) → controls table in **section 2** of the spec (`Technical name | Description (source) | UI label | Type | Divergence`).
- `extracted_rules` → section 6 → section 9 → tests in the new system ([`characterization-tester`](../../.claude/skills/characterization-tester/SKILL.md)).
- Orphans feed triage (section 4) when they become a spec.
- Database snapshot (`columns`, `foreign_keys`, `triggers`, `observed_conventions`) → **section 7** ("Data") of the spec: legacy name → new model mapping, inherited conventions (defaults instead of NULL, FK without physical constraint) and who else writes to the table during coexistence. See [`db-snapshot-strategy.md`](./db-snapshot-strategy.md).
