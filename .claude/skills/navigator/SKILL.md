---
name: convert-ia-navigator
description: Use at the start of any work on a project that follows convert.ia, or whenever it is unclear which conversion phase the project is in — "where do I start", "what phase are we in", "what to do now", "resuming the project after a while". Determines the phase by observing the artifacts that already exist in docs/ and in the tracker, without asking the user, and points to the next action and the matching skill/contract.
---

# Navigator — convert.ia

An active script for finding out which conversion phase the project is in and what to do next, by observing what already exists in the repo instead of asking. It is the entry point — read [`AGENTS.md`](../../../AGENTS.md) first if you haven't yet.

## When to use

- First contact with a project that has already run `npx github:fnevesgx/convert-ia bootstrap` (or has convert.ia's `CLAUDE.md`/`AGENTS.md` at the root).
- "Where do I start", "what phase are we in", "what to do on item X now".
- Resuming the project after a hiatus, to quickly recalibrate context.

## How to determine the phase

Check in this order — stop at the first signal that matches and act from there. Do not skip steps even if they seem obvious: a catalog with a single screen is still "discovery in progress", not "done".

| Observed signal | Current phase | Next action | Where |
|---|---|---|---|
| `docs/discovery/` only has the contracts (README, schemas) — no real catalog or inventory filled in | Discovery has not started | Determine whether there is a navigable staging environment | Staging → [`screen-crawler`](../screen-crawler/SKILL.md), stage 0. Source only → fill in the source inventory directly from the schema. If there is read access to the staging database/snapshot, [`db-snapshot`](../db-snapshot/SKILL.md) runs in parallel — optional/exception, but it avoids specs assuming a database structure that the source only hints at |
| Catalog and/or inventory have real records, but no cross-reference matrix filled in | Discovery in progress / Backlog has not started | Cross-reference screens × sources | [`docs/discovery/README.md`](../../../docs/discovery/README.md), "Cross-reference matrix" section |
| Matrix has `confirmed` rows, but `docs/specs/` only has `template.md` (no real `CONV-XXXX.md`) | Backlog ready / Refinement has not started | Granularity checkpoint + spec draft (full or light) | [`spec-generator`](../spec-generator/SKILL.md) |
| Specs exist with `status: draft` or `refined` | Refinement in progress | Complete the human sections (full) or the minimal ones (light); decide `architecture` on the full ones | [`docs/specs/architecture-criteria.md`](../../../docs/specs/architecture-criteria.md) |
| Specs exist with `status: approved`, but no project schedule baseline | Refinement done / Schedule has not started | Generate a baseline from the complexity recorded in the specs; gate: client approval | [`docs/schedule/README.md`](../../../docs/schedule/README.md) |
| Approved baseline exists, `approved` spec without a matching issue/ticket in the tracker | Schedule approved / Sprints has not started | Open the issue/ticket following the mapping | [`docs/sprints/README.md`](../../../docs/sprints/README.md) |
| Spec with an open issue — the spec's `status` stays frozen at `approved` on purpose, the tracker rules from here on | Execution (dev / code review / QA) | Before human QA, tests from the section 6 rules in the new system | [`characterization-tester`](../characterization-tester/SKILL.md) |
| Item closed in the tracker, but spec without `actual_h` filled in | Closure pending | Fill in spec section 11; the estimated × actual pair feeds calibration — forward it to convert.ia's central `history.csv` (this project has no local copy of it, on purpose) | Section 11 of the [spec template](../../../docs/specs/template.md) |

If no signal matches — project just created by the bootstrap, nothing filled in yet — start at the top: discovery.

## What this skill never does

- Does not decide triage, architecture or schedule approval on its own — it only identifies the phase and points to the right skill/contract for whoever decides.
- Does not advance a phase without the corresponding gate (schedule approval, QA approval, etc.) having actually happened, even if the artifacts look "ready enough".
- Does not invent a missing artifact to unblock the next phase — it flags the gap (e.g. "matrix exists but no row confirmed yet") instead of assuming.
- Does not read an ambiguous batch request ("all the specs") as a closed scope — the skill it points to must reconfirm ids/cuts before writing in bulk.
