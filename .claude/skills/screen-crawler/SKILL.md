---
name: convert-ia-screen-crawler
description: Use when the user asks to crawl, map, or inventory navigable legacy screens for convert.ia discovery, prioritize a screen backlog from UI density, or bridge menu discovery to the screens×sources matrix — before inventing catalog fields, ui_label, or replay_cases.
---

# Screen crawler — convert.ia

Guides discovery through a navigable interface in **stages**. It does not version a generic Playwright script: the agent adapts selectors and login to the project's shell. The sequence and the limits are non-negotiable.

Target contract: [`docs/discovery/schemas/screen-catalog.schema.json`](../../../docs/discovery/schemas/screen-catalog.schema.json). Full strategy: [`docs/discovery/crawl-strategy.md`](../../../docs/discovery/crawl-strategy.md).

## When to use

- "Run / adapt the screen crawl", "map the legacy menu", "prioritize the backlog from the crawl"
- Project with a navigable staging environment and no catalog / matrix yet
- Need to cross-reference URL/route with the source inventory before the matrix

## When NOT to use

- Only sources exist, no published UI → source inventory, not this skill
- Matrix confirmed and a spec is requested → [`spec-generator`](../spec-generator/SKILL.md)
- Request to click around in production → refuse; staging/snapshot only

## Principles

1. **Staging or snapshot.** Never production. Environment identity in the UI (footer/banner/build) before any write — not just the hostname.
2. **Stages 0–3 do not invent** `fields`, `actions`, `edges`, `ui_label` or `legacy_output`.
3. **Source beats the UI** in a rule conflict — the crawl records what the UI showed (`ui_label` is evidence, not business truth).
4. **Menu path + session state** matter: navigate like the user; a direct URL can look like a bug without being one.
5. **Closure ≠ one spec per object.** Granularity at stage 3; human checkpoint before a batch of specs.
6. Credentials/URLs in config/env — do not embed secrets in a committed report.
7. GeneXus: [`genexus-notes.md`](../../../docs/discovery/genexus-notes.md) before reading source.
8. **Never invent** Description/Caption (`controls[].description` in the inventory) or `ui_label` — only what was read in the source or seen in the UI.

## Pipeline (checklist)

```
- [ ] 0 Environment identity + menu discovery → list of targets
- [ ] 1 Capture + UI score → report + screenshots
- [ ] 2 P1/P2/P3 prioritization + stable ids
- [ ] 3 URL→object mapping + transitive closure with stop criterion → matrix / orphans
- [ ] 4 (only if requested) fields/actions with `ui_label` (+ `source_name` if cross-referenceable); edges and/or replay_cases
```

### 0 — Discovery

1. Confirm environment identity in the UI; if production or ambiguous → stop.
2. Log in; discover modules; exclude logout/irrelevant portals.
3. Per module: expand menus; collect **leaves** with a real destination.
4. Deduplicate by URL/route; note `module`, `menu_path`, `link`, `url`.
5. Opaque DOM → debug scripts first.

### 1 — Capture

1. Reopen via the menu path; rehydrate the session if it expired.
2. Full-page screenshot; count controls; score with weights in the project report.
3. Do not submit write forms.

### 2 — Prioritization

1. Score × business impact (domain list).
2. Backlog with id `SCR-…`.
3. Screen type only as a heuristic — not triage.

### 3 — Cross-reference with sources

1. URL/route → object in the inventory; record confidence with the typed enum (`exact` · `normalized` · `ambiguous` · `not_found`) from [`decisions.schema.json`](../../../docs/discovery/schemas/decisions.schema.json), together with the `evidence`. Below the matrix's `confidence_threshold` (default 0.85) → human checkpoint.
2. Expand deps; **stop** if it opens a different product surface → ask about scope.
3. Wizard/steps/modals → do not become their own backlog row; they stay on the parent screen.
4. Reused satellites → inventory; light spec or just a mention, after a human checkpoint.
5. When reading the object's source: fill in `controls[]` (`name` + `description` = literal Description/Caption; `control_type`/`source_ref` optional). **Do not invent** a description.
6. Update the [matrix](../../../docs/discovery/README.md) — machine form in [`cross-reference-matrix.schema.json`](../../../docs/discovery/schemas/cross-reference-matrix.schema.json).

### 4 — Optional

Only with an explicit request + safe environment:

- Observed `fields` / `actions` / `edges`; on each field/action, `ui_label` is required (literal text in the UI) and `source_name` is optional (aligns with `controls[].name`).
- Grid columns → `fields` items with `type: "grid_column"`.
- `replay_cases` if requested (never invent `legacy_output`).

## Expected outputs per stage

| Stage | May write | May not write |
|---|---|---|
| 0–1 | targets, UI metrics, screenshots | detailed fields, `ui_label`, replay |
| 2 | priority, id, rationale | `discard` decision |
| 3 | screen↔object link (with `confidence`), orphans, deps, source `controls[]` | a spec per closure node; invented rules/descriptions/`evidence` |
| 4 | detailed UI (`ui_label`) / replay (if requested) | inventing a label; divergence from legacy outside section 5 of the spec |

## Common mistakes

| Deviation | Fix |
|---|---|
| Treating the score as the schema's catalog | Score ≠ fields/edges |
| Inventing `replay_cases` | Leave empty; tests come from the rules |
| Inventing `ui_label` or Description | Only text seen in the UI / read in the source |
| Direct `goto` ignoring menu/session | Reproduce the user's navigation |
| Trusting only the hostname | Identity in the UI |
| High score used to skip a gate (`discard`, environment, batch) | Score orders the queue; the gate stays human |
| One spec per procedure in the closure | Checkpoint + light / parent |
| Generating a batch without reconfirming scope | Ask for ids and cuts first |

## After this skill

- Checkpoint + specs → [`spec-generator`](../spec-generator/SKILL.md)
- Tests in the new system → [`characterization-tester`](../characterization-tester/SKILL.md)
- Sizing → [`docs/schedule/`](../../../docs/schedule/README.md)
