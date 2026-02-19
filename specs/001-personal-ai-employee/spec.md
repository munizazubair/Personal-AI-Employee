# Feature Specification: Personal AI Employee

**Feature Branch**: `001-personal-ai-employee`
**Created**: 2026-02-12
**Status**: Draft
**Input**: User description: "Build a complete Personal AI Employee system as defined in PERSONAL_AI_EMPLOYEE.md — Watchers (Perception), Claude Code reasoning (Reasoning), MCP Server Actions (Action) — with local-first architecture, human-in-the-loop safety, auditability, and tier-compliant features."

## Intent

Build a Personal AI Employee — a local-first, agent-driven system
that proactively manages personal and business affairs 24/7. The
system detects events from external sources (email, messaging, file
changes), reasons about required actions, and executes approved plans
— all coordinated through an Obsidian vault as the single source of
truth.

**Target audience**: Developers, AI engineers, stakeholders using the
system; hackathon judges evaluating alignment with Constitution and
tier requirements.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Hackathon Concept;
Architecture & Tech Stack.

## Constraints

- **Local-first**: All vault files persist in Markdown format within
  the Obsidian vault. No external databases or cloud storage for core
  workflow.
- **No implicit state**: All inter-component communication occurs via
  Markdown files in the vault folder structure (`/Inbox`,
  `/Needs_Action`, `/Done`, `/Logs`).
- **Human approval required**: Sensitive, irreversible, or financial
  actions MUST be explicitly approved before execution. Silence is
  NOT consent.
- **Security and privacy**: No secrets committed to version control.
  `DEV_MODE` flag respected for all external-facing actions. Test
  accounts used during development.
- **Tier compliance is cumulative**: Higher tiers satisfy all lower
  tiers before adding new features. No tier skipping.
- **Audit everything**: 100% of actions logged with structured,
  timestamped entries. 90-day retention minimum.
- **Documentation required**: PHR records for every major feature.
  Automated verification scripts for reproducibility.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Security & Privacy;
Constitution v1.1.0 — Constraints.

## Non-Goals

- Any external LLM usage besides Claude Code
- Implicit automation that bypasses human-in-the-loop approval
- Features outside the defined hackathon tiers
- Full-scale enterprise productization outside hackathon scope
- Non-compliant logging or undocumented features
- Coding implementation guidance in this specification (this document
  specifies WHAT, not HOW)

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Vault Foundation and First Watcher (Priority: P1)

As a user, I want the system to have a properly structured Obsidian
vault with a management dashboard and at least one automated Watcher
so that incoming events are detected and surfaced for my review
without manual checking.

**Why this priority**: This is the Bronze tier — the minimum viable
foundation. Without the vault structure and at least one Watcher,
no other feature can function. Every higher tier builds on this.

**Independent Test**: Drop a test file into the monitored source (or
send a test email). Verify that within 60 seconds a new Markdown
file appears in `/Needs_Action` with correct metadata. Open
`Dashboard.md` in Obsidian and verify it renders with working
navigation links.

**Acceptance Scenarios**:

1. **Given** a freshly set up Obsidian vault, **When** the user opens
   `Dashboard.md`, **Then** it displays a navigable overview with
   links to `/Inbox`, `/Needs_Action`, `/Done`, and `/Logs`.
2. **Given** a running Watcher monitoring a source (e.g., email inbox),
   **When** a new event arrives (e.g., new email), **Then** the
   Watcher creates a `.md` file in `/Needs_Action` within 60 seconds
   containing: timestamp (ISO 8601), source identifier, content
   summary, and original reference ID.
3. **Given** a Watcher is running, **When** no new events arrive,
   **Then** the Watcher continues polling without errors and logs
   heartbeat activity.
4. **Given** the vault folder structure, **When** Claude Code is
   invoked, **Then** it can read files from `/Needs_Action` and write
   files to the vault.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Bronze Tier; Core
Architecture.

---

### User Story 2 — Multi-Source Detection, Reasoning, and Human Approval (Priority: P2)

As a user, I want the system to monitor multiple sources (email,
messaging, filesystem), generate action plans from detected events,
and require my explicit approval before executing any sensitive
action — so that I maintain control while the system handles
detection and planning autonomously.

**Why this priority**: This is the Silver tier. It proves the full
Perception-Reasoning-Action pipeline works end-to-end with human
oversight. Without multi-source detection and the approval flow,
the system remains a passive file watcher rather than a functional
assistant.

**Independent Test**: Trigger events from two different sources (e.g.,
send an email AND drop a file). Verify both are detected and placed
in `/Needs_Action`. Verify Claude generates a `Plan.md` for each.
Attempt to execute an action without approval — verify it is
blocked. Approve one plan — verify the action executes and is
logged.

**Acceptance Scenarios**:

1. **Given** two or more Watchers are running (e.g., email + filesystem),
   **When** events arrive at both sources simultaneously, **Then**
   each event produces an independent `.md` file in `/Needs_Action`
   without interference.
2. **Given** a detected event file in `/Needs_Action`, **When** Claude
   Code processes it, **Then** it produces a `Plan.md` with numbered
   steps, expected outcomes, and explicit approval requirements for
   sensitive actions.
3. **Given** a `Plan.md` that includes a sensitive action (e.g., send
   email), **When** the user has NOT yet approved, **Then** the
   system blocks execution and surfaces a clear approval request.
4. **Given** a `Plan.md` with user approval granted, **When** the
   system executes the plan, **Then** the action is performed via
   the appropriate channel and a structured audit log entry is
   created.
5. **Given** a scheduled task (e.g., daily social media post), **When**
   the scheduled time arrives, **Then** the system prepares the
   content and queues it for approval before publishing.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Silver Tier;
Perception -> Reasoning -> Action.

---

### User Story 3 — Autonomous Task Loop and CEO Briefing (Priority: P3)

As a business owner, I want the system to autonomously complete
multi-step tasks without me re-invoking it at each step, and to
produce a weekly CEO Briefing summarizing business activity — so
that I can focus on decision-making while the system handles
execution and reporting.

**Why this priority**: This is the Gold tier. The Ralph Wiggum loop
transforms the system from a one-step assistant into a truly
autonomous employee. The CEO Briefing demonstrates proactive
business value — the system audits, summarizes, and suggests without
being asked.

**Independent Test**: Submit a multi-step task (e.g., "detect an
invoice request, draft a response, log the transaction, update the
dashboard"). Verify the system completes all steps without manual
re-invocation. Wait for the scheduled briefing cycle and verify a
CEO Briefing document is generated with correct structure.

**Acceptance Scenarios**:

1. **Given** an approved multi-step plan (3+ steps), **When** the
   system begins execution, **Then** it completes all steps
   sequentially without requiring the user to re-invoke it at each
   step.
2. **Given** a multi-step task in progress, **When** one step fails
   (e.g., external service timeout), **Then** the system retries
   transient failures and surfaces permanent blockers to the user
   rather than halting silently.
3. **Given** a multi-step task in progress, **When** the maximum
   iteration limit is reached, **Then** the system stops gracefully,
   logs its progress, and notifies the user of remaining steps.
4. **Given** the scheduled briefing cycle has elapsed, **When** the
   system generates a CEO Briefing, **Then** the briefing includes:
   task summary, revenue/financial status (if integrated),
   bottlenecks encountered, and proactive suggestions.
5. **Given** multiple external services are integrated (email,
   messaging, social media, accounting), **When** the system
   operates, **Then** all actions are logged with 100% coverage
   across a comprehensive audit trail.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Gold Tier; Ralph Wiggum
Loop; Business Handover & CEO Briefing.

---

### User Story 4 — Always-On Cloud Deployment (Priority: P4)

As a user who needs 24/7 coverage, I want the system to run
continuously in the cloud while keeping my local Obsidian vault
synchronized — so that detection and drafting happen around the clock,
and I approve and finalize actions from my local machine.

**Why this priority**: This is the Platinum tier. It extends the Gold
tier to true 24/7 operation with work-zone specialization: the cloud
drafts, the local environment approves. This is the aspirational
"Digital FTE" vision.

**Independent Test**: Deploy the cloud component. Trigger an event
while the local machine is offline. Verify the cloud detects and
drafts a response. Bring the local machine online and sync the
vault. Verify the draft appears locally for approval. Approve and
verify execution.

**Acceptance Scenarios**:

1. **Given** the cloud deployment is running, **When** an event is
   detected while the local machine is offline, **Then** the cloud
   processes the event and stores draft actions in the synced vault.
2. **Given** draft actions exist in the cloud vault, **When** the
   local machine comes online and syncs, **Then** all drafts appear
   in the local vault within the sync interval.
3. **Given** a cloud-drafted plan awaiting approval, **When** the
   user approves locally, **Then** the approval syncs to the cloud
   and execution proceeds.
4. **Given** the cloud and local vaults, **When** both are modified
   concurrently, **Then** the sync mechanism resolves conflicts
   without data loss.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Platinum Tier;
Work-Zone specialization.

---

### Edge Cases

- What happens when a Watcher loses connectivity to its source (e.g.,
  Gmail API goes down)? System MUST retry with exponential backoff,
  log the failure, and continue monitoring other sources.
- What happens when two Watchers detect overlapping events (e.g.,
  same message via email and messaging)? System MUST deduplicate
  based on content hash or original reference ID.
- What happens when the user never approves a pending plan? Plans
  MUST remain queued in `/Needs_Action` without expiring silently;
  the dashboard MUST surface stale plans after a configurable
  threshold (default: 24 hours).
- What happens when the Ralph Wiggum loop encounters an
  unrecoverable error mid-task? System MUST log progress, notify
  the user, and preserve partial state so the task can be resumed.
- What happens when the Obsidian vault runs low on disk space?
  System MUST warn the user when available space falls below a
  threshold and pause non-critical operations.
- What happens when a `DEV_MODE` dry-run is accidentally left
  enabled in production? Audit logs MUST clearly flag dry-run
  operations with a `[DRY-RUN]` marker so the user can distinguish
  real from simulated actions.
- What happens when the cloud-local sync encounters a merge conflict?
  The local (human-controlled) version MUST take precedence; the
  conflicting cloud version is preserved as a backup file.

## Requirements *(mandatory)*

### Functional Requirements

**Vault and Dashboard**

- **FR-001**: System MUST provide an Obsidian vault with a navigable
  `Dashboard.md` that links to all key folders (`/Inbox`,
  `/Needs_Action`, `/Done`, `/Logs`).
- **FR-002**: System MUST include a `Company_Handbook.md` defining
  agent behavior, policies, and standard operating procedures.
- **FR-003**: System MUST maintain the vault folder structure as the
  single source of truth for all task state.

**Perception (Watchers)**

- **FR-004**: System MUST provide at least one Watcher that monitors
  an external source and creates structured `.md` files in
  `/Needs_Action` upon event detection.
- **FR-005**: Each Watcher MUST include in every detection file:
  ISO 8601 timestamp, source identifier, content summary, and
  original reference ID.
- **FR-006**: Watchers MUST operate independently — failure of one
  Watcher MUST NOT affect others.
- **FR-007**: Watchers MUST log all activity (start, detection events,
  errors, heartbeats) to `/Vault/Logs/`.
- **FR-008**: System MUST support Watchers for email, messaging, and
  filesystem sources (Silver tier and above).

**Reasoning**

- **FR-009**: The reasoning engine MUST read files from `/Needs_Action`
  and produce a `Plan.md` with numbered steps and expected outcomes.
- **FR-010**: Plans for sensitive actions MUST include explicit
  approval gates that block execution until the user consents.
- **FR-011**: Plans MUST be validated against the originating event
  before execution — the plan MUST reference the source event.

**Action (Execution)**

- **FR-012**: The system MUST execute approved plans through defined
  action channels and log every action with: timestamp, action name,
  parameters (secrets redacted), and result status.
- **FR-013**: Actions that modify external state MUST verify human
  approval before execution.
- **FR-014**: Actions MUST be idempotent where possible — re-running
  the same action MUST NOT produce duplicate side-effects.
- **FR-015**: All external-facing actions MUST support a dry-run mode
  that simulates execution without side-effects.

**Autonomous Task Loop**

- **FR-016**: Multi-step tasks MUST execute to completion without
  manual re-invocation at each step (Gold tier and above).
- **FR-017**: The task loop MUST check completion criteria after each
  step and continue automatically if not yet complete.
- **FR-018**: The task loop MUST have a configurable maximum iteration
  limit to prevent infinite execution.
- **FR-019**: When the task loop encounters a blocker, it MUST surface
  the issue to the user and preserve partial progress.

**CEO Briefing**

- **FR-020**: System MUST generate periodic briefing documents that
  include: task summary, financial status (if integrated),
  bottlenecks, and proactive suggestions (Gold tier and above).
- **FR-021**: Briefings MUST be stored in the vault as Markdown files
  and accessible from the dashboard.

**Audit and Logging**

- **FR-022**: 100% of system actions MUST produce structured,
  timestamped log entries in `/Vault/Logs/`.
- **FR-023**: Audit logs MUST be retained for a minimum of 90 days.
- **FR-024**: Logs MUST distinguish between real actions and dry-run
  simulations.

**Human Approval**

- **FR-025**: The system MUST provide a clear mechanism for users to
  approve or reject pending plans.
- **FR-026**: Unapproved plans MUST remain queued and MUST NOT expire
  without user notification.
- **FR-027**: The dashboard MUST surface stale unapproved plans after
  a configurable threshold.

**Cloud Deployment (Platinum)**

- **FR-028**: System MUST support continuous cloud operation with
  vault synchronization to the local machine (Platinum tier).
- **FR-029**: Cloud component MUST detect events and draft responses
  while the local machine is offline.
- **FR-030**: Sync conflicts MUST resolve in favor of the local
  (human-controlled) version.

### Key Entities

- **Event**: A detected occurrence from an external source. Attributes:
  timestamp, source, summary, reference ID, status (new/processing/
  done).
- **Plan**: A structured set of steps generated by the reasoning
  engine in response to an Event. Attributes: event reference,
  numbered steps, approval status, execution status.
- **Action Log**: A record of an executed action. Attributes:
  timestamp, action name, parameters (redacted), result, dry-run
  flag.
- **Watcher**: An automated sentinel monitoring a single external
  source. Attributes: source type, polling interval, status
  (running/stopped/error), last activity timestamp.
- **Briefing**: A periodic summary document. Attributes: period
  covered, task summary, financial summary, bottlenecks, suggestions.
- **Approval**: A user decision on a pending Plan. Attributes: plan
  reference, decision (approved/rejected), timestamp, user.

### Assumptions

- The user has an active Claude Code subscription and Obsidian v1.10.6+
  installed locally.
- External source APIs (email, messaging) are accessible via standard
  authentication methods (OAuth2, API keys stored in `.env`).
- The vault is stored on a filesystem with sufficient space (minimum
  1 GB free) for logs and documents.
- The hackathon timeframe is sufficient to implement at least the
  Bronze tier; higher tiers are stretch goals.
- Weekly cadence is the default for CEO Briefings unless the user
  specifies otherwise.
- The local machine runs Windows 11 (per project environment); cloud
  deployment targets a Linux environment.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Detected events appear as structured files in the vault
  within 60 seconds of occurrence.
- **SC-002**: 100% of detected events produce a corresponding action
  plan without manual intervention.
- **SC-003**: 100% of executed actions have a corresponding audit log
  entry with all required fields.
- **SC-004**: Multi-step tasks (3+ steps) complete fully without
  manual re-invocation at any intermediate step.
- **SC-005**: The CEO Briefing covers all activity from the preceding
  period with zero missing action entries.
- **SC-006**: No sensitive action executes without explicit user
  approval — 0% unauthorized execution rate.
- **SC-007**: All dry-run tests for every Watcher and action channel
  pass on a clean environment setup.
- **SC-008**: The system degrades gracefully when any single external
  source becomes unavailable — remaining sources continue operating.
- **SC-009**: Tier compliance is verifiable: each declared tier's
  requirements pass end-to-end verification (as defined in the
  Constitution Per-Tier Verification table).
- **SC-010**: The dashboard provides a single-pane view of all
  pending, active, and completed tasks within the vault.

**Reference:** `PERSONAL_AI_EMPLOYEE.md` — Hackathon Rules & Judging;
Constitution v1.1.0 — Success Criteria.
