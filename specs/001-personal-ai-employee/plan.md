# Implementation Plan: Personal AI Employee

**Branch**: `001-personal-ai-employee` | **Date**: 2026-02-12 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `specs/001-personal-ai-employee/spec.md`

## Summary

Build a local-first, agent-driven Personal AI Employee system that detects
external events via Python Watchers (Perception), reasons about them using
Claude Code (Reasoning), and executes approved actions through MCP servers
(Action) — all coordinated through an Obsidian vault as the single source
of truth. The implementation follows the hackathon tier model (Bronze →
Silver → Gold → Platinum), with each phase delivering a complete,
verifiable tier increment.

**Approach**: Tier-sequential implementation. Each phase maps to one
hackathon tier and is independently demonstrable. Research runs concurrent
with foundation work. All inter-component communication uses Markdown files
in the vault — no implicit state.

---

## Technical Context

**Language/Version**: Python 3.13+ (Watchers, orchestrator), Node.js v24+
LTS (MCP servers)
**Primary Dependencies**: `imaplib`/`google-api-python-client` (Gmail),
`watchdog` (filesystem), `@anthropic-ai/sdk` or `@modelcontextprotocol/sdk`
(MCP), `pyyaml` (frontmatter parsing), `python-dotenv` (env management)
**Storage**: Obsidian vault (Markdown files with YAML frontmatter); no
database
**Testing**: `pytest` (Python), `vitest` or `jest` (Node.js MCP servers),
manual E2E verification per tier
**Target Platform**: Windows 11 (local development), Linux (cloud —
Platinum tier only)
**Project Type**: Multi-component (Python scripts + Node.js MCP servers +
Obsidian vault)
**Performance Goals**: Event detection within 60 seconds of occurrence
(SC-001); multi-step task completion without manual re-invocation (SC-004)
**Constraints**: Local-first, file-based IPC, human-in-the-loop for
sensitive actions, 100% audit logging, DEV_MODE dry-run support
**Scale/Scope**: Single-user system; 1-5 Watchers; 3-5 MCP servers; vault
with hundreds of files

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Gate Check | Status |
|---|-----------|------------|--------|
| I | Local-First Architecture | All state in Obsidian vault Markdown files; no external DB for core workflow | PASS |
| II | Perception-Reasoning-Action Pipeline | Watchers detect only; Claude reasons only; MCP executes only — no phase blending | PASS |
| III | Human-in-the-Loop | Approval gates on all sensitive actions; silence ≠ consent | PASS |
| IV | Ralph Wiggum Loop | Multi-step tasks iterate via stop hook with max-iteration safeguard | PASS (Gold tier) |
| V | Smallest Viable Change | Tier-sequential; each phase delivers exactly one tier | PASS |
| VI | Auditability | 100% action logging to `/Vault/Logs/`; PHRs for all features; ADRs for decisions | PASS |

**Quality Gates**:

| Gate | Check | Status |
|------|-------|--------|
| No hardcoded secrets | All credentials via `.env`; `.env` in `.gitignore` | PASS |
| Error categorization | Transient/Auth/Logic/Data/System with exponential backoff | PASS |
| DEV_MODE support | All external actions support dry-run flag | PASS |
| Tier compliance | Cumulative: Bronze → Silver → Gold → Platinum | PASS |

**No constitution violations detected. Proceeding to Phase 0.**

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    OBSIDIAN VAULT (Single Source of Truth)       │
│                                                                 │
│  Dashboard.md ──→ /Needs_Action/ ──→ /Plans/ ──→ /Done/        │
│  Company_Handbook.md   /Pending_Approval/        /Logs/         │
│  Business_Goals.md                                              │
└───────┬──────────────────┬────────────────────┬─────────────────┘
        │ writes .md       │ reads .md          │ reads Plan.md
        │                  │ writes Plan.md     │ writes logs
        ▼                  ▼                    ▼
┌──────────────┐  ┌──────────────────┐  ┌────────────────────┐
│  WATCHERS    │  │  CLAUDE CODE     │  │  MCP SERVERS       │
│  (Perception)│  │  (Reasoning)     │  │  (Action)          │
│              │  │                  │  │                    │
│ gmail_watcher│  │ Read Needs_Action│  │ email_mcp.js       │
│ whatsapp_w.  │  │ Generate Plan.md │  │ browser_mcp.js     │
│ filesystem_w.│  │ Ralph Wiggum loop│  │ calendar_mcp.js    │
└──────────────┘  └──────────────────┘  └────────────────────┘
        │                  │                    │
        ▼                  ▼                    ▼
┌─────────────────────────────────────────────────────────────────┐
│  orchestrator.py — Coordinates watchers, invokes Claude,        │
│                    routes approved plans to MCP servers          │
│  watchdog.py — Monitors all processes, restarts on failure      │
└─────────────────────────────────────────────────────────────────┘
```

**Key architectural constraints:**

1. **File-based IPC**: All communication between components uses `.md`
   files in the vault. No in-memory queues, no message brokers.
2. **Unidirectional data flow**: Watchers → Vault → Claude → Vault →
   MCP Servers → Vault.
3. **Human checkpoint**: Plans move to `/Pending_Approval/` before
   sensitive execution. User moves to `/Done/` after completion.

---

## Implementation Phases

### Phase 1: Bronze — Vault Foundation and First Watcher

**Tier**: Bronze | **Priority**: P1 | **FRs**: FR-001 through FR-007
**Milestone**: A working vault with Dashboard.md, one operational Watcher,
and Claude able to read/write vault files.

#### Components

**1.1 Vault Structure Setup**

- Create the complete vault folder hierarchy:
  ```
  AI_Employee_Vault/
  ├── Dashboard.md
  ├── Company_Handbook.md
  ├── Business_Goals.md
  ├── Needs_Action/
  │   ├── Business/
  │   └── Personal/
  ├── Plans/
  │   ├── Business/
  │   └── Personal/
  ├── Pending_Approval/
  │   ├── Business/
  │   └── Personal/
  ├── Done/
  │   ├── Business/
  │   └── Personal/
  └── Logs/
  ```
- `Dashboard.md`: Navigable overview with links to all folders, Dataview
  queries for inbox counts and high-priority items, system status section
- `Company_Handbook.md`: Agent behavior policies, priority rules, tone
  guidelines, approval workflow documentation
- `Business_Goals.md`: Current goals, KPIs, review cadence

**1.2 Base Watcher Framework**

- `watchers/base_watcher.py`: Abstract base class defining the Watcher
  contract:
  - `poll()` → detect new events
  - `create_event_file()` → write structured `.md` to `/Needs_Action/`
  - `log_activity()` → write to `/Vault/Logs/`
  - Heartbeat logging on each poll cycle
  - Error handling with categorization (Transient/Auth/Logic/Data/System)
  - Exponential backoff for transient failures
  - `DEV_MODE` / dry-run support

**1.3 Gmail Watcher (First Watcher)**

- `watchers/gmail_watcher.py`: Extends `base_watcher.py`
  - Connects via IMAP or Gmail API (OAuth2, credentials in `.env`)
  - Polls every 30 seconds (configurable)
  - Creates `.md` files with YAML frontmatter:
    ```yaml
    ---
    type: event
    source: gmail
    timestamp: 2026-02-12T10:30:00Z
    reference_id: MSG_abc123
    summary: "Invoice request from vendor"
    status: new
    ---
    ```
  - Deduplication via `reference_id` (message ID)
  - Logs: start, each detection, errors, heartbeats → `/Vault/Logs/`

**1.4 Logging Infrastructure**

- Structured JSON logs: `/Vault/Logs/YYYY-MM-DD.json`
- Log schema: `{timestamp, component, level, message, details}`
- 90-day retention (cleanup script)
- `DEV_MODE` flag clearly marked as `[DRY-RUN]` in log entries

#### Dependencies

- Vault structure (1.1) MUST complete before Watcher (1.3)
- Base Watcher (1.2) MUST complete before Gmail Watcher (1.3)
- Logging (1.4) developed in parallel with Base Watcher

#### Validation (Bronze)

- [ ] `Dashboard.md` renders in Obsidian with working links
- [ ] `Company_Handbook.md` exists with agent policies
- [ ] Gmail Watcher creates `.md` in `/Needs_Action/` within 60s of
      test email (SC-001)
- [ ] Watcher logs activity to `/Vault/Logs/` (FR-007)
- [ ] Claude Code can read files from `/Needs_Action/` and write to vault
- [ ] Watcher continues operating after transient errors (SC-008)
- [ ] Dry-run mode produces `[DRY-RUN]` flagged logs (FR-024)

---

### Phase 2: Silver — Multi-Source, Reasoning, and Approval

**Tier**: Silver | **Priority**: P2 | **FRs**: FR-008 through FR-015,
FR-025 through FR-027
**Milestone**: Two+ Watchers detecting events, Claude generating Plan.md,
one MCP server executing approved actions, human-in-the-loop working.

**Prerequisite**: All Bronze verification passed.

#### Components

**2.1 Additional Watchers**

- `watchers/filesystem_watcher.py`: Monitors a directory for new/changed
  files using `watchdog` library. Creates event files on file drop.
- `watchers/whatsapp_watcher.py`: Monitors WhatsApp via WhatsApp Business
  API or webhook listener. Creates event files for incoming messages.
- Each Watcher extends `base_watcher.py` and operates independently
  (FR-006)

**2.2 Orchestrator**

- `orchestrator.py`: Central coordinator that:
  - Starts all Watchers as independent processes/threads
  - Monitors `/Needs_Action/` for new event files
  - Invokes Claude Code to generate `Plan.md` for each event (FR-009)
  - Routes approved plans to appropriate MCP servers
  - Manages task lifecycle: new → planning → pending_approval →
    executing → done
  - Implements event deduplication via content hash / reference_id

**2.3 Plan Generation (Claude Reasoning)**

- Claude reads event files from `/Needs_Action/`
- Generates `Plan.md` with:
  ```yaml
  ---
  type: plan
  event_ref: EVENT_abc123.md
  status: pending_approval
  created: 2026-02-12T10:35:00Z
  steps: 3
  requires_approval: true
  ---
  ## Plan: Respond to invoice request

  ### Step 1: Draft email response
  - Action: draft_email
  - Parameters: {to: vendor@example.com, subject: "Re: Invoice"}
  - Approval: required

  ### Step 2: Log transaction
  - Action: log_entry
  - Approval: auto

  ### Step 3: Update dashboard
  - Action: update_dashboard
  - Approval: auto
  ```
- Plans reference the source event (FR-011)
- Sensitive actions flagged with `requires_approval: true` (FR-010)

**2.4 Human Approval Flow**

- Plans with `requires_approval: true` placed in `/Pending_Approval/`
- User approves by:
  1. Editing the plan's `status` frontmatter to `approved`, OR
  2. Moving the file to an `/Approved/` folder
- Dashboard surfaces unapproved plans (FR-027)
- Stale plan detection: plans pending > 24 hours highlighted (FR-026)
- Rejection: user sets `status: rejected`; plan archived to `/Done/`

**2.5 First MCP Server (Email)**

- `mcp/email_mcp.js`: Node.js MCP server providing:
  - `send_email` tool: sends email via SMTP/Gmail API
  - `draft_email` tool: creates draft without sending
  - Input validation, idempotency check (FR-014)
  - Human approval verification before send (FR-013)
  - Dry-run mode: logs what would be sent (FR-015)
  - Full audit logging: timestamp, action, params (redacted), result
    (FR-012)

**2.6 Basic Scheduling**

- Task Scheduler (Windows) or cron entries for:
  - Periodic Watcher health checks
  - Dashboard statistics refresh
  - Stale plan notifications

#### Design Decision: Approval Mechanism

> **ADR-001: File-Based Approval via Frontmatter Status Field**
>
> **Decision**: Approval is implemented by editing the YAML frontmatter
> `status` field in the plan file (from `pending_approval` to `approved`).
>
> **Alternatives considered**:
> - Separate approval files in `/Approved/` folder (more explicit but
>   creates file sprawl)
> - Obsidian plugin with approval button (better UX but adds plugin
>   dependency)
> - CLI approval command (fast but requires terminal access)
>
> **Rationale**: Frontmatter editing is native to Obsidian, requires no
> plugins, maintains file-based IPC principle, and is auditable (file
> modification timestamp). The vault folder approach is kept as a secondary
> option for users who prefer drag-and-drop.
>
> **Tradeoffs**: Slightly less discoverable than a dedicated UI button,
> but avoids external dependencies and keeps the system Obsidian-native.

#### Design Decision: Orchestrator Architecture

> **ADR-002: Single Orchestrator Process with Multiprocessing**
>
> **Decision**: Use a single `orchestrator.py` process that spawns
> Watchers as child processes using Python `multiprocessing`.
>
> **Alternatives considered**:
> - Separate OS processes per Watcher managed by systemd/supervisor
>   (more robust but complex setup)
> - Asyncio event loop with coroutines (lighter weight but Gmail API
>   blocking calls complicate things)
> - Docker containers per component (overkill for single-user hackathon)
>
> **Rationale**: `multiprocessing` provides true isolation (one Watcher
> crash doesn't affect others per FR-006), is pure Python (no external
> dependencies), and the orchestrator can manage lifecycle, health checks,
> and restart logic in one place. The watchdog.py wraps the orchestrator
> itself.
>
> **Tradeoffs**: More complex than asyncio but satisfies the independence
> requirement. Less robust than systemd but appropriate for hackathon scope.

#### Dependencies

- All Bronze components MUST be verified complete
- Base Watcher (Phase 1) → Additional Watchers (2.1)
- Orchestrator (2.2) depends on Watcher framework + vault structure
- Plan Generation (2.3) and Approval Flow (2.4) developed in parallel
- MCP Server (2.5) depends on Plan structure (2.3)

#### Validation (Silver)

- [ ] Two+ Watchers detect events independently (FR-008)
- [ ] Events from different sources create independent `.md` files
- [ ] Claude generates valid `Plan.md` for each event (FR-009, SC-002)
- [ ] Plans reference source events (FR-011)
- [ ] Sensitive actions blocked without approval (FR-010, SC-006)
- [ ] Approved plans execute via MCP server (FR-012)
- [ ] Unapproved plans remain queued (FR-026)
- [ ] Dashboard surfaces stale plans (FR-027)
- [ ] Email MCP supports dry-run (FR-015, SC-007)
- [ ] All actions logged with required fields (FR-022, SC-003)

---

### Phase 3: Gold — Autonomous Loop and CEO Briefing

**Tier**: Gold | **Priority**: P3 | **FRs**: FR-016 through FR-021
**Milestone**: Ralph Wiggum loop completes multi-step tasks autonomously;
CEO Briefing generated on schedule.

**Prerequisite**: All Silver verification passed.

#### Components

**3.1 Ralph Wiggum Loop**

- Implementation in `orchestrator.py` or dedicated `task_loop.py`:
  - After a plan is approved, the loop begins execution
  - After each step: check completion criteria from Plan.md
  - If not complete → proceed to next step automatically
  - If blocked → surface blocker to user, preserve partial state (FR-019)
  - Maximum iteration limit (configurable, default: 20) prevents infinite
    execution (FR-018)
  - Progress logging after each step
  - Transient failure retry with exponential backoff
  - Permanent failure: halt, notify, preserve state

- **Stop hook pattern**: The loop uses Claude's stop hook mechanism to
  check "Is this task complete?" after each iteration. If Claude
  determines more work is needed, it continues. This is the core
  differentiator from a single-shot assistant.

**3.2 Additional MCP Servers**

- `mcp/browser_mcp.js`: Playwright-based browser automation for:
  - Social media posting (LinkedIn)
  - Web form submissions
  - Screenshot capture for audit
- `mcp/calendar_mcp.js`: Calendar integration for scheduling
- Each server follows the same contract: input validation, approval
  check, dry-run support, audit logging

**3.3 CEO Briefing Generator**

- Scheduled task (weekly by default, configurable)
- Reads from `/Vault/Logs/`, `/Done/`, and active task state
- Generates `Briefings/CEO_Briefing_YYYY-MM-DD.md` containing:
  - **Task Summary**: Completed/pending/blocked counts and details
  - **Financial Status**: Revenue, expenses (if Odoo integrated)
  - **Bottlenecks**: Tasks blocked or stale > threshold
  - **Proactive Suggestions**: Based on patterns (e.g., "3 invoices
    overdue — consider follow-up")
- Linked from Dashboard.md (FR-021)

**3.4 Comprehensive Audit Trail**

- Extend logging to cover 100% of all actions across all MCP servers
- Log correlation: each action traces back to Plan → Event → Source
- Log rotation and 90-day retention enforcement (FR-023)
- Audit dashboard section in Dashboard.md

#### Design Decision: Ralph Wiggum Loop Mechanism

> **ADR-003: Claude Stop Hook with File-Based State Checkpoints**
>
> **Decision**: The Ralph Wiggum loop uses Claude Code's stop hook
> to intercept task completion, check progress against plan criteria,
> and continue if incomplete. State is checkpointed as frontmatter
> updates in the Plan.md file after each step.
>
> **Alternatives considered**:
> - External loop script that re-invokes Claude (simpler but loses
>   conversation context between steps)
> - Database-backed state machine (violates local-first/file-based
>   constraint)
> - Obsidian plugin with task queue UI (better UX but heavy dependency)
>
> **Rationale**: The stop hook preserves Claude's reasoning context across
> steps, file-based checkpoints satisfy the vault-as-source-of-truth
> constraint, and the approach directly matches the architecture described
> in `PERSONAL_AI_EMPLOYEE.md`. Max iteration safeguard prevents runaway
> execution.
>
> **Tradeoffs**: Depends on Claude Code's stop hook API stability. If the
> hook mechanism changes, the loop needs updating. Mitigation: abstract
> the hook interface.

#### Dependencies

- All Silver components MUST be verified complete
- Ralph Wiggum Loop (3.1) depends on orchestrator + plan execution
- Additional MCP servers (3.2) can be developed in parallel
- CEO Briefing (3.3) depends on logging infrastructure + vault data
- Audit trail (3.4) extends existing logging

#### Validation (Gold)

- [ ] 3+ step task completes without re-invocation (FR-016, SC-004)
- [ ] Loop checks completion after each step (FR-017)
- [ ] Max iteration limit stops execution gracefully (FR-018)
- [ ] Blockers surfaced to user with partial state preserved (FR-019)
- [ ] CEO Briefing generated with correct structure (FR-020, SC-005)
- [ ] Briefing accessible from Dashboard (FR-021)
- [ ] 100% audit coverage across all actions (FR-022, SC-003)
- [ ] Logs distinguish real vs dry-run (FR-024)

---

### Phase 4: Platinum — Cloud Deployment and Sync

**Tier**: Platinum | **Priority**: P4 | **FRs**: FR-028 through FR-030
**Milestone**: System runs 24/7 in cloud; vault syncs between cloud and
local; cloud drafts, local approves.

**Prerequisite**: All Gold verification passed.

#### Components

**4.1 Cloud Deployment**

- Containerize the orchestrator + Watchers + MCP servers
- Deploy to a Linux VPS or cloud instance
- Environment variables for cloud-specific configuration
- Health monitoring and auto-restart

**4.2 Vault Sync**

- Sync mechanism between cloud vault and local vault
- Options: Git-based sync (push/pull on schedule) or Syncthing
  (real-time P2P sync)
- Conflict resolution: local version takes precedence (FR-030)
- Conflicting cloud version preserved as `.backup` file

**4.3 Work-Zone Specialization**

- **Cloud zone**: Detects events, generates plans, drafts responses
  — never executes sensitive actions
- **Local zone**: Reviews drafts, approves plans, triggers execution
- Zone boundaries enforced by configuration (cloud config disables
  auto-execute for sensitive actions)

#### Design Decision: Vault Sync Strategy

> **ADR-004: Git-Based Vault Sync with Local-Wins Conflict Resolution**
>
> **Decision**: Use Git as the sync mechanism. Cloud pushes to a shared
> repo on each change; local pulls periodically and pushes approvals.
> On conflict, the local version wins and the cloud version is preserved
> in a branch.
>
> **Alternatives considered**:
> - Syncthing (real-time P2P, no conflicts but complex setup)
> - Obsidian Sync (native but paid, not open-source)
> - rsync on schedule (simple but no conflict detection)
>
> **Rationale**: Git is already part of the toolchain (GitHub Desktop
> required), provides conflict detection, supports branching for backup,
> and is well-understood. The local-wins policy aligns with the
> human-in-the-loop principle.
>
> **Tradeoffs**: Not real-time (sync interval latency). Acceptable for
> the draft-then-approve workflow.

#### Dependencies

- All Gold components MUST be verified complete
- Cloud deployment (4.1) can begin while Gold validation runs
- Vault sync (4.2) MUST be proven before work-zone split (4.3)

#### Validation (Platinum)

- [ ] Cloud detects events while local is offline (FR-029)
- [ ] Drafts sync to local vault within sync interval (FR-028)
- [ ] Local approval syncs to cloud and triggers execution
- [ ] Conflicts resolved: local wins, cloud backup preserved (FR-030)
- [ ] Cloud cannot execute sensitive actions without local approval

---

## Project Structure

### Documentation (this feature)

```text
specs/001-personal-ai-employee/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   ├── watcher-contract.md
│   ├── mcp-contract.md
│   └── approval-contract.md
└── tasks.md             # Phase 2 output (/sp.tasks command)
```

### Source Code (repository root)

```text
Personal-AI-Employee/
├── .claude/
│   ├── commands/
│   └── skills/
│       └── email-processing/
├── .specify/
├── orchestrator.py          # Central coordinator
├── watchdog.py              # Process monitor / restarter
├── watchers/
│   ├── base_watcher.py      # Abstract base class
│   ├── gmail_watcher.py     # Gmail IMAP/API watcher
│   ├── whatsapp_watcher.py  # WhatsApp Business API watcher
│   └── filesystem_watcher.py # Directory monitoring watcher
├── mcp/
│   ├── .mcp.json            # MCP server registry
│   ├── email_mcp.js         # Email send/draft actions
│   ├── browser_mcp.js       # Playwright browser automation
│   └── calendar_mcp.js      # Calendar integration
├── scripts/
│   ├── verify/              # Automated verification scripts
│   │   ├── verify_bronze.py
│   │   ├── verify_silver.py
│   │   ├── verify_gold.py
│   │   └── verify_platinum.py
│   └── cleanup_logs.py      # 90-day log retention enforcement
├── tests/
│   ├── unit/
│   │   ├── test_base_watcher.py
│   │   ├── test_gmail_watcher.py
│   │   └── test_orchestrator.py
│   ├── integration/
│   │   ├── test_email_mcp.js
│   │   └── test_plan_generation.py
│   └── e2e/
│       ├── test_bronze_flow.py
│       ├── test_silver_flow.py
│       └── test_gold_flow.py
├── AI_Employee_Vault/
│   ├── Dashboard.md
│   ├── Company_Handbook.md
│   ├── Business_Goals.md
│   ├── Needs_Action/
│   │   ├── Business/
│   │   └── Personal/
│   ├── Plans/
│   │   ├── Business/
│   │   └── Personal/
│   ├── Pending_Approval/
│   │   ├── Business/
│   │   └── Personal/
│   ├── Done/
│   │   ├── Business/
│   │   └── Personal/
│   ├── Briefings/
│   └── Logs/
├── .env                     # Secrets (in .gitignore)
├── .env.example             # Template without secrets
├── pyproject.toml
└── package.json             # For MCP server dependencies
```

**Structure Decision**: Multi-component single-project layout. Python
source at root level (watchers/, scripts/, tests/), Node.js MCP servers
in `mcp/`, vault as a subdirectory. This matches the structure defined
in `PERSONAL_AI_EMPLOYEE.md` — Project Structure section.

---

## Component Breakdown

### Research Management (Concurrent with Phase 1)

| Research Topic | Purpose | Output |
|---------------|---------|--------|
| Gmail API vs IMAP | Choose email access method | ADR in research.md |
| WhatsApp Business API | Evaluate feasibility and setup | research.md |
| MCP SDK patterns | Best practices for Node.js MCP servers | research.md |
| Claude stop hook API | Ralph Wiggum loop implementation | research.md |
| Obsidian Dataview | Dashboard query capabilities | research.md |
| Vault sync options | Git vs Syncthing for Platinum | research.md |

### Quality Validation

| Check | When | Method |
|-------|------|--------|
| Unit tests pass | After each component | `pytest` / `vitest` |
| Dry-run tests pass | Before marking tier complete | Per-watcher, per-MCP |
| Tier verification | After each phase | `scripts/verify/verify_{tier}.py` |
| Constitution compliance | After Phase 1 design | Re-run Constitution Check |
| Security scan | Before submission | Grep for secrets; dependency audit |
| E2E flow test | After each tier | Manual + scripted flow |

### Evidence Integration

| Artifact | Location | Purpose |
|----------|----------|---------|
| Audit logs | `/Vault/Logs/YYYY-MM-DD.json` | Action traceability |
| PHRs | `history/prompts/` | Development traceability |
| ADRs | `history/adr/` | Decision traceability |
| Verification scripts | `scripts/verify/` | Reproducible tier validation |
| Demo video | (submission) | Judging evidence |

---

## Dependencies and Sequencing

```
Phase 1 (Bronze)
├── 1.1 Vault Structure ─────┐
├── 1.2 Base Watcher ────────┤
├── 1.4 Logging ─────────────┤── All must complete
│                             │   before Bronze
└── 1.3 Gmail Watcher ◄──────┘   validation
     (depends on 1.1, 1.2)

Phase 2 (Silver)
├── 2.1 Additional Watchers ◄── 1.2 Base Watcher
├── 2.2 Orchestrator ◄──────── 1.x All Bronze
├── 2.3 Plan Generation ─────┐
├── 2.4 Approval Flow ───────┤── Can develop in parallel
├── 2.5 Email MCP ◄──────────┘── Depends on Plan structure
└── 2.6 Scheduling ◄────────── 2.2 Orchestrator

Phase 3 (Gold)
├── 3.1 Ralph Wiggum Loop ◄── 2.2 Orchestrator + 2.3 Plans
├── 3.2 Additional MCP ──────── Can develop in parallel
├── 3.3 CEO Briefing ◄───────── 1.4 Logging + Vault data
└── 3.4 Audit Trail ◄────────── Extends 1.4 Logging

Phase 4 (Platinum)
├── 4.1 Cloud Deploy ─────────── Can start during Gold validation
├── 4.2 Vault Sync ◄─────────── 4.1 Cloud Deploy
└── 4.3 Work-Zone Split ◄────── 4.2 Vault Sync
```

**Critical path**: Vault → Base Watcher → Gmail Watcher → Orchestrator
→ Plan Generation → Ralph Wiggum Loop → Cloud Deploy

---

## Design Decisions Summary

| ID | Decision | Section | Status |
|----|----------|---------|--------|
| ADR-001 | File-Based Approval via Frontmatter Status Field | Phase 2 | Proposed |
| ADR-002 | Single Orchestrator with Multiprocessing | Phase 2 | Proposed |
| ADR-003 | Claude Stop Hook with File-Based Checkpoints | Phase 3 | Proposed |
| ADR-004 | Git-Based Vault Sync with Local-Wins | Phase 4 | Proposed |

Each ADR should be formally documented via `/sp.adr` after plan approval.

---

## Validation & Quality Checks

### Per-Phase Exit Criteria

| Phase | Exit Criteria | Verification Script |
|-------|---------------|---------------------|
| Bronze | Vault renders; 1 Watcher operational; Claude reads/writes vault; logs produced | `scripts/verify/verify_bronze.py` |
| Silver | 2+ Watchers; Plan.md generated; approval blocks execution; MCP executes; all logged | `scripts/verify/verify_silver.py` |
| Gold | 3+ step task auto-completes; CEO Briefing generated; 100% audit coverage | `scripts/verify/verify_gold.py` |
| Platinum | Cloud detects offline; sync works; local-wins conflict; work-zone enforced | `scripts/verify/verify_platinum.py` |

### Success Criteria Mapping

| SC | Metric | Phase | How Verified |
|----|--------|-------|-------------|
| SC-001 | Event detection < 60s | Bronze | Timer test: send email → measure file creation |
| SC-002 | 100% events get plans | Silver | Count events vs plans in test run |
| SC-003 | 100% actions logged | Silver+ | Compare action count vs log entry count |
| SC-004 | Multi-step completes | Gold | Submit 3+ step task; verify all steps |
| SC-005 | Briefing complete | Gold | Verify all period actions in briefing |
| SC-006 | 0% unauthorized execution | Silver+ | Attempt unapproved action; verify blocked |
| SC-007 | Dry-run tests pass | All | Run `verify_{tier}.py --dry-run` |
| SC-008 | Graceful degradation | Silver+ | Kill one Watcher; verify others continue |
| SC-009 | Tier compliance | All | Run tier verification script |
| SC-010 | Dashboard single-pane | Bronze+ | Visual inspection in Obsidian |

### Post-Design Constitution Re-Check

*Completed 2026-02-12 after Phase 1 design artifacts generated.*

| # | Principle | Re-Check | Status |
|---|-----------|----------|--------|
| I | Local-First | data-model.md: all entities are Markdown files with YAML frontmatter; no database | PASS |
| II | Pipeline | watcher-contract.md: Watchers write only; mcp-contract.md: MCP executes only; Claude reasons via Plan.md | PASS |
| III | Human-in-Loop | approval-contract.md: defines approval flow, stale detection, rejection handling; silence ≠ consent enforced | PASS |
| IV | Ralph Wiggum | research.md: Stop hook mechanism documented; Plan frontmatter tracks iteration/max_iterations | PASS |
| V | Smallest Change | 4 phases map 1:1 to tiers; no speculative components | PASS |
| VI | Auditability | mcp-contract.md: audit log JSON schema defined; secret redaction rules documented; 90-day retention | PASS |

---

## Complexity Tracking

No constitution violations requiring justification. All components follow
the minimal viable approach per tier.

---

## Risk Analysis

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Gmail API rate limiting | Medium | Blocks email detection | Use IMAP as fallback; implement backoff |
| WhatsApp API access restricted | High | No WhatsApp Watcher | Defer to filesystem Watcher as alternative source |
| Claude stop hook API changes | Low | Ralph Wiggum loop breaks | Abstract hook interface; document manual fallback |
| Vault grows large (performance) | Low | Slow Dataview queries | Archive old files; use LIMIT in queries |
| Hackathon time insufficient for Gold | Medium | Only Bronze/Silver delivered | Each tier is independently demonstrable |

---

## Next Steps

1. **Approve this plan** — review architecture, phases, and design decisions
2. **Run `/sp.tasks`** — generate actionable task list from this plan
3. **Document ADRs** — formalize ADR-001 through ADR-004 via `/sp.adr`
4. **Begin Phase 1** — vault structure and first Watcher implementation
