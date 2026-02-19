# Tasks: Personal AI Employee

**Input**: Design documents from `specs/001-personal-ai-employee/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/
**Branch**: `001-personal-ai-employee`
**Date**: 2026-02-12

**Organization**: Tasks grouped by user story (= hackathon tier).
Each story is independently implementable and testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story / tier (US1=Bronze, US2=Silver, US3=Gold, US4=Platinum)
- Exact file paths included in every task description

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization, dependencies, environment configuration

- [x] T001 Create vault folder hierarchy with all subdirectories in AI_Employee_Vault/ (Needs_Action/Business/, Needs_Action/Personal/, Plans/Business/, Plans/Personal/, Pending_Approval/Business/, Pending_Approval/Personal/, Done/Business/, Done/Personal/, Briefings/, Logs/)
- [x] T002 [P] Create .env.example with all required environment variables (GMAIL_IMAP_USER, GMAIL_IMAP_PASSWORD, VAULT_PATH, DEV_MODE, LOG_LEVEL, POLLING_INTERVAL, MAX_RETRY_ATTEMPTS) in .env.example
- [x] T003 [P] Add .env to .gitignore and create .env from .env.example with test credentials in .gitignore
- [x] T004 Update pyproject.toml with dependencies (pyyaml, python-dotenv, watchdog) and project metadata in pyproject.toml
- [x] T005 [P] Initialize Node.js project for MCP servers with package.json and install @modelcontextprotocol/sdk in mcp/package.json
- [x] T006 [P] Create test directory structure: tests/unit/, tests/integration/, tests/e2e/, scripts/verify/ at repository root

**Checkpoint**: Project skeleton ready. Python and Node.js environments configured. Vault folder structure exists.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure required by ALL user stories

**CRITICAL**: No user story work can begin until this phase is complete.

- [x] T007 Implement structured JSON logging utility in watchers/logger.py — write_log(component, level, message, details) appending to AI_Employee_Vault/Logs/YYYY-MM-DD.json per log schema from data-model.md
- [x] T008 Implement environment configuration loader in watchers/config.py — load .env, expose DEV_MODE flag, VAULT_PATH, POLLING_INTERVAL, MAX_RETRY_ATTEMPTS with defaults
- [x] T009 [P] Implement YAML frontmatter parser/writer utility in watchers/frontmatter.py — read_frontmatter(file_path), write_frontmatter(file_path, data, body) supporting the Event and Plan schemas from data-model.md
- [x] T010 [P] Create shared MCP audit logging utility in mcp/shared/audit.js — appendAuditLog(entry) writing to AI_Employee_Vault/Logs/YYYY-MM-DD.json with secret redaction rules from mcp-contract.md
- [x] T011 [P] Create shared MCP dry-run utility in mcp/shared/dryrun.js — isDryRun() checking DEV_MODE env var, wrapDryRun(action, params) returning simulated result when dry-run active
- [x] T012 [P] Create shared MCP approval checker in mcp/shared/approval.js — checkApproval(planRef) reading plan frontmatter and returning approved/blocked status per approval-contract.md

**Checkpoint**: Foundational utilities ready. Logging, config, frontmatter, MCP shared code all functional. Human review before user story implementation.

---

## Phase 3: User Story 1 — Vault Foundation and First Watcher (Priority: P1) MVP

**Goal**: Obsidian vault with Dashboard.md, Company_Handbook.md, one operational Gmail Watcher, Claude can read/write vault files.
**Tier**: Bronze
**FRs**: FR-001 through FR-007
**Ref**: PERSONAL_AI_EMPLOYEE.md — Bronze Tier

**Independent Test**: Send a test email. Verify within 60 seconds a new .md file appears in AI_Employee_Vault/Needs_Action/ with correct YAML frontmatter. Open Dashboard.md in Obsidian and verify working navigation links.

### Implementation for User Story 1

- [x] T013 [US1] Write Dashboard.md in AI_Employee_Vault/Dashboard.md with navigable links to all folders (/Needs_Action, /Plans, /Pending_Approval, /Done, /Logs, /Briefings), Dataview queries for inbox count and high-priority items, and system status section per FR-001
- [x] T014 [P] [US1] Write Company_Handbook.md in AI_Employee_Vault/Company_Handbook.md with agent behavior policies, keyword-based priority rules (from email-processing skill), tone guidelines, approval workflow documentation per FR-002
- [x] T015 [P] [US1] Write Business_Goals.md in AI_Employee_Vault/Business_Goals.md with placeholder goals, KPIs, and review cadence structure
- [x] T016 [US1] Implement BaseWatcher abstract class in watchers/base_watcher.py with poll(), create_event_file(), is_duplicate(), log_activity() methods, heartbeat logging, error categorization (Transient/Auth/Logic/Data/System), exponential backoff, and DEV_MODE support per watcher-contract.md
- [x] T017 [US1] Implement GmailWatcher in watchers/gmail_watcher.py extending BaseWatcher — connect via IMAP (imaplib) using short-lived connections per research.md, poll UNSEEN emails every POLLING_INTERVAL seconds, create EVENT_gmail_{msg_id}.md files in AI_Employee_Vault/Needs_Action/ with full frontmatter schema from data-model.md, deduplicate via reference_id
- [x] T018 [US1] Implement log cleanup script in scripts/cleanup_logs.py — delete log files older than 90 days from AI_Employee_Vault/Logs/ per FR-023
- [x] T019 [US1] Write Bronze tier verification script in scripts/verify/verify_bronze.py — check Dashboard.md exists with valid links, Company_Handbook.md exists, vault folder structure valid, Gmail Watcher creates event files, logs written to Logs/, DEV_MODE dry-run works. Exit with pass/fail per SC-001, SC-007, SC-008, SC-010
- [x] T020 [US1] Manual E2E test: run GmailWatcher with DEV_MODE=true, send test email, verify EVENT file created in Needs_Action/ within 60 seconds with correct frontmatter, verify log entry in Logs/

**Checkpoint**: Bronze tier complete. Dashboard renders in Obsidian. Gmail Watcher detects emails. Logs produced. verify_bronze.py passes. Human review before Silver tier.

---

## Phase 4: User Story 2 — Multi-Source Detection, Reasoning, and Approval (Priority: P2)

**Goal**: Two+ Watchers, Claude generates Plan.md from events, MCP email server executes approved actions, human approval blocks unapproved execution.
**Tier**: Silver
**FRs**: FR-008 through FR-015, FR-025 through FR-027
**Ref**: PERSONAL_AI_EMPLOYEE.md — Silver Tier

**Independent Test**: Trigger events from two sources (email + file drop). Verify both create independent .md files. Verify Claude generates Plan.md for each. Attempt unapproved execution — verify blocked. Approve one plan — verify execution and audit log.

### Implementation for User Story 2

- [x] T021 [US2] Implement FilesystemWatcher in watchers/filesystem_watcher.py extending BaseWatcher — use watchdog library to monitor a configurable directory, create EVENT_filesystem_{filename}.md in Needs_Action/ on file creation/modification per FR-008
- [x] T022 [P] [US2] Implement WhatsAppWatcher (mock mode) in watchers/whatsapp_watcher.py extending BaseWatcher — monitor watchers/incoming/whatsapp/ directory for dropped .json files simulating messages, create EVENT_whatsapp_{id}.md in Needs_Action/ per research.md Layer 1 strategy
- [x] T023 [US2] Implement orchestrator.py — spawn Watchers as multiprocessing child processes per ADR-002, monitor Needs_Action/ for new event files, manage task lifecycle (new → processing → done), implement event deduplication via reference_id, handle Watcher crash/restart per FR-006
- [x] T024 [US2] Add Claude reasoning integration to orchestrator.py — when new event detected in Needs_Action/, invoke Claude Code to read event and generate Plan.md in Plans/ with numbered steps, expected outcomes, requires_approval flag, and event_ref linking back to source event per FR-009, FR-010, FR-011
- [x] T025 [US2] Implement approval flow logic in orchestrator.py — move plans with requires_approval=true to Pending_Approval/, poll for status changes (pending_approval → approved/rejected), surface stale plans (>24h) on Dashboard.md per FR-025, FR-026, FR-027 and approval-contract.md
- [x] T026 [US2] Update Dashboard.md with Dataview queries for pending approval items, stale plan detection (>24h), and event counts per folder in AI_Employee_Vault/Dashboard.md per FR-027
- [x] T027 [US2] Implement email MCP server in mcp/email_mcp.js — register send_email and draft_email tools using @modelcontextprotocol/sdk with stdio transport, implement input validation, approval verification via shared/approval.js, idempotency check via completion markers, dry-run via shared/dryrun.js, audit logging via shared/audit.js per mcp-contract.md
- [x] T028 [US2] Register email MCP server in .claude/settings.json under mcpServers with command "node mcp/email_mcp.js" and environment variables (VAULT_PATH, DEV_MODE)
- [x] T029 [US2] Implement plan execution logic in orchestrator.py — when plan status changes to approved, route each step to appropriate MCP server, log every action with timestamp/action/params(redacted)/result to Logs/ per FR-012, FR-013
- [x] T030 [US2] Add basic scheduling support — create scripts/schedule_health_check.py for periodic Watcher health verification and stale plan notification per plan Phase 2.6
- [x] T031 [US2] Write Silver tier verification script in scripts/verify/verify_silver.py — check 2+ Watchers operational, Plan.md generated from event, approval blocks unapproved execution, MCP executes approved plan, all actions logged, dry-run works per SC-002, SC-003, SC-006, SC-007
- [x] T032 [US2] Manual E2E test: start orchestrator with 2 Watchers, trigger events from email + filesystem, verify Plan.md generated for each, test approval/rejection flow, verify MCP email action logs audit entry

**Checkpoint**: Silver tier complete. Multi-source detection working. Reasoning produces plans. Approval flow blocks sensitive actions. MCP executes approved plans with audit logging. verify_silver.py passes. Human review before Gold tier.

---

## Phase 5: User Story 3 — Autonomous Task Loop and CEO Briefing (Priority: P3)

**Goal**: Ralph Wiggum loop completes multi-step tasks without re-invocation. CEO Briefing generated on schedule with task summary, bottlenecks, and suggestions.
**Tier**: Gold
**FRs**: FR-016 through FR-021
**Ref**: PERSONAL_AI_EMPLOYEE.md — Gold Tier; Ralph Wiggum Loop

**Independent Test**: Submit a 3+ step task. Verify all steps complete without manual re-invocation. Wait for briefing cycle. Verify CEO Briefing document generated with correct structure.

### Implementation for User Story 3

- [x] T033 [US3] Implement Ralph Wiggum stop hook script in scripts/ralph_wiggum_hook.py — read active Plan.md from Plans/, parse checkbox completion status, output continuation message if incomplete steps remain, enforce max_iterations (default: 20), detect and surface blockers, log each iteration to Logs/ per ADR-003 and research.md Section 3
- [x] T034 [US3] Configure stop hook in .claude/settings.json hooks.Stop — set command to "python scripts/ralph_wiggum_hook.py" with empty matcher per research.md Section 7
- [x] T035 [US3] Add Ralph Wiggum loop instructions to CLAUDE.md — add "Autonomous Task Execution" section with step-by-step rules: execute steps sequentially, update plan checkboxes after each step, check remaining steps, continue if incomplete, stop if blocked, max 20 iterations per research.md hybrid approach
- [x] T036 [US3] Implement browser MCP server in mcp/browser_mcp.js — register post_linkedin, screenshot_page, fill_form tools using Playwright, with approval check, dry-run, and audit logging following same contract as email_mcp.js per mcp-contract.md
- [x] T037 [P] [US3] Implement calendar MCP server in mcp/calendar_mcp.js — register create_event and list_events tools with approval check, dry-run, and audit logging per mcp-contract.md
- [x] T038 [US3] Register browser and calendar MCP servers in .claude/settings.json under mcpServers
- [x] T039 [US3] Implement CEO Briefing generator in scripts/ceo_briefing.py — read Logs/ and Done/ for the period, count completed/pending/blocked tasks, identify bottlenecks (stale >24h), generate proactive suggestions, output CEO_Briefing_YYYY-MM-DD.md to AI_Employee_Vault/Briefings/ per FR-020, FR-021
- [x] T040 [US3] Link Briefings to Dashboard — add Dataview query section in AI_Employee_Vault/Dashboard.md showing latest briefing and link to Briefings/ folder per FR-021
- [x] T041 [US3] Implement comprehensive audit trail correlation in watchers/logger.py — extend log entries to include plan_ref and event_ref fields for full traceability chain (Action → Plan → Event → Source) per FR-022
- [x] T042 [US3] Implement log rotation and 90-day retention enforcement in scripts/cleanup_logs.py — verify files older than 90 days are removed, distinguish real vs dry-run entries per FR-023, FR-024
- [x] T043 [US3] Write Gold tier verification script in scripts/verify/verify_gold.py — check 3+ step task auto-completes, max iteration limit works, blockers surface to user, CEO Briefing generated with correct structure, 100% audit coverage, dry-run distinguishable per SC-003, SC-004, SC-005
- [x] T044 [US3] Manual E2E test: create a 3-step test plan, trigger Ralph Wiggum loop, verify all steps complete without re-invocation, run ceo_briefing.py and verify output includes task summary and bottlenecks

**Checkpoint**: Gold tier complete. Ralph Wiggum loop autonomously completes multi-step tasks. CEO Briefing generated. Full audit trail with correlation. verify_gold.py passes. Human review before Platinum tier.

---

## Phase 6: User Story 4 — Always-On Cloud Deployment (Priority: P4)

**Goal**: System runs 24/7 in cloud. Vault syncs between cloud and local. Cloud drafts, local approves.
**Tier**: Platinum
**FRs**: FR-028 through FR-030
**Ref**: PERSONAL_AI_EMPLOYEE.md — Platinum Tier; Work-Zone Specialization

**Independent Test**: Deploy cloud component. Trigger event while local is offline. Verify cloud drafts response. Bring local online, sync vault. Verify draft appears locally. Approve and verify execution.

### Implementation for User Story 4

- [x] T045 [US4] Create Dockerfile in Dockerfile — containerize orchestrator.py, watchers/, mcp/, and scripts/ with Python 3.13+ and Node.js v24+ base image, copy vault structure, expose environment variables
- [x] T046 [US4] Create docker-compose.yml in docker-compose.yml — define orchestrator service, volume mount for AI_Employee_Vault/, environment variables from .env, health check configuration, auto-restart policy
- [x] T047 [US4] Implement Git-based vault sync script in scripts/vault_sync.py — commit + push from cloud on schedule (every 5 min), pull on local on schedule, local-wins conflict resolution (git merge -s ours), preserve conflicting cloud version in cloud-backup branch per ADR-004
- [x] T048 [US4] Create cloud-specific configuration in .env.cloud — set zone=cloud, disable sensitive action execution (ALLOW_SENSITIVE_ACTIONS=false), configure sync interval, set remote vault repo URL
- [x] T049 [US4] Implement work-zone enforcement in orchestrator.py — read ZONE env var (cloud/local), cloud zone: detect + draft only (block execution of sensitive actions), local zone: full capabilities including approval and execution per plan Phase 4.3
- [x] T050 [US4] Write Platinum tier verification script in scripts/verify/verify_platinum.py — check cloud detects events while local offline, drafts sync within interval, local approval syncs to cloud, conflicts resolved local-wins, cloud cannot execute sensitive actions per FR-028, FR-029, FR-030
- [x] T051 [US4] Manual E2E test: deploy to cloud (Docker), trigger event while local offline, verify cloud drafts, bring local online, sync, approve, verify execution and audit log

**Checkpoint**: Platinum tier complete. 24/7 cloud operation. Vault sync working. Work-zone specialization enforced. verify_platinum.py passes. Human review before polish phase.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, security hardening, demo preparation

- [x] T052 [P] Write comprehensive README.md at repository root — project overview, setup instructions (from quickstart.md), tier declaration, architecture diagram (from plan.md), demo instructions, security disclosure
- [x] T053 [P] Create .env.example with all variables documented (descriptions, defaults, required/optional) in .env.example
- [x] T054 Security scan — grep codebase for hardcoded secrets, verify .env in .gitignore, verify all MCP actions redact secrets in logs, verify no credentials in committed files
- [x] T055 [P] Create watchdog.py at repository root — monitor orchestrator process, restart on crash, log restart events to Logs/ per plan architecture
- [x] T056 Record demo video — show live system: Watcher detects email → Claude reasons → Plan generated → Approval → MCP executes → Audit logged. Cover at least Bronze tier E2E flow
- [x] T057 Final verification — run all verify_{tier}.py scripts for declared tier, verify all pass, document any known issues

**Checkpoint**: Project submission-ready. README complete. Demo recorded. Security verified. All declared tier verifications pass.

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1: Setup ─────────────────┐
                                 ▼
Phase 2: Foundational ──────────┐
                                 ▼
Phase 3: US1 Bronze (P1) ──────┐  ← MVP STOP POINT
                                 ▼
Phase 4: US2 Silver (P2) ──────┐
                                 ▼
Phase 5: US3 Gold (P3) ────────┐
                                 ▼
Phase 6: US4 Platinum (P4) ────┐
                                 ▼
Phase 7: Polish ────────────────┘
```

### User Story Dependencies

- **US1 (Bronze)**: Depends on Phase 2 completion. No dependency on other stories. **This is the MVP.**
- **US2 (Silver)**: Depends on US1 complete (BaseWatcher, vault structure, logging). Adds orchestrator, reasoning, approval, MCP.
- **US3 (Gold)**: Depends on US2 complete (orchestrator, plans, MCP execution). Adds Ralph Wiggum loop, CEO Briefing.
- **US4 (Platinum)**: Depends on US3 complete (full local system). Adds cloud deployment, sync.

**Note**: Tiers are cumulative per Constitution. US2 requires all of US1; US3 requires all of US2; US4 requires all of US3. Stories CANNOT be parallelized across tiers.

### Within Each Phase: Parallel Opportunities

**Phase 1 (Setup)**:
- T002, T003, T005, T006 can all run in parallel after T001

**Phase 2 (Foundational)**:
- T009, T010, T011, T012 can all run in parallel after T007, T008

**Phase 3 (US1 Bronze)**:
- T014, T015 can run in parallel with T013
- T016 must complete before T017

**Phase 4 (US2 Silver)**:
- T021, T022 can run in parallel (different watchers)
- T027 can run in parallel with T023-T025 (Node.js vs Python)

**Phase 5 (US3 Gold)**:
- T036, T037 can run in parallel (different MCP servers)
- T033-T035 (Ralph Wiggum) independent of T039 (CEO Briefing)

---

## Parallel Example: Phase 3 (Bronze)

```bash
# Parallel batch 1: Vault content files
Task T013: Write Dashboard.md
Task T014: Write Company_Handbook.md  [P]
Task T015: Write Business_Goals.md    [P]

# Sequential: Watcher framework → Gmail Watcher
Task T016: Implement BaseWatcher      (depends on T007, T008, T009)
Task T017: Implement GmailWatcher     (depends on T016)

# Then: Verification
Task T019: Write verify_bronze.py     (depends on T013-T017)
Task T020: Manual E2E test            (depends on T019)
```

---

## Implementation Strategy

### MVP First (User Story 1 = Bronze Tier)

1. Complete Phase 1: Setup (T001-T006)
2. Complete Phase 2: Foundational (T007-T012)
3. Complete Phase 3: User Story 1 — Bronze (T013-T020)
4. **STOP and VALIDATE**: Run verify_bronze.py, test in Obsidian
5. **This is a demonstrable, submittable hackathon entry**

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. Add US1 Bronze → Test → **MVP submittable**
3. Add US2 Silver → Test → Multi-source + reasoning + approval
4. Add US3 Gold → Test → Autonomous loop + CEO Briefing
5. Add US4 Platinum → Test → Cloud deployment
6. Polish → README, demo video, security scan

### Task Count Summary

| Phase | Story | Task Count | Parallel Tasks |
|-------|-------|-----------|----------------|
| Setup | — | 6 | 4 |
| Foundational | — | 6 | 4 |
| US1 Bronze | P1 | 8 | 2 |
| US2 Silver | P2 | 12 | 2 |
| US3 Gold | P3 | 12 | 2 |
| US4 Platinum | P4 | 7 | 0 |
| Polish | — | 6 | 3 |
| **Total** | | **57** | **17** |

---

## Lineage Traceability

| Task Range | Spec FRs | Plan Component | Tier |
|-----------|----------|---------------|------|
| T001-T006 | — | Phase 1 Setup | All |
| T007-T012 | — | Phase 2 Foundational | All |
| T013-T020 | FR-001 to FR-007 | Phase 1 Bronze | Bronze |
| T021-T032 | FR-008 to FR-015, FR-025 to FR-027 | Phase 2 Silver | Silver |
| T033-T044 | FR-016 to FR-021 | Phase 3 Gold | Gold |
| T045-T051 | FR-028 to FR-030 | Phase 4 Platinum | Platinum |
| T052-T057 | — | Polish | All |

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- [US#] label maps each task to its hackathon tier for traceability
- Tiers are cumulative — US2 requires ALL of US1 complete first
- Commit after each task or logical group
- Stop at any checkpoint to validate the current tier independently
- Each verify_{tier}.py script validates that tier's requirements end-to-end
- All verification scripts return clear pass/fail exit codes
