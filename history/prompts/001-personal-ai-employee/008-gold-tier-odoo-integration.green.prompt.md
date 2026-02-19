---
id: 008
title: Gold Tier Odoo Accounting Integration
stage: green
date: 2026-02-15
surface: agent
model: claude-opus-4-6
feature: 001-personal-ai-employee
branch: 001-personal-ai-employee
user: developer
command: implement
labels: ["gold-tier", "odoo", "accounting", "mcp", "skills", "docker"]
links:
  spec: null
  ticket: null
  adr: null
  pr: null
files:
  - docker-compose.yml
  - .env.example
  - .env
  - watchers/config.py
  - mcp/odoo_mcp.js
  - .mcp.json
  - .claude/settings.json
  - scripts/ceo_briefing.py
  - .claude/skills/odoo-accounting/SKILL.md
  - .claude/skills/ceo-briefing/SKILL.md
  - .claude/skills/social-media/SKILL.md
tests:
  - docker compose up -d odoo-db odoo — verify Odoo boots at localhost:8069
  - DEV_MODE=true — test all 6 MCP tools return dry-run results
  - DEV_MODE=false — test list_invoices and get_balance with real Odoo data
  - create_invoice with approved plan — verify invoice in Odoo
  - create_invoice without approval — verify rejection
  - python scripts/ceo_briefing.py with ODOO_ENABLED=true — Financial Summary populated
  - /accounting, /briefing, /social skills invocable in Claude Code
---

## Prompt

Implement the Gold Tier plan: Odoo Community 19 accounting integration via Docker + MCP server, CEO briefing with live financial data, 3 Agent Skills (odoo-accounting, ceo-briefing, social-media), and fix Ralph Wiggum stop hook.

## Response snapshot

Implemented full Gold tier in 7 phases:

1. **Docker**: Added `odoo-db` (PostgreSQL 16) and `odoo` (Odoo 19 Community) services to docker-compose.yml with health checks and persistent volumes.
2. **Config**: Added `ODOO_URL`, `ODOO_DB`, `ODOO_USER`, `ODOO_PASSWORD`, `ODOO_ENABLED` to .env.example, .env, and watchers/config.py.
3. **MCP Server**: Created `mcp/odoo_mcp.js` with 6 tools (list_invoices, get_invoice, create_invoice, list_expenses, create_expense, get_balance) using JSON-RPC client, following the 7-step tool handler contract with approval/audit/dryrun shared modules.
4. **Registration**: Added odoo MCP entry to .mcp.json and .claude/settings.json.
5. **CEO Briefing**: Added `_fetch_odoo_financials()` using stdlib `urllib.request` JSON-RPC to `scripts/ceo_briefing.py`, replacing placeholder Financial Summary with live Odoo data when `ODOO_ENABLED=true`.
6. **Agent Skills**: Created 3 SKILL.md files — odoo-accounting (6 MCP tool workflows with HITL approval), ceo-briefing (weekly briefing + on-demand audit), social-media (LinkedIn draft/review/approve workflow).
7. **Hook Fix**: Changed Ralph Wiggum hook from `PostToolUse` (BashTool matcher) to `Stop` event in settings.json.

## Outcome

- Impact: Gold tier accounting integration complete — all AI functionality exposed as Agent Skills per hackathon requirement
- Tests: Manual verification needed (docker compose up, MCP tool tests, briefing generation)
- Files: 11 files modified/created
- Next prompts: docker compose up -d odoo-db odoo, test MCP tools, configure Odoo accounting module
- Reflection: Followed existing MCP server pattern exactly (email_mcp.js), used stdlib-only approach for CEO briefing Odoo integration (no new Python dependencies)

## Evaluation notes (flywheel)

- Failure modes observed: None during implementation
- Graders run and results (PASS/FAIL): N/A — manual testing required
- Prompt variant (if applicable): N/A
- Next experiment (smallest change to try): Run docker compose and verify Odoo boots, then test MCP tools in dry-run mode
