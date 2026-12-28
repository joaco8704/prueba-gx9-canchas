# convert.ia — framework diagrams

Three views of the AI-assisted system conversion process: the analysis phase with its artifact contracts, the execution cycle with the human gates, and loop mode (maturity vision).

> **Rendering:** GitHub, GitLab and most Markdown editors render Mermaid natively in ` ```mermaid ` blocks. In Confluence a Mermaid app is required (e.g. "Mermaid Diagrams for Confluence") or paste the image exported from https://mermaid.live. If the `classDef` colors clash with the theme, just remove the style lines — the semantics are in the labels.

**Color legend:** teal = analysis phase · gray = artifact (contract) / management · amber = human gate · purple = execution / agent.

## 1. Analysis phase and artifact contracts

Each phase produces a standardized artifact that feeds the next phase. As long as these artifacts are free prose, the loop doesn't close; structured, they become agent input. The interface crawl climbs in stages up to the catalog — see [`../discovery/crawl-strategy.md`](../discovery/crawl-strategy.md).

```mermaid
flowchart TB
    LEV["Discovery<br>staged crawl or sources"]
    BCK["Backlog<br>screens × sources cross-reference"]
    REF["Refinement<br>triage: convert · discard · redesign"]
    ORC["Schedule and budget<br>gate: client approval"]

    A1[/"Screen catalog + graph<br>after crawl stages 0–4"/]
    A2[/"Screen × program × rule matrix<br>the code's truth"/]
    A3[/"Standardized specs<br>one per backlog item"/]
    A4[/"Per-item baseline<br>basis for estimated × actual"/]

    LEV --> A1
    BCK --> A2
    REF --> A3
    ORC --> A4

    LEV --> BCK --> REF --> ORC

    classDef phase fill:#E1F5EE,stroke:#0F6E56,color:#085041
    classDef artifact fill:#F1EFE8,stroke:#888780,color:#444441
    classDef gate fill:#FAEEDA,stroke:#BA7517,color:#633806
    class LEV,BCK,REF phase
    class ORC gate
    class A1,A2,A3,A4 artifact
```

## 2. Execution cycle (runs every sprint)

The human gates remain even in loop mode; everything between them is a candidate for automation. An item rejected in QA returns to development.

```mermaid
flowchart TB
    SB["Sprint backlog<br>issues in GitHub or Jira<br>(contract: docs/sprints/)"]
    DEV["AI-assisted development<br>plan · code · tests · manual review"]
    CR{{"Code review<br>gate: tech lead"}}
    QA{{"QA<br>gate: business users"}}
    DEP["Deploy<br>qa → main · migrations · seeds · e2e"]

    SB --> DEV --> CR --> QA --> DEP
    QA -- "rejected" --> DEV
    DEP -. "next sprint, until completion" .-> SB

    classDef exec fill:#EEEDFE,stroke:#534AB7,color:#3C3489
    classDef gate fill:#FAEEDA,stroke:#BA7517,color:#633806
    classDef management fill:#F1EFE8,stroke:#888780,color:#444441
    class DEV,DEP exec
    class CR,QA gate
    class SB management
```

## 3. Loop mode (maturity vision)

The phases become agents chained by the artifact contracts. Characterization — a suite generated from the **extracted rules** and executed in the new system (skill: [`characterization-tester`](../../.claude/skills/characterization-tester/SKILL.md)) — closes the validation cycle automatically. Humans leave execution and stay at the gates.

```mermaid
flowchart LR
    AL["Discovery agent<br>screens and sources"]
    AS["Specs agent<br>backlog and rules"]
    AD["Dev agent<br>plan · code · PR"]
    OR["Characterization tests<br>rule → new system"]
    GH{{"Human gates<br>budget · code review · acceptance"}}

    AL --> AS --> AD --> OR
    OR -- "fails: iterate" --> AD
    OR -- "passes" --> GH

    classDef agent fill:#EEEDFE,stroke:#534AB7,color:#3C3489
    classDef oracle fill:#E1F5EE,stroke:#0F6E56,color:#085041
    classDef gate fill:#FAEEDA,stroke:#BA7517,color:#633806
    class AL,AS,AD agent
    class OR oracle
    class GH gate
```

## Reading them together

Diagram 1 is what exists today formalized with contracts; 2 is the engine that runs every sprint; 3 is where the framework is heading. The suite in diagram 3 is born from the inventory/spec rules (not from mandatory replay), and the gates in 3 are the same amber boxes as in the previous ones — the loop doesn't require inventing anything new, only reorganizing what is already in the process.
