/**
 * Facebook Bridge — Playwright-based automation for Facebook posting and DMs.
 *
 * Architecture:
 *   Facebook (Chromium) <-> Playwright <-> JSON files <-> Python Orchestrator
 *
 * - First run: opens headed browser for manual Facebook login, saves session
 * - Subsequent runs: reuses session (headed by default, --headless flag available)
 * - Polls watchers/outgoing/facebook/ for POST_*.json -> posts via Facebook
 * - Polls watchers/outgoing/facebook/ for REPLY_*.json -> sends DM replies
 * - Scans incoming DMs -> watchers/incoming/facebook/msg_FB_*.json
 *
 * Usage:
 *   node mcp/facebook_bridge.js              # headed (default)
 *   node mcp/facebook_bridge.js --headless   # headless if session exists
 */

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Directories
const INCOMING_DIR = path.join(PROJECT_ROOT, 'watchers', 'incoming', 'facebook');
const OUTGOING_DIR = path.join(PROJECT_ROOT, 'watchers', 'outgoing', 'facebook');
const SESSION_DIR = path.join(PROJECT_ROOT, '.facebook-session');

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
  const trackFile = path.join(INCOMING_DIR, 'processed_ids.json');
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
  const trackFile = path.join(INCOMING_DIR, 'processed_ids.json');
  fs.writeFileSync(trackFile, JSON.stringify([...processedMessages]), 'utf-8');
}

function log(msg) {
  const ts = new Date().toISOString().replace('T', ' ').substring(0, 19);
  console.log(`[${ts}] [facebook-bridge] ${msg}`);
}

function generateMessageId() {
  return `FB_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Wait for Facebook to be ready (login page or already logged in).
 */
async function waitForFacebookReady(page, timeoutMs = 120_000) {
  log('Waiting for Facebook to load...');

  const result = await Promise.race([
    page.waitForSelector('#email', { timeout: timeoutMs })
      .then(() => 'login').catch(() => null),
    page.waitForSelector('div[role="feed"]', { timeout: timeoutMs })
      .then(() => 'ready').catch(() => null),
    page.waitForSelector('[aria-label="Facebook"]', { timeout: timeoutMs })
      .then(async () => {
        await page.waitForTimeout(2000);
        return 'ready';
      }).catch(() => null),
    page.waitForSelector('[aria-label="Your profile"], [aria-label="Account"], [aria-label="Messenger"], [aria-label="Home"]', { timeout: timeoutMs })
      .then(() => 'ready').catch(() => null),
  ]);

  return result;
}

/**
 * Wait for user to log in manually.
 * Handles: feed, privacy center, recovery pages, notification popups.
 */
async function waitForLogin(page) {
  log('Login page detected — please log in to Facebook manually in the browser window.');
  log('  Enter your credentials and complete any 2FA prompts.');
  log('  After login, navigate to the Facebook home/feed page if redirected elsewhere.');

  const maxWait = 300_000; // 5 minutes
  const start = Date.now();

  while (Date.now() - start < maxWait) {
    try {
      // Check if we're on the feed
      const feed = await page.$('div[role="feed"]');
      if (feed) {
        log('Login successful — feed detected!');
        return;
      }

      // Check for common logged-in indicators (even if not on feed)
      const loggedInSelectors = [
        '[aria-label="Your profile"]',
        '[aria-label="Account"]',
        '[aria-label="Messenger"]',
        '[data-testid="royal_profile_link"]',
        'svg[aria-label="Your profile"]',
        '[aria-label="Home"]',
      ];
      let loggedIn = false;
      for (const sel of loggedInSelectors) {
        if (await page.$(sel)) { loggedIn = true; break; }
      }
      if (loggedIn) {
        // Already on facebook.com and logged in — accept it
        const currentUrl = page.url();
        if (currentUrl.includes('facebook.com') && !currentUrl.includes('/login') && !currentUrl.includes('/recover')) {
          log('Login successful — logged-in state detected!');
          return;
        }
        // Redirect to home if on login/recovery page
        log('Login detected but not on feed. Navigating to facebook.com...');
        await page.goto('https://www.facebook.com/', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(5000);
        log('Login successful — navigated to home!');
        return;
      }

      // Dismiss common popups
      const dismissSelectors = [
        '[aria-label="Close"]',
        '[aria-label="Decline optional cookies"]',
        'button:has-text("Not Now")',
        'button:has-text("Skip")',
      ];
      for (const sel of dismissSelectors) {
        const btn = await page.$(sel);
        if (btn) {
          try { await btn.click(); log(`Dismissed popup: ${sel}`); } catch {}
          await page.waitForTimeout(1000);
        }
      }

    } catch {
      // Ignore selector errors during polling
    }

    await page.waitForTimeout(3000);
  }

  throw new Error('Login timeout: feed not detected within 5 minutes');
}

/**
 * Post content to Facebook via the feed composer.
 */
async function postToFacebook(page, content) {
  try {
    await page.goto('https://www.facebook.com/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);

    // Click "What's on your mind?" button
    const composerSelectors = [
      '[aria-label="Create a post"]',
      'div[role="button"]:has-text("What\'s on your mind")',
      'span:has-text("What\'s on your mind")',
      '[data-testid="status-attachment-mentions-input"]',
    ];

    let composerBtn = null;
    for (const sel of composerSelectors) {
      composerBtn = await page.$(sel);
      if (composerBtn) {
        log(`Found composer via: ${sel}`);
        break;
      }
    }

    if (!composerBtn) {
      log('Could not find "What\'s on your mind" button');
      return false;
    }

    await composerBtn.click();
    await page.waitForTimeout(2000);

    // Wait for the post editor to appear
    const editorSelectors = [
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"][aria-label*="What\'s on your mind"]',
      'div[contenteditable="true"][data-lexical-editor="true"]',
      'form div[contenteditable="true"]',
    ];

    let editor = null;
    for (const sel of editorSelectors) {
      try {
        editor = await page.waitForSelector(sel, { timeout: 5000 });
        if (editor) {
          log(`Found editor via: ${sel}`);
          break;
        }
      } catch {
        continue;
      }
    }

    if (!editor) {
      log('Could not find post editor');
      return false;
    }

    await editor.click();
    await page.waitForTimeout(500);

    // Type the content line by line
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i]) {
        await page.keyboard.type(lines[i], { delay: 10 });
      }
      if (i < lines.length - 1) {
        await page.keyboard.press('Enter');
      }
    }

    await page.waitForTimeout(1000);

    // Click the "Post" button
    const postBtnSelectors = [
      'div[aria-label="Post"][role="button"]',
      'button:has-text("Post")',
      '[data-testid="react-composer-post-button"]',
      'form button[type="submit"]',
    ];

    let postBtn = null;
    for (const sel of postBtnSelectors) {
      try {
        postBtn = await page.$(sel);
        if (postBtn) {
          const disabled = await postBtn.getAttribute('disabled');
          const ariaDisabled = await postBtn.getAttribute('aria-disabled');
          if (disabled === null && ariaDisabled !== 'true') {
            log(`Found "Post" button via: ${sel}`);
            break;
          }
          postBtn = null;
        }
      } catch {
        continue;
      }
    }

    if (!postBtn) {
      log('Could not find enabled "Post" button');
      return false;
    }

    await postBtn.click();
    await page.waitForTimeout(3000);

    log('Post published successfully!');
    return true;
  } catch (err) {
    log(`postToFacebook error: ${err.message}`);
    return false;
  }
}

/**
 * Scan for unread incoming DMs from Facebook Messenger.
 */
async function scanIncomingMessages(page) {
  try {
    await page.goto('https://www.facebook.com/messages/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);

    // Look for unread message indicators
    const unreadSelectors = [
      '[aria-label*="unread"]',
      'span[data-testid="badge"]',
      'div[role="row"] span[style*="font-weight: bold"]',
    ];

    let unreadChats = [];
    for (const sel of unreadSelectors) {
      unreadChats = await page.$$(sel);
      if (unreadChats.length > 0) break;
    }

    if (unreadChats.length === 0) {
      if (Date.now() % 60000 < MESSAGE_CHECK_MS) {
        log('Scanning DMs... no unread messages found');
      }
      return;
    }

    log(`Found ${unreadChats.length} unread DM indicators`);
    let count = 0;

    for (const badge of unreadChats) {
      if (count >= MAX_MESSAGES_PER_SCAN) break;

      try {
        // Navigate up to the chat row
        const chatRow = await badge.evaluateHandle((el) => {
          let node = el;
          for (let i = 0; i < 10 && node.parentElement; i++) {
            node = node.parentElement;
            if (node.getAttribute('role') === 'row' || node.getAttribute('role') === 'listitem') {
              return node;
            }
          }
          return node;
        });

        // Get contact name
        const fromName = await chatRow.evaluate((el) => {
          const span = el.querySelector('span[dir="auto"]');
          return span ? span.textContent.trim() : 'Unknown';
        });

        // Click chat to open
        await chatRow.click();
        await page.waitForTimeout(1500);

        // Read messages from conversation
        const messages = await page.evaluate(() => {
          const results = [];
          const msgEls = document.querySelectorAll('div[role="row"] div[dir="auto"]');
          const recent = Array.from(msgEls).slice(-5);
          for (const el of recent) {
            const text = el.textContent?.trim() || '';
            if (text) results.push({ text, timestamp: new Date().toISOString() });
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
            platform: 'facebook',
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
    log(`Error scanning DMs: ${err.message}`);
  }
}

/**
 * Send a DM reply via Facebook Messenger.
 */
async function sendFacebookDM(page, to, message) {
  try {
    await page.goto('https://www.facebook.com/messages/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    // Search for contact
    const searchSelectors = [
      'input[aria-label="Search Messenger"]',
      'input[placeholder*="Search"]',
      '[data-testid="messenger-search-input"]',
    ];

    let searchInput = null;
    for (const sel of searchSelectors) {
      searchInput = await page.$(sel);
      if (searchInput) break;
    }

    if (!searchInput) {
      log('Could not find Messenger search box');
      return false;
    }

    await searchInput.click();
    await page.waitForTimeout(300);
    await searchInput.fill(to);
    await page.waitForTimeout(2000);

    // Click first matching result
    const result = await page.$('[role="listbox"] [role="option"]');
    if (!result) {
      log(`Contact not found: ${to}`);
      await page.keyboard.press('Escape');
      return false;
    }
    await result.click();
    await page.waitForTimeout(1000);

    // Type message in compose box
    const composeSelectors = [
      'div[aria-label="Message"][contenteditable="true"]',
      'div[role="textbox"][contenteditable="true"]',
      'footer div[contenteditable="true"]',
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

    const lines = message.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i]) {
        await page.keyboard.type(lines[i], { delay: 10 });
      }
      if (i < lines.length - 1) {
        await page.keyboard.down('Shift');
        await page.keyboard.press('Enter');
        await page.keyboard.up('Shift');
      }
    }

    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);

    log(`DM sent to ${to}`);
    return true;
  } catch (err) {
    log(`sendFacebookDM error: ${err.message}`);
    return false;
  }
}

/**
 * Poll outgoing directory and publish queued posts.
 */
async function processOutgoingPosts(page) {
  let files;
  try {
    files = fs.readdirSync(OUTGOING_DIR).filter((f) => f.startsWith('POST_') && f.endsWith('.json'));
  } catch {
    return;
  }

  for (const file of files) {
    const filepath = path.join(OUTGOING_DIR, file);
    let post;

    try {
      post = JSON.parse(fs.readFileSync(filepath, 'utf-8'));
    } catch (err) {
      log(`Error reading ${file}: ${err.message}`);
      continue;
    }

    if (post.status !== 'queued') continue;

    const { content } = post;
    if (!content) {
      log(`Skipping invalid post ${file}: missing content`);
      continue;
    }

    log(`Publishing post: "${content.substring(0, 60)}..."`);

    const posted = await postToFacebook(page, content);

    if (posted) {
      post.status = 'sent';
      post.sent_at = new Date().toISOString();
      fs.writeFileSync(filepath, JSON.stringify(post, null, 2), 'utf-8');
      log(`Published: ${file}`);
    } else {
      log(`Failed to publish ${file}, will retry`);
    }
  }
}

/**
 * Poll outgoing directory and send queued DM replies.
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

    if (reply.status !== 'queued') continue;

    const { to, message } = reply;
    if (!to || !message) {
      log(`Skipping invalid reply ${file}: missing to/message`);
      continue;
    }

    log(`Sending DM to ${to}: "${message.substring(0, 50)}..."`);

    const sent = await sendFacebookDM(page, to, message);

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

  if (!hasSession) {
    log('No session found — launching headed browser for manual Facebook login.');
  }

  loadProcessedIds();

  // Clean up stale lock file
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
  await page.goto('https://www.facebook.com/', { waitUntil: 'domcontentloaded' });

  const state = await waitForFacebookReady(page);

  if (state === 'login') {
    await waitForLogin(page);
  } else if (state === 'ready') {
    log('Session restored — already logged in.');
  } else {
    log('Facebook did not load. Retrying in 30s...');
    await page.waitForTimeout(30_000);
    const retry = await waitForFacebookReady(page, 60_000);
    if (retry !== 'ready') {
      log('ERROR: Could not connect. Try: node mcp/facebook_bridge.js');
      await browser.close();
      process.exit(1);
    }
  }

  log('Bridge is running. Ctrl+C to stop.');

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
  let scanCounter = 0;
  while (true) {
    await processOutgoingPosts(page);
    await processOutgoingReplies(page);

    // Scan DMs less frequently (every ~10s vs 5s for outgoing)
    scanCounter++;
    if (scanCounter % 2 === 0) {
      await scanIncomingMessages(page);
    }

    await page.waitForTimeout(OUTGOING_POLL_MS);
  }
}

main().catch((err) => {
  log(`Fatal: ${err.message}`);
  console.error(err);
  process.exit(1);
});
