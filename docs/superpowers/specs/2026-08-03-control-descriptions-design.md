# Design: control descriptions (source × UI)

**Date:** 2026-08-03  
**Status:** approved (contracts/docs/skills)  
**Scope of this delivery:** only schemas, contract examples, spec templates, skills and this design. **No** backfill of the 98 real `CONV-*.md` in this round.

## Decision

**Option C** — preserve the original description of the controls:

1. **GeneXus Description/Caption** (or equivalent) in the source inventory.
2. **UI label** observed in the crawl (rich catalog / stage 4).

**Approach 2** — two aligned artifacts, cross-referenced in the spec:

| Artifact | Field | Role |
|---|---|---|
| Inventory (`objects[].controls[]`) | `name`, `description` (required); `control_type`, `source_ref` (optional) | Source rules |
| Catalog (`fields` / `actions`) | `ui_label` (required in the rich catalog); `source_name` (optional) | UI is evidence |
| Spec §2 | source × UI table + `Divergence` | Consumed for conversion/QA |

## Non-negotiable rules

- **Never invent** `controls[].description` or `ui_label`.
- Source wins on business rules; UI records what the screen showed.
- Grid columns enter as items of `fields` with `type: "grid_column"`.
- `Divergence` = `yes` only when **both** description and label exist and differ after normalizing whitespace and case; otherwise `no`, or `—` if one side is missing.

## Exact table format in the spec (section 2)

```markdown
| Technical name | Description (source) | UI label | Type | Divergence |
|---|---|---|---|---|
```

Templates: `docs/specs/template.md`, `docs/specs/template-light.md`.  
Label acceptance criterion: section 8 of the same templates.

## Changed contracts

- `docs/discovery/schemas/source-inventory.schema.json` — `controls[]`
- `docs/discovery/schemas/screen-catalog.schema.json` — `ui_label`, `source_name`; `$defs.field` / `$defs.action`; grid columns
- Examples in `docs/discovery/examples/`
- `docs/discovery/README.md`, `docs/discovery/crawl-strategy.md`
- Skills: `spec-generator`, `screen-crawler`

## Backfill plan (outside this delivery)

Suggested order; each step requires human confirmation of scope (ids / batches), aligned with convert.ia:

1. **Real inventory** (`source-inventory.json`): for each UI object already inventoried, extract `controls[]` **only** from the source/KB (literal Description/Caption). Objects without visible controls → `controls: []`. Do not fill in a "probable" description.
2. **Rich catalog (stage 4):** on request + staging environment proven in the UI, fill in `ui_label` (and `source_name` when cross-referenceable) in `fields`/`actions`. **Pending until stage 4** — specs and inventory can move forward with `UI label = —`.
3. **98 `CONV-*.md` specs:** backfill the §2 table from `controls[]` + `ui_label` when they exist.
   - With source only: fill in Technical name / Description / Type; `UI label` and `Divergence` = `—` (or `no` if local policy prefers it when one side is missing — template default: `—`).
   - With source + UI: compute `Divergence`.
   - **Do not invent** cells. Batch only after reconfirming scope (which CONV-XXXX are included).
4. **Acceptance criterion §8:** at backfill, include the template's labels checkbox if still missing.
5. **Calibration:** do not change `estimate_h` / status / tracker just because of the controls backfill.

## Out of scope now

- Editing the project's 98 `docs/specs/CONV-*.md`.
- Filling in `controls` / `ui_label` in the **real** inventory/catalog with invented data.
- Commit.
