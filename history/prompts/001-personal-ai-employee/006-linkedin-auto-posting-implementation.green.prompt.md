---
id: 006
title: LinkedIn Auto-Posting Implementation
stage: green
date: 2026-02-14
surface: agent
model: claude-opus-4-6
feature: 001-personal-ai-employee
branch: 001-personal-ai-employee
user: architect
command: implement
labels: ["linkedin", "playwright", "bridge", "silver-tier"]
links:
  spec: null
  ticket: null
  adr: null
  pr: null
files:
  - mcp/linkedin_bridge.js
  - orchestrator.py
  - watchers/config.py
  - .env.example
  - .gitignore
  - mcp/package.json
tests:
  - syntax check: orchestrator.py (passed)
  - syntax check: mcp/linkedin_bridge.js (passed)
---

## Prompt

Implement the following plan:

# Plan: LinkedIn Auto-Posting via Playwright

The user has Gmail and WhatsApp integration working end-to-end. The Silver tier requires "LinkedIn auto-posting." The approach follows the proven WhatsApp bridge pattern: a Playwright-based Node.js bridge that maintains a persistent browser session and polls an outgoing directory for queued posts.

Flow: User drafts post content in Obsidian plan -> approves via checkbox -> orchestrator queues JSON -> LinkedIn bridge picks it up -> posts via Playwright on linkedin.com.

## Response snapshot

Implemented LinkedIn auto-posting across 6 files:

1. **mcp/linkedin_bridge.js** (NEW): Playwright-based LinkedIn bridge that maintains a persistent browser session in `.linkedin-session/`, polls `watchers/outgoing/linkedin/` for `POST_*.json` files, navigates to linkedin.com/feed, clicks "Start a post", types content, and clicks "Post". Supports headed/headless modes, stale lockfile cleanup, graceful shutdown.

2. **orchestrator.py**: Added `_send_linkedin()` to queue POST JSON files, `_start_linkedin_bridge()` and `_check_linkedin_bridge()` for process lifecycle, LinkedIn dispatch in `_execute_plan()`, updated `_parse_reply_from_plan()` to detect `**Platform**: LinkedIn` marker and extract post content from blockquotes, and dry-run logging for LinkedIn.

3. **watchers/config.py**: Added `linkedin_enabled` config key from `LINKEDIN_ENABLED` env var.

4. **.env.example**: Added `LINKEDIN_ENABLED=false` toggle.

5. **.gitignore**: Added `.linkedin-session/` directory.

6. **mcp/package.json**: Added `"linkedin"` npm script.

## Outcome

- Impact: Silver tier LinkedIn auto-posting feature fully implemented
- Tests: Syntax validation passed for both Python and JS files
- Files: 1 created, 5 modified
- Next prompts: Test end-to-end with real LinkedIn login, create a test plan file to verify the posting flow
- Reflection: Followed the proven WhatsApp bridge pattern closely for consistency

## Evaluation notes (flywheel)

- Failure modes observed: None — clean implementation
- Graders run and results (PASS/FAIL): Syntax checks PASS
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): End-to-end smoke test with LINKEDIN_ENABLED=true
