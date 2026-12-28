# convert.ia — conventions for agents

**Canonical** file of conventions, read by AI agents (Claude Code, Cursor, Codex, etc.) in conversion projects that follow the convert.ia framework. It lives at the monorepo root, next to a `CLAUDE.md` that contains only `@AGENTS.md`.

**Always edit this file, never `CLAUDE.md`.** When Claude Code finds both at the root, it reads only `CLAUDE.md` — the import is what brings these conventions to it without duplicating content (and what delivers them where native `AGENTS.md` support doesn't exist: Bedrock and other providers, older versions, plugin disabled). The bootstrap copies both files to the target project.

## Where to start

Before touching code, determine which conversion phase this project is in — by observing what already exists in `docs/` and in the tracker, not by asking the user. Stop at the first signal that matches and act from there; do not skip steps even if they seem obvious.

| Observed signal | Current phase | Next action | Where |
|---|---|---|---|
| `docs/discovery/` only has the contracts (README, schemas) — no real catalog or inventory filled in | Discovery has not started | Determine whether there is a navigable staging environment | Staging → crawl skill, stage 0. Source only → fill in the source inventory directly from the schema |
| Catalog and/or inventory have real records, but no cross-reference matrix filled in | Discovery in progress / Backlog has not started | Cross-reference screens × sources | `docs/discovery/README.md`, "Cross-reference matrix" section |
| Matrix has `confirmed` rows, but `docs/specs/` only has `template.md` (no real `CONV-XXXX.md`) | Backlog ready / Refinement has not started | Generate a draft spec per confirmed row (with granularity checkpoint) | spec skill |
| Specs exist with `status: draft` or `refined` | Refinement in progress | Complete the human sections and decide `architecture` (full) or close the minimal sections (light) | `docs/specs/architecture-criteria.md` |
| Specs exist with `status: approved`, but no project schedule baseline | Refinement done / Schedule has not started | Generate the baseline from the complexity recorded in the specs; gate: client approval | `docs/schedule/README.md` |
| Approved baseline exists, spec `approved` with no matching issue/ticket in the tracker | Schedule approved / Sprints have not started | Open the issue/ticket following the mapping | `docs/sprints/README.md` |
| Spec with an open issue — the spec's `status` stays frozen at `approved` on purpose, the tracker rules from here on | Execution (dev / code review / QA) | Before human QA, generate/run tests from the section 6 rules in the new system | characterization skill |
| Item closed in the tracker, but spec without `actual_h` filled in | Closure pending | Fill in section 11 of the spec; the estimated×actual pair feeds calibration — forward it to the central convert.ia `history.csv` (this project has no local copy of it, on purpose) | Section 11 of the spec template |

If no signal matches — newly created project, nothing filled in yet — start from the top: discovery. If using Claude Code, the `navigator` skill (`.claude/skills/navigator/SKILL.md`) runs this same routine on demand.

## Non-negotiable principles

1. **The legacy code is the absolute truth of the system.** In case of conflict between what the documentation says and what the source does, the source wins. Business rules not documented in a spec must be extracted from the code before any conversion.

2. **The database is reused, not recreated.** Legacy and new system share the same database throughout the coexistence phase.
   - **Never generate a migration with `dropColumn`, `renameColumn`, `dropTable` or `renameTable`** while the legacy is still in production reading/writing those tables. Schema changes are always additive (expand/contract): add a column, never remove or rename the old one.
   - Respect the conventions inherited from the legacy: default values (empty/zero/minimum date) instead of `NULL`, referential integrity enforced in the application and not necessarily in the database. Do not assume a missing FK is an error — it may be deliberate.
   - Before writing to any shared table, check whether legacy programs (jobs, triggers, other objects) also write to it — business rules must hold on both sides during coexistence.
   - The real physical schema (columns, defaults, FKs, triggers) often diverges from what the code suggests — confirm with a database snapshot by introspection (optional/exception) before assuming a convention or relationship. See `docs/discovery/db-snapshot-strategy.md`.

3. **Every conversion task starts from a spec, not from a loose description.** Before implementing an item, locate the corresponding spec in `docs/specs/` (or wherever the project stores them) and read: current behavior (section 2), triage decision (section 4), expected behavior (section 5) and acceptance criteria (section 8). Light spec: see `docs/specs/template-light.md`. If the spec does not exist or has `status: draft`, flag it before coding — do not infer requirements.

4. **Tests are born from the extracted rules, not from live replay.** The default path: section 6 rules of the spec → cases in section 9 → automated tests in the **new system**. Live replay on the legacy (`replay_cases` / crawl stage 4) is **optional/exception** — only when the human asks and the environment is proven safe. Never invent `legacy_output`. The legacy code remains the truth of the rules; UI→golden master capture is not a prerequisite.

5. **Behavior differences from the legacy are only valid if listed in section 5 of the spec** ("Expected behavior — post-conversion"). Any divergence not listed there is a bug, not a spontaneous improvement.

6. **Environment identity before any write.** Before a login with write access, form submit, replay or any mutation on the legacy, confirm the environment identity by **evidence in the UI** (footer, banner, build, title), not just the URL hostname. Production label / absence of a staging mark → stop. See also crawl stage 0.

## Expected workflow

1. Read the item's spec (plan mode before coding).
2. Implement respecting the principles above.
3. Generate unit and interface tests from the section 6 rules / section 9 scenarios, in the new system's stack.
4. Make clear in the PR/commit which spec (`spec_id`) is being implemented.

## What NOT to do without explicit human confirmation

- Alter the schema destructively (drop/rename) before the formal decommissioning of the legacy.
- Decide on your own between fullstack vs. legacy-as-API + BFF architecture — that decision is recorded in the spec frontmatter (`architecture`), not inferred by the agent. Supporting criteria for the conversation with the human: `docs/specs/architecture-criteria.md`.
- Mark a triage item as `discard` — that decision requires validation with the business users (see section 4 of the spec).
- Generate specs in batch, expand the transitive closure to another product surface, or any mass external action — **reconfirm the scope** with the human immediately beforehand (number of items, ids, what is left out), even if the previous message seems broad ("all the specs"). When decisions have a calibrated `score`, present the list **ordered by uncertainty** (most ambiguous first) — the score orders the queue, it never waives the gate.
- Capture `replay_cases` / write replay on the legacy — only on explicit request + environment identity check (principle 6).

## GeneXus stack

If the legacy is GeneXus: mandatory checklist at the start (KB version/branch aligned with the crawled environment) in `docs/discovery/genexus-notes.md`.

The KB shows the intent; the **generated code** (`.cs`/`.java` of the environment) shows the real behavior — in case of divergence, the generated code wins. Read the KB first and open the generated code only for the object under analysis and only when in doubt (automatic referential integrity, formulas, rule firing order, implicit generator behavior). Rules marked `doubtful` or `suspected_dead_code` go to the spec's pending validations (section 6.1), not to implementation. Details in the "KB × generated code" section of the notes.

## References

- Spec template (full): `docs/specs/template.md`
- Spec template (light): `docs/specs/template-light.md`
- Architecture choice criteria (fullstack vs. legacy-as-api-bff): `docs/specs/architecture-criteria.md`
- Discovery contracts: `docs/discovery/README.md`
- Typed decisions (confidence, granularity, triage, divergence): `docs/discovery/schemas/decisions.schema.json`
- Cross-reference matrix (machine form, `confidence_threshold`): `docs/discovery/schemas/cross-reference-matrix.schema.json`
- Screen crawl strategy: `docs/discovery/crawl-strategy.md`
- GeneXus notes (KB/branch/src, KB × generated code, rule assessment): `docs/discovery/genexus-notes.md`
- Navigation skill (where to start / which phase we are in): `.claude/skills/navigator/SKILL.md`
- Crawl skill (process): `.claude/skills/screen-crawler/SKILL.md`
- Spec skill: `.claude/skills/spec-generator/SKILL.md`
- Characterization skill (rule → test in the new system): `.claude/skills/characterization-tester/SKILL.md`
- Schedule contract: `docs/schedule/README.md`
- Sprints contract (spec → issue tracker mapping): `docs/sprints/README.md`
- Diagrams of the full process: `docs/diagrams/README.md`
