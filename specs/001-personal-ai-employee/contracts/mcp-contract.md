# MCP Server Contract

**Version**: 1.0 | **Date**: 2026-02-12

All MCP servers MUST implement this contract. Shared utilities in
`mcp/shared/` enforce common behavior.

---

## Server Structure

Each MCP server is a Node.js script using `@modelcontextprotocol/sdk`
with stdio transport.

```
mcp/{name}_mcp.js
```

Registered in `.claude/settings.json` as an MCP server so Claude Code
can invoke its tools.

---

## Tool Handler Contract

Every tool (action) MUST follow this execution flow:

```
1. Validate inputs       → reject malformed requests
2. Check DEV_MODE        → if true, simulate and log [DRY-RUN]
3. Check approval status → read plan frontmatter; block if unapproved
4. Check idempotency     → if already executed, return cached result
5. Execute action        → perform the external operation
6. Write audit log       → append to /Vault/Logs/YYYY-MM-DD.json
7. Return result         → structured response to Claude
```

### Input Validation

- Every tool defines required and optional parameters
- Missing required parameters → return error with field name
- Invalid parameter types → return error with expected type
- No silent fallbacks; fail explicitly

### Approval Verification

For tools that modify external state:

1. Read the `plan_ref` parameter (path to plan file)
2. Parse plan frontmatter
3. Check `status` is `approved` or `executing`
4. If not approved → return `{ error: "APPROVAL_REQUIRED", plan_ref }`

### Idempotency

- Each action execution writes a completion marker:
  `{plan_ref}_{step}_{action}.completed` in `/Vault/Logs/`
- Before executing, check if marker exists
- If exists → return cached result from marker file
- If not → execute and write marker

### Dry-Run Mode

When `DEV_MODE=true` (from environment variable):
- Skip actual execution
- Log `[DRY-RUN]` entry with what would have been done
- Return simulated success response
- All parameters still validated (catch errors before production)

---

## Audit Log Entry Format

Every tool invocation MUST produce:

```json
{
  "timestamp": "ISO 8601",
  "action": "tool_name",
  "server": "mcp_server_name",
  "plan_ref": "PLAN_xxx.md",
  "event_ref": "EVENT_xxx.md",
  "step": 1,
  "parameters": { "redacted parameters" },
  "result": "success | failure | skipped | dry_run",
  "result_details": "human-readable outcome",
  "dry_run": true | false,
  "duration_ms": 150
}
```

### Secret Redaction Rules

- Email addresses: `s***@e***.com` (first char + *** + @ + first char + ***)
- API keys: `[REDACTED]`
- Phone numbers: `***-***-1234` (last 4 digits only)
- URLs: keep domain, redact path parameters
- Message bodies: first 50 characters + `[TRUNCATED]`

---

## Error Response Format

```json
{
  "error": "ERROR_CODE",
  "message": "Human-readable description",
  "details": { "additional context" },
  "retryable": true | false
}
```

Error codes:
- `VALIDATION_ERROR` — invalid inputs
- `APPROVAL_REQUIRED` — action not approved
- `ALREADY_EXECUTED` — idempotency check triggered
- `EXTERNAL_ERROR` — third-party service failure
- `AUTH_ERROR` — authentication/authorization failure
- `RATE_LIMITED` — external API rate limit hit

---

## MCP Server Registry

All servers registered in `.claude/settings.json`:

```json
{
  "mcpServers": {
    "email": {
      "command": "node",
      "args": ["mcp/email_mcp.js"],
      "env": {
        "VAULT_PATH": "./AI_Employee_Vault",
        "DEV_MODE": "true"
      }
    },
    "browser": {
      "command": "node",
      "args": ["mcp/browser_mcp.js"],
      "env": {
        "VAULT_PATH": "./AI_Employee_Vault",
        "DEV_MODE": "true"
      }
    }
  }
}
```

---

## Tool Definitions per Server

### email_mcp.js

| Tool | Parameters | Approval | Description |
|------|-----------|----------|-------------|
| `send_email` | to, subject, body, plan_ref | Required | Send email via Gmail API |
| `draft_email` | to, subject, body, plan_ref | Auto | Create draft (no send) |
| `read_email` | message_id | Auto | Read email content |

### browser_mcp.js

| Tool | Parameters | Approval | Description |
|------|-----------|----------|-------------|
| `post_linkedin` | content, plan_ref | Required | Post to LinkedIn |
| `screenshot_page` | url, plan_ref | Auto | Take page screenshot |
| `fill_form` | url, fields, plan_ref | Required | Fill and submit web form |

### calendar_mcp.js

| Tool | Parameters | Approval | Description |
|------|-----------|----------|-------------|
| `create_event` | title, date, time, duration, plan_ref | Required | Create calendar event |
| `list_events` | date_range | Auto | List upcoming events |
