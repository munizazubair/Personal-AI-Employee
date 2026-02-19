# Watcher Contract

**Version**: 1.0 | **Date**: 2026-02-12

All Watchers MUST implement this contract. The base class
`watchers/base_watcher.py` enforces these requirements.

---

## Interface

### Required Methods

| Method | Input | Output | Purpose |
|--------|-------|--------|---------|
| `poll()` | None | `list[dict]` | Check source for new events; return list of raw events |
| `create_event_file(raw_event)` | Raw event dict | `Path` | Write structured `.md` to vault; return file path |
| `is_duplicate(reference_id)` | String | `bool` | Check if event already exists in vault |
| `log_activity(level, message, details)` | String, String, dict | None | Write log entry to `/Vault/Logs/` |

### Required Properties

| Property | Type | Description |
|----------|------|-------------|
| `source_name` | str | Unique identifier: `gmail`, `whatsapp`, `filesystem` |
| `polling_interval` | int | Seconds between poll cycles (from `.env`) |
| `vault_path` | Path | Absolute path to `AI_Employee_Vault/` |
| `dev_mode` | bool | From `DEV_MODE` env var |

### Lifecycle

```
__init__(config) → start() → [poll() → process → log] loop → stop()
```

1. **start()**: Log startup, validate configuration, establish connection
2. **poll()**: Query source for new events since last check
3. **process**: For each event: deduplicate → create_event_file → log
4. **stop()**: Log shutdown, clean up connections

---

## Event File Format

Every Watcher MUST create event files matching this schema:

```yaml
---
type: event
source: {source_name}
timestamp: {ISO 8601}
reference_id: {source-unique ID}
summary: {max 200 chars}
from: {sender identifier}
status: new
priority: unassigned
category: unassigned
detected_by: {source_name}_watcher
---

## Event Details

{Full content from source}

## Raw Metadata

{Source-specific metadata}
```

---

## Error Handling

| Error Category | Behavior | Example |
|---------------|----------|---------|
| **Transient** | Retry with exponential backoff (base=2s, max=5 retries) | Network timeout, API 503 |
| **Authentication** | Log error, stop Watcher, notify user | OAuth token expired |
| **Logic** | Log error, skip event, continue polling | Malformed email |
| **Data** | Log error, skip event, continue polling | Missing required field |
| **System** | Log error, let watchdog restart | Out of memory |

Backoff formula: `delay = base * (2 ^ attempt)` seconds

---

## Logging Requirements

Every Watcher MUST log:

1. **Startup**: `{component}_watcher started, polling every {N}s`
2. **Detection**: `Event detected: {reference_id} from {source}`
3. **Duplicate**: `Duplicate skipped: {reference_id}`
4. **Error**: `Error: {category} — {message}` with retry details
5. **Heartbeat**: Every 5 minutes: `heartbeat` with status details
6. **Shutdown**: `{component}_watcher stopped`

Log format: JSON appended to `/Vault/Logs/YYYY-MM-DD.json`

---

## DEV_MODE / Dry-Run

When `DEV_MODE=true`:
- Watchers poll normally but all created event files include
  `dev_mode: true` in frontmatter
- Log entries include `"dry_run": true`
- No external connections are modified (read-only access)

---

## Independence Requirement (FR-006)

Each Watcher runs in a separate process (via `multiprocessing`).
A crash in one Watcher MUST NOT affect others. The orchestrator
monitors child processes and restarts failed Watchers.
