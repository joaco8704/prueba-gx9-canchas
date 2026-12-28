---
name: convert-ia-spec-generator
description: Use when the user asks to generate a convert.ia spec from a confirmed matrix row, create specs in batch from discovery, or choose between full vs light spec tiers after screen-crawler stage 3.
---

# Spec generator — convert.ia

Fills in the initial draft of a spec from the discovery artifacts. Always a **draft for human review** — never marks `refined` or `approved` on its own.

Templates: [`docs/specs/template.md`](../../../docs/specs/template.md) (full) and [`docs/specs/template-light.md`](../../../docs/specs/template-light.md) (light).

## When to use

- `confirmed` row in the matrix and a spec is requested
- `SCR-xxxx` / `OBJ-xxxx` ids already cross-referenced
- Batch after stage 3 — **only after the granularity checkpoint**

## Required inputs

1. Screen catalog / evidence for the project (may be partial — stages 0–3 are enough for a draft).
2. Source inventory with `extracted_rules` (and `controls[]` when already extracted from the source).
3. Matrix row(s).
4. Suitable template (`tier`).

Missing artifact → stop and report; do not invent a rule, a control's Description/`description`, `ui_label` or `legacy_output`.

## Granularity checkpoint (before a batch)

Mandatory when there is more than one spec or when the closure has many nodes:

```
- [ ] List candidates grouped by parent screen, ORDERED by uncertainty (lowest score first)
- [ ] Mark: full | light | inventory only / parent subsection (enum $defs.granularity)
- [ ] Wizard steps / modals → parent (no separate spec)
- [ ] Different product surface in the closure → ask about scope (do not assume)
- [ ] Everything below the matrix's confidence_threshold (default 0.85) is on the list; without a score, it goes in the same way
- [ ] Human confirmed the list (ids + cuts) in this message — do not reuse an ambiguous "do them all"
```

Without explicit confirmation of the batch scope → do not generate files. A high score does **not** waive the checkpoint: it sets the queue order and what must be shown, never the decision.

## Tier choice

| Criterion | Tier | `granularity` |
|---|---|---|
| Parent screen / P1 item or first-line critical flow | `full` | `full_spec` |
| Closure satellite, no business UI of its own, low impact | `light` | `light_spec` |
| Cross-cutting utility (permission, log) with no backlog item | no spec — inventory + mention in the parent's rules | `inventory_satellite` |

## Step by step (one spec)

1. Locate the row's screen(s)/object(s); apply the checkpoint if it is a batch.
2. Frontmatter:
   - `id`: next free `CONV-XXXX`
   - `tier`: `full` or `light`
   - `origin.*` from the matrix; `parent_screen` if light
   - `triage: convert` (changing it is human)
   - `complexity`: starting point `medium`/`medium`/`low` (full) or `low` (light)
   - `status: draft`
3. Section 2: prose from screen evidence + `extracted_rules` — do not paste raw JSON. Include the controls table in the exact format:

   `| Technical name | Description (source) | UI label | Type | Divergence |`

   - `Description (source)` ← `controls[].description` (required when the control came from the inventory); never invent.
   - `UI label` ← `fields`/`actions`.`ui_label` from the catalog; if stage 4 has not run yet, leave `—`.
   - `Type` ← `control_type` / the field's `type` (includes `grid_column`).
   - `Divergence` = `yes` only if **both** description and label exist and differ after normalizing whitespace and case; otherwise `no`, or `—` if one side is missing.
4. Section 6: one row per **`confirmed`** rule (or without `assessment`), `Origin` = object id (+ `generated_code_confirmation` when present). Rules that are `doubtful` / `suspected_dead_code` go to **6.1 Pending validations** — not to section 6 nor to tests; if any blocks implementation, flag the blocker. KB × generated code divergences → **6.2**, adopting the generated code's behavior. GeneXus: criteria and reading order (KB first; generated code only for the object under analysis and only when in doubt) in [`genexus-notes.md`](../../../docs/discovery/genexus-notes.md).
5. Section 9: **one row per testable rule** (confirmed only) (expected result derived from the rule). If a truly captured `replay_cases` exists, it may complement — **never invent** `legacy_output`. A replay gap does not block the draft.
6. Full: leave sections 1, 3, 4, 5, 7, 8, 10, 11 with human placeholders; in section 8, include a label acceptance criterion (see template). Light: only the sections of `template-light.md`.
7. Save to `docs/specs/<id>.md` and warn that it is a draft.

## What this skill never does

- Does not decide triage nor promote a `light` tier to `full` without a human.
- Does not invent a rule outside `extracted_rules` / explicit user mention — a gap becomes a `doubtful` pending item, not a rule.
- Does not send a `doubtful` or `suspected_dead_code` rule to implementation, and does not treat a dead-code suspicion as `discard`.
- Does not invent a control's `description` or `ui_label`.
- Does not generate a separate spec per wizard step.
- Does not generate a batch without reconfirming scope on the spot.
- Does not mark a spec ready for development.
- Does not bulk-backfill existing specs without a request + confirmed scope (see the control descriptions design).
