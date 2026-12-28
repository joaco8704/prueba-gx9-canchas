# convert.ia — sprints phase artifact contract

Bridge between the approved baseline ([`docs/schedule/`](../schedule/README.md)) and the execution cycle (diagram 2 in [`docs/diagrams/README.md`](../diagrams/README.md): dev → code review → QA → deploy). It is the first framework artifact that lives **outside the repo** — GitHub Issues or Jira — so the contract here is the semantic mapping and the gate, not live local data.

## Gate

No issue/ticket is created for a spec whose `status` is not `approved`. Schedule approval (section 3 of [`docs/schedule/README.md`](../schedule/README.md)) is the gate that releases this phase — without approval, no item becomes a sprint.

## Principle: from here on, the tracker is in charge

The spec's `status` frontmatter **freezes at `approved`** when the issue/ticket is opened. From opening until closure (`in-dev`, `in-qa`), the source of truth becomes the tracker — board, labels, workflow — not the spec file. The value only returns to the frontmatter at item closure (spec section 11, together with `actual_h`).

This is a deliberate simplicity choice: no webhook or live synchronization between tracker and git. The cost is that the spec, looked at in isolation during execution, shows an outdated status (`approved` even with the item in QA) — this is expected; whoever wants live status looks at the tracker, not the repo.

## Semantic mapping

| Concept | Spec (frontmatter) | GitHub Issues | Jira |
|---|---|---|---|
| Tracking identifier | `id` (`CONV-XXXX`) | prefix in the title (`[CONV-0001] ...`) + body linking the spec path | custom field `spec_id` (or label) + description linking the spec path |
| Sprint/cycle | baseline: `estimated_sprints` (aggregate, not per item) | Milestone | native Sprint field |
| Execution status | `status`, frozen at `approved` (see principle above) | project board column / status label | workflow status (To Do / In Progress / In Review / QA / Done) |
| Triage/architecture/complexity signaling | frontmatter | labels (`triage:convert`, `architecture:fullstack`, …) — optional, useful for board filtering | labels or custom fields — optional |
| Item body | spec sections 1 (context) and 8 (acceptance criteria) | markdown body | description |
| Closure | section 11 (`actual_h`, lessons learned) | issue closed on PR merge — **closing the issue does not fill in `actual_h` by itself**: it is execution time, not open→closed calendar time; filling it in is manual (or from a separate time-tracking tool) | ticket moved to Done — same caveat |

## Sprint item schema (light mirror, optional)

[`schemas/sprint-item.schema.json`](./schemas/sprint-item.schema.json) — [`examples/sprint-item.example.json`](./examples/sprint-item.example.json), continuing the common thread of [`CONV-0001`](../specs/examples/CONV-0001.md).

Keeping this mirror locally is **not mandatory** — it exists for when the project wants aggregation/reporting without hitting the tracker API all the time. The source of truth remains the tracker, never this file; if they diverge, the tracker wins.

## How this connects to neighboring phases

- **Input:** approved baseline (`docs/schedule/`) — one row per `spec_id`, spec with `status: approved`.
- **Output:** issue/ticket opened, starting the execution cycle — AI-assisted dev, code review (gate: tech lead), QA (gate: business users), deploy.
- **Closure:** `actual_h` + spec section 11 feed [`docs/schedule/history.csv`](../schedule/README.md) — the calibration of the next schedule.
