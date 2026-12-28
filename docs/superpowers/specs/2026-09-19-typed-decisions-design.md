# Design: typed decisions and calibrated confidence

**Date:** 2026-09-19  
**Status:** approved (contracts/docs/skills)  
**Scope of this delivery:** only schemas, contract examples, skills, `CLAUDE.md`/`AGENTS.md` and this design. **No** backfill of real artifacts and **no** integration with a model vendor.

## Problem

The framework said "record confidence" (`screen-crawler`, stage 3) and listed decision enums in scattered prose — link confidence (`crawl-strategy.md`), transitive closure granularity (table), triage (spec §4), per-rule decision (§6), divergence classification (`characterization-tester`). None had a typed field: `grep -rn "confidence"` returned a single line, and it was prose in a skill.

Consequence: the human gates were binary. The granularity checkpoint — the one `crawl-strategy.md` says explodes without a criterion ("dozens/hundreds of nearly empty specs") — reached the human as a flat list, with no uncertainty ordering.

## Decision

1. **Canonical registry** of decisions in `docs/discovery/schemas/decisions.schema.json`. Every framework decision with a known set of answers becomes a `$def`: `value` (enum) + `score` (optional, 0–1) + `evidence` + `decided_by`.
2. **The matrix becomes schema-backed** (`cross-reference-matrix.schema.json`), closing the fourth discovery artifact — the other three already had a schema. The Markdown table still exists: it is what the human reads during review.
3. **Threshold with default and override**: `confidence_threshold`, default **0.85**. A project may override it and then **must** record the value in the artifact.
4. **Vendor-neutral by construction**: `decided_by` (`human` · `heuristic` · `agent` · `model`) records the origin. The contract holds equally with a human, a heuristic, an LLM or a dedicated typed classifier — no new dependency enters `package.json` ("plain Node, no external dependencies").

## Non-negotiable rules

- **A hard gate does not yield to a score.** `triage: discard` (requires business users), environment identity (principle 6), destructive migration (principle 2 + CI gate) and batch spec generation remain human decisions **whatever the number**.
- **Score orders, it does not decide.** It serves to order the checkpoint by uncertainty and to define what must be shown.
- **Absence of a score promotes nothing.** A decision without calibration lands in the checkpoint like any other — a missing `score` means "no calibration", not "high confidence".
- **`evidence` is never invented** to justify a score — the same rule that already applies to `description`, `ui_label` and `legacy_output`.
- **`listed_in_section5` is a lookup, not a judgment.** If the divergence is not written in section 5, no score makes it deliberate (principle 5).
- **Low-confidence rule extraction goes back to the source**, which is the truth (principle 1) — it does not become a "probable" rule in the spec.

## Changed contracts

Created:

- `docs/discovery/schemas/decisions.schema.json` — `$defs`: `base`, `link_confidence`, `granularity`, `triage`, `rule_decision`, `divergence_classification`
- `docs/discovery/schemas/cross-reference-matrix.schema.json`
- `docs/discovery/examples/cross-reference-matrix.example.json` — twin of the `.md`, same ids

Modified:

- `docs/discovery/README.md` — `Confidence` column, threshold, new files
- `docs/discovery/crawl-strategy.md` — enum in stage 3; `granularity` column in the stopping table; queue order at the checkpoint
- `docs/discovery/examples/cross-reference-matrix.example.md` — `Confidence` column + link to the JSON twin
- `docs/discovery/schemas/source-inventory.schema.json` — `extracted_rules[].confidence`
- Skills: `screen-crawler`, `spec-generator`, `characterization-tester`
- `CLAUDE.md` / `AGENTS.md` — references + uncertainty ordering in the batch bullet

## Implementation notes

- `$ref` between schemas is relative (`./decisions.schema.json#/$defs/...`) and **only resolves if the referencing schema has an `$id`** — which is why `source-inventory.schema.json` gained one. `screen-catalog` and `db-snapshot` still have none, because they reference nothing. Validators must load `decisions.schema.json` alongside (ajv: `-r`).
- Validated with `npx ajv-cli@5 --spec=draft2020 -c ajv-formats` (`format: date-time` requires the plugin, as was already the case with the earlier schemas). The repo does not version a validator: `package.json` is plain Node, with no dependencies.
- The enum uses `to_confirm`; the Markdown table still renders `to confirm`.
- `bin/convert-ia.js` copies `schemas/` recursively, so the new schemas reach the target project without a CLI change; `examples/` remains deliberately outside the bootstrap.

## Out of scope now

- Integration with any model vendor; no new dependency.
- Backfill of real matrix/inventory with `confidence` — requires scope reconfirmation, like every batch.
- Calibrating the 0.85 with real data: it is a starting point, not a measured number.
- Touching the label `Divergence` in §2 — by contract it is `trim()`/`lowercase`, a deterministic comparison; putting a model there would change the contract, not implement it.
