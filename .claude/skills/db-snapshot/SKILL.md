---
name: convert-ia-db-snapshot
description: Use when the user asks to capture, photograph, or introspect the legacy database schema for convert.ia discovery — physical columns, defaults, foreign keys, indexes, triggers — before assuming a relationship or a NULL/default convention that the source code only implies.
---

# Database snapshot — convert.ia

Guides the read-only introspection capture of the legacy database's real physical schema. It is the fourth input of the discovery phase, in parallel with the screen catalog and the source inventory — it cross-references the inventory by table name.

Target contract: [`docs/discovery/schemas/db-snapshot.schema.json`](../../../docs/discovery/schemas/db-snapshot.schema.json). Full process: [`docs/discovery/db-snapshot-strategy.md`](../../../docs/discovery/db-snapshot-strategy.md).

## When to use

- "Snapshot the database", "capture the legacy schema", "see how the tables really are"
- Need to confirm whether an FK suggested by the code is a physical constraint or just a convention
- Investigate triggers/jobs that write to a shared table before deciding a rule in the spec (section 7)

## When NOT to use

- Request to extract or export data (rows/records) — that is data migration, out of discovery scope
- Request to change the schema (even additively) — discovery only reads; a schema change is an implementation decision, with a human gate (principle 2 of `AGENTS.md`)
- There is no source inventory yet citing any table — capturing loose tables with no link to an object prioritizes nothing; start with the inventory

## Principles

1. **Staging or snapshot. Never production.** Identity confirmed by evidence from the server/instance itself (logical name, confirmation with the DBA), not just by the connection string — principle 6 of `AGENTS.md`.
2. **Read-only, always.** Every query is catalog introspection (`INFORMATION_SCHEMA`, `sys.*`, `pg_catalog`, DDL export) or `SELECT COUNT(*)` for an approximate count — never a write, never sampling sensitive data beyond what is needed to confirm a convention.
3. **Scope comes from the inventory.** Capture the tables already cited in `source-inventory.objects[].tables[]`; a relevant table with no matching object becomes an orphan to investigate, same treatment as the cross-reference matrix.
4. **Never invent** a trigger/procedure summary — read the real body. Never mark `enforced_in_db: true` without the physical constraint existing in the catalog.
5. **Physical source beats code assumptions** when they diverge (e.g. FK suggested by a column name but with no constraint) — record the divergence in `observed_conventions`, do not silence it.

## Pipeline (checklist)

```
- [ ] 0 Environment identity confirmed (server/instance, not just connection string)
- [ ] 1 Scope defined from the source inventory's tables
- [ ] 2 Per-table introspection: columns, PK, FKs, indexes, triggers, approx_rows
- [ ] 3 Observed conventions recorded (defaults instead of NULL, flags disguised as a type, etc.)
- [ ] 4 Orphans flagged (relevant table with no object in the inventory, or a trigger that no inventory object explains)
```

## Common mistakes

| Deviation | Fix |
|---|---|
| Trusting only the hostname/connection string for environment identity | Confirm the instance's logical name with whoever administers the database |
| Running `UPDATE`/`INSERT` "just to test" during the capture | Never — introspection is always read-only |
| Marking an FK as `enforced_in_db: true` because the column name suggests a relationship | Only `true` with a physical constraint confirmed in the catalog |
| Inventing a trigger's summary without reading the body | Read the real body; if not possible, leave `summary` generic and flag the limitation |
| Snapshotting the whole database at once, with no link to the inventory | Scope = tables already cited in the inventory; widen only on request |
| Treating `approx_rows` as data extraction | It is just a count for sizing/risk — never read or export records |

## After this skill

- Divergence between an FK suggested by the code and the absence of a physical constraint, or a trigger that writes to a shared table → note in `observed_conventions` and, when it affects a backlog item, section 7 (`Data`) of the spec via [`spec-generator`](../spec-generator/SKILL.md).
- Table with no matching object in the inventory → treat as an orphan in the [cross-reference matrix](../../../docs/discovery/README.md).
