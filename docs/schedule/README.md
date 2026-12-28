# convert.ia — schedule and budget

This is the output contract of the **schedule and budget** phase and the client approval gate before the sprints begin. It consumes the `complexity` already recorded in the frontmatter of each [spec](../specs/template.md) and returns an hours baseline per item, aggregable into a schedule.

The complexity scale is not born arbitrary: it starts as a reference table (below) calibrated by the judgment of people who have run similar projects, and is recalibrated with each completed project using the real `actual_h` — see the calibration section at the end.

---

## 1. Reference table (starting point — recalibrate per project)

Hours per combination of screen × business × data complexity. These numbers are an example starting point, not a truth — the first action in each new project is to adjust this table using the experience accumulated in `docs/schedule/history.csv` (see section 4).

| Screen | Business | Data | Hours (dev) | Hours (QA/characterization) |
|--------|----------|------|-------------|------------------------------|
| low | low | low | 4 | 2 |
| low | medium | low | 6 | 3 |
| medium | medium | low | 10 | 4 |
| medium | medium | medium | 14 | 6 |
| high | medium | medium | 20 | 8 |
| medium | high | medium | 22 | 9 |
| high | high | high | 32 | 14 |

Reading rules:
- **Screen**: number of fields, visible validations, non-trivial components (editable grids, wizards, upload).
- **Business**: number and interdependence of the rules in spec section 6; a rule that crosses multiple screens counts as high.
- **Data**: joins/tables involved, presence of dual writers (legacy + new writing to the same table during coexistence), need for transformation (rare, since the database is reused — see the principle in the root README).

## 2. Per-item baseline schema (`baseline.schema.json`)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "convert.ia — Schedule and budget baseline",
  "type": "object",
  "required": ["project", "generated_at", "items"],
  "properties": {
    "project": { "type": "string" },
    "generated_at": { "type": "string", "format": "date-time" },
    "currency": { "type": "string", "default": "BRL" },
    "hourly_rate": { "type": "number", "description": "used to convert hours into budget" },
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["spec_id", "complexity", "estimate_h"],
        "properties": {
          "spec_id": { "type": "string", "description": "e.g. CONV-0000, references the spec id" },
          "complexity": {
            "type": "object",
            "properties": {
              "screen": { "type": "string", "enum": ["low", "medium", "high"] },
              "business": { "type": "string", "enum": ["low", "medium", "high"] },
              "data": { "type": "string", "enum": ["low", "medium", "high"] }
            }
          },
          "estimate_h": { "type": "number" },
          "estimate_source": {
            "type": "string",
            "enum": ["reference-table", "manual-adjustment"],
            "description": "if manual-adjustment, justify in notes"
          },
          "notes": { "type": "string" }
        }
      }
    },
    "totals": {
      "type": "object",
      "properties": {
        "dev_hours": { "type": "number" },
        "qa_hours": { "type": "number" },
        "estimated_sprints": { "type": "number" },
        "budget": { "type": "number" }
      }
    }
  }
}
```

## 3. Approval gate

The generated baseline is presented to the client as the formal schedule and budget. Approval recorded here is what releases the **sprints** phase — registering the backlog in GitHub Issues/Jira, per the contract in [`docs/sprints/README.md`](../sprints/README.md). Without approval, no item advances to development.

## 4. Calibration (the framework learning from itself)

When each item is closed (spec section 11, "Closure record"), the real `actual_h` is known. Consolidate these estimated × actual pairs in `docs/schedule/history.csv` — suggested columns: `project,spec_id,screen,business,data,estimate_h,actual_h,deviation_pct`.

This history, accumulated across projects, is what allows recalibrating the reference table in section 1 for each new schedule — schedules get more accurate as convert.ia accumulates projects, not because someone "guesses better".
