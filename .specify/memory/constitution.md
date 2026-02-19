<!--
  Sync Impact Report
  ==================
  Version change: 1.0.0 → 1.1.0 (MINOR — new sections added, guidance expanded)

  Modified principles:
    - V. Smallest Viable Change: Added missing **Reference** to master file
    - Scope Constraints (Tier Compliance): Expanded with explicit cumulative
      tier requirements table

  Added sections:
    - Versioning & Change Logs (under Governance)
    - Automated Verification Scripts (under Source and Reference Rules)
    - References (top-level, end of document)

  Removed sections: None

  Templates requiring updates:
    - .specify/templates/plan-template.md         ✅ No update needed
      (Constitution Check section is generic; auto-derives gates)
    - .specify/templates/spec-template.md          ✅ No update needed
      (Mandatory sections align with constitution quality standards)
    - .specify/templates/tasks-template.md          ✅ No update needed
      (Phase structure and checkpoints are constitution-compatible)

  Follow-up TODOs: None
-->

# Personal AI Employee Constitution

## Core Principles

### I. Local-First, Agent-Driven Architecture

All data, reasoning, and state management default to local storage
(Obsidian vault). Cloud deployment is additive (Platinum tier), never
a replacement. The Obsidian vault is the single source of truth for
task state, plans, logs, and briefings.

- Every piece of agent-generated content MUST be persisted as a
  Markdown file in the vault.
- File-based communication: Watchers write `.md` files; Claude reads
  `.md` files. No implicit in-memory state.
- Vault folder structure (`/Inbox`, `/Needs_Action`, `/Done`, `/Logs`)
  MUST be respected by all components.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Architecture & Tech Stack,
Core Architecture.

### II. Perception-Reasoning-Action Pipeline

All automation follows a strict three-phase pipeline. No phase may be
skipped or combined.

| Phase           | Owner                       | Input                                          | Output                                        |
|-----------------|-----------------------------|-------------------------------------------------|-----------------------------------------------|
| **Perception**  | Python Watchers (Sentinels) | External signals (Gmail, WhatsApp, filesystem)  | `.md` file in `/Needs_Action`                 |
| **Reasoning**   | Claude Code                 | `.md` from `/Needs_Action` + vault context      | `Plan.md` with explicit steps                 |
| **Action**      | MCP Servers                 | Approved `Plan.md`                              | External side-effects + audit log entry       |

- Watchers MUST NOT perform actions; they only detect and record.
- Claude MUST NOT act without a plan; reasoning produces a plan,
  action executes it.
- MCP servers MUST NOT reason; they execute predefined operations
  with provided parameters.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Perception -> Reasoning
-> Action.

### III. Human-in-the-Loop (Non-Negotiable)

Sensitive, irreversible, or financially impactful actions MUST require
explicit human approval before execution. The system is a proactive
assistant, not an autonomous actor.

**Actions requiring approval:**

- Sending emails, messages, or communications on behalf of the user
- Financial transactions or payment operations
- Modifying external accounts or services
- Publishing content to social media
- Any operation that cannot be undone

**Approval mechanism:** Human moves an approval file to `/Approved` or
confirms via the Obsidian dashboard. No implicit approval; silence is
NOT consent.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Human-in-loop approval;
Security & Privacy.

### IV. Ralph Wiggum Loop (Autonomous Task Completion)

Multi-step tasks MUST use the Ralph Wiggum Stop hook pattern to iterate
until completion. The agent does not stop after a single step; it
continues working autonomously within its approved plan scope.

- Each iteration MUST check: "Is the task complete per the plan's
  acceptance criteria?"
- If not complete, the agent continues to the next step.
- If blocked, the agent surfaces the blocker to the human rather than
  halting silently.
- Loop MUST have a maximum iteration safeguard to prevent infinite
  execution.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Ralph Wiggum Loop;
Core Architecture.

### V. Smallest Viable Change

Every code change, spec, plan, or task MUST represent the smallest diff
that achieves the goal. No speculative features, no unrelated refactors,
no over-engineering.

- One feature per spec. One concern per task.
- Do not invent APIs, data models, or contracts not required by the
  current task.
- Prefer editing existing files over creating new ones.
- YAGNI: if it is not required now, do not build it now.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Hackathon Concept
(smallest viable automation per tier).

### VI. Auditability and Traceability

Every action, decision, and state change MUST be logged and traceable.

- **Prompt History Records (PHRs):** Every user prompt and agent
  response is recorded under `history/prompts/`.
- **Audit Logs:** All MCP actions logged to
  `/Vault/Logs/YYYY-MM-DD.json` with 90-day retention.
- **Architecture Decision Records (ADRs):** Significant architectural
  decisions documented under `history/adr/`.
- **Plan artifacts:** Every reasoning step produces a `Plan.md` before
  execution.
- No action may occur without a corresponding log entry.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Security & Privacy,
Audit Logging.

---

## Global Quality Standards

### Code Quality

| Standard              | Rule                                                              | Verification                                                                    |
|-----------------------|-------------------------------------------------------------------|---------------------------------------------------------------------------------|
| Language versions     | Python 3.13+, Node.js v24+ LTS                                   | `python --version`, `node --version`                                            |
| No hardcoded secrets  | All credentials via `.env` or environment variables               | Grep for API keys, tokens, passwords in source; `.env` in `.gitignore`          |
| Error handling        | All errors categorized (Transient, Auth, Logic, Data, System)     | Each function handles or propagates errors with category                        |
| Retry logic           | Transient errors use exponential backoff                          | Retry decorator/wrapper present on external calls                               |
| Graceful degradation  | System remains functional when non-critical services fail         | Failure of one Watcher does not crash others                                    |
| DEV_MODE / dry-run    | All external-facing actions support a dry-run flag                | Test with `DEV_MODE=true` before production use                                 |

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Error Handling & Recovery;
Prerequisites & Setup.

### Testing Standards

| Standard                     | Rule                                                                          |
|------------------------------|-------------------------------------------------------------------------------|
| Testable acceptance criteria | Every task and spec includes explicit pass/fail criteria                       |
| Watcher tests                | Each Watcher script has unit tests for detection logic                         |
| MCP action tests             | Each MCP server action has integration tests with mocked externals            |
| Plan validation              | Generated plans are validated against the spec before execution               |
| End-to-end flow tests        | At minimum one E2E test per tier covering Detection -> Reasoning -> Action    |

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Example End-to-End Flow.

### Documentation Standards

| Standard             | Rule                                                                           |
|----------------------|--------------------------------------------------------------------------------|
| README               | MUST include: purpose, setup, tier declaration, architecture diagram, demo     |
| Code attribution     | All non-original code attributed with source                                   |
| Demo video           | Required for submission; shows live system behavior                            |
| Security disclosure  | Included in submission; documents known risks and mitigations                  |

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Hackathon Rules & Judging.

---

## Source and Reference Rules

### Watcher (Sentinel) Scripts

1. Watchers MUST be Python scripts that run continuously or on a
   schedule.
2. Each Watcher monitors exactly one source (Gmail, WhatsApp,
   filesystem).
3. Watchers MUST write detection results as `.md` files to
   `/Needs_Action` with:
   - Timestamp (ISO 8601)
   - Source identifier (e.g., `gmail`, `whatsapp`, `filesystem`)
   - Detected content summary
   - Original data reference (message ID, file path, etc.)
4. Watchers MUST NOT modify external systems.
5. Watchers MUST log their activity (start, detection events, errors)
   to `/Vault/Logs/`.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Watchers (Perception);
Core Architecture section A.

### MCP Server Actions

1. Each MCP server action MUST have a defined interface: inputs,
   outputs, error codes.
2. Actions MUST be idempotent where possible (e.g., "send email"
   checks if already sent).
3. Actions that modify external state MUST check for human approval
   before execution.
4. All MCP action invocations MUST be logged with: timestamp, action
   name, parameters (secrets redacted), result status.
5. MCP servers MUST validate inputs before execution; reject malformed
   requests.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Action (MCP Servers);
Core Architecture section C.

### Automation and Scheduling

1. Scheduled tasks use OS-native scheduling (cron on Linux, Task
   Scheduler on Windows).
2. Each scheduled task MUST have a corresponding entry in the vault
   documenting: schedule, purpose, last run, owner.
3. The Watchdog process MUST monitor all critical scripts and restart
   on failure.
4. Scheduled operations MUST be idempotent to handle duplicate triggers
   safely.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Operations (Continuous,
Scheduled, Project-based).

### Verification Protocol

Before any source, Watcher, MCP action, or automation is considered
ready:

- [ ] Code reviewed for security (no hardcoded secrets, no injection
      vectors)
- [ ] Unit/integration tests pass
- [ ] Dry-run executed successfully
- [ ] Audit log entries verified
- [ ] Documentation updated
- [ ] Human approval workflow tested

### Automated Verification Scripts

Verification steps MUST be scripted where possible to ensure
reproducibility and eliminate manual verification drift.

- Test suites MUST be executable via a single command
  (e.g., `pytest`, `npm test`).
- Dry-run scripts MUST be provided for each MCP action and Watcher.
- Security checks (secret scanning, dependency audits) SHOULD be
  automated in pre-commit hooks or CI pipelines.
- Verification scripts MUST be stored in the repository under a
  documented path (e.g., `scripts/verify/` or `.specify/scripts/`).
- Each verification script MUST return a clear pass/fail exit code.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Error Handling & Recovery;
Security & Privacy.

---

## Constraints

### Technical Constraints

| Constraint         | Detail                                                                          |
|--------------------|---------------------------------------------------------------------------------|
| Primary engine     | Claude Code is the ONLY reasoning engine; no alternative LLMs                   |
| Dashboard          | Obsidian is the ONLY management dashboard                                       |
| Local-first        | All state stored locally; cloud is supplementary (Platinum only)                |
| File protocol      | All inter-component communication via Markdown files in the vault               |
| No implicit state  | No in-memory queues, databases, or message brokers for core workflow            |

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Architecture & Tech Stack.

### Security Constraints

| Constraint              | Detail                                                                   |
|-------------------------|--------------------------------------------------------------------------|
| Secrets                 | NEVER committed to version control; `.env` file in `.gitignore`          |
| Sandboxing              | `DEV_MODE` flag MUST be respected; test accounts for development         |
| Permission boundaries   | Each action classified as auto-approve or require-approval               |
| Audit retention         | Logs retained for minimum 90 days                                        |
| Data privacy            | No user data sent to external services without explicit consent          |

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Security & Privacy;
Credential Management.

### Scope Constraints

| Constraint           | Detail                                                                        |
|----------------------|-------------------------------------------------------------------------------|
| Tier compliance      | Implementation MUST declare a target tier and meet ALL requirements for it     |
| Cumulative tiers     | Higher tiers require ALL lower-tier requirements to be complete (see below)    |
| Original work        | Code must be original or properly attributed                                   |
| Feature boundaries   | Each feature maps to exactly one spec, one plan, one task set                  |

#### Tier Compliance — Cumulative Requirements

Each tier is cumulative. A higher tier MUST satisfy every requirement
of all tiers below it before adding its own.

| Tier         | Prerequisite           | Additional Requirements                                                                                          |
|--------------|------------------------|------------------------------------------------------------------------------------------------------------------|
| **Bronze**   | None                   | Vault with Dashboard.md + Company_Handbook.md; one Watcher; Claude reads/writes vault; folder structure          |
| **Silver**   | All Bronze complete    | Two+ Watchers; LinkedIn auto-posting; Plan.md creation; one MCP server; human-in-loop; basic scheduling          |
| **Gold**     | All Silver complete    | Full personal + business integration; Odoo MCP; social media; multiple MCP servers; CEO Briefing; Ralph Wiggum   |
| **Platinum** | All Gold complete      | 24/7 cloud deployment; work-zone specialization; vault sync; Odoo cloud/local split; optional A2A messaging      |

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Hackathon Tiers (Bronze,
Silver, Gold, Platinum).

---

## Success Criteria

### Per-Component Verification

| Component        | Success Criterion                                                       | How to Verify                                                     |
|------------------|-------------------------------------------------------------------------|-------------------------------------------------------------------|
| Obsidian Vault   | Dashboard.md and Company_Handbook.md exist and render correctly         | Open in Obsidian; verify links, structure                         |
| Watcher Script   | Detects target events and creates `/Needs_Action` entries within 60s    | Trigger test event; verify `.md` file created                     |
| Claude Reasoning | Generates valid `Plan.md` from `/Needs_Action` input                   | Feed test input; validate plan structure and steps                |
| MCP Action       | Executes approved plan step and logs result                             | Run with dry-run; verify log entry                                |
| Human Approval   | Approval workflow blocks execution until explicit consent               | Attempt action without approval; verify it is blocked             |
| Audit Log        | All actions produce timestamped, structured log entries                 | Review `/Vault/Logs/` after test run                              |
| Ralph Wiggum     | Multi-step task completes all steps without manual re-invocation        | Start 3+ step task; verify all steps execute                      |
| Error Recovery   | Transient failure retried; permanent failure logged and surfaced        | Kill external service mid-task; verify retry then graceful failure |

### Per-Tier Verification

| Tier         | Required Verification                                                                                        |
|--------------|--------------------------------------------------------------------------------------------------------------|
| **Bronze**   | Vault structure valid; one Watcher operational; Claude reads/writes vault                                    |
| **Silver**   | All Bronze verified; two+ Watchers; one MCP server; human approval flow; basic scheduling                    |
| **Gold**     | All Silver verified; full integration; CEO Briefing generated; Ralph Wiggum loop; comprehensive audit logs   |
| **Platinum** | All Gold verified; 24/7 cloud deployment; vault sync; work-zone specialization verified                      |

### Judging Alignment

All work MUST optimize for the hackathon judging criteria:

| Criterion       | Weight | How We Address It                                                  |
|-----------------|--------|--------------------------------------------------------------------|
| Functionality   | 30%    | Every feature works end-to-end with tests                          |
| Innovation      | 25%    | CEO Briefing, Ralph Wiggum loop, proactive automation              |
| Practicality    | 20%    | Real-world use cases (Gmail, WhatsApp, payments)                   |
| Security        | 15%    | Sandboxing, audit logs, human-in-loop, no hardcoded secrets        |
| Documentation   | 10%    | README, demo video, security disclosure, PHRs, ADRs               |

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Hackathon Rules & Judging.

---

## Governance

- This Constitution is the **highest-authority document** in the
  project. All specs, plans, tasks, and implementations MUST comply.
- **Amendments** require: documented rationale, explicit approval,
  and a PHR recording the change.
- **Conflict resolution:** Constitution > Spec > Plan > Task.
  If a lower-level artifact contradicts a higher-level one, the
  higher-level document prevails.
- All pull requests and code reviews MUST verify compliance with this
  Constitution.
- The Constitution applies equally to AI-generated and human-authored
  work.

### Versioning & Change Logs

The Constitution follows semantic versioning:

| Increment | When to Use                                                              |
|-----------|--------------------------------------------------------------------------|
| **MAJOR** | Backward-incompatible changes: principle removal or redefinition         |
| **MINOR** | New sections added or existing guidance materially expanded              |
| **PATCH** | Clarifications, wording fixes, non-semantic refinements                  |

Every amendment MUST record:

- **Version**: Old version -> New version
- **Date**: ISO 8601 date of amendment
- **Summary**: One-line description of the change
- **PHR**: Link to the Prompt History Record documenting the change

| Version | Date       | Summary                                                  | PHR                                                              |
|---------|------------|----------------------------------------------------------|------------------------------------------------------------------|
| 1.0.0   | 2026-02-12 | Initial ratification with six core principles            | `history/prompts/constitution/001-project-constitution-creation`  |
| 1.1.0   | 2026-02-12 | Added references, tier table, versioning, verification   | `history/prompts/constitution/002-constitution-enhancement`       |

**Version**: 1.1.0 | **Ratified**: 2026-02-12 | **Last Amended**: 2026-02-12

---

## References

- `PERSONAL_AI_EMPLOYEE.md` — Full Project Blueprint (master reference)
- Hackathon Tiers: Bronze, Silver, Gold, Platinum (cumulative requirements)
- Watchers / Sentinels: Gmail, WhatsApp, filesystem perception layer
- MCP Servers: Email, WhatsApp, Browser/Payment, Calendar, Slack actions
- Ralph Wiggum Loop: Stop hook pattern for autonomous task iteration
- CEO Briefing: Weekly automated report (revenue, bottlenecks, suggestions)
- Security & Privacy: Credential management, sandboxing, audit logging
- Error Handling & Recovery: Categorized errors, exponential backoff, watchdog
