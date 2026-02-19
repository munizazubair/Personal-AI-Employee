---
name: odoo-accounting
description: Manages Odoo accounting operations — invoices, expenses, and balance queries via MCP tools with HITL approval for write operations.
tier: gold
version: 1.0.0
triggers:
  - /accounting
  - create invoice
  - list invoices
  - list expenses
  - create expense
  - check balance
  - financial report
---

# Odoo Accounting Skill (Gold Tier)

Manages accounting operations through the Odoo MCP server. Read operations are auto-approved; write operations require human approval via the vault plan workflow.

---

## System Architecture

### MCP Server
**Location**: `mcp/odoo_mcp.js`
**Connection**: Odoo Community 19 via JSON-RPC at `ODOO_URL` (default `http://localhost:8069`)

### Available MCP Tools

| Tool | Model | Approval | Description |
|------|-------|----------|-------------|
| `list_invoices` | `account.move` | Auto (read-only) | Search invoices with filters |
| `get_invoice` | `account.move` | Auto (read-only) | Get invoice by ID or number |
| `create_invoice` | `account.move` | **Requires approval** | Create a draft invoice |
| `list_expenses` | `hr.expense` | Auto (read-only) | Search expense records |
| `create_expense` | `hr.expense` | **Requires approval** | Create an expense record |
| `get_balance` | `account.move.line` | Auto (read-only) | Grouped debit/credit summary |
| `post_invoice` | `account.move` | **Requires approval** | Confirm draft → posted |
| `send_invoice` | `account.move` | **Requires approval** | Email invoice PDF to customer |

### DEV_MODE
When `DEV_MODE=true`, all tools return `[DRY-RUN]` results without contacting Odoo.

---

## Workflow 1: List Invoices

**Triggers**: "list invoices", "show invoices", "recent invoices"

### Steps:
1. Call `list_invoices` MCP tool with optional filters (state, type, date range)
2. Format results as a table for the user
3. Offer to get details on any specific invoice

### Example:
```
User: "Show me all posted customer invoices this month"
→ Call list_invoices(state="posted", move_type="out_invoice", date_from="2026-02-01")
```

---

## Workflow 2: Create Invoice

**Triggers**: "create invoice", "new invoice for [customer]", "bill [vendor]"

### Steps:
1. Gather invoice details from user: partner name, type (customer/vendor), line items
2. Create a plan file in `Pending_Approval/Business/PLAN_invoice_*.md` with:
   - Invoice details (partner, lines, amounts)
   - `- [ ] Approve` checkbox
3. Tell user: "Invoice plan created. Check the Approve box in Obsidian to authorize."
4. Once approved, call `create_invoice` MCP tool with `plan_ref`
5. Confirm invoice created in Odoo

### Plan File Format:
```yaml
---
type: plan
action: create_invoice
status: pending
partner: Customer Name
total: 1500.00
created: 2026-02-15T10:00:00Z
---
## Invoice Plan
- Partner: Customer Name
- Type: Customer Invoice
- Lines:
  - Service A: 10 x $100.00
  - Service B: 5 x $100.00
- Total: $1,500.00

## Actions
- [ ] Approve
```

---

## Workflow 3: Record Expense

**Triggers**: "create expense", "record expense", "log expense"

### Steps:
1. Gather expense details: description, amount, date
2. Create a plan file in `Pending_Approval/Business/PLAN_expense_*.md`
3. Wait for approval checkbox
4. Call `create_expense` MCP tool with `plan_ref`
5. Confirm expense recorded

---

## Workflow 4: Balance Summary

**Triggers**: "check balance", "account balance", "financial summary", "P&L"

### Steps:
1. Call `get_balance` MCP tool with optional date range and account type
2. Format as a summary table showing debits, credits, and net balance per account
3. Highlight any accounts with unusual balances

---

## Workflow 5: Financial Report

**Triggers**: "financial report", "accounting report", "revenue report"

### Steps:
1. Call `list_invoices` with `state=posted` for the period
2. Call `get_balance` for the same period
3. Compute summary metrics: total revenue, total expenses, receivables, payables
4. Format as a comprehensive financial report

---

## Approval Rules

All **write operations** (create_invoice, create_expense) follow the HITL approval workflow:

1. Agent creates a plan file in `Pending_Approval/Business/`
2. Plan includes `- [ ] Approve` checkbox and full details
3. User reviews in Obsidian and checks the box → status becomes `approved`
4. Agent executes the action via MCP tool with `plan_ref`
5. Completion marker written to `Logs/` for idempotency
6. Audit log entry created with parameters (passwords redacted)

**Read operations** (list_invoices, get_invoice, list_expenses, get_balance) execute immediately without approval.

---

## Quick Reference

| User Says | Action |
|-----------|--------|
| "List invoices" | Call list_invoices, display results |
| "Show invoice INV/2026/0001" | Call get_invoice with invoice_number |
| "Create invoice for Acme Corp" | Create approval plan, then create_invoice |
| "List expenses" | Call list_expenses, display results |
| "Record $50 lunch expense" | Create approval plan, then create_expense |
| "What's the balance?" | Call get_balance, display summary |
| "Financial report for January" | Combine list_invoices + get_balance |

---

## Prerequisites

1. Odoo 19 running: `docker compose up -d odoo-db odoo`
2. Accounting module installed in Odoo (setup wizard at `http://localhost:8069`)
3. Chart of accounts configured
4. `ODOO_ENABLED=true` in `.env`

---

*Odoo Accounting Skill v1.0 - Gold Tier*
*MCP Server: mcp/odoo_mcp.js | Odoo JSON-RPC*
*Write operations require HITL approval via vault plan workflow*
