# Personal AI Employee Dashboard

Welcome to your AI Employee's command center. This dashboard provides a single-pane view of all system activity.

---

## Quick Navigation

- [[Company_Handbook]] — Agent behavior, policies, SOPs
- [[Business_Goals]] — Business objectives and KPIs

### Vault Folders

| Folder | Purpose |
|--------|---------|
| [Needs_Action](Needs_Action/) | Incoming events awaiting processing |
| [Plans](Plans/) | Generated action plans |
| [Pending_Approval](Pending_Approval/) | Plans requiring your approval |
| [Done](Done/) | Completed events and plans |
| [Logs](Logs/) | System activity and audit logs |
| [Briefings](Briefings/) | CEO Briefings and summaries |

---

## Inbox — Items Needing Action

```dataview
TABLE source, priority, summary, timestamp
FROM "Needs_Action"
WHERE type = "event"
SORT priority ASC, timestamp DESC
```

---

## High Priority Items

```dataview
TABLE source, summary, timestamp
FROM "Needs_Action"
WHERE priority = "URGENT" OR priority = "HIGH"
SORT timestamp DESC
```

---

## Pending Approval

```dataview
TABLE event_ref, status, created
FROM "Pending_Approval"
WHERE type = "plan" AND status = "pending_approval"
SORT created ASC
```

### Stale Plans (> 24 hours)

```dataview
TABLE event_ref, created, status
FROM "Pending_Approval"
WHERE type = "plan"
  AND status = "pending_approval"
  AND date(created) < date(today) - dur(1 day)
SORT created ASC
```

---

## Active Plans

```dataview
TABLE event_ref, status, current_step, total_steps
FROM "Plans"
WHERE type = "plan" AND (status = "executing" OR status = "approved")
SORT updated DESC
```

---

## Recently Completed

```dataview
TABLE source, summary, timestamp
FROM "Done"
SORT timestamp DESC
LIMIT 10
```

---

## System Status

| Component | Status |
|-----------|--------|
| Gmail Watcher | Check Logs/ for latest heartbeat |
| Filesystem Watcher | Check Logs/ for latest heartbeat |
| WhatsApp Watcher | Disabled by default |

---

## Latest Briefing

```dataview
LIST
FROM "Briefings"
SORT generated DESC
LIMIT 1
```

---

*Dashboard powered by [Dataview](https://github.com/blacksmithgu/obsidian-dataview) plugin. Install it via Community Plugins for dynamic queries.*
