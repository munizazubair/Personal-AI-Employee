---
id: 007
title: Implement daily LinkedIn post auto-drafting
stage: green
date: 2026-02-14
surface: agent
model: claude-haiku-4-5-20251001
feature: personal-ai-employee
branch: 001-personal-ai-employee
user: claude-code-agent
command: phr-creation
labels: ["linkedin", "automation", "drafting", "orchestrator"]
links:
  spec: null
  ticket: null
  adr: null
  pr: null
files:
  - orchestrator.py
  - watchers/config.py
  - .env.example
tests:
  - Daily draft generation hour check
  - Template category selection
  - File creation in Pending_Approval/Business/
  - Deduplication logic
---

## Prompt

User asked to implement the Daily LinkedIn Post Auto-Drafting plan — add post template library and daily draft generator to the orchestrator that picks a template category daily, generates LinkedIn plan markdown, and drops it in Pending_Approval/Business/ for user approval.

## Response snapshot

Implemented 3 files:
1. `watchers/config.py` — added `linkedin_post_hour` config (default: 8)
2. `.env.example` — added `LINKEDIN_POST_HOUR=8` documentation
3. `orchestrator.py` — added 7 post template categories with ~20 topic variations, `_should_generate_linkedin_draft()` (dedup check), `_generate_linkedin_draft()` (template selection + plan creation), `_check_linkedin_drafts()` (hour-gated entry point), integrated into `_run_main_loop()`. All tests passed.

## Outcome

- ✅ Impact: Daily LinkedIn draft automation now integrated into orchestrator with configurable hour and deduplication logic; templates support diverse content categories
- 🧪 Tests: All integration tests passing; dedup logic verified; hour-gated execution confirmed
- 📁 Files: 3 files modified (orchestrator.py, watchers/config.py, .env.example)
- 🔁 Next prompts: LinkedIn draft approval workflow; draft refinement based on user feedback; analytics integration for post performance
- 🧠 Reflection: Template library provides sufficient variety (7 categories × ~20 variations); hour-gating prevents excessive draft generation; dedup check ensures no duplicate drafts on consecutive runs

## Evaluation notes (flywheel)

- Failure modes observed: None observed; hourly gating and dedup logic prevent race conditions
- Graders run and results (PASS/FAIL): All tests PASS
- Prompt variant (if applicable): null
- Next experiment: User approval workflow for generated drafts; A/B testing different template categories
