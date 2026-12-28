# convert.ia — screen crawl strategy

How to get to the [screen catalog](./schemas/screen-catalog.schema.json) when the legacy system has a navigable interface. Validated in a pilot with GeneXus WebPanels (side menu + menubar); the pattern adapts to other shells, but the sequence of stages does not.

> **Environment:** never production. Staging or snapshot. Before any write: environment identity in the UI (footer/banner/build), not just the hostname — see principle 6 of `AGENTS.md`.

## Stage overview

The operational pipeline goes up to the matrix and the backlog. The "rich" catalog (fields, edges) is desirable; **live replay (`replay_cases`) is optional/exception**, not the default path for tests (see principle 4 of `AGENTS.md`).

```mermaid
flowchart LR
  S0["Stage 0\nMenu discovery"] --> S1["Stage 1\nCapture + UI score"]
  S1 --> S2["Stage 2\nPrioritized backlog"]
  S2 --> S3["Stage 3\nCross-reference with sources"]
  S3 --> S4["Stage 4\noptional\nfields · edges · replay"]
```

| Stage | Question it answers | Typical artifact |
|---|---|---|
| 0 | Which screens does the menu reach? | target list (module → path → URL) |
| 1 | How dense is each screen in the UI? | crawl report + screenshots |
| 2 | What to convert first? | P1/P2/P3 backlog (or equivalent) |
| 3 | Which legacy object serves this screen? | cross-referenced inventory / trees + matrix |
| 4 | (optional) UI detail / live replay | fields/edges with `ui_label`; `replay_cases` only on request |

Stages 0–3 feed the [cross-reference matrix](./README.md). Skills and agents **do not invent** fields, `ui_label`, control `description` or `legacy_output` in stages 0–3.

## Stage 0 — Menu discovery

Goal: enumerate navigable leaves from the legacy menu structure, without entering each form yet.

**Environment gate (before a login with mutation):** read evidence of staging/snapshot on the page (footer, banner, build). If there is a production label or no non-production mark at all → stop and alert the human.

Observed pattern (GeneXus Web):

1. Authenticate on staging; handle expired sessions.
2. List the main menu modules (exclude external portals, logout, dead links).
3. Per module: open top-level → hover/expand → collect leaves (`.aspx` href / submit event, or equivalent in the stack).
4. Nested submenus: second level only when the item has a popup/child.
5. Deduplicate by URL (or canonical route).
6. Filter shell noise (side widgets, mailto, items outside the menu area) — this usually requires DOM debug scripts before the "official" crawl.

Minimum output per target: `module`, `menu_path`, `link_title`, `url` (or route).

GeneXus legacy: align KB/branch with the environment — [`genexus-notes.md`](./genexus-notes.md).

## Stage 1 — Capture and UI complexity

For each target (and the module home, if it makes sense):

1. Navigate through the same menu path (not just `goto` on the URL — many legacy systems depend on session/menu state; a direct URL may look like a "bug" without being one).
2. Full-page screenshot.
3. Count **visible** controls: inputs, selects, textareas, buttons, tables/grids, links, labels/text blocks.
4. Compute a weighted score and band (low → very high). The weights are the project's; what matters is being stable and auditable in the report.

Output: report (`json`/`csv`/`md`) with one row per visited screen + a screenshots folder. This is **not yet** the schema's catalog — it is the raw input.

Score heuristic (pilot example; recalibrate per stack):

- inputs/selects × 2, textareas × 3, tables × 4, grids × 6, buttons/links × 1, labels/texts with low weight
- bands typically: medium ≥ 45, high ≥ 80, very high ≥ 120 — in shells with a dense menu almost everything falls into "very high"; use the absolute score + business in stage 2, not just the label

## Stage 2 — Prioritization

Cross UI density with business impact:

- modules of high operational impact (e.g. enrollment, registrar, HR)
- critical-flow keywords vs. auxiliary registries / logs / news
- high score + critical flow → P1; strategic module with medium complexity → P2; auxiliary parameterization → P3

Assign stable ids (`SCR-…`) — they go into the matrix and the specs' frontmatter.

Classifying the screen type by heuristic (grid+form, grid-intensive, form-intensive, dense navigation, mixed) helps sizing in the [schedule](../schedule/README.md), but does not replace the complexity recorded in the spec after refinement.

## Stage 3 — Cross-reference with sources (and when to stop)

For each prioritized backlog item:

1. Map URL/route → UI object in the source inventory (`likely_program` / WebPanel / controller). Confidence typed in [`schemas/decisions.schema.json`](./schemas/decisions.schema.json) (`$defs.link_confidence`): `exact`, `normalized`, `ambiguous`, `not_found` — with optional `score` and `evidence` of what supported the match (never invented).
2. Expand dependencies from the inventory (calls, procedures, transactions, tables) — transitive closure with limited depth.
3. Enrich with source signals when the index is incomplete.
4. Derive conversion tier and risk — calibrates the estimate; the truth about rules remains the source.

Output: screen↔object matrix rows + orphans. Dependency trees are optional.

### Granularity — stopping criterion for the closure

The closure does **not** become one spec per reached object. Without a criterion, the volume explodes (dozens/hundreds of nearly empty specs).

| Situation | Action | `granularity` |
|---|---|---|
| Object is a wizard step / modal / child only of the parent screen | Does **not** get its own spec — subsection or `dependencies` in the parent screen's spec | `parent_step` |
| Object is a reused satellite (permission, log, utility) | Inventory + mention in the rules; own spec only if it is a first-line backlog item | `inventory_satellite` |
| Object is a structurally different product surface (e.g. admin behind Login, another portal) | **Stop and ask the human about scope** before continuing the closure | `different_surface` |
| Backlog parent screen (P1/P2 or `confirmed` row in the matrix) | Full spec candidate | `full_spec` |
| Closure satellite needed by the converter but with no business UI of its own | **Light** spec (`docs/specs/template-light.md`) — or inventory only, if the human groups it into the parent | `light_spec` |

The last column is the enum `$defs.granularity` of [`schemas/decisions.schema.json`](./schemas/decisions.schema.json) — the same decision, typed, for anyone automating the closure.

**Mandatory human checkpoint** before generating specs in batch: group candidates by parent screen, list what would be full / light / inventory only, and obtain scope confirmation. See [`spec-generator`](../../.claude/skills/spec-generator/SKILL.md).

**Queue order.** When decisions have a `score`, the checkpoint is presented **ordered by uncertainty** — from most to least ambiguous — and everything below the matrix's `confidence_threshold` (default **0.85**) is mandatorily on the list. Without a score, everything is on it. The score orders and filters; it does not decide: `different_surface` and `discard` stop at the human whatever the number.

## Stage 4 — Rich catalog and replay (optional / exception)

On explicit request and in a verifiably non-production environment:

- Fill in `fields`, `actions`, `edges` observed in the UI (source wins in a rule conflict).
- In each field/action: `ui_label` **required** (literal text of the label/button in the UI — never invent); `source_name` optional (cross-references `controls[].name` of the inventory).
- Grid/table columns: record as items of `fields` with `type: "grid_column"` (do not omit them just because they are inside a table).
- `replay_cases`: only if the human asks for live capture; `legacy_output` never invented; navigate via menu/session, not just `goto`.
- `design_system.tokens` / recurring components, if a dry DS is in scope.

**Control descriptions:** Description/Caption come from the inventory (`controls[]`, filled in during source reading — typically in stage 3). Stage 4 only captures UI evidence (`ui_label`). Source×UI divergence is computed in the spec (section 2), not invented here.

**Default test path** (without stage 4): rules extracted in the inventory → spec section 6 → section 9 → tests in the new system ([characterization-tester](../../.claude/skills/characterization-tester/SKILL.md)). With stage 4: the controls table in section 2 may include `UI label`; without it, the column stays empty/`—` until backfill.

## What the menu crawl deliberately does not do

- Does not submit write forms in stages 0–1 (except login). Writing to the legacy system requires principle 6 + a human request.
- Does not replace the source inventory: jobs, batches and screens without a menu remain orphans to investigate.
- Does not decide `discard` / `redesign` triage — human gate.
- Does not generate one spec per node of the transitive closure.
- Does not generate migrations nor alter the shared schema.

## Relationship with the contracts

```
stages 0–1    →  visual evidence + density
stage 2       →  backlog order
stage 3       →  matrix + inventory + granularity criterion
stage 4       →  optional (detailed UI / replay)
test path     →  extracted rule → spec §6/§9 → new system
```

Process skill: [`.claude/skills/screen-crawler/`](../../.claude/skills/screen-crawler/SKILL.md).
