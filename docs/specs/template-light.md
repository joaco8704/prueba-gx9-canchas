# convert.ia — light spec template

Reduced tier for transitive-closure satellites and small items that don't deserve the 11 sections of the [full spec](./template.md). Same `CONV-XXXX` `id`, same status and tracker flow.

**When to use:** an object needed to convert the parent screen, with no product surface of its own, or a low-impact auxiliary registry already grouped at the human checkpoint of the [`spec-generator`](../../.claude/skills/spec-generator/SKILL.md).

**When NOT to use:** a first-line backlog item (P1/critical flow) — that is [`template.md`](./template.md).

---

```yaml
---
id: CONV-0000
title: ""
system: ""
tier: light                     # full | light — full uses template.md
origin:
  screens: []                   # often empty; inherits context from the parent
  programs: []
  rules: []
parent_screen: ""               # CONV-XXXX or SCR-XXXX id of the anchor spec/screen
triage: convert                 # convert | discard | redesign
architecture: fullstack         # inherited from the parent, unless a human decides otherwise
complexity:
  screen: low
  business: low
  data: low
estimate_h: 0
actual_h: null
dependencies: []                # typically includes the parent_screen
status: draft                   # draft | refined | approved | … (same rules as the full spec)
---
```

## 1. Why it exists (and relation to the parent)

*One or two sentences: what this satellite does and why it is not just embedded in the `parent_screen` spec.*

## 2. Current behavior — the code's truth

*What the object does today, extracted from the source. No opinion.*

### Controls (source × UI)

*Same table as the [full spec](./template.md). Fill in from `controls[]` + `ui_label` when they exist; do not invent. `Divergence` = `yes` only if both exist and differ (whitespace/case normalized).*

| Technical name | Description (source) | UI label | Type | Divergence |
|---|---|---|---|---|
| *…* | *…* | *—* | *…* | *—* |

## 6. Business rules

| ID | Rule | Origin | Decision |
|----|------|--------|----------|
| BR-01 | *description* | *object* | keep / adjust / remove |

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

## 8. Acceptance criteria

- [ ] *Verifiable criterion*
- [ ] *Labels match «UI label» (if stage 4 exists) or «Description (source)» — unless a deliberate difference is inherited/noted from the parent*
- [ ] *…*

## 9. Tests

*Scenarios derived from the rules in section 6, automated in the new system. Does not require `replay_cases`.*

| Scenario | Input / condition | Expected result | Rule |
|----------|-------------------|-----------------|------|
| TC-01 | *…* | *…* | BR-01 |

## 10. Out of scope

*What stays in the parent or in another item.*

## 11. Closure record

*`actual_h` + deviations — same calibration as the full spec.*

---

Sections 3, 4, 5 and 7 of the full spec are implicit: account/triage/expected behavior/data **inherit from the `parent_screen`**, unless explicitly noted here. If you really need to diverge (different triage, own schema), promote the item to [`template.md`](./template.md).
