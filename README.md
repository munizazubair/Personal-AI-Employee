# Personal AI Employee

**Your life and business on autopilot. Local-first, agent-driven, human-in-the-loop.**

A local-first autonomous agent system that proactively manages personal and business affairs 24/7. It detects events from external sources (email, messaging, file changes), reasons about required actions, and executes approved plans — all coordinated through an Obsidian vault as the single source of truth.

## Tier Declaration

This project implements **all four hackathon tiers**:

| Tier | Status | Key Capabilities |
|------|--------|------------------|
| **Bronze** | PASS | Vault structure, Dashboard, Gmail Watcher, basic logging |
| **Silver** | PASS | Multi-source detection, Plan.md reasoning, human approval flow, MCP server |
| **Gold** | PASS | Ralph Wiggum autonomous loop, CEO Briefing, multiple MCP servers, full audit trail |
| **Platinum** | PENDING | Docker deployment, vault sync, cloud/local work-zone specialization |

## Architecture

```
Perception (Watchers)     Reasoning (Claude)      Action (MCP Servers)
┌─────────────────┐      ┌──────────────┐        ┌─────────────────┐
│  Gmail Watcher   │─────▶│              │───────▶│  Email MCP      │
│  WhatsApp Watcher│─────▶│  Orchestrator │───────▶│  Browser MCP    │
│  Filesystem Watch│─────▶│  + Claude Code│───────▶│  Calendar MCP   │
└─────────────────┘      └──────────────┘        └─────────────────┘
        │                       │                        │
        ▼                       ▼                        ▼
   Needs_Action/            Plans/                    Done/
   (Event .md files)     (Plan .md files)        (Completed .md files)
                                │
                         Pending_Approval/
                        (Human-in-the-loop)
```

**Perception**: Python Watcher scripts monitor Gmail (IMAP), WhatsApp (mock), and filesystem for events, creating structured Markdown files in the vault.

**Reasoning**: The orchestrator coordinates watchers, scans for new events, and creates plan stubs. Claude Code fills in the reasoning steps. The Ralph Wiggum stop hook drives autonomous multi-step task completion.

**Action**: MCP servers (email, browser, calendar) execute approved plans with full audit logging, dry-run support, and idempotency checking.

## Prerequisites

| Component | Requirement | Purpose |
|-----------|-------------|---------|
| Python | 3.13+ | Watchers, orchestrator, scripts |
| Node.js | v24+ LTS | MCP servers |
| Obsidian | v1.10.6+ | Vault dashboard |
| Claude Code | Active subscription | Reasoning engine |

## Quick Start

### 1. Clone and configure

```bash
git clone <repo-url>
cd Personal-AI-Employee

# Copy environment template and fill in credentials
cp .env.example .env
# Edit .env with your GMAIL_IMAP_USER, GMAIL_IMAP_PASSWORD, etc.
```

### 2. Install dependencies

```bash
# Python dependencies
pip install -e .

# MCP server dependencies
cd mcp && npm install && cd ..
```

### 3. Run in development mode (dry-run)

```bash
# Start the orchestrator with DEV_MODE=true (no real external actions)
python orchestrator.py --dev
```

### 4. Run with watchdog (production)

```bash
python watchdog.py
```

### 5. Open in Obsidian

Open the `AI_Employee_Vault/` folder as an Obsidian vault. Navigate to `Dashboard.md` for the management overview.

## Project Structure

```
Personal-AI-Employee/
├── orchestrator.py           # Central coordinator (spawns watchers, manages plans)
├── watchdog.py               # Supervisor process (restarts orchestrator on crash)
├── main.py                   # Entry point
│
├── watchers/                 # Perception layer
│   ├── base_watcher.py       # Abstract base class (polling, dedup, backoff)
│   ├── gmail_watcher.py      # IMAP-based email monitoring
│   ├── whatsapp_watcher.py   # Mock messaging monitor
│   ├── filesystem_watcher.py # File system change detection
│   ├── config.py             # Environment configuration loader
│   ├── frontmatter.py        # YAML frontmatter parser/writer
│   └── logger.py             # Structured JSON logging with secret redaction
│
├── mcp/                      # Action layer (MCP servers)
│   ├── email_mcp.js          # Send/draft/read email tools
│   ├── browser_mcp.js        # LinkedIn posting, screenshots, form filling
│   ├── calendar_mcp.js       # Event creation and listing
│   └── shared/               # Shared MCP utilities
│       ├── audit.js           # Audit logging with redaction
│       ├── dryrun.js          # DEV_MODE dry-run wrapper
│       └── approval.js        # Plan approval and idempotency checking
│
├── scripts/
│   ├── ralph_wiggum_hook.py  # Claude Code stop hook for autonomous loop
│   ├── ceo_briefing.py       # Periodic CEO Briefing generator
│   ├── cleanup_logs.py       # 90-day log retention enforcement
│   ├── schedule_health_check.py  # Watcher heartbeat monitoring
│   ├── vault_sync.py         # Git-based vault synchronization
│   └── verify/               # Tier verification scripts
│       ├── verify_bronze.py
│       ├── verify_silver.py
│       ├── verify_gold.py
│       └── verify_platinum.py
│
├── AI_Employee_Vault/        # Obsidian vault (single source of truth)
│   ├── Dashboard.md          # Management overview with Dataview queries
│   ├── Company_Handbook.md   # Agent policies and SOPs
│   ├── Business_Goals.md     # Goals and KPI templates
│   ├── Needs_Action/         # Detected events awaiting processing
│   ├── Plans/                # Generated action plans
│   ├── Pending_Approval/     # Plans requiring human approval
│   ├── Done/                 # Completed events and plans
│   ├── Briefings/            # CEO Briefing documents
│   └── Logs/                 # Structured JSON audit logs
│
├── Dockerfile                # Container image (Python + Node.js)
├── docker-compose.yml        # Cloud deployment configuration
├── .env.example              # Environment variable template
└── .env.cloud                # Cloud zone configuration
```

## Verification

Each tier has an automated verification script:

```bash
python scripts/verify/verify_bronze.py     # 7 checks
python scripts/verify/verify_silver.py     # 7 checks (includes Bronze)
python scripts/verify/verify_gold.py       # 7 checks (includes Silver)
python scripts/verify/verify_platinum.py   # 5 checks (includes Gold)
```

## Key Design Decisions

- **IMAP over Gmail API**: Zero external dependencies, stdlib only, short-lived connections per poll cycle
- **MCP SDK with stdio**: Standard Model Context Protocol for Claude Code tool integration
- **File-based IPC**: All state in Markdown with YAML frontmatter — no databases, no in-memory queues
- **Ralph Wiggum stop hook**: Claude Code hook pattern that checks plan completion and re-invokes autonomously
- **Local-wins conflict resolution**: Git-based vault sync where local (human) always takes precedence
- **Mock WhatsApp**: Drop folder for .json files simulating messages (real API requires Business verification)

## Security

- No secrets committed to version control (`.env` in `.gitignore`)
- `DEV_MODE` flag controls all external-facing actions (dry-run simulation)
- Secret redaction in all logs: emails masked (`s***@e***.com`), phones masked (`***-***-1234`), API keys replaced with `[REDACTED]`
- Human approval required for all sensitive actions (send email, post to LinkedIn, create calendar events, financial operations)
- Work-zone enforcement: cloud instances cannot execute sensitive actions

## Cloud Deployment (Platinum)

```bash
# Build and run in cloud mode
docker-compose up -d

# Cloud detects and drafts; local approves and executes
# Sync vault between cloud and local:
python scripts/vault_sync.py push   # Push local changes to remote
python scripts/vault_sync.py pull   # Pull cloud changes (local-wins on conflict)
```

## Reference

See [PERSONAL_AI_EMPLOYEE.md](PERSONAL_AI_EMPLOYEE.md) for the full architectural blueprint and hackathon guide.
