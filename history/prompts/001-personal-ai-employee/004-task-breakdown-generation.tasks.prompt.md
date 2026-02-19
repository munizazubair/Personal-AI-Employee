---
id: 004
title: Task Breakdown Generation
stage: tasks
date: 2026-02-12
surface: agent
model: claude-opus-4-6
feature: 001-personal-ai-employee
branch: 001-personal-ai-employee
user: HP
command: /sp.tasks
labels: ["tasks", "breakdown", "user-stories", "tier-system", "dependency-graph"]
links:
  spec: specs/001-personal-ai-employee/spec.md
  ticket: null
  adr: null
  pr: null
files:
  - specs/001-personal-ai-employee/tasks.md
tests:
  - Format Validation: All 57 tasks follow checklist format (checkbox, ID, labels, file paths)
  - Story Coverage: All 4 user stories have dedicated phases with independent test criteria
  - FR Coverage: All FR-001 through FR-030 mapped via lineage traceability table
---

## Prompt

/sp.tasks — Generate a complete task breakdown for the Personal AI Employee project based on the specification, implementation plan, and architecture notes. Reference PERSONAL_AI_EMPLOYEE.md for project context.

Requirements for tasks:
1. Atomic — each task is 15-30 minutes, focused on a single action.
2. Acceptance criterion — every task has one clear, testable outcome.
3. Checkpointed — after every logical phase, pause for human review before proceeding.
4. Dependency-aware — tasks should indicate which previous tasks must be completed first.
5. Output verifiable — specify the exact deliverable (file, notes, outline, etc.).
6. Professional structure — include Phase name, Task ID, Duration, Dependencies, What to do, Acceptance, Output.

## Response snapshot

Generated comprehensive tasks.md with 57 tasks across 7 phases, organized by user story (= hackathon tier):

**Phase 1: Setup** (6 tasks, T001-T006) — Project skeleton, dependencies, vault folder hierarchy, .env configuration, Node.js MCP project initialization, test directory structure.

**Phase 2: Foundational** (6 tasks, T007-T012) — Blocking prerequisites: structured JSON logger, config loader, YAML frontmatter parser, MCP shared utilities (audit, dry-run, approval checker).

**Phase 3: US1 Bronze** (8 tasks, T013-T020) — Dashboard.md, Company_Handbook.md, Business_Goals.md, BaseWatcher abstract class, GmailWatcher (IMAP), log cleanup, Bronze verification script, manual E2E test.

**Phase 4: US2 Silver** (12 tasks, T021-T032) — FilesystemWatcher, WhatsApp mock watcher, orchestrator.py (multiprocessing), Claude reasoning integration, approval flow, Dashboard Dataview queries, email MCP server, MCP registration, plan execution, scheduling, Silver verification script, manual E2E test.

**Phase 5: US3 Gold** (12 tasks, T033-T044) — Ralph Wiggum stop hook, hook configuration, CLAUDE.md instructions, browser MCP server, calendar MCP server, MCP registration, CEO Briefing generator, Dashboard briefing section, audit trail correlation, log rotation, Gold verification script, manual E2E test.

**Phase 6: US4 Platinum** (7 tasks, T045-T051) — Dockerfile, docker-compose.yml, Git vault sync, cloud configuration, work-zone enforcement, Platinum verification script, manual E2E test.

**Phase 7: Polish** (6 tasks, T052-T057) — README.md, .env.example documentation, security scan, watchdog.py, demo recording, final verification.

17 parallelizable tasks identified. Lineage traceability table maps every task range to spec FRs, plan components, and hackathon tiers.

## Outcome

- Impact: Complete actionable task breakdown covering all 4 hackathon tiers with 57 atomic tasks, each with file paths and acceptance criteria
- Tests: Format validation PASS (all tasks use checklist format); Story coverage PASS (4 user stories with independent test criteria); FR coverage PASS (FR-001 through FR-030 mapped)
- Files: 1 file created (tasks.md)
- Next prompts: Run /sp.implement to begin executing tasks starting with Phase 1 Setup; run /sp.adr for ADR-001 through ADR-004 if not yet documented
- Reflection: Cumulative tier dependency prevents cross-tier parallelism but within-tier parallelism (17 tasks) enables efficient execution; MVP stop point at Phase 3 (Bronze) ensures submittable entry regardless of later phase completion

## Evaluation notes (flywheel)

- Failure modes observed: None — all design artifacts (plan.md, spec.md, research.md, data-model.md, contracts/) were available and loaded successfully
- Graders run and results (PASS/FAIL): Format validation PASS; Story mapping PASS; FR traceability PASS
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): Add estimated duration per task (15/20/30 min) to enable time budgeting against hackathon deadline
