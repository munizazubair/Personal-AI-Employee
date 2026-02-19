---
name: ceo-briefing
description: Generates CEO briefings and business audits combining vault metrics with Odoo financial data.
tier: gold
version: 1.0.0
triggers:
  - /briefing
  - ceo briefing
  - weekly audit
  - monday briefing
  - business audit
  - financial summary
---

# CEO Briefing Skill (Gold Tier)

Generates comprehensive business briefings that combine vault task metrics with live Odoo financial data.

---

## System Architecture

### Script
**Location**: `scripts/ceo_briefing.py`
**Output**: `AI_Employee_Vault/Briefings/CEO_Briefing_YYYY-MM-DD.md`

### Data Sources
1. **Vault metrics**: Tasks completed/pending/blocked from `Done/`, `Needs_Action/`, `Pending_Approval/`
2. **Odoo financials** (when `ODOO_ENABLED=true`): Revenue, receivables, payables from posted invoices
3. **Log entries**: Action counts from `Logs/*.json`

---

## Workflow 1: Generate Weekly Briefing

**Triggers**: "ceo briefing", "monday briefing", "weekly audit", "generate briefing"

### Steps:
1. Run `python scripts/ceo_briefing.py --vault ./AI_Employee_Vault --days 7`
2. Read the generated briefing file
3. Present key highlights to the user:
   - Tasks completed vs pending
   - Bottlenecks (plans awaiting approval > 24 hours)
   - Financial summary (if Odoo enabled)
   - Proactive suggestions

### Command:
```bash
python scripts/ceo_briefing.py --vault ./AI_Employee_Vault --days 7
```

---

## Workflow 2: On-Demand Audit

**Triggers**: "business audit", "system status", "vault status"

### Steps:
1. Count files in each vault folder (Inbox, Needs_Action, Pending_Approval, Done)
2. If Odoo enabled, call `get_balance` MCP tool for current balances
3. Summarize:
   - Items per folder
   - Priority breakdown
   - Approval bottlenecks
   - Financial position
4. Present as a concise status report

---

## Workflow 3: Financial Summary

**Triggers**: "financial summary", "P&L report", "revenue report"

### Steps:
1. Call Odoo MCP tools:
   - `list_invoices(state="posted")` for the period
   - `get_balance()` for account summary
2. Compute:
   - Total revenue (customer invoices)
   - Total expenses (vendor bills)
   - Accounts receivable (unpaid customer invoices)
   - Accounts payable (unpaid vendor bills)
   - Net position
3. Format as a financial summary table

### Requires:
- `ODOO_ENABLED=true`
- Odoo running with Accounting module

---

## Briefing Output Format

The generated briefing includes:

| Section | Content |
|---------|---------|
| Task Summary | Completed, pending, blocked counts |
| Priority Breakdown | URGENT/HIGH/MEDIUM/LOW counts |
| Source Breakdown | Events by source (gmail, filesystem, etc.) |
| Bottlenecks | Plans pending approval > 24 hours |
| Proactive Suggestions | Actionable recommendations |
| Recent Completions | Last 10 completed tasks |
| Financial Summary | Revenue, receivables, payables from Odoo |

---

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `ODOO_ENABLED` | `false` | Enable Odoo financial data in briefings |
| `ODOO_URL` | `http://localhost:8069` | Odoo server URL |
| `ODOO_DB` | `odoo` | Odoo database name |
| `ODOO_USER` | `admin` | Odoo username |
| `ODOO_PASSWORD` | `admin` | Odoo password |

---

## Quick Reference

| User Says | Action |
|-----------|--------|
| "Monday briefing" | Generate 7-day CEO briefing |
| "Briefing for last 30 days" | `--days 30` briefing |
| "Business audit" | On-demand vault + Odoo status |
| "Financial summary" | Odoo-only P&L report |
| "What's pending?" | Quick count of pending items |

---

*CEO Briefing Skill v1.0 - Gold Tier*
*Script: scripts/ceo_briefing.py | Odoo integration via JSON-RPC*
*Financial data requires ODOO_ENABLED=true*
