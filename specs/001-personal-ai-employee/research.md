# Research: Personal AI Employee

**Branch**: `001-personal-ai-employee` | **Date**: 2026-02-12
**Purpose**: Resolve all technical unknowns identified in plan.md

---

## 1. Gmail API vs IMAP for Email Watcher

### Decision: IMAP (imaplib) for hackathon, Gmail API as upgrade path

### Comparison

| Factor | Gmail API | IMAP (imaplib) |
|--------|-----------|----------------|
| **Setup complexity** | Moderate — OAuth2 consent screen, credentials.json, token refresh | Low — app password or OAuth2 IMAP |
| **Rate limits** | 250 quota units/sec per user; ~50 list calls/sec | No explicit rate limit; server may throttle |
| **Push notifications** | Yes — Pub/Sub push (real-time) | No — polling only |
| **Search/filter** | Full Gmail query syntax (`is:unread after:date`) | Limited IMAP SEARCH commands |
| **Label access** | Full label management | Limited folder mapping |
| **Python 3.13+ compat** | Yes (`google-api-python-client` actively maintained) | Yes (`imaplib` is stdlib) |
| **Windows 11** | Works (OAuth browser flow) | Works (direct socket) |
| **Long-running polling** | Reliable with token refresh | Connection drops after ~30 min; needs reconnect logic |

### Rationale

IMAP gets a working email watcher in under 10 minutes with zero external
dependencies. For a hackathon where time-to-demo is critical, this is
decisive. The Gmail Watcher is a Bronze-tier requirement — it needs to work
fast so effort can move to higher-value features (reasoning, MCP actions,
Ralph Wiggum loop).

Key advantages of IMAP-first:
- **Zero dependencies**: `imaplib` is Python stdlib. No risk of build
  failures with Python 3.13+/3.14.
- **5-10 min setup**: App password from Google Account settings vs 30-60
  min OAuth2 console setup for Gmail API.
- **Sufficient for watcher role**: The watcher only detects and records.
  IMAP `SEARCH UNSEEN` is enough. It does not need label management,
  push notifications, or complex search.
- **Reliability via short-lived connections**: Open → search → fetch →
  close each 30s cycle. Eliminates persistent connection drop issues.

### Alternatives Considered

- **Gmail API (google-api-python-client)**: Richer features (search syntax,
  labels, push via Pub/Sub, history-based delta sync) but 30-60 min OAuth
  setup, dependency chain risk on Python 3.14, and overkill for a detection-
  only watcher. **Planned as upgrade path** for Silver/Gold tier if richer
  features are needed.
- **Gmail API with Pub/Sub push**: Eliminates polling entirely (real-time)
  but requires a publicly accessible webhook endpoint. Defer to production.
- **IMAP with IDLE (push)**: Adds complexity (async handling, 29-min re-issue
  loops) for minimal benefit when 30s polling is already fast enough.

### Implementation Notes

- Use short-lived IMAP connections (connect → search → fetch → disconnect
  per cycle) to avoid persistent connection reliability issues
- Store app password in `.env` (never commit)
- Track processed message IDs locally to avoid re-processing (IMAP
  `readonly=True` preserves user's inbox state)
- Polling interval: 30 seconds (configurable via `.env`)
- Gmail API upgrade: The watcher's output is a `.md` file — swapping IMAP
  for Gmail API internally is a localized change with zero downstream impact

---

## 2. MCP Server Architecture (Node.js)

### Decision: Use @modelcontextprotocol/sdk with stdio transport

### Key Patterns

**Server Structure:**
```
mcp/
├── package.json
├── email_mcp.js      # Email actions server
├── browser_mcp.js    # Browser automation server
├── calendar_mcp.js   # Calendar server
└── shared/
    ├── audit.js      # Shared audit logging
    ├── approval.js   # Shared approval checking
    └── dryrun.js     # Shared dry-run mode
```

**Tool Definition Pattern:**
Each MCP server registers tools via the SDK. Each tool handler:
1. Validates inputs (reject malformed requests)
2. Checks DEV_MODE / dry-run flag
3. Verifies human approval status (reads plan frontmatter)
4. Executes action (or simulates in dry-run)
5. Writes audit log entry
6. Returns structured result

**Idempotency Pattern:**
- Each action checks for a "completion marker" file before executing
- Marker: `{action_id}.completed` in `/Vault/Logs/`
- If marker exists, return cached result instead of re-executing
- Prevents duplicate emails, duplicate posts, etc.

**Audit Logging Pattern:**
Every tool invocation logs to `/Vault/Logs/YYYY-MM-DD.json`:
```json
{
  "timestamp": "2026-02-12T10:30:00Z",
  "action": "send_email",
  "server": "email_mcp",
  "parameters": {"to": "***@***.com", "subject": "Re: Invoice"},
  "result": "success",
  "dry_run": false,
  "plan_ref": "PLAN_abc123.md",
  "event_ref": "EVENT_def456.md"
}
```

### Rationale

The `@modelcontextprotocol/sdk` is the official SDK for building MCP servers.
Stdio transport is simplest for local operation (Claude Code spawns the server
as a child process). The shared utilities (audit, approval, dryrun) prevent
code duplication across servers and enforce consistent behavior.

### Alternatives Considered

- **Python MCP servers**: Possible via `mcp` Python package, but Node.js is
  specified in `PERSONAL_AI_EMPLOYEE.md` and better matches Playwright for
  browser automation.
- **HTTP transport**: More complex, needed for remote MCP servers (Platinum).
  Start with stdio; upgrade to HTTP for cloud deployment.
- **Single monolithic MCP server**: Simpler but violates separation of
  concerns and makes independent testing harder.

---

## 3. Claude Code Hooks — Ralph Wiggum Loop

### Decision: Use Claude Code's SubprocessCompleted hook to implement task continuation

### How Claude Code Hooks Work

Claude Code supports hooks — shell commands that run in response to lifecycle
events. The relevant hooks for the Ralph Wiggum loop:

**Hook Types:**
- `PreToolCall` — runs before a tool is called
- `PostToolCall` — runs after a tool completes
- `Notification` — runs on notifications
- `Stop` — runs when Claude Code is about to stop (key for Ralph Wiggum)
- `SubprocessCompleted` — runs when a background task finishes

**Stop Hook for Task Continuation:**

The Stop hook fires when Claude Code determines it has finished responding.
A stop hook script can:
1. Check if the current task is actually complete
2. If NOT complete → output a continuation prompt → Claude continues
3. If complete → allow Claude to stop normally

**Configuration** (`.claude/settings.json` or project settings):
```json
{
  "hooks": {
    "Stop": [
      {
        "matcher": "",
        "command": "python check_task_completion.py"
      }
    ]
  }
}
```

**check_task_completion.py logic:**
1. Read the current plan from `/Plans/` (most recent active plan)
2. Check each step's completion status in frontmatter
3. If incomplete steps remain → print continuation message to stdout
4. If all steps complete → exit silently (Claude stops normally)

### Safeguards

- **Max iterations**: The script tracks iteration count in the plan's
  frontmatter (`iteration: N`). When N exceeds the configured maximum
  (default: 20), the script exits silently even if steps remain.
- **Blocker detection**: If a step has been attempted and failed permanently,
  the script surfaces the blocker rather than looping forever.
- **User override**: User can set `status: paused` in plan frontmatter to
  halt the loop at any time.

### Rationale

The stop hook is the most natural implementation of the Ralph Wiggum pattern
described in `PERSONAL_AI_EMPLOYEE.md`. It preserves Claude's conversation
context between iterations (unlike re-invocation), uses file-based state
(consistent with the vault architecture), and has built-in safeguards via
the max iteration check.

### Alternatives Considered

- **External loop script**: A Python script that re-invokes `claude` CLI
  in a loop. Simpler but loses conversation context between invocations,
  making multi-step reasoning fragmented. Falls back to this if hooks are
  insufficient.
- **Claude Code subagents (Task tool)**: Claude spawning background agents
  for each step. Better parallelism but harder to coordinate sequential
  steps that depend on each other.
- **Obsidian Templater scripts**: Could trigger Claude on file changes but
  adds plugin dependency and is less controllable.

### Implementation Notes

- The stop hook script MUST be lightweight (< 1 second execution)
- Plan frontmatter tracks: `current_step`, `iteration`, `max_iterations`,
  `status` (active/paused/complete/blocked)
- Each step completion updates the plan file before the next iteration

---

## 4. WhatsApp Watcher Feasibility

### Decision: Use WhatsApp Web automation (whatsapp-web.js via Node.js bridge) for hackathon; defer official API to production

### Feasibility Assessment

| Approach | Setup Time | Cost | Reliability | Hackathon Viable? |
|----------|-----------|------|-------------|-------------------|
| **WhatsApp Business API** (official) | Days — requires Meta business verification, phone number provisioning, webhook hosting | Free tier: 1000 conversations/month | High (official) | No — verification takes days |
| **WhatsApp Cloud API** | Hours — Meta developer account + webhook | Free tier available | Medium-High | Maybe — needs public webhook URL |
| **whatsapp-web.js** (unofficial) | Minutes — scan QR code | Free | Medium — session can expire | Yes — fastest setup |
| **Mock/Simulation** | Minutes | Free | N/A (simulated) | Yes — for demo purposes |

### Rationale

For hackathon scope, the official WhatsApp Business API requires Meta business
verification that takes 1-3 business days — too slow. `whatsapp-web.js` is an
unofficial library that connects via WhatsApp Web protocol (QR code scan) and
can detect incoming messages in real-time. It's fast to set up and sufficient
for demonstration.

**Risk mitigation**: Sessions can expire (WhatsApp forces re-authentication
periodically). The Watcher should handle session loss gracefully and log the
error. For the hackathon demo, a fresh session scan is acceptable.

**Alternative**: If WhatsApp Web automation proves unreliable, implement a
mock WhatsApp Watcher that monitors a "drop folder" simulating WhatsApp
messages. This ensures the multi-source detection (Silver tier) requirement
is met regardless of WhatsApp API access.

### Alternatives Considered

- **Official Business API**: Most reliable but setup time exceeds hackathon
  window. Recommended for production.
- **Twilio WhatsApp Sandbox**: Quick setup via Twilio, but requires Twilio
  account and has message format limitations. Good middle ground if time
  permits.
- **Filesystem mock**: Monitor a `whatsapp_inbox/` folder for dropped `.txt`
  files. Zero API dependency. Use as fallback.

### Implementation Notes

- Use `whatsapp-web.js` npm package wrapped by a Python bridge script
  (Node.js child process spawned by the Python Watcher)
- OR implement entirely in Node.js and have the Python orchestrator
  manage it as a separate process
- QR code authentication stored in session file (not committed)
- Incoming message → create `.md` file in `/Needs_Action/` with:
  `source: whatsapp`, `reference_id: MSG_<id>`, `from: <phone>`,
  `summary: <message text>`

---

## 5. Obsidian Dataview for Dashboard

### Decision: Use Dataview plugin queries for dynamic dashboard sections

### Key Findings

- Dataview is the standard Obsidian plugin for dynamic queries
- Supports TABLE, LIST, TASK query types
- Reads YAML frontmatter natively
- Queries update in real-time as vault files change

### Dashboard Query Strategy

Already implemented in the email-processing skill's `DASHBOARD_QUERIES.md`.
The same pattern extends to the full dashboard:

- **Inbox count**: `FROM "Needs_Action" WHERE type = "event"`
- **Priority items**: `WHERE priority = "URGENT" OR priority = "HIGH"`
- **Stale plans**: `WHERE status = "pending_approval" AND date(created) < date(today) - dur(1 day)`
- **Recent activity**: `FROM "Done" SORT received DESC LIMIT 10`

### Requirements

- Dataview plugin must be installed in the Obsidian vault
- All event/plan/log files must have consistent YAML frontmatter
- Dashboard.md uses Dataview code blocks for dynamic sections
- Static sections (links, instructions) use standard Markdown

---

## 6. Vault Sync Strategy (Platinum Tier)

### Decision: Git-based sync with local-wins conflict resolution

### Comparison

| Factor | Git Sync | Syncthing | Obsidian Sync |
|--------|---------|-----------|---------------|
| **Setup** | Moderate (SSH keys, cron) | Moderate (install, pair) | Easy (paid plugin) |
| **Real-time** | No (interval-based) | Yes (P2P) | Yes |
| **Conflict detection** | Yes (merge conflicts) | Yes (conflict files) | Yes (conflict files) |
| **Cost** | Free | Free | $8/month |
| **Already in toolchain** | Yes (GitHub Desktop) | No | No |
| **Offline support** | Full (distributed) | Full (P2P) | Requires internet |

### Rationale

Git is already required (GitHub Desktop in prerequisites). Using Git for
vault sync means no additional tooling. The sync script:
1. Cloud: commit + push on a schedule (every 5 min)
2. Local: pull on a schedule (every 5 min) + push approvals immediately
3. Conflicts: `git merge -s ours` for local-wins (local changes override
   cloud changes)
4. Backup: conflicting cloud versions preserved in a `cloud-backup` branch

### Deferred to Implementation

- Exact cron/Task Scheduler interval
- SSH key vs HTTPS authentication for cloud Git
- Whether to use bare repo or shared remote (GitHub)

---

## Summary of Decisions

| # | Topic | Decision | Confidence |
|---|-------|----------|------------|
| 1 | Email access | IMAP for hackathon; Gmail API as upgrade path | High |
| 2 | MCP servers | @modelcontextprotocol/sdk, stdio transport, shared utilities | High |
| 3 | Ralph Wiggum | Claude Code Stop hook with file-based checkpoints | Medium-High |
| 4 | WhatsApp | whatsapp-web.js for hackathon; mock as fallback | Medium |
| 5 | Dashboard | Dataview plugin queries on frontmatter fields | High |
| 6 | Vault sync | Git-based with local-wins conflict resolution | High |

**All NEEDS CLARIFICATION items resolved. Proceeding to Phase 1 design.**
