# convert.ia — mandatory notes for GeneXus legacy

GeneXus-specific checklist and shortcuts. It does not replace the general discovery contracts; it closes two gaps: the MCP's "default" KB not being the one for the crawled environment, and the KB not showing everything the generated code does.

## Before reading any source (mandatory)

Copy and check off at the start of every project (and when resuming after switching KB/environment):

```
- [ ] UI environment confirmed (staging/snapshot) — identity on screen, not just the URL
- [ ] KB version/branch aligned with that environment (name + evidence)
- [ ] MCP / tool pointing to that same KB — not the "active by default" one
- [ ] Path to the environment's generated code located (<Environment>/src or the project's equivalent)
```

**Why:** GeneXus KBs have multiple versions/branches. The one active in the MCP is often **not** the one serving the crawled staging environment. Specs written against the wrong branch look correct until the real behavior diverges.

Record in the inventory or the project's discovery README: `kb`, `version/branch`, `UI environment`, `generated src path`, `confirmation date`.

## How to read source with less friction

1. **Prefer diff/reading of the generated code per environment** (`<Environment>/src` — `.cs`, `.java` or the generator's equivalent — or an equivalent structure in the monorepo) when the goal is what actually runs in that deploy — it is usually faster and more aligned with the UI than just the object via MCP.
2. **MCP** remains useful for navigating the KB, listing objects, properties and relations — but only after the checklist above.
3. In a conflict between an old XML export, MCP on the wrong branch and the environment's `src`: **the `src` of the environment the UI uses wins** for behavior; then align the inventory/MCP.

## KB × generated code — where each rule comes from

Principle 1 of `AGENTS.md` applied to GeneXus: "the code" is two layers.

- **KB** — shows the **intent**: transactions, procedures, web panels, declared rules.
- **Generated code** (`.cs`, `.java`… in `<Environment>/src`) — shows the **real behavior**, including what the KB does not make explicit.

**When they diverge, the generated code wins** (from the right environment — see the checklist above). The divergence is recorded in the spec, not resolved silently.

### Reading order

1. Read the KB objects related to the item first.
2. Open the generated code **only for the object under analysis**, and only when there is doubt about the real behavior. Typical cases:
   - automatic referential integrity (FK validation, cascading delete/update);
   - inline, vertical or horizontal formulas;
   - rule firing order (`on insert`, `on update`, `on delete`, `after confirm`, `after trn` etc.);
   - implicit generator behaviors that do not appear in the KB.
3. **Never** read the generated code of the whole system or of objects outside the item's scope (context savings — the transitive closure already says which objects matter).
4. Use the navigation flow and the screen catalog to confirm on which screen and at which moment the rule manifests.
5. Do not copy generated code into the spec/inventory: reference file and method (`source_ref`, `generated_code_confirmation`).

### Assessment of each extracted rule

Field `assessment` in `extracted_rules[]` of the [source inventory](./schemas/source-inventory.schema.json):

| `assessment` | When | Goes to |
|---|---|---|
| `confirmed` | Understood in the KB and, when necessary, confirmed in the generated code | Spec section 6 → tests (section 9) |
| `doubtful` | Ambiguous behavior, unexplained KB × generated divergence, or depends on real data to understand | Spec pending validations (6.1) |
| `suspected_dead_code` | No known flow, screen or call triggers it | Spec pending validations (6.1) |

Rules:

- **Keep going without blocking:** proceed with the confirmed ones; do not stop the extraction/spec to ask about every doubt.
- Doubtful and suspected-dead-code rules **do not** go to implementation nor become tests — they stay in the pending validations.
- **Do not invent a rule to fill a gap.** If it is not clear, it is `doubtful`.
- Suspected dead code is **not** `triage: discard` — discarding still requires validation with the business users (`AGENTS.md`).
- If the lack of a doubtful rule prevents implementing the item, the spec records the **blocker** and which rule needs to be validated (it does not move up to `approved` with an open blocker).

### Validation of pending items (human gate)

Pending items are not validated one by one: they are **consolidated per sprint or per module** and validated at once by the business users / business owner. An approved rule becomes `confirmed` (inventory + spec section 6) and the item goes back to the queue; a rejected rule leaves the pending list with the decision noted.

## Transitive closure in GeneXus objects

Shared procedures (`PCheckPermission`, logs, etc.) appear in dozens of screens. This does **not** generate one spec per occurrence — see granularity in stage 3 of [`crawl-strategy.md`](./crawl-strategy.md) and in [`spec-generator`](../../.claude/skills/spec-generator/SKILL.md).
