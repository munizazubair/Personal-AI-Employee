---
id: 001
title: Project Constitution Creation
stage: constitution
date: 2026-02-12
surface: agent
model: claude-opus-4-6
feature: none
branch: main
user: user
command: /sp.constitution
labels: ["constitution", "project-setup", "governance", "standards"]
links:
  spec: null
  ticket: null
  adr: null
  pr: null
files:
  - .specify/memory/constitution.md
tests:
  - N/A (document creation, no executable tests)
---

## Prompt

Project: Personal AI Employee Hackathon 0 — Full Project Reference

Reference File: "Personal_AI_Employee.md" (master project file at root of project)
Purpose: Create a professional Constitution that defines project-wide quality standards, rules, and guidelines that apply to all specifications, plans, tasks, and implementations across the project.

1. Read the full "Personal_AI_Employee.md" file to understand:
   - Hackathon tiers (Bronze, Silver, Gold, Platinum)
   - Watchers / Sentinels
   - Core architecture: Perception → Reasoning → Action
   - Ralph Wiggum loop pattern
   - Security, privacy, error handling
   - Task workflow examples
   - Submission rules and judging criteria
2. Create a Constitution in professional structure, including:
   - Core Principles — the project's philosophy
   - Global Quality Standards — testable standards for all project work
   - Source & Reference Rules — how all sources, watchers, MCP actions, and automation must be verified
   - Constraints — limitations that must be respected
   - Success Criteria — how to verify compliance
3. Reference the master file wherever applicable to link standards or examples.
4. Use clear, testable rules; avoid vague instructions.
5. Make it applicable to all phases: specifications, planning, tasks, implementation, audits, and reporting.
6. Output as a Markdown file with headings, bullet points, and tables if necessary.
7. Ensure this Constitution is immutable, project-wide, and serves as the baseline standard for all AI-generated or human work in this project.

## Response snapshot

Created the project Constitution at `.specify/memory/constitution.md` (v1.0.0) with six core principles derived from `PERSONAL_AI_EMPLOYEE.md`:

1. **Local-First, Agent-Driven Architecture** — vault as single source of truth
2. **Perception-Reasoning-Action Pipeline** — strict three-phase separation
3. **Human-in-the-Loop (Non-Negotiable)** — explicit approval for sensitive actions
4. **Ralph Wiggum Loop** — autonomous task completion with iteration safeguards
5. **Smallest Viable Change** — YAGNI, minimal diffs
6. **Auditability and Traceability** — PHRs, audit logs, ADRs, plan artifacts

Plus: Global Quality Standards (code, testing, documentation), Source & Reference Rules (Watchers, MCP, scheduling, verification protocol), Constraints (technical, security, scope), Success Criteria (per-component and per-tier verification tables, judging alignment), and Governance hierarchy.

## Outcome

- Impact: Established the highest-authority governance document for all project work
- Tests: N/A (document creation)
- Files: .specify/memory/constitution.md
- Next prompts: Define target tier, create first feature spec (e.g., vault setup or Gmail watcher)
- Reflection: Constitution covers all six sections requested. All rules are testable and reference the master file.

## Evaluation notes (flywheel)

- Failure modes observed: None
- Graders run and results (PASS/FAIL): Manual review — PASS
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): Validate constitution against first spec/plan cycle
