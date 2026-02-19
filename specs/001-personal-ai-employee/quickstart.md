# Quickstart: Personal AI Employee

**Branch**: `001-personal-ai-employee` | **Date**: 2026-02-12

Get the system running from a clean checkout.

---

## Prerequisites

| Component | Version | Check Command |
|-----------|---------|---------------|
| Python | 3.13+ | `python --version` |
| Node.js | v24+ LTS | `node --version` |
| Obsidian | v1.10.6+ | Open Obsidian → Settings → About |
| Claude Code | Active subscription | `claude --version` |
| Git | Latest | `git --version` |

---

## Setup Steps

### 1. Clone and Install

```bash
git clone <repo-url>
cd Personal-AI-Employee
git checkout 001-personal-ai-employee
```

### 2. Python Environment

```bash
python -m venv venv
venv\Scripts\activate          # Windows
pip install -r requirements.txt
```

### 3. Node.js Dependencies

```bash
cd mcp
npm install
cd ..
```

### 4. Environment Configuration

```bash
copy .env.example .env
# Edit .env with your credentials
```

Required `.env` variables:

```env
# Gmail (choose one auth method)
GMAIL_CREDENTIALS_PATH=./credentials.json
GMAIL_TOKEN_PATH=./token.json
# OR for IMAP:
GMAIL_IMAP_USER=your@gmail.com
GMAIL_IMAP_PASSWORD=your-app-password

# Vault
VAULT_PATH=./AI_Employee_Vault

# Operational
DEV_MODE=true
LOG_LEVEL=INFO
MAX_RETRY_ATTEMPTS=3
POLLING_INTERVAL=30
```

### 5. Gmail API Setup (if using Gmail API)

1. Go to Google Cloud Console → Create project
2. Enable Gmail API
3. Create OAuth2 credentials (Desktop app)
4. Download `credentials.json` to project root
5. First run will open browser for consent → creates `token.json`

### 6. Open Vault in Obsidian

1. Open Obsidian
2. "Open folder as vault" → select `AI_Employee_Vault/`
3. Install Dataview plugin (Community plugins → Dataview)
4. Open `Dashboard.md` → verify links work

---

## Running the System

### Development Mode (Recommended First Run)

```bash
# Verify vault structure
python scripts/verify/verify_bronze.py

# Start with DEV_MODE=true (no external actions)
python orchestrator.py --dev
```

### Individual Components

```bash
# Run Gmail Watcher only
python -m watchers.gmail_watcher

# Run Filesystem Watcher only
python -m watchers.filesystem_watcher

# Test MCP server
node mcp/email_mcp.js
```

### Full System

```bash
# Start orchestrator (manages all Watchers)
python orchestrator.py

# In separate terminal: start watchdog
python watchdog.py
```

---

## Verification

### Bronze Tier

```bash
python scripts/verify/verify_bronze.py
```

Expected output:
```
[PASS] Dashboard.md exists and has valid structure
[PASS] Company_Handbook.md exists
[PASS] Vault folder structure valid
[PASS] Gmail Watcher creates event files
[PASS] Logs written to /Vault/Logs/
[PASS] Claude can read/write vault
[PASS] DEV_MODE dry-run works
---
Bronze: 7/7 PASSED
```

### Silver Tier

```bash
python scripts/verify/verify_silver.py
```

### Gold Tier

```bash
python scripts/verify/verify_gold.py
```

---

## Dry-Run Testing

All external actions can be tested without side effects:

```bash
# Set in .env
DEV_MODE=true

# Then run normally — all external calls are simulated
python orchestrator.py
```

Check logs for `[DRY-RUN]` markers:
```bash
python -c "import json; [print(l) for l in open('AI_Employee_Vault/Logs/2026-02-12.json') if 'dry_run' in l]"
```

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| `ModuleNotFoundError: yaml` | `pip install pyyaml` |
| Gmail auth fails | Delete `token.json`, re-run for new consent |
| Watcher crashes on start | Check `.env` credentials; check network |
| No events detected | Verify `POLLING_INTERVAL` in `.env`; check logs |
| Dashboard queries empty | Install Dataview plugin in Obsidian |
| MCP server not found | Run `npm install` in `mcp/` directory |
