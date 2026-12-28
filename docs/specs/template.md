# convert.ia — per-item spec template (full)

This is the output contract of the **refinement** phase and the input contract of the **development** phase. One spec per **first-line** backlog item. The YAML frontmatter is the machine-readable part — it lets agents consume the spec in loop mode and feeds the estimated × actual calibration. The prose sections are the human-readable part.

Transitive-closure satellites and small items: use [`template-light.md`](./template-light.md) (`tier: light`).

Filling convention: replace the italic text; remove non-applicable sections only if you record the reason in the frontmatter — never drop them silently.

---

```yaml
---
id: CONV-0000
title: ""
system: ""                      # originating system/module
tier: full                      # full | light — light uses template-light.md
origin:
  screens: []                   # ids from the screen catalog (discovery)
  programs: []                  # legacy objects/sources (e.g. GeneXus KB objects)
  rules: []                     # ids from the screen × program × rule matrix
triage: convert                 # convert | discard | redesign
architecture: fullstack         # fullstack | legacy-as-api-bff — supporting criteria: ./architecture-criteria.md (human decision, the agent does not infer)
design_system_ref: ""           # link (Figma, published site) or path to an exported HTML — modernized design reference, an input external to discovery
complexity:
  screen: medium                # low | medium | high
  business: medium              # low | medium | high
  data: low                     # low | medium | high
estimate_h: 0
actual_h: null                  # fill in at closure
dependencies: []                # ids of other items (CONV-XXXX)
status: draft                   # draft | refined | approved | in-dev | in-qa | done — from 'approved' on the tracker is in charge (docs/sprints/README.md); this field is only updated again at closure
---
```

## 1. Context and goal

*What this item delivers when done and why it exists. Two or three sentences, business language.*

## 2. Current behavior — the code's truth

*What the legacy does today, extracted from the sources and the crawler. Screen flow (reference the ids in the navigation graph), programs involved and observable behavior. No opinion here: it is what the code says.*

### Controls (source × UI)

*One row per relevant control. `Description (source)` = Description/Caption from the inventory (`controls[]`) — never invent. `UI label` = `ui_label` from the catalog (stage 4); if there is no rich catalog yet, use `—`. `Divergence` = `yes` only when **both** exist and differ after normalizing whitespace and case; otherwise `no` (or `—` if one of the sides is missing).*

| Technical name | Description (source) | UI label | Type | Divergence |
|---|---|---|---|---|
| *OrdCustomerId* | *Customer* | *Customer Code* | *edit* | *yes* |

## 3. Business user account

*The human complement: exceptions only those who operate the system know, real cases, usage workarounds, what nobody documented. It is what separates converting the system from converting its bugs along with it.*

## 4. Triage decision

*Justification for the value chosen in the frontmatter (`convert`, `discard` or `redesign`). If `redesign`, describe the new behavior and the reason. If `discard`, record the evidence (dead rule, unused functionality).*

## 5. Expected behavior — post-conversion

*What changes and what stays. Components of the modernized design system applied to the screens — see `design_system_ref` in the frontmatter (link or exported HTML; do not confuse it with the screen catalog's `design_system.tokens`, which is the bare discovery of what the **legacy** uses today, not the target). Deliberate differences from the legacy must be listed here — any difference not listed is a bug.*

## 6. Business rules

*Only `confirmed` rules (see 6.1 for the others). In GeneXus, `Origin` cites the KB object and, when confirmation was needed, the generated code file/method.*

| ID | Rule | Origin | Decision |
|----|------|--------|----------|
| BR-01 | *rule description* | *source (program) or account* | keep / adjust / remove |

### 6.1 Pending validations

*Rules with `assessment` `doubtful` or `suspected_dead_code` in the inventory. They do **not** go to implementation or to section 9 — they are validated in batches per sprint/module by the business users (see [`genexus-notes.md`](../discovery/genexus-notes.md)). If any of them blocks the item, say which one here. Empty = no pending validations.*

| ID | Rule | Assessment | Reason | What needs to be confirmed | Blocks the item? |
|----|------|------------|--------|----------------------------|------------------|
| BR-P01 | *…* | doubtful / suspected dead code | *…* | *…* | yes / no |

### 6.2 Declared source × generated code divergences

*Only for stacks with a generator (GeneXus: KB × the environment's `.cs`/`.java`). One row per divergence; the adopted behavior is that of the generated code (principle 1). Not applicable → write “n/a”.*

| Rule | Declared source (KB) | Generated code (file / method) | Adopted behavior |
|------|----------------------|--------------------------------|------------------|
| BR-01 | *…* | *…* | *that of the generated code* |

## 7. Data

*convert.ia premise: the existing database is reused — legacy and new system share the same database during coexistence; new structure only in justified exceptions. When a [database snapshot](../discovery/schemas/db-snapshot.schema.json) exists for this item's tables, it is the source of columns/types/defaults/FKs/triggers for this section — the physical source wins over code assumptions when they diverge. Document here:*

- *Tables and fields involved, with the legacy name → new system model mapping.*
- *Inherited conventions the new system must respect (e.g. empty/zero values instead of NULL, referential integrity enforced in the application rather than in the database, redundancies and materialized formulas).*
- *Who else writes to these tables while the legacy is alive (programs, jobs, triggers) and the business rules that must hold on both sides in that period.*
- *Required schema changes — always additive and backward-compatible with the legacy (expand/contract): no rename or drop before decommissioning; model refactoring is a post-conversion project.*
- *Rare case — topology with synchronization: if this item runs on a standalone installation that synchronizes with a central server (offline-first mobile app pattern), document here the asynchronous write conflict resolution strategy (last-write-wins, operation queue, manual merge). The conventions above cover simultaneous concurrent writers; asynchronous synchronization is a separate problem.*

## 8. Acceptance criteria

- [ ] *Criterion verifiable by the business users in QA*
- [ ] *Displayed labels match the «UI label» column of section 2 when a stage 4 capture exists; where only «Description (source)» exists, the new system's label preserves that description (unless a deliberate difference is listed in section 5)*
- [ ] *…*

## 9. Characterization tests

*Default path: scenarios derived from the rules in section 6, automated in the **new system**. The truth of the rule came from the legacy code (section 2/6); running the test does not require live replay. If `replay_cases` exist in the catalog (exception / stage 4), they may enrich the table — never invent `legacy_output`.*

| Scenario | Steps / input | Expected result | Rule covered | Origin |
|----------|---------------|-----------------|--------------|--------|
| TC-01 | *…* | *…* | BR-01 | rule / replay |

## 10. Out of scope

*What is explicitly not part of this item, to protect the estimate.*

## 11. Closure record

*Filled in on completion: `actual_h` in the frontmatter, deviations from the estimate and why, lessons learned. This section feeds the schedule and budget calibration of future projects — it is the framework learning from itself.*
