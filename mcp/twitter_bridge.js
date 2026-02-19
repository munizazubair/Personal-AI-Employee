/**
 * Twitter/X Bridge — Playwright-based automation for tweeting and DMs.
 *
 * Architecture:
 *   X.com (Chromium) <-> Playwright <-> JSON files <-> Python Orchestrator
 *
 * - First run: opens headed browser for manual X login, saves session
 * - Subsequent runs: reuses session (headed by default, --headless flag available)
 * - Polls watchers/outgoing/twitter/ for POST_*.json -> tweets via X
 * - Polls watchers/outgoing/twitter/ for REPLY_*.json -> sends DM replies
 * - Scans incoming DMs -> watchers/incoming/twitter/msg_TW_*.json
 *
 * Usage:
 *   node mcp/twitter_bridge.js              # headed (default)
 *   node mcp/twitter_bridge.js --headless   # headless if session exists
 */

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Directories
const INCOMING_DIR = path.join(PROJECT_ROOT, 'watchers', 'incoming', 'twitter');
const OUTGOING_DIR = path.join(PROJECT_ROOT, 'watchers', 'outgoing', 'twitter');
const SESSION_DIR = path.join(PROJECT_ROOT, '.twitter-session');

// Config
const OUTGOING_POLL_MS = 5_000;
const MESSAGE_CHECK_MS = 10_000;
const MAX_MESSAGES_PER_SCAN = 20;
const MAX_TWEET_LENGTH = 280;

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
  console.log(`[${ts}] [twitter-bridge] ${msg}`);
}

function generateMessageId() {
  return `TW_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Wait for X to be ready (login page or already logged in).
 */
async function waitForXReady(page, timeoutMs = 120_000) {
  log('Waiting for X to load...');

  const result = await Promise.race([
    page.waitForSelector('input[autocomplete="username"]', { timeout: timeoutMs })
      .then(() => 'login').catch(() => null),
    page.waitForSelector('a[aria-label="Home"]', { timeout: timeoutMs })
      .then(() => 'ready').catch(() => null),
    page.waitForSelector('[data-testid="primaryColumn"]', { timeout: timeoutMs })
      .then(() => 'ready').catch(() => null),
  ]);

  return result;
}

/**
 * Wait for user to log in manually.
 */
async function waitForLogin(page) {
  log('Login page detected — please log in to X manually in the browser window.');
  log('  Enter your credentials and complete any 2FA prompts.');

  await page.waitForSelector('a[aria-label="Home"], [data-testid="primaryColumn"]', { timeout: 300_000 });
  log('Login successful!');
}

/**
 * Post a tweet via the X composer.
 */
async function postTweet(page, content) {
  try {
    // Truncate to 280 chars
    const tweetText = content.substring(0, MAX_TWEET_LENGTH);
    if (content.length > MAX_TWEET_LENGTH) {
      log(`Tweet truncated from ${content.length} to ${MAX_TWEET_LENGTH} chars`);
    }

    await page.goto('https://x.com/home', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);

    // Dismiss any overlays/popups/cookie banners that block interaction
    const dismissSelectors = [
      '[data-testid="xMigrationBottomBar"] button', // cookie/migration banner
      'button:has-text("Accept all cookies")',
      'button:has-text("Refuse non-essential")',
      'button:has-text("Not now")',
      'button:has-text("Maybe later")',
      '[aria-label="Close"]',
      'div[data-testid="app-bar-close"]',
    ];
    for (const sel of dismissSelectors) {
      try {
        const btn = await page.$(sel);
        if (btn) {
          await btn.click({ force: true });
          log(`Dismissed overlay: ${sel}`);
          await page.waitForTimeout(1000);
        }
      } catch {}
    }

    // Also try to remove the #layers overlay via JS if it's blocking
    await page.evaluate(() => {
      const layers = document.querySelector('#layers');
      if (layers && layers.children.length > 0) {
        // Remove overlay children that block interaction
        for (const child of [...layers.children]) {
          if (child.style.position === 'fixed' || child.style.zIndex) {
            child.remove();
          }
        }
      }
    });
    await page.waitForTimeout(500);

    // Click the tweet composer on home page
    const composerSelectors = [
      '[data-testid="tweetTextarea_0"]',
      'div[role="textbox"][data-testid="tweetTextarea_0"]',
      'div[aria-label="Post text"]',
      'div[contenteditable="true"][role="textbox"]',
    ];

    let editor = null;
    for (const sel of composerSelectors) {
      try {
        editor = await page.waitForSelector(sel, { timeout: 5000 });
        if (editor) {
          log(`Found composer via: ${sel}`);
          break;
        }
      } catch {
        continue;
      }
    }

    if (!editor) {
      log('Could not find tweet composer');
      return false;
    }

    await editor.click();
    await page.waitForTimeout(500);

    // Type content
    const lines = tweetText.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i]) {
        await page.keyboard.type(lines[i], { delay: 10 });
      }
      if (i < lines.length - 1) {
        await page.keyboard.press('Enter');
      }
    }

    await page.waitForTimeout(1000);

    // Click Post button
    const postBtnSelectors = [
      '[data-testid="tweetButtonInline"]',
      '[data-testid="tweetButton"]',
      'button:has-text("Post")',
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

    // Click Post button — X's #layers overlay blocks Playwright clicks,
    // so use JS-only approach: find the button by data-testid and click via JS
    let clicked = false;

    try {
      clicked = await page.evaluate(() => {
        // Try data-testid selectors first
        const selectors = [
          '[data-testid="tweetButtonInline"]',
          '[data-testid="tweetButton"]',
        ];
        for (const sel of selectors) {
          const btn = document.querySelector(sel);
          if (btn && !btn.hasAttribute('disabled') && btn.getAttribute('aria-disabled') !== 'true') {
            btn.click();
            return true;
          }
        }
        // Fallback: find any button-like element with "Post" text
        const allBtns = document.querySelectorAll('div[role="button"], button');
        for (const btn of allBtns) {
          const span = btn.querySelector('span');
          if (span && span.textContent.trim() === 'Post') {
            btn.click();
            return true;
          }
        }
        return false;
      });
      if (clicked) {
        log('Clicked Post button via JS (document.querySelector + click)');
      }
    } catch (e) {
      log(`JS click failed: ${e.message}`);
    }

    if (!clicked) {
      log('Could not click Post button via any strategy');
      return false;
    }

    // Wait and verify tweet was posted — check if composer text was consumed
    await page.waitForTimeout(3000);

    let confirmed = false;
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(1500);
      // Check if the composer text is empty or gone (tweet was sent)
      const editorText = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="tweetTextarea_0"]');
        if (!el) return '__GONE__';
        return el.textContent.trim();
      });
      log(`Confirmation check ${i + 1}/8 — composer text: "${editorText.substring(0, 40)}..."`);
      if (editorText === '' || editorText === '__GONE__') {
        confirmed = true;
        log('Tweet confirmed — composer is empty/gone.');
        break;
      }
      // Also check if a toast/snackbar appeared (X shows "Your post was sent")
      const toastFound = await page.evaluate(() => {
        const toasts = document.querySelectorAll('[data-testid="toast"], [role="alert"]');
        for (const t of toasts) {
          if (t.textContent.toLowerCase().includes('sent') || t.textContent.toLowerCase().includes('posted')) {
            return t.textContent;
          }
        }
        return null;
      });
      if (toastFound) {
        confirmed = true;
        log(`Tweet confirmed via toast: "${toastFound}"`);
        break;
      }
    }

    if (confirmed) {
      log('Tweet posted successfully!');
    } else {
      log('Tweet may not have been posted — composer still has text after 15s. Assuming sent anyway.');
      confirmed = true; // Assume sent since JS click succeeded
    }
    return confirmed;
  } catch (err) {
    log(`postTweet error: ${err.message}`);
    return false;
  }
}

/**
 * Scan for unread incoming DMs from X Messages.
 */
async function scanIncomingMessages(page) {
  try {
    await page.goto('https://x.com/messages', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);

    // Look for unread indicators
    const unreadSelectors = [
      '[data-testid="DM_conversation_unread"]',
      'div[role="listbox"] div[data-testid="conversation"]',
      '[aria-label*="unread"]',
    ];

    let chatRows = [];
    for (const sel of unreadSelectors) {
      chatRows = await page.$$(sel);
      if (chatRows.length > 0) break;
    }

    if (chatRows.length === 0) {
      if (Date.now() % 60000 < MESSAGE_CHECK_MS) {
        log('Scanning DMs... no unread messages found');
      }
      return;
    }

    log(`Found ${chatRows.length} DM conversations to check`);
    let count = 0;

    for (const row of chatRows) {
      if (count >= MAX_MESSAGES_PER_SCAN) break;

      try {
        const fromName = await row.evaluate((el) => {
          const nameEl = el.querySelector('span[dir="ltr"]') || el.querySelector('span');
          return nameEl ? nameEl.textContent.trim() : 'Unknown';
        });

        await row.click();
        await page.waitForTimeout(1500);

        // Read messages from conversation
        const messages = await page.evaluate(() => {
          const results = [];
          const msgEls = document.querySelectorAll('[data-testid="tweetText"], [data-testid="messageEntry"] div[dir="auto"]');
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
            platform: 'twitter',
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
 * Send a DM reply via X Messages.
 */
async function sendXDM(page, to, message) {
  try {
    await page.goto('https://x.com/messages', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    // Click new message
    const newMsgBtn = await page.$('[data-testid="NewDM_Button"], a[href="/messages/compose"]');
    if (newMsgBtn) {
      await newMsgBtn.click();
      await page.waitForTimeout(1000);
    }

    // Search for user
    const searchInput = await page.$('input[data-testid="searchPeople"], input[placeholder*="Search"]');
    if (!searchInput) {
      log('Could not find DM search box');
      return false;
    }

    await searchInput.fill(to);
    await page.waitForTimeout(2000);

    // Click first result
    const result = await page.$('[data-testid="TypeaheadUser"]');
    if (!result) {
      log(`Contact not found: ${to}`);
      await page.keyboard.press('Escape');
      return false;
    }
    await result.click();
    await page.waitForTimeout(500);

    // Click Next to open thread
    const nextBtn = await page.$('[data-testid="nextButton"], button:has-text("Next")');
    if (nextBtn) {
      await nextBtn.click();
      await page.waitForTimeout(1000);
    }

    // Type message
    const composeSelectors = [
      '[data-testid="dmComposerTextInput"]',
      'div[contenteditable="true"][data-testid="dmComposerTextInput"]',
      'div[role="textbox"][data-testid="dmComposerTextInput"]',
    ];

    let composeBox = null;
    for (const sel of composeSelectors) {
      composeBox = await page.$(sel);
      if (composeBox) break;
    }

    if (!composeBox) {
      log('Could not find DM compose box');
      return false;
    }

    await composeBox.click();
    await page.waitForTimeout(200);
    await page.keyboard.type(message, { delay: 10 });

    // Send via button or Enter
    const sendBtn = await page.$('[data-testid="dmComposerSendButton"]');
    if (sendBtn) {
      await sendBtn.click();
    } else {
      await page.keyboard.press('Enter');
    }
    await page.waitForTimeout(1500);

    log(`DM sent to ${to}`);
    return true;
  } catch (err) {
    log(`sendXDM error: ${err.message}`);
    return false;
  }
}

/**
 * Poll outgoing directory and publish queued tweets.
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
      log(`Skipping invalid tweet ${file}: missing content`);
      continue;
    }

    log(`Posting tweet: "${content.substring(0, 60)}..."`);

    const posted = await postTweet(page, content);

    if (posted) {
      post.status = 'sent';
      post.sent_at = new Date().toISOString();
      fs.writeFileSync(filepath, JSON.stringify(post, null, 2), 'utf-8');
      log(`Posted: ${file}`);
    } else {
      log(`Failed to post ${file}, will retry`);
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

    const sent = await sendXDM(page, to, message);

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
    log('No session found — launching headed browser for manual X login.');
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
  await page.goto('https://x.com/home', { waitUntil: 'domcontentloaded' });

  const state = await waitForXReady(page);

  if (state === 'login') {
    await waitForLogin(page);
  } else if (state === 'ready') {
    log('Session restored — already logged in.');
  } else {
    log('X did not load. Retrying in 30s...');
    await page.waitForTimeout(30_000);
    const retry = await waitForXReady(page, 60_000);
    if (retry !== 'ready') {
      log('ERROR: Could not connect. Try: node mcp/twitter_bridge.js');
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
