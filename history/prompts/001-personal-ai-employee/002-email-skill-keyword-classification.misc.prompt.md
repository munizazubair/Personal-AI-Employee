---
id: 002
title: Email Skill Keyword Classification Update
stage: misc
date: 2026-02-12
surface: agent
model: claude-opus-4-6
feature: 001-personal-ai-employee
branch: 001-personal-ai-employee
user: HP
command: direct-request
labels: ["email-processing", "keyword-classification", "skill-update", "refactor"]
links:
  spec: specs/001-personal-ai-employee/spec.md
  ticket: null
  adr: null
  pr: null
files:
  - .claude/skills/email-processing/SKILL.md
  - .claude/skills/email-processing/HANDBOOK_REFERENCE.md
  - .claude/skills/email-processing/DASHBOARD_QUERIES.md
  - .claude/skills/email-processing/scripts/categorize_email.py
  - .claude/skills/email-processing/scripts/update_dashboard.py
  - .claude/skills/email-processing/README.md
  - .claude/skills/email-processing/scripts/README.md
tests:
  - Manual validation: No hardcoded sender names remain in any file
  - Manual validation: Keyword lists cover URGENT/HIGH/MEDIUM/LOW priorities
  - Manual validation: Dataview queries use priority/category frontmatter fields
  - Manual validation: categorize_email.py returns (priority, category, reason) tuple
  - Manual validation: update_dashboard.py uses keyword-based categorize_priority()
---

## Prompt

Update the `email-processing` Claude skill to replace ALL sender-specific rules with keyword/identifier-based classification rules across 7 files. Requirements:

1. **Priority Rules**: Replace sender-based priority (Muniya=HIGH, Muniza Zubair=MEDIUM, Google=LOW) with keyword-based priority (URGENT/HIGH/MEDIUM/LOW by content keywords and sender address patterns).
2. **Draft Responses**: Replace sender-specific tone guidelines with keyword-category-based tone (Professional/Personal/System).
3. **Dataview Queries**: Replace all `contains(lower(from), "muniya")` style queries with `priority = "HIGH"` frontmatter-field-based queries.
4. **Workflow and Automation**: Preserve Gmail Watcher and checkbox auto-send workflow.
5. **Vault Configuration**: Preserve existing vault structure (Inbox/Needs_Action/Done).
6. **Logging and Status Updates**: Preserve existing logging and status update patterns.
7. **Documentation**: Update all README files with keyword-based examples.
8. **Testing Instructions**: Include test cases for keyword classification.

Output: Fully updated skill files with all name-specific rules replaced by keyword/identifier rules.

## Response snapshot

Completed full rewrite of the email-processing skill from v2.2.0 to v3.0.0 across all 7 files:

**SKILL.md** (v2.2.0 → v3.0.0): Replaced sender-specific tone guidelines with keyword-based classification. New tone section defines Professional (business keywords), Personal (no business keywords), System (automated patterns) categories.

**HANDBOOK_REFERENCE.md** (fully rewritten): Replaced 3 sender-specific categories (Muniya=HIGH, Muniza Zubair=MEDIUM, Google/System=LOW) with 3 keyword-based categories. Added security alert override (system emails with security keywords → HIGH). Added 5 test cases.

**DASHBOARD_QUERIES.md** (fully rewritten): Replaced all `contains(lower(from), "muniya")` chains with `priority = "HIGH"` field-based queries. Added new Category Analysis and Priority Breakdown query sections using `category` and `priority` frontmatter fields.

**categorize_email.py** (fully rewritten): Replaced `HIGH_PRIORITY_PATTERNS = ['muniya', 'm95251957@gmail.com']` with keyword lists (URGENT_KEYWORDS, HIGH_KEYWORDS, SECURITY_KEYWORDS, LOW_SENDER_PATTERNS, LOW_CONTENT_KEYWORDS). Classification hierarchy: URGENT → Security(HIGH) → Business(HIGH) → Automated(LOW) → Newsletter(LOW) → Default(MEDIUM/personal). Returns `(priority, category, reason)` tuple.

**update_dashboard.py** (updated): `categorize_priority()` now uses keyword lists instead of sender name matching.

**README.md + scripts/README.md** (fully rewritten): All examples updated with keyword-based outputs, priority rules tables, and development notes for adding new keyword rules.

## Outcome

- Impact: All 7 email-processing skill files updated; zero hardcoded sender names/emails remain. Classification now fully portable and privacy-respecting.
- Tests: Manual validation confirms no sender-specific patterns remain. Keyword classification covers all 4 priority levels with clear hierarchy.
- Files: 7 files modified (.claude/skills/email-processing/SKILL.md, HANDBOOK_REFERENCE.md, DASHBOARD_QUERIES.md, scripts/categorize_email.py, scripts/update_dashboard.py, README.md, scripts/README.md)
- Next prompts: Run `python categorize_email.py --batch --dry-run` to validate against live vault emails; consider adding unit tests for keyword classification logic
- Reflection: Large-scope refactor across 7 files completed systematically using task tracking. Keyword-based classification is more maintainable and privacy-respecting than sender-based rules.

## Evaluation notes (flywheel)

- Failure modes observed: None — all files successfully updated with consistent keyword patterns
- Graders run and results (PASS/FAIL): Manual review PASS — no hardcoded names found via search
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): Add automated unit tests for categorize_email() to verify keyword hierarchy with sample inputs
