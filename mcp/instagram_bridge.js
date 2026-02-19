/**
 * Instagram Bridge — Playwright-based automation for Instagram posting and DMs.
 *
 * Architecture:
 *   Instagram (Chromium) <-> Playwright <-> JSON files <-> Python Orchestrator
 *
 * - First run: opens headed browser for manual Instagram login, saves session
 * - Subsequent runs: reuses session (headed by default, --headless flag available)
 * - Polls watchers/outgoing/instagram/ for POST_*.json -> posts via Instagram
 * - Polls watchers/outgoing/instagram/ for REPLY_*.json -> sends DM replies
 * - Scans incoming DMs -> watchers/incoming/instagram/msg_IG_*.json
 *
 * Note: Instagram requires an image for posts. POST_*.json must include image_path.
 *
 * Usage:
 *   node mcp/instagram_bridge.js              # headed (default)
 *   node mcp/instagram_bridge.js --headless   # headless if session exists
 */

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Directories
const INCOMING_DIR = path.join(PROJECT_ROOT, 'watchers', 'incoming', 'instagram');
const OUTGOING_DIR = path.join(PROJECT_ROOT, 'watchers', 'outgoing', 'instagram');
const SESSION_DIR = path.join(PROJECT_ROOT, '.instagram-session');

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
  console.log(`[${ts}] [instagram-bridge] ${msg}`);
}

function generateMessageId() {
  return `IG_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Wait for Instagram to be ready (login page or already logged in).
 */
async function waitForInstagramReady(page, timeoutMs = 120_000) {
  log('Waiting for Instagram to load...');

  const result = await Promise.race([
    page.waitForSelector('input[name="username"]', { timeout: timeoutMs })
      .then(() => 'login').catch(() => null),
    page.waitForSelector('svg[aria-label="Home"]', { timeout: timeoutMs })
      .then(() => 'ready').catch(() => null),
    page.waitForSelector('[aria-label="Home"]', { timeout: timeoutMs })
      .then(async () => {
        await page.waitForTimeout(2000);
        return 'ready';
      }).catch(() => null),
  ]);

  return result;
}

/**
 * Wait for user to log in manually.
 */
async function waitForLogin(page) {
  log('Login page detected — please log in to Instagram manually in the browser window.');
  log('  Enter your credentials and complete any 2FA prompts.');

  await page.waitForSelector('svg[aria-label="Home"], [aria-label="Home"]', { timeout: 300_000 });
  log('Login successful!');
}

/**
 * Post content to Instagram (requires image).
 */
async function postToInstagram(page, imagePath, caption) {
  try {
    if (!imagePath || !fs.existsSync(imagePath)) {
      log(`Image not found: ${imagePath}`);
      return false;
    }

    await page.goto('https://www.instagram.com/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);

    // Click Create / New post button
    const createSelectors = [
      'svg[aria-label="New post"]',
      '[aria-label="New post"]',
      'a[href="/create/style/"]',
      'svg[aria-label="New Post"]',
    ];

    let createBtn = null;
    for (const sel of createSelectors) {
      createBtn = await page.$(sel);
      if (createBtn) {
        log(`Found Create button via: ${sel}`);
        break;
      }
    }

    if (!createBtn) {
      log('Could not find Create/New post button');
      return false;
    }

    await createBtn.click();
    await page.waitForTimeout(2000);

    // Upload image via file chooser
    const fileInput = await page.$('input[type="file"][accept*="image"]');
    if (fileInput) {
      await fileInput.setInputFiles(imagePath);
    } else {
      // Try drag-drop area
      const [fileChooser] = await Promise.all([
        page.waitForEvent('filechooser', { timeout: 5000 }),
        page.click('button:has-text("Select from computer"), button:has-text("Select From Computer")'),
      ]);
      await fileChooser.setFiles(imagePath);
    }

    await page.waitForTimeout(2000);

    // Click Next (crop step) — use force click to bypass overlays
    const nextSelectors = [
      'button:has-text("Next")',
      '[aria-label="Next"]',
      'div[role="button"]:has-text("Next")',
    ];

    async function clickNext(stepName) {
      for (const sel of nextSelectors) {
        const nextBtn = await page.$(sel);
        if (nextBtn) {
          try {
            await nextBtn.click({ force: true });
          } catch {
            await page.evaluate((el) => el.click(), nextBtn);
          }
          log(`Clicked Next (${stepName})`);
          await page.waitForTimeout(2000);
          return true;
        }
      }
      log(`Next button not found for ${stepName}`);
      return false;
    }

    await clickNext('crop');
    await clickNext('filter');

    // Add caption
    const captionSelectors = [
      'textarea[aria-label="Write a caption..."]',
      'textarea[aria-label*="caption"]',
      'div[contenteditable="true"][role="textbox"]',
      'textarea[placeholder*="Write a caption"]',
    ];

    let captionBox = null;
    for (const sel of captionSelectors) {
      captionBox = await page.$(sel);
      if (captionBox) {
        log(`Found caption box via: ${sel}`);
        break;
      }
    }

    if (captionBox && caption) {
      await captionBox.click();
      await page.waitForTimeout(300);
      await page.keyboard.type(caption, { delay: 10 });
      await page.waitForTimeout(500);
    }

    // Click Share — the button is in the top-right corner of the creation dialog header
    // Use Playwright locator API with text matching for more reliable clicking
    let shared = false;

    // Strategy 1: Use locator with getByRole
    try {
      const shareLocator = page.getByRole('button', { name: 'Share' });
      const count = await shareLocator.count();
      if (count > 0) {
        // Click the last matching "Share" button (dialog header is usually last/topmost)
        const btn = shareLocator.nth(count - 1);
        await btn.click({ timeout: 10000 });
        shared = true;
        log(`Clicked Share via getByRole (${count} matches, clicked last)`);
      }
    } catch (e1) {
      log(`getByRole Share failed: ${e1.message}`);
    }

    // Strategy 2: Find all elements with "Share" text and click the one inside the dialog header
    if (!shared) {
      try {
        const shareBtn = await page.evaluate(() => {
          // Find the creation dialog
          const dialogs = document.querySelectorAll('[role="dialog"]');
          for (const dialog of dialogs) {
            // Look for Share text in the header area
            const allElements = dialog.querySelectorAll('div[role="button"], button, span');
            for (const el of allElements) {
              if (el.textContent.trim() === 'Share') {
                el.click();
                return true;
              }
            }
          }
          return false;
        });
        if (shareBtn) {
          shared = true;
          log('Clicked Share via JS dialog scan');
        }
      } catch (e2) {
        log(`JS dialog scan failed: ${e2.message}`);
      }
    }

    // Strategy 3: CSS selector fallbacks with force click
    if (!shared) {
      const shareSelectors = [
        'div[role="dialog"] div[role="button"]:has-text("Share")',
        'div[role="dialog"] button:has-text("Share")',
        'button:has-text("Share")',
        '[aria-label="Share"]',
      ];
      for (const sel of shareSelectors) {
        const shareBtn = await page.$(sel);
        if (shareBtn) {
          log(`Found Share button via: ${sel}`);
          try {
            await shareBtn.click({ force: true });
            shared = true;
            break;
          } catch {
            try {
              await page.evaluate((el) => el.click(), shareBtn);
              shared = true;
              break;
            } catch {}
          }
        }
      }
    }

    if (!shared) {
      log('Could not click Share button');
      return false;
    }

    // Wait and verify post was shared
    let confirmed = false;
    for (let i = 0; i < 15; i++) {
      await page.waitForTimeout(2000);
      // Check for success indicators
      const sharedText = await page.$('text="Your post has been shared"');
      const reel = await page.$('text="Your reel has been shared"');
      const profileLink = await page.$('a:has-text("Your profile")');
      // Also check if the create dialog closed (we're back on feed)
      const createDialog = await page.$('[aria-label="Create new post"], [aria-label="Crop"]');

      if (sharedText || reel || profileLink) {
        confirmed = true;
        log('Post confirmed — "Your post has been shared" detected!');
        break;
      }
      if (!createDialog && i > 3) {
        confirmed = true;
        log('Post likely published — creation dialog closed.');
        break;
      }
    }

    if (confirmed) {
      log('Post published successfully!');
    } else {
      log('Post may not have been published — no confirmation detected');
    }
    return confirmed;
  } catch (err) {
    log(`postToInstagram error: ${err.message}`);
    return false;
  }
}

/**
 * Scan for unread incoming DMs from Instagram Direct.
 */
async function scanIncomingMessages(page) {
  try {
    await page.goto('https://www.instagram.com/direct/inbox/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);

    // Look for unread indicators (bold text, blue dots)
    const unreadSelectors = [
      'div[role="listbox"] div[role="button"] span[style*="font-weight: 600"]',
      '[aria-label*="unread"]',
      'div[role="listbox"] div[role="button"]',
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

    log(`Found ${chatRows.length} DM threads to check`);
    let count = 0;

    for (const row of chatRows) {
      if (count >= MAX_MESSAGES_PER_SCAN) break;

      try {
        const fromName = await row.evaluate((el) => {
          const nameEl = el.querySelector('span[dir="auto"]') || el.querySelector('span');
          return nameEl ? nameEl.textContent.trim() : 'Unknown';
        });

        await row.click();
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
            platform: 'instagram',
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
 * Send a DM reply via Instagram Direct.
 */
async function sendInstagramDM(page, to, message) {
  try {
    await page.goto('https://www.instagram.com/direct/inbox/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    // Search for user
    const searchBtn = await page.$('button:has-text("Send message"), [aria-label="New message"]');
    if (searchBtn) {
      await searchBtn.click();
      await page.waitForTimeout(1000);
    }

    const searchInput = await page.$('input[placeholder="Search..."], input[name="queryBox"]');
    if (!searchInput) {
      log('Could not find DM search box');
      return false;
    }

    await searchInput.fill(to);
    await page.waitForTimeout(2000);

    // Click first result
    const result = await page.$('div[role="dialog"] button:has-text("' + to + '"), div[role="listbox"] div[role="button"]');
    if (!result) {
      log(`Contact not found: ${to}`);
      await page.keyboard.press('Escape');
      return false;
    }
    await result.click();
    await page.waitForTimeout(500);

    // Click "Chat" or "Next" to open thread
    const chatBtn = await page.$('button:has-text("Chat"), button:has-text("Next")');
    if (chatBtn) {
      await chatBtn.click();
      await page.waitForTimeout(1000);
    }

    // Type message
    const composeSelectors = [
      'textarea[placeholder="Message..."]',
      'div[contenteditable="true"][role="textbox"]',
      'textarea[aria-label="Message"]',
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
    await page.keyboard.type(message, { delay: 10 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);

    log(`DM sent to ${to}`);
    return true;
  } catch (err) {
    log(`sendInstagramDM error: ${err.message}`);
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

    const { content, image_path } = post;
    if (!image_path) {
      log(`Skipping ${file}: Instagram requires image_path`);
      continue;
    }

    log(`Publishing post with image: ${image_path}`);

    const posted = await postToInstagram(page, image_path, content || '');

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

    const sent = await sendInstagramDM(page, to, message);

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
    log('No session found — launching headed browser for manual Instagram login.');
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
  await page.goto('https://www.instagram.com/', { waitUntil: 'domcontentloaded' });

  const state = await waitForInstagramReady(page);

  if (state === 'login') {
    await waitForLogin(page);
  } else if (state === 'ready') {
    log('Session restored — already logged in.');
  } else {
    log('Instagram did not load. Retrying in 30s...');
    await page.waitForTimeout(30_000);
    const retry = await waitForInstagramReady(page, 60_000);
    if (retry !== 'ready') {
      log('ERROR: Could not connect. Try: node mcp/instagram_bridge.js');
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
