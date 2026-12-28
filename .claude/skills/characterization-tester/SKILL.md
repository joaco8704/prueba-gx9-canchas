---
name: convert-ia-characterization-tester
description: Use when the user asks to generate or run characterization tests for a converted convert.ia item, derive tests from spec business rules for the new system, optionally consume replay_cases, or classify a divergence between new and legacy behavior — before marking any item as ready for QA.
---

# Characterization tests — convert.ia

Generates and runs tests in the **new system** from the section 6 rules / section 9 scenarios of the spec. The legacy code is the truth of the rules; **live replay is not the default path**.

Contracts: spec ([`template.md`](../../../docs/specs/template.md) or [`template-light.md`](../../../docs/specs/template-light.md), sections 5, 6, 9) and, if present, optional `replay_cases` in the catalog.

## When to use

- "Generate/run characterization tests for CONV-XXXX", "cover the spec's BRs", "validate parity"
- Spec with section 6 filled in (rules with decision `keep` / `adjust`)
- New×legacy divergence to classify (section 5 vs bug)

## When NOT to use

- Spec missing or section 6 empty → flag it; extract rules from the source first
- Request to write to legacy in production / environment without clear identity → refuse
- Requiring `replay_cases` to unblock tests → **no**; the default path is rule → test in the new system

## Principles

1. **Extracted rule → test in the new system.** Behavioral oracle = section 6 (+ section 5 for deliberate divergences).
2. **Live replay is the exception.** Only with a human request + environment identity check in the UI. Never invent `legacy_output`.
3. **A divergence is only valid if listed in section 5.** Not listed = bug (or misextracted rule — go back to the source).
4. **Test failed ≠ test wrong.** Do not adjust an assertion to make it pass.
5. **A green suite releases to human QA**, not to production.
6. Navigation in legacy (if there is a replay exception): menu/session, not just `goto`.

## Pipeline (checklist)

```
- [ ] 1 Read spec §5, §6, §9 (+ catalog only if there are real replay_cases)
- [ ] 2 One test per testable scenario/rule in the new system's stack
- [ ] 3 Run the suite
- [ ] 4 Classify divergences (section 5 · bug · misextracted rule)
- [ ] 5 Report: green → human QA · red → back to dev
```

### 1 — Locate

1. Frontmatter `origin` + sections 6 and 9.
2. For each BR with decision `keep`/`adjust`, there must be a scenario in §9 or the skill proposes one (without inventing replay output).
3. `replay_cases` present and truly captured → may enrich assertions; absent → proceed with the rules only.

### 2 — Generate

1. One test per `TC-*` / BR, name referencing `spec_id` + id.
2. Assertions on the new system's behavior (data, messages, navigation), respecting the differences in section 5.
3. Prefer the mature tooling of the new stack (unit/integration/e2e).

### 3–4 — Run / classify

Typed values in [`decisions.schema.json`](../../../docs/discovery/schemas/decisions.schema.json) (`$defs.divergence_classification`):

| Situation | Action | `divergence_classification` |
|---|---|---|
| Divergence listed in section 5 | Test expects the new behavior | `listed_in_section5` |
| Divergence not listed | Bug → back to dev with diff | `bug` |
| Rule in §6 does not match the source | Fix the extraction / spec — source wins | `misextracted_rule` |
| Request to re-capture in legacy | Environment identity in the UI; menu/session; update the catalog only with a real capture | — |

`listed_in_section5` **is not a judgment call**: it is a deterministic lookup in section 5 of the spec. If the divergence is not written there, no score makes it deliberate — it is `bug` or `misextracted_rule`. The score only helps tell those two apart.

### 5 — Report

Per `spec_id`: scenarios, greens, deliberate divergences, bugs. The skill reports; a human moves the status.

## What this skill never does

- Does not invent `legacy_output` nor require stage 4 to get started.
- Does not edit section 5 to legalize a divergence.
- Does not mark `done` nor cutover.
- Does not write to legacy without a request + environment identity.

## Common mistakes

| Deviation | Fix |
|---|---|
| Blocking tests for lack of `replay_cases` | Derive from section 6 |
| Adjusting the test until it passes | Bug or section 5 — not the assertion |
| Replay with `goto` / production | Menu/session; identity in the UI |
| Comparing screenshots pixel by pixel | Behavior; the new DS changes pixels on purpose |

## After this skill

- Green suite → business users' QA
- Item closed → `actual_h` + §11 → schedule calibration
