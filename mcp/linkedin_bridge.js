/**
 * LinkedIn Bridge — Playwright-based automation for LinkedIn posting.
 *
 * Architecture:
 *   LinkedIn (Chromium) <-> Playwright <-> JSON files <-> Python Orchestrator
 *
 * - First run: opens headed browser for manual LinkedIn login, saves session
 * - Subsequent runs: reuses session (headed by default, --headless flag available)
 * - Polls watchers/outgoing/linkedin/ for POST_*.json -> posts via LinkedIn
 *
 * Usage:
 *   node mcp/linkedin_bridge.js              # headed (default)
 *   node mcp/linkedin_bridge.js --headless   # headless if session exists
 */

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Directories
const OUTGOING_DIR = path.join(PROJECT_ROOT, 'watchers', 'outgoing', 'linkedin');
const SESSION_DIR = path.join(PROJECT_ROOT, '.linkedin-session');

// Config
const OUTGOING_POLL_MS = 5_000;

// Ensure directories exist
for (const dir of [OUTGOING_DIR, SESSION_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

function log(msg) {
  const ts = new Date().toISOString().replace('T', ' ').substring(0, 19);
  console.log(`[${ts}] [linkedin-bridge] ${msg}`);
}

/**
 * Wait for LinkedIn to be ready (login page or already logged in).
 */
async function waitForLinkedInReady(page, timeoutMs = 120_000) {
  log('Waiting for LinkedIn to load...');

  // Race: login form vs already logged in (feed page)
  const result = await Promise.race([
    page.waitForSelector('input#username, input[name="session_key"]', { timeout: timeoutMs })
      .then(() => 'login').catch(() => null),
    page.waitForSelector('[data-test-id="feed-sort"], .feed-shared-update-v2, .share-box-feed-entry__trigger', { timeout: timeoutMs })
      .then(() => 'ready').catch(() => null),
    // Also detect the feed nav item as a sign of being logged in
    page.waitForSelector('a[href*="/feed"]', { timeout: timeoutMs })
      .then(async () => {
        // Double-check we're actually on the feed or a logged-in page
        await page.waitForTimeout(2000);
        const url = page.url();
        if (url.includes('/feed') || url.includes('/in/')) return 'ready';
        return null;
      }).catch(() => null),
  ]);

  return result;
}

/**
 * Wait for user to log in manually.
 */
async function waitForLogin(page) {
  log('Login page detected — please log in to LinkedIn manually in the browser window.');
  log('  Enter your credentials and complete any 2FA prompts.');

  // Wait for the feed to appear after login (up to 5 minutes for manual login + 2FA)
  await page.waitForSelector('.share-box-feed-entry__trigger, [data-test-id="feed-sort"], .feed-shared-update-v2', {
    timeout: 300_000,
  });
  log('Login successful!');
}

/**
 * Post content to LinkedIn via the feed composer.
 */
async function postToLinkedIn(page, content) {
  try {
    // Navigate to the feed
    await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);

    // Click "Start a post" button — try multiple selectors
    const startPostSelectors = [
      '.share-box-feed-entry__trigger',
      'button.share-box-feed-entry__trigger',
      '[data-test-id="share-box-feed-entry__trigger"]',
      'button[aria-label*="Start a post"]',
      '.artdeco-card button.artdeco-button',
    ];

    let startBtn = null;
    for (const sel of startPostSelectors) {
      startBtn = await page.$(sel);
      if (startBtn) {
        log(`Found "Start a post" via: ${sel}`);
        break;
      }
    }

    if (!startBtn) {
      log('Could not find "Start a post" button');
      return false;
    }

    await startBtn.click();
    await page.waitForTimeout(2000);

    // Wait for the post editor modal to appear
    const editorSelectors = [
      '.ql-editor[data-placeholder]',
      '.ql-editor',
      'div[role="textbox"][contenteditable="true"]',
      '.share-creation-state__text-editor .ql-editor',
      '[data-test-id="share-creation-state__text-editor"] .ql-editor',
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

    // Click the editor to focus it
    await editor.click();
    await page.waitForTimeout(500);

    // Type the content line by line to preserve formatting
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
      'button.share-actions__primary-action',
      'button[data-test-id="share-actions__primary-action"]',
      'button:has-text("Post")',
      '.share-box_actions button.artdeco-button--primary',
    ];

    let postBtn = null;
    for (const sel of postBtnSelectors) {
      try {
        postBtn = await page.$(sel);
        if (postBtn) {
          // Verify button is enabled
          const disabled = await postBtn.getAttribute('disabled');
          if (disabled === null) {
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
    log(`postToLinkedIn error: ${err.message}`);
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

    // Only process queued posts
    if (post.status !== 'queued') continue;

    const { content } = post;
    if (!content) {
      log(`Skipping invalid post ${file}: missing content`);
      continue;
    }

    log(`Publishing post: "${content.substring(0, 60)}..."`);

    const posted = await postToLinkedIn(page, content);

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
 * Main entry point.
 */
async function main() {
  const headless = process.argv.includes('--headless');
  const hasSession = fs.existsSync(path.join(SESSION_DIR, 'Default'))
    || fs.existsSync(path.join(SESSION_DIR, 'state.json'));

  log(`Starting (headless: ${headless}, session: ${hasSession})`);

  if (!hasSession) {
    log('No session found — launching headed browser for manual LinkedIn login.');
  }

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
  await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded' });

  const state = await waitForLinkedInReady(page);

  if (state === 'login') {
    await waitForLogin(page);
  } else if (state === 'ready') {
    log('Session restored — already logged in.');
  } else {
    log('LinkedIn did not load. Retrying in 30s...');
    await page.waitForTimeout(30_000);
    const retry = await waitForLinkedInReady(page, 60_000);
    if (retry !== 'ready') {
      log('ERROR: Could not connect. Try: node mcp/linkedin_bridge.js');
      await browser.close();
      process.exit(1);
    }
  }

  log('Bridge is running. Ctrl+C to stop.');

  // Graceful shutdown
  const shutdown = async () => {
    log('Shutting down...');
    await browser.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // Main loop: poll for outgoing posts
  while (true) {
    await processOutgoingPosts(page);
    await page.waitForTimeout(OUTGOING_POLL_MS);
  }
}

main().catch((err) => {
  log(`Fatal: ${err.message}`);
  console.error(err);
  process.exit(1);
});
