# Design: canonical AGENTS.md, CLAUDE.md as an import

**Date:** 2026-09-20  
**Status:** approved (contracts/docs/skills)  
**Scope of this delivery:** moving content between the two convention files, cross-references and README. **No** convention rule changed.

## Problem

`README.md` claimed that `CLAUDE.md` was "identical to `AGENTS.md`". It was not: `AGENTS.md` was missing the database snapshot line in principle 2, lost in the 2026-08-03 delivery. The 2026-09-19 delivery had to be applied manually to both files — the second time the duplication exacted its toll.

What makes the drift dangerous is Claude Code's precedence rule:

| Repository has | Claude reads |
|---|---|
| `AGENTS.md`, no `CLAUDE.md` | `AGENTS.md` |
| `AGENTS.md` **and** `CLAUDE.md` | **only `CLAUDE.md`** |
| `CLAUDE.md` that imports `AGENTS.md` | `CLAUDE.md` + `AGENTS.md` via import |

The bootstrap copies both files, so every target project lands on the middle row: Claude Code reads the full file and ignores `AGENTS.md`. The drift silently degraded only those who use **Cursor, Codex and other agents** — exactly the audience `AGENTS.md` exists to serve. Nobody noticed because whoever maintains the framework uses Claude Code.

## Decision

1. **`AGENTS.md` is the canonical source.** It received the full content of `CLAUDE.md`, with the opening paragraph rewritten to explain the structure.
2. **`CLAUDE.md` contains one line:** `@AGENTS.md`. Zero duplicable content, hence zero possible drift.
3. **Cross-references point to `AGENTS.md`** (20 occurrences of "principle N of CLAUDE.md" in schemas, docs, skills and the CI gate). Where the text already cited both files together (`CLAUDE.md`/`AGENTS.md`), it was left as is — still correct.

## Why not delete CLAUDE.md

Claude Code reads `AGENTS.md` natively when no `CLAUDE.md` exists, which would make a single file sufficient — **except** in environments where that support is unavailable: Amazon Bedrock and other third-party providers, versions earlier than 2.1.277, `disableAllHooks`/`allowManagedHooksOnly`, `agents-md` plugin disabled. A good share of the framework's clients are corporate and fall precisely into those cases. `CLAUDE.md` with the import is what guarantees delivery of the conventions there.

## Non-negotiable rules

- **Edit `AGENTS.md`, never `CLAUDE.md`.** Any content written to `CLAUDE.md` becomes invisible to the other tools and reopens the hole this delivery closed.
- **Do not "simplify" by removing `CLAUDE.md`** — see the section above.
- **Do not reintroduce a copy of the content** in `CLAUDE.md` "for convenience".

## Changed contracts

- `AGENTS.md` — canonical content (was an outdated copy)
- `CLAUDE.md` — reduced to `@AGENTS.md`
- `README.md` — identity claim removed; "Structure" block and Status updated
- References: `docs/discovery/schemas/{decisions,cross-reference-matrix,source-inventory,db-snapshot}`, `docs/discovery/{crawl-strategy,db-snapshot-strategy}.md`, `docs/discovery/examples/db-snapshot.example.json`, `docs/specs/{architecture-criteria.md,examples/CONV-0001.md}`, `.claude/skills/{navigator,db-snapshot}`, `.github/workflows/destructive-migration-gate.yml`

## Out of scope

- `bin/convert-ia.js` — already copies both files; no code change needed.
- Changing any convention rule: this delivery moves content, it does not change the contract.
