/**
 * Instagram MCP Server — provides Instagram action tools for Claude Code.
 *
 * Tools: post_instagram, read_instagram_dms, reply_instagram_dm, instagram_summary
 * Uses @modelcontextprotocol/sdk with stdio transport.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import { appendAuditLog } from './shared/audit.js';
import { isDryRun } from './shared/dryrun.js';
import { checkApproval, checkIdempotency, writeCompletionMarker } from './shared/approval.js';

const PROJECT_ROOT = process.cwd();
const INCOMING_DIR = path.join(PROJECT_ROOT, 'watchers', 'incoming', 'instagram');
const OUTGOING_DIR = path.join(PROJECT_ROOT, 'watchers', 'outgoing', 'instagram');

// Ensure directories exist
for (const dir of [INCOMING_DIR, OUTGOING_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const server = new McpServer({
  name: 'instagram-mcp',
  version: '1.0.0',
});

/**
 * post_instagram — Create an Instagram post (image + caption required).
 * Requires human approval.
 */
server.tool(
  'post_instagram',
  'Create an Instagram post (image + caption). Requires human approval via plan status.',
  {
    image_path: z.string().min(1).describe('Absolute path to the image file'),
    caption: z.string().optional().default('').describe('Post caption text'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
  },
  async ({ image_path, caption, plan_ref, step = 1 }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would post to Instagram: image="${image_path}", caption="${caption.substring(0, 60)}..."`;
      appendAuditLog({ action: 'post_instagram', server: 'instagram_mcp', plan_ref, step, parameters: { image_path, caption: caption.substring(0, 50) }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({ action: 'post_instagram', server: 'instagram_mcp', plan_ref, step, parameters: { image_path }, result: 'failure', result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    const idempotency = checkIdempotency(plan_ref, step, 'post_instagram');
    if (idempotency.alreadyExecuted) {
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    // Validate image exists
    if (!fs.existsSync(image_path)) {
      const error = `Image not found: ${image_path}`;
      appendAuditLog({ action: 'post_instagram', server: 'instagram_mcp', plan_ref, step, parameters: { image_path }, result: 'failure', result_details: error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'IMAGE_NOT_FOUND', message: error }) }], isError: true };
    }

    // Queue the post for the bridge
    const timestamp = new Date().toISOString();
    const filename = `POST_${Date.now()}.json`;
    const post = { content: caption, image_path, timestamp, plan_ref, status: 'queued' };
    fs.writeFileSync(path.join(OUTGOING_DIR, filename), JSON.stringify(post, null, 2), 'utf-8');

    const result = `Instagram post queued: ${filename}`;
    appendAuditLog({ action: 'post_instagram', server: 'instagram_mcp', plan_ref, step, parameters: { image_path, caption: caption.substring(0, 50) }, result: 'success', result_details: result, dry_run: false, duration_ms: Date.now() - startTime });
    writeCompletionMarker(plan_ref, step, 'post_instagram', result);

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * read_instagram_dms — List recent DMs from incoming directory.
 * Auto-approved (read-only).
 */
server.tool(
  'read_instagram_dms',
  'List recent Instagram DMs from incoming directory. Auto-approved (read-only).',
  {
    limit: z.number().optional().default(20).describe('Max number of messages to return'),
  },
  async ({ limit }) => {
    const startTime = Date.now();

    let files;
    try {
      files = fs.readdirSync(INCOMING_DIR)
        .filter((f) => f.startsWith('msg_IG_') && f.endsWith('.json'))
        .sort()
        .slice(-limit);
    } catch {
      files = [];
    }

    const messages = files.map((f) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(INCOMING_DIR, f), 'utf-8'));
      } catch {
        return { file: f, error: 'Could not parse' };
      }
    });

    const result = JSON.stringify({ count: messages.length, messages }, null, 2);
    appendAuditLog({ action: 'read_instagram_dms', server: 'instagram_mcp', parameters: { limit }, result: 'success', result_details: `${messages.length} messages`, dry_run: isDryRun(), duration_ms: Date.now() - startTime });

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * reply_instagram_dm — Send a DM reply via outgoing queue.
 * Requires human approval.
 */
server.tool(
  'reply_instagram_dm',
  'Send an Instagram DM reply. Requires human approval via plan status.',
  {
    to: z.string().min(1).describe('Recipient username'),
    message: z.string().min(1).describe('Message to send'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
  },
  async ({ to, message, plan_ref, step = 1 }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would send Instagram DM to ${to}: "${message.substring(0, 50)}..."`;
      appendAuditLog({ action: 'reply_instagram_dm', server: 'instagram_mcp', plan_ref, step, parameters: { to, message: message.substring(0, 50) }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({ action: 'reply_instagram_dm', server: 'instagram_mcp', plan_ref, step, parameters: { to }, result: 'failure', result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    const idempotency = checkIdempotency(plan_ref, step, 'reply_instagram_dm');
    if (idempotency.alreadyExecuted) {
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    const timestamp = new Date().toISOString();
    const filename = `REPLY_${to.replace(/\s+/g, '_')}_${Date.now()}.json`;
    const reply = { to, message, timestamp, plan_ref, status: 'queued' };
    fs.writeFileSync(path.join(OUTGOING_DIR, filename), JSON.stringify(reply, null, 2), 'utf-8');

    const result = `Instagram DM reply queued: ${filename}`;
    appendAuditLog({ action: 'reply_instagram_dm', server: 'instagram_mcp', plan_ref, step, parameters: { to, message: message.substring(0, 50) }, result: 'success', result_details: result, dry_run: false, duration_ms: Date.now() - startTime });
    writeCompletionMarker(plan_ref, step, 'reply_instagram_dm', result);

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * instagram_summary — Count posts published, DMs received/sent.
 * Auto-approved (read-only).
 */
server.tool(
  'instagram_summary',
  'Get Instagram activity summary. Auto-approved (read-only).',
  {},
  async () => {
    const startTime = Date.now();

    let incomingFiles = [];
    let outgoingPosts = [];
    let outgoingReplies = [];

    try { incomingFiles = fs.readdirSync(INCOMING_DIR).filter((f) => f.endsWith('.json') && f !== 'processed_ids.json'); } catch { /* empty */ }
    try { outgoingPosts = fs.readdirSync(OUTGOING_DIR).filter((f) => f.startsWith('POST_')); } catch { /* empty */ }
    try { outgoingReplies = fs.readdirSync(OUTGOING_DIR).filter((f) => f.startsWith('REPLY_')); } catch { /* empty */ }

    const sentPosts = outgoingPosts.filter((f) => {
      try { return JSON.parse(fs.readFileSync(path.join(OUTGOING_DIR, f), 'utf-8')).status === 'sent'; } catch { return false; }
    });
    const sentReplies = outgoingReplies.filter((f) => {
      try { return JSON.parse(fs.readFileSync(path.join(OUTGOING_DIR, f), 'utf-8')).status === 'sent'; } catch { return false; }
    });

    const summary = {
      dms_received: incomingFiles.length,
      posts_queued: outgoingPosts.length - sentPosts.length,
      posts_sent: sentPosts.length,
      dm_replies_queued: outgoingReplies.length - sentReplies.length,
      dm_replies_sent: sentReplies.length,
    };

    const result = JSON.stringify(summary, null, 2);
    appendAuditLog({ action: 'instagram_summary', server: 'instagram_mcp', parameters: {}, result: 'success', result_details: result, dry_run: isDryRun(), duration_ms: Date.now() - startTime });

    return { content: [{ type: 'text', text: result }] };
  }
);

// Start server with stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);
