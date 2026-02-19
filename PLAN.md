# Plan: Real WhatsApp Integration via Playwright

## Architecture

```
WhatsApp Web (Browser)
      ↕ Playwright
mcp/whatsapp_bridge.js          ← NEW: Node.js bridge script
      ↕ JSON files
watchers/incoming/whatsapp/     ← Incoming messages (already exists)
watchers/outgoing/whatsapp/     ← Outgoing replies (already exists)
      ↕
Python WhatsApp Watcher         ← Already reads incoming/
      ↕
Orchestrator                    ← Already writes outgoing/
```

## Changes Required

### 1. Install Playwright in mcp/
- Add `playwright` to mcp/package.json
- Run `npx playwright install chromium`

### 2. Create `mcp/whatsapp_bridge.js`
- Opens Chromium via Playwright, navigates to web.whatsapp.com
- First run: waits for QR scan, saves session to `.whatsapp-session/`
- Listens for new incoming messages
- On new message → writes JSON to `watchers/incoming/whatsapp/`
- Polls `watchers/outgoing/whatsapp/` for reply JSON files
- On reply file found → sends message via WhatsApp Web → deletes the reply file
- Headless mode after first QR scan

### 3. Update orchestrator `_send_whatsapp_mock` → `_send_whatsapp`
- Already writes to `watchers/outgoing/whatsapp/` — just rename the method

### 4. Add startup script
- `python orchestrator.py` starts Python watchers
- `node mcp/whatsapp_bridge.js` runs alongside (separate terminal)

## Files to create/modify
- `mcp/whatsapp_bridge.js` (NEW)
- `mcp/package.json` (add playwright dep)
- `orchestrator.py` (rename mock method)
- `.gitignore` (add .whatsapp-session/)
