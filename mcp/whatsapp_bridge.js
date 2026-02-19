/**
 * WhatsApp Web Bridge — Playwright-based automation for real WhatsApp messaging.
 *
 * Architecture:
 *   WhatsApp Web (Chromium) <-> Playwright <-> JSON files <-> Python Orchestrator
 *
 * - First run: opens headed browser for QR code scan, saves session
 * - Subsequent runs: reuses session (headless by default)
 * - Incoming messages -> watchers/incoming/whatsapp/*.json
 * - Polls watchers/outgoing/whatsapp/*.json -> sends via WhatsApp Web
 *
 * Usage:
 *   node mcp/whatsapp_bridge.js           # headless if session exists
 *   node mcp/whatsapp_bridge.js --headed  # force headed mode
 */

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Directories
const INCOMING_DIR = path.join(PROJECT_ROOT, 'watchers', 'incoming', 'whatsapp');
const OUTGOING_DIR = path.join(PROJECT_ROOT, 'watchers', 'outgoing', 'whatsapp');
const SESSION_DIR = path.join(PROJECT_ROOT, '.whatsapp-session');

// Config
const OUTGOING_POLL_MS = 5_000;
const MESSAGE_CHECK_MS = 10_000;
const MAX_MESSAGES_PER_SCAN = 20;

// Ensure directories exist
for (const dir of [INCOMING_DIR, OUTGOING_DIR, SESSION_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

/** Track processed messages to avoid duplicates. */
const processedMessages = new Set();

function loadProcessedIds() {
  const trackFile = path.join(SESSION_DIR, 'processed_ids.json');
  if (fs.existsSync(trackFile)) {
    try {
      const ids = JSON.parse(fs.readFileSync(trackFile, 'utf-8'));
      ids.forEach((id) => processedMessages.add(id));
      log(`Loaded ${ids.length} previously processed message IDs`);
    } catch {
      log('Warning: Could not parse processed_ids.json, starting fresh');
    }
  }
}

function saveProcessedIds() {
  const trackFile = path.join(SESSION_DIR, 'processed_ids.json');
  fs.writeFileSync(trackFile, JSON.stringify([...processedMessages]), 'utf-8');
}

function log(msg) {
  const ts = new Date().toISOString().replace('T', ' ').substring(0, 19);
  console.log(`[${ts}] [whatsapp-bridge] ${msg}`);
}

function generateMessageId() {
  return `WA_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Wait for WhatsApp Web to be ready (QR or logged in).
 */
async function waitForWhatsAppReady(page, timeoutMs = 120_000) {
  log('Waiting for WhatsApp Web to load...');
  await page.waitForSelector('#app', { timeout: timeoutMs });

  // Race: QR code vs already logged in
  const result = await Promise.race([
    page.waitForSelector('canvas[aria-label*="Scan"]', { timeout: timeoutMs })
      .then(() => 'qr').catch(() => null),
    page.waitForSelector('#pane-side', { timeout: timeoutMs })
      .then(() => 'ready').catch(() => null),
  ]);

  return result;
}

/**
 * Wait for user to scan QR code and login.
 */
async function waitForLogin(page) {
  log('QR code detected — scan with your phone:');
  log('  WhatsApp > Settings > Linked Devices > Link a Device');
  await page.waitForSelector('#pane-side', { timeout: 300_000 });
  log('Login successful!');
}

/**
 * Scan for unread incoming messages from the chat list.
 * Uses multiple selector strategies to handle WhatsApp Web DOM changes.
 */
async function scanIncomingMessages(page) {
  try {
    // Strategy 1: unread badge spans (green circles with numbers)
    let unreadChats = await page.$$('span[data-testid="icon-unread-count"]');

    // Strategy 2: aria-label containing "unread"
    if (unreadChats.length === 0) {
      unreadChats = await page.$$('[aria-label*="unread message"]');
    }

    // Strategy 3: the unread marker dot
    if (unreadChats.length === 0) {
      unreadChats = await page.$$('[data-testid="unread-count"]');
    }

    if (unreadChats.length === 0) {
      // Debug: log every 60s to confirm scanning is active
      if (Date.now() % 60000 < MESSAGE_CHECK_MS) {
        log('Scanning... no unread messages found');
      }
      return;
    }

    log(`Found ${unreadChats.length} unread indicators`);
    let count = 0;

    for (const badge of unreadChats) {
      if (count >= MAX_MESSAGES_PER_SCAN) break;

      try {
        // Navigate up to the chat row (the clickable list item)
        const chatRow = await badge.evaluateHandle((el) => {
          let node = el;
          // Walk up until we find the chat list item (role="listitem" or a clickable row)
          for (let i = 0; i < 10 && node.parentElement; i++) {
            node = node.parentElement;
            if (node.getAttribute('role') === 'listitem'
                || node.getAttribute('data-testid') === 'cell-frame-container'
                || node.getAttribute('tabindex') === '-1') {
              return node;
            }
          }
          return node;
        });

        // Get contact name from the chat row
        const fromName = await chatRow.evaluate((el) => {
          const span = el.querySelector('span[title]');
          return span ? span.getAttribute('title') : 'Unknown';
        });

        // Click the chat row to open conversation
        await chatRow.click();
        await page.waitForTimeout(1500);

        // Read messages from the conversation panel using multiple selectors
        const messages = await page.evaluate(() => {
          const results = [];

          // Strategy A: message-in containers
          let msgEls = document.querySelectorAll('[data-testid="msg-container"] .message-in');
          if (msgEls.length === 0) {
            // Strategy B: copyable-text with data-pre-plain-text (incoming)
            msgEls = document.querySelectorAll('.message-in .copyable-text[data-pre-plain-text]');
          }
          if (msgEls.length === 0) {
            // Strategy C: broader — any selectable text inside message-in
            msgEls = document.querySelectorAll('.message-in span.selectable-text');
          }
          if (msgEls.length === 0) {
            // Strategy D: all msg containers, filter for incoming
            msgEls = document.querySelectorAll('[data-testid="msg-container"]');
          }

          // Take last 5 messages
          const recent = Array.from(msgEls).slice(-5);
          for (const el of recent) {
            // Extract text content — try selectable-text first
            const textEl = el.querySelector('span.selectable-text span')
              || el.querySelector('.selectable-text')
              || el.querySelector('[class*="selectable-text"]')
              || el;
            const text = textEl?.textContent?.trim() || '';

            // Extract timestamp
            const copyable = el.closest('.copyable-text') || el.querySelector('.copyable-text');
            const ts = copyable?.getAttribute('data-pre-plain-text') || '';

            if (text) results.push({ text, timestamp: ts });
          }
          return results;
        });

        log(`Read ${messages.length} messages from ${fromName}`);

        for (const msg of messages) {
          if (!msg.text.trim()) continue;

          const dedupKey = `${fromName}:${msg.text.substring(0, 50)}`;
          if (processedMessages.has(dedupKey)) continue;

          const msgId = generateMessageId();
          const incoming = {
            id: msgId,
            from: fromName,
            from_name: fromName,
            message: msg.text.trim(),
            timestamp: new Date().toISOString(),
            raw_timestamp: msg.timestamp,
          };

          const filepath = path.join(INCOMING_DIR, `msg_${msgId}.json`);
          fs.writeFileSync(filepath, JSON.stringify(incoming, null, 2), 'utf-8');
          processedMessages.add(dedupKey);
          count++;
          log(`Incoming saved: msg_${msgId}.json from ${fromName}`);
        }
      } catch (err) {
        log(`Error reading chat: ${err.message}`);
      }
    }

    if (count > 0) saveProcessedIds();
  } catch (err) {
    log(`Error scanning messages: ${err.message}`);
  }
}

/**
 * Send a message to a contact via WhatsApp Web search.
 */
async function sendWhatsAppMessage(page, to, message) {
  try {
    // Click the search/new chat area at the top of the sidebar
    // Try multiple selectors for the search box
    const searchSelectors = [
      '[data-testid="chat-list-search"]',
      '[data-testid="search"]',
      'div[contenteditable="true"][data-tab="3"]',
      '#side div[contenteditable="true"]',
      'div[title="Search input textbox"]',
      '[role="textbox"][data-tab="3"]',
    ];

    let searchInput = null;
    for (const sel of searchSelectors) {
      searchInput = await page.$(sel);
      if (searchInput) {
        log(`Found search via: ${sel}`);
        break;
      }
    }

    if (!searchInput) {
      // Try clicking the search icon first, then find the input
      const searchBtn = await page.$('[data-testid="search"]') || await page.$('[data-icon="search"]');
      if (searchBtn) {
        await searchBtn.click();
        await page.waitForTimeout(500);
      }
      // Try again after clicking
      for (const sel of searchSelectors) {
        searchInput = await page.$(sel);
        if (searchInput) break;
      }
    }

    if (!searchInput) {
      // Last resort: find any contenteditable in the side panel
      searchInput = await page.$('#side [contenteditable="true"]');
    }

    if (!searchInput) {
      log('Could not find search box');
      return false;
    }

    await searchInput.click();
    await page.waitForTimeout(300);
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(200);
    await searchInput.type(to, { delay: 50 });
    await page.waitForTimeout(2000);

    // Click first matching chat result
    const resultSelectors = [
      '[data-testid="cell-frame-container"]',
      '#pane-side [role="listitem"]',
      '#pane-side span[title]',
    ];

    let chatResult = null;
    for (const sel of resultSelectors) {
      chatResult = await page.$(sel);
      if (chatResult) break;
    }

    if (!chatResult) {
      log(`Contact not found: ${to}`);
      // Clear search
      await page.keyboard.press('Escape');
      return false;
    }
    await chatResult.click();
    await page.waitForTimeout(1000);

    // Type message in compose box
    const composeSelectors = [
      '[data-testid="conversation-compose-box-input"]',
      'footer [contenteditable="true"]',
      'div[contenteditable="true"][data-tab="10"]',
      '#main footer [contenteditable="true"]',
      '#main [contenteditable="true"][role="textbox"]',
    ];

    let composeBox = null;
    for (const sel of composeSelectors) {
      composeBox = await page.$(sel);
      if (composeBox) break;
    }

    if (!composeBox) {
      log('Could not find compose box');
      return false;
    }

    await composeBox.click();
    await page.waitForTimeout(200);

    // Type multiline message
    const lines = message.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i]) {
        await composeBox.type(lines[i], { delay: 10 });
      }
      if (i < lines.length - 1) {
        await page.keyboard.down('Shift');
        await page.keyboard.press('Enter');
        await page.keyboard.up('Shift');
      }
    }

    // Send
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);

    log(`Message sent to ${to}`);
    return true;
  } catch (err) {
    log(`sendWhatsAppMessage error: ${err.message}`);
    return false;
  }
}

/**
 * Poll outgoing directory and send queued replies.
 */
async function processOutgoingReplies(page) {
  let files;
  try {
    files = fs.readdirSync(OUTGOING_DIR).filter((f) => f.startsWith('REPLY_') && f.endsWith('.json'));
  } catch {
    return;
  }

  for (const file of files) {
    const filepath = path.join(OUTGOING_DIR, file);
    let reply;

    try {
      reply = JSON.parse(fs.readFileSync(filepath, 'utf-8'));
    } catch (err) {
      log(`Error reading ${file}: ${err.message}`);
      continue;
    }

    // Only process queued replies (not already sent)
    if (reply.status !== 'queued') continue;

    const { to, message } = reply;
    if (!to || !message) {
      log(`Skipping invalid reply ${file}: missing to/message`);
      continue;
    }

    log(`Sending to ${to}: "${message.substring(0, 50)}..."`);

    const sent = await sendWhatsAppMessage(page, to, message);

    if (sent) {
      reply.status = 'sent';
      reply.sent_at = new Date().toISOString();
      fs.writeFileSync(filepath, JSON.stringify(reply, null, 2), 'utf-8');
      log(`Sent: ${file}`);
    } else {
      log(`Failed to send ${file}, will retry`);
    }
  }
}

/**
 * Main entry point.
 */
async function main() {
  const headless = process.argv.includes('--headless');
  const hasSession = fs.existsSync(path.join(SESSION_DIR, 'Default'))
    || fs.existsSync(path.join(SESSION_DIR, 'state.json'));

  log(`Starting (headless: ${headless}, session: ${hasSession})`);

  if (!hasSession && !headed) {
    log('No session found — launching headed browser for QR code scan.');
    log('Re-run with --headed if this does not open a window.');
  }

  loadProcessedIds();

  // Clean up stale lock file from previous crashed sessions
  const lockFile = path.join(SESSION_DIR, 'lockfile');
  if (fs.existsSync(lockFile)) {
    try {
      fs.unlinkSync(lockFile);
      log('Removed stale lockfile');
    } catch {
      log('Warning: Could not remove lockfile — another Chrome may be using it');
    }
  }

  const browser = await chromium.launchPersistentContext(SESSION_DIR, {
    headless,
    args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 800 },
    locale: 'en-US',
  });

  const page = await browser.newPage();
  await page.goto('https://web.whatsapp.com', { waitUntil: 'domcontentloaded' });

  const state = await waitForWhatsAppReady(page);

  if (state === 'qr') {
    await waitForLogin(page);
  } else if (state === 'ready') {
    log('Session restored — already logged in.');
  } else {
    log('WhatsApp Web did not load. Retrying in 30s...');
    await page.waitForTimeout(30_000);
    const retry = await waitForWhatsAppReady(page, 60_000);
    if (retry !== 'ready') {
      log('ERROR: Could not connect. Try: node mcp/whatsapp_bridge.js --headed');
      await browser.close();
      process.exit(1);
    }
  }

  log('Bridge is running. Ctrl+C to stop.');

  // Debug mode: dump DOM structure to help fix selectors
  if (process.argv.includes('--debug')) {
    log('DEBUG: Dumping chat list DOM...');
    const html = await page.evaluate(() => {
      const side = document.querySelector('#pane-side');
      return side ? side.innerHTML.substring(0, 3000) : 'pane-side not found';
    });
    console.log(html);
  }

  // Graceful shutdown
  const shutdown = async () => {
    log('Shutting down...');
    saveProcessedIds();
    await browser.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // Main loop
  while (true) {
    await scanIncomingMessages(page);
    await processOutgoingReplies(page);
    await page.waitForTimeout(Math.min(OUTGOING_POLL_MS, MESSAGE_CHECK_MS));
  }
}

main().catch((err) => {
  log(`Fatal: ${err.message}`);
  console.error(err);
  process.exit(1);
});
