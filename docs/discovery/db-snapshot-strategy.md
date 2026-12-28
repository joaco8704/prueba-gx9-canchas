# convert.ia — database snapshot

How to get to the [database snapshot](./schemas/db-snapshot.schema.json): the real physical schema of the legacy database, obtained by **introspection** (catalog views / `INFORMATION_SCHEMA` / exported DDL), not by reading application code. It is the fourth input of the discovery phase — it runs in parallel with the screen catalog and the source inventory, and cross-references both by table name.

> **Environment:** never production. Staging or snapshot. Identity confirmed by evidence from the server/instance itself (logical name, confirmation with the DBA), not just the connection string — see principle 6 of `AGENTS.md`. Capture is **read-only**: no query in this phase writes to the database.

## Why this matters (and why it is not redundant with the inventory)

The source inventory (`source-inventory.objects[].tables[]`) records **which tables** a legacy object touches — discovered by reading code. The database snapshot records **what those tables actually are today** — discovered by reading the DBMS catalog. The two often diverge:

- Code maps a logical scenario (e.g. "ORDCODE is an FK to CUSTOMER") that never became a physical constraint — common in legacy systems, where referential integrity is guaranteed in the application (principle 2 of `AGENTS.md`), not in the database.
- Physical defaults (`'19000101'`, `''`, `0`) confirm or correct the convention that a rule extracted from code only describes by inference.
- Physical triggers write to shared tables without any inventory object "calling" it — they only show up in the snapshot, never in reading application source.
- Columns exist in the database with no apparent use in any object read — candidates for dead code or for objects not yet mapped in the inventory.

Without the snapshot, specs inherit assumptions about the database instead of facts.

## Process (read capture, no stages)

Unlike the screen crawl, database capture has no sequence of stages — it is a single read-only introspection pass. The real work is in **deciding the scope** (which tables) and in **not inventing** what introspection did not return.

1. **Environment gate.** Confirm with evidence from the server itself (logical instance name, human confirmation with DBA/infra) that the connection points to staging/snapshot, never production. If ambiguous → stop and ask.
2. **Define scope.** Start from the tables already cited in `source-inventory.objects[].tables[]` (all captured so far) — the snapshot normally does not need to cover the whole database, only what discovery has already touched. Tables found in the snapshot with no matching object in the inventory become orphan candidates (same logic as "objects without a screen" in the cross-reference matrix).
3. **Read-only introspection**, per table in scope:
   - columns: name, physical type, nullability, default, primary key
   - physical foreign keys (constraint) — and, when the code suggests an FK that is not `enforced_in_db`, record that explicitly instead of omitting it
   - indexes
   - triggers — name, event, and a summary of what the body does (read, never invented)
   - approximate row count (volume/risk signal, not accounting precision)
4. **Record observed conventions** per table: values used instead of `NULL`, columns with a meaning the physical type does not express (e.g. `char(1)` as a flag), redundancies. This feeds section 7 ("Data") of the spec directly.
5. **Cross-reference with the inventory**: no edit to the inventory is needed — the cross-reference is implicit by table name. If the snapshot finds a trigger or a relevant table that no inventory object touches, flag it as an orphan for investigation (same treatment as "objects without a screen" in the matrix).

## What the database snapshot deliberately does not do

- Does not write, not even to a log or staging table — introspection is always read-only.
- Does not decide `enforced_in_db: true` by assumption — only when the physical constraint exists in the catalog.
- Does not replace the source inventory: business rules still come from the code (principle 1 of `AGENTS.md`); the snapshot only documents the physical structure.
- Does not generate migrations nor suggest schema changes — it is discovery, not execution (see principle 2: changes to the shared schema require explicit human confirmation).
- Does not infer data volume by sampling specific rows beyond the approximate count — it is not data extraction, it is a snapshot of structure.

## Relationship with the contracts

```
source inventory         →  which tables the code touches (per object)
database snapshot        →  what those tables really are (columns, FKs, triggers, conventions)
cross-reference (implicit) →  table name; divergences become a note in observed_conventions
spec section 7 (Data)    →  consumes both: legacy name → new model mapping + inherited conventions
```

## Files

- [`schemas/db-snapshot.schema.json`](./schemas/db-snapshot.schema.json) — the artifact's contract.
- [`examples/db-snapshot.example.json`](./examples/db-snapshot.example.json) — complete valid document, cross-referencing the source inventory example (`SALESORDER`, `SALESORDERITEM`, `INVOICE`).
