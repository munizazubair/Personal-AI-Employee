---
id: 003
title: Personal AI Employee Feature Specification
stage: spec
date: 2026-02-12
surface: agent
model: claude-opus-4-6
feature: 001-personal-ai-employee
branch: 001-personal-ai-employee
user: user
command: /sp.specify
labels: ["spec", "personal-ai-employee", "full-system", "hackathon", "tiers"]
links:
  spec: specs/001-personal-ai-employee/spec.md
  ticket: null
  adr: null
  pr: null
files:
  - specs/001-personal-ai-employee/spec.md
  - specs/001-personal-ai-employee/checklists/requirements.md
  - history/prompts/001-personal-ai-employee/001-personal-ai-employee-spec-creation.spec.prompt.md
tests:
  - N/A (specification document, no executable tests)
---

## Prompt

Personal AI Employee Project Specification

Target audience:
- Developers, AI engineers, and stakeholders using the PERSONAL_AI_EMPLOYEE system
- Hackathon judges evaluating alignment with Constitution and tiers

Intent:
- Build a complete Personal AI Employee system as defined in PERSONAL_AI_EMPLOYEE.md
- Includes Watchers (Perception), Claude Code reasoning (Reasoning), MCP Server Actions (Action)
- Ensure local-first architecture, human-in-the-loop safety, auditability, and tier-compliant features

Success criteria (SMART):
- System implements 1+ Watcher for each key source (Gmail, WhatsApp, filesystem)
- Claude Code produces valid Plan.md for all detected tasks
- MCP servers execute approved plans with 100% audit logging of actions
- Ralph Wiggum Loop executes multi-step tasks autonomously without manual re-invocation
- All core principles from PERSONAL_AI_EMPLOYEE.md are respected
- Tier compliance verified: Bronze/Silver/Gold/Platinum tiers as appropriate
- Dry-run tests for all Watchers and MCP servers pass
- All audit logs are traceable and structured
- Project completed within defined hackathon timeframe

Constraints:
- Local-first; all vault files persist in Markdown format
- No implicit state or in-memory communication outside Obsidian vault
- Human approval required for sensitive actions (financial, irreversible, external communication)
- Security and privacy: no secrets committed; DEV_MODE respected
- Tier compliance must be cumulative (higher tiers satisfy all lower tiers)
- Use only the technologies listed in PERSONAL_AI_EMPLOYEE.md (Python 3.13+, Node.js v24+, MCP servers)
- Documentation and PHR records required for every major feature
- Automated verification scripts must be included for reproducibility

Non-goals (explicitly NOT building):
- Any external LLM usage besides Claude Code
- Implicit automation that bypasses human-in-the-loop approval
- Features outside defined hackathon tiers
- Full-scale productization outside hackathon scope (e.g., enterprise deployment)
- Non-compliant logging or undocumented features
- Implementation guidance outside specification (e.g., coding HOW-to)

Deliverables:
- Comprehensive spec file at specs/personal-ai-employee/spec.md
- User scenarios, edge cases, acceptance criteria
- Testable success criteria aligned with SMART principles
- References to PERSONAL_AI_EMPLOYEE.md for every principle, tier, or core rule

Instructions for the agent:
- Create a new feature branch automatically
- Generate a detailed spec including: Intent, Constraints, Success Evals, Non-Goals, Deliverables
- Validate alignment with the Constitution (PERSONAL_AI_EMPLOYEE.md)
- Suggest additional edge cases or risk mitigations

## Response snapshot

Created feature branch `001-personal-ai-employee` and wrote the full specification at `specs/001-personal-ai-employee/spec.md`.

**Spec structure:**
- **Intent**: Local-first, agent-driven system for autonomous personal/business management
- **Constraints**: 7 hard constraints derived from Constitution v1.1.0 and PERSONAL_AI_EMPLOYEE.md
- **Non-Goals**: 6 explicit exclusions
- **4 User Stories** mapped 1:1 to hackathon tiers:
  - US1 (P1): Vault Foundation + First Watcher = Bronze
  - US2 (P2): Multi-Source + Reasoning + Human Approval = Silver
  - US3 (P3): Ralph Wiggum Loop + CEO Briefing = Gold
  - US4 (P4): Cloud Deployment + Vault Sync = Platinum
- **16 acceptance scenarios** across all user stories
- **7 edge cases**: connectivity loss, deduplication, stale plans, loop errors, disk space, dry-run leaks, sync conflicts
- **30 functional requirements** (FR-001 to FR-030) grouped by subsystem
- **6 key entities**: Event, Plan, Action Log, Watcher, Briefing, Approval
- **6 assumptions** documented
- **10 measurable success criteria** (SC-001 to SC-010)

**Quality checklist**: All 16 items PASS. Zero [NEEDS CLARIFICATION] markers. Ready for `/sp.plan`.

## Outcome

- Impact: Complete system specification covering all 4 hackathon tiers
- Tests: N/A (specification document)
- Files: specs/001-personal-ai-employee/spec.md, specs/001-personal-ai-employee/checklists/requirements.md
- Next prompts: `/sp.clarify` (optional) or `/sp.plan` to begin architecture
- Reflection: User provided exceptionally detailed input; no clarifications needed. All gaps filled with reasonable defaults documented in Assumptions.

## Evaluation notes (flywheel)

- Failure modes observed: PowerShell script hit parsing error on `history/prompts` path creation (worked around manually)
- Graders run and results (PASS/FAIL): Quality checklist 16/16 PASS
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): Run /sp.plan to validate spec-to-plan traceability
