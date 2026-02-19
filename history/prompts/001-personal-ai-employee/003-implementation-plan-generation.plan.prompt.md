---
id: 003
title: Implementation Plan Generation
stage: plan
date: 2026-02-12
surface: agent
model: claude-opus-4-6
feature: 001-personal-ai-employee
branch: 001-personal-ai-employee
user: HP
command: /sp.plan
labels: ["architecture", "implementation-plan", "tier-system", "design-decisions"]
links:
  spec: specs/001-personal-ai-employee/spec.md
  ticket: null
  adr: null
  pr: null
files:
  - specs/001-personal-ai-employee/plan.md
  - specs/001-personal-ai-employee/research.md
  - specs/001-personal-ai-employee/data-model.md
  - specs/001-personal-ai-employee/quickstart.md
  - specs/001-personal-ai-employee/contracts/watcher-contract.md
  - specs/001-personal-ai-employee/contracts/mcp-contract.md
  - specs/001-personal-ai-employee/contracts/approval-contract.md
tests:
  - Constitution Check: 6/6 principles PASS (pre-design)
  - Constitution Re-Check: 6/6 principles PASS (post-design)
  - Quality Gates: 4/4 PASS (no secrets, error handling, DEV_MODE, tier compliance)
---

## Prompt

/sp.plan — Generate a detailed implementation plan for the Personal AI Employee project based on the provided specification. Requirements: architecture overview, 3-5 implementation phases with milestones, component breakdown, dependencies and sequencing, design decisions with tradeoffs, validation and quality checks. Reference PERSONAL_AI_EMPLOYEE.md for architecture and best practices. Output as plan.md with Phase 0 research and Phase 1 design artifacts.

## Response snapshot

Generated complete implementation plan with 7 artifacts:

**plan.md**: 4-phase tier-sequential architecture (Bronze → Silver → Gold → Platinum). Each phase maps to one hackathon tier. Includes architecture diagram, component breakdown per phase, dependency graph, 4 ADR proposals, risk analysis, and success criteria mapping for all 10 SCs.

**research.md**: 6 research topics resolved — Gmail API vs IMAP (chose API with IMAP fallback), MCP SDK patterns (@modelcontextprotocol/sdk with stdio), Ralph Wiggum loop (Claude Code Stop hook with file-based checkpoints), WhatsApp feasibility (whatsapp-web.js for hackathon), Dataview dashboard, Git-based vault sync.

**data-model.md**: 6 entities defined with Markdown/YAML schemas — Event, Plan, Action Log, Watcher (heartbeat logs), Briefing, Approval (embedded in Plan). State transitions, validation rules, deduplication strategy, file naming conventions.

**contracts/**: 3 interface contracts — Watcher contract (poll/create/log/dedup interface, error handling matrix), MCP contract (7-step tool handler flow, audit logging, idempotency, secret redaction), Approval contract (full flow diagram, stale detection, rejection handling).

**quickstart.md**: Setup guide from clean checkout through running verification scripts.

Constitution check passed 6/6 pre-design and 6/6 post-design. 4 ADR proposals identified (ADR-001: Approval mechanism, ADR-002: Orchestrator architecture, ADR-003: Ralph Wiggum loop, ADR-004: Vault sync).

## Outcome

- Impact: Complete implementation blueprint covering all 4 hackathon tiers with verifiable exit criteria per phase
- Tests: Constitution check 6/6 PASS (both pre and post-design); quality gates 4/4 PASS
- Files: 7 files created (plan.md, research.md, data-model.md, quickstart.md, 3 contracts)
- Next prompts: Run /sp.tasks to generate actionable task list; run /sp.adr for ADR-001 through ADR-004
- Reflection: Tier-sequential phasing provides natural incremental delivery — each phase is independently demonstrable even if later phases are not completed within hackathon timeframe

## Evaluation notes (flywheel)

- Failure modes observed: Research agent output files were empty (agents completed but results not captured in output files); synthesized research from agent knowledge instead
- Graders run and results (PASS/FAIL): Constitution Check PASS (12/12 across two checks); Quality Gates PASS (4/4)
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): Validate plan against spec FR coverage — ensure every FR-001 through FR-030 is addressed by at least one phase component
