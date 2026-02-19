# Approval Flow Contract

**Version**: 1.0 | **Date**: 2026-02-12

Defines how human approval works for sensitive actions.

---

## Principle

Silence is NOT consent. All sensitive, irreversible, or financially
impactful actions MUST receive explicit human approval before
execution. (Constitution III, FR-025)

---

## What Requires Approval

| Action Type | Approval | Examples |
|------------|----------|---------|
| Send communication | Required | Email, WhatsApp message, Slack message |
| Financial operation | Required | Payment, invoice, bank transfer |
| External account modification | Required | Password change, settings update |
| Content publishing | Required | Social media post, blog publish |
| Irreversible operation | Required | File deletion, account closure |
| Read-only operations | Auto | Email reading, file listing, search |
| Internal vault operations | Auto | Dashboard update, log entry, file move |
| Draft creation | Auto | Email draft, document draft |

---

## Approval Flow

```
                         Plan generated
                              │
                              ▼
                    ┌─────────────────┐
                    │ requires_approval│
                    │    = true?       │
                    └────────┬────────┘
                        yes  │  no
                    ┌────────┘  └────────┐
                    ▼                    ▼
          ┌──────────────┐     ┌──────────────┐
          │ Move plan to │     │ Execute      │
          │ /Pending_    │     │ immediately  │
          │  Approval/   │     └──────────────┘
          └──────┬───────┘
                 │
                 ▼
          ┌──────────────┐
          │ Dashboard    │
          │ surfaces     │
          │ pending plan │
          └──────┬───────┘
                 │
          ┌──────┴───────┐
          ▼              ▼
   ┌────────────┐ ┌────────────┐
   │ User edits │ │ User sets  │
   │ status to  │ │ status to  │
   │ "approved" │ │ "rejected" │
   └─────┬──────┘ └─────┬──────┘
         │               │
         ▼               ▼
   ┌────────────┐ ┌────────────┐
   │ Move to    │ │ Move to    │
   │ /Plans/    │ │ /Done/     │
   │ Execute    │ │ Archive    │
   └────────────┘ └────────────┘
```

---

## How the User Approves

### Method 1: Frontmatter Edit (Primary)

Open the plan file in Obsidian and change:

```yaml
status: pending_approval
```

to:

```yaml
status: approved
approved_by: user
approved_at: 2026-02-12T11:00:00Z
```

### Method 2: File Move (Secondary)

Move the plan file from `/Pending_Approval/` to `/Plans/` (or a
designated `/Approved/` folder). The orchestrator detects the move
and updates frontmatter automatically.

---

## Stale Plan Detection (FR-027)

Plans in `pending_approval` status for longer than the configured
threshold (default: 24 hours) are flagged as stale.

**Dashboard query**:
```dataview
TABLE subject, created, from
FROM "Pending_Approval"
WHERE type = "plan"
  AND status = "pending_approval"
  AND date(created) < date(today) - dur(1 day)
SORT created ASC
```

**Notification**: Stale plans appear in a highlighted section of
Dashboard.md. The orchestrator can optionally log a reminder entry.

---

## Approval Audit Trail

Every approval or rejection generates an Action Log entry:

```json
{
  "timestamp": "2026-02-12T11:00:00Z",
  "action": "plan_approved",
  "component": "approval_system",
  "plan_ref": "PLAN_gmail_20260212T1035.md",
  "event_ref": "EVENT_gmail_MSG_abc123.md",
  "parameters": {
    "approved_by": "user",
    "approval_notes": "Proceed"
  },
  "result": "success",
  "dry_run": false
}
```

---

## Rejection Handling

Rejected plans:
1. Status set to `rejected` with `rejection_reason`
2. Moved to `/Done/` as archived
3. Source event remains in `/Needs_Action/` for possible re-planning
4. Audit log entry created

---

## Edge Cases

- **Plan modified after approval**: The system re-validates the plan
  hash before execution. If the plan changed since approval, execution
  is blocked and re-approval is required.
- **Multiple plans for same event**: Only one plan per event may be in
  `approved` state at a time.
- **User never responds**: Plan remains in `/Pending_Approval/`
  indefinitely. Dashboard highlights it after 24 hours. No automatic
  expiration (FR-026).
