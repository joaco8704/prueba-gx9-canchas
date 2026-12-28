# convert.ia — architecture selection criteria

Support for deciding the `architecture` field (`fullstack` | `legacy-as-api-bff`) in the [spec](./template.md) frontmatter. **This is a human decision** — CLAUDE.md/AGENTS.md is explicit: the agent does not choose on its own, it only presents the signals below.

## The strategic question first

`legacy-as-api-bff` is not an intermediate step of the strangler fig — it is a permanent stop. In it, the legacy keeps running and owning that module's business logic forever; the new system only replaces the presentation layer on top. `fullstack` is the only path that ends in actual decommissioning of the legacy for that module.

Ask first: **does this module need to be decommissioned from the legacy someday, or can it live behind an API indefinitely?** Only after that do the tactical signals below make sense.

## Tactical signals

| Signal | Pulls toward `fullstack` | Pulls toward `legacy-as-api-bff` |
|---|---|---|
| `complexity.business` (spec frontmatter) | low/medium, rules already well mapped in section 6 | high, many interdependent rules still poorly documented — reimplementing is where the most subtle behavior is lost |
| Spec section 5 has deliberate behavior differences | yes — fullstack gives full control over the new behavior | no — behavior must stay identical to the legacy; api-bff is hostage to whatever the legacy already does |
| Module's strategic priority | high modernization priority, budget to reimplement | low priority, a quick UX gain is enough for now |

## Gates (they eliminate the option, not just weigh in)

- **Legacy object cannot be exposed as a service** (no service layer, no generated webservice) → `fullstack` only. Confirm technical feasibility before considering api-bff, not after.
- **Standalone local deployment without the legacy application engine embedded** (e.g. an Electron app running in isolation, with only a local copy of the legacy database, without the legacy backend/engine running alongside) → `fullstack` only. There is no legacy service to call; the only available substrate is the database, which is exactly what `fullstack` already tackles via principle 2 of AGENTS.md. See the synchronization note in section 7 of the template, for the (rare) case where this standalone also synchronizes with a central server.

## What this is not

- It is not a formula the agent applies on its own to fill in `architecture` in the spec. The signals above organize the conversation; whoever decides and signs off is a human (see "What NOT to do without explicit human confirmation" in `CLAUDE.md`/`AGENTS.md`).
- It is not a single test at the start of the project — the decision is per backlog item. Different modules of the same legacy can have different architectures, and the same module can even move from `legacy-as-api-bff` to `fullstack` in a future item, if the strategic priority changes.
