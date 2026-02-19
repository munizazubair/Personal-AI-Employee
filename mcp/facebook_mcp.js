/**
 * Facebook MCP Server — provides Facebook action tools for Claude Code.
 *
 * Tools: post_facebook, read_facebook_dms, reply_facebook_dm, facebook_summary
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
const INCOMING_DIR = path.join(PROJECT_ROOT, 'watchers', 'incoming', 'facebook');
const OUTGOING_DIR = path.join(PROJECT_ROOT, 'watchers', 'outgoing', 'facebook');

// Ensure directories exist
for (const dir of [INCOMING_DIR, OUTGOING_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const server = new McpServer({
  name: 'facebook-mcp',
  version: '1.0.0',
});

/**
 * post_facebook — Create a Facebook post (text).
 * Requires human approval.
 */
server.tool(
  'post_facebook',
  'Create a Facebook post. Requires human approval via plan status.',
  {
    content: z.string().min(1).describe('Post content text'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
  },
  async ({ content, plan_ref, step = 1 }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would post to Facebook: "${content.substring(0, 60)}..."`;
      appendAuditLog({ action: 'post_facebook', server: 'facebook_mcp', plan_ref, step, parameters: { content }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({ action: 'post_facebook', server: 'facebook_mcp', plan_ref, step, parameters: { content: content.substring(0, 50) }, result: 'failure', result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    const idempotency = checkIdempotency(plan_ref, step, 'post_facebook');
    if (idempotency.alreadyExecuted) {
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    // Queue the post for the bridge
    const timestamp = new Date().toISOString();
    const filename = `POST_${Date.now()}.json`;
    const post = { content, timestamp, plan_ref, status: 'queued' };
    fs.writeFileSync(path.join(OUTGOING_DIR, filename), JSON.stringify(post, null, 2), 'utf-8');

    const result = `Facebook post queued: ${filename}`;
    appendAuditLog({ action: 'post_facebook', server: 'facebook_mcp', plan_ref, step, parameters: { content: content.substring(0, 50) }, result: 'success', result_details: result, dry_run: false, duration_ms: Date.now() - startTime });
    writeCompletionMarker(plan_ref, step, 'post_facebook', result);

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * read_facebook_dms — List recent DMs from incoming directory.
 * Auto-approved (read-only).
 */
server.tool(
  'read_facebook_dms',
  'List recent Facebook DMs from incoming directory. Auto-approved (read-only).',
  {
    limit: z.number().optional().default(20).describe('Max number of messages to return'),
  },
  async ({ limit }) => {
    const startTime = Date.now();

    let files;
    try {
      files = fs.readdirSync(INCOMING_DIR)
        .filter((f) => f.startsWith('msg_FB_') && f.endsWith('.json'))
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
    appendAuditLog({ action: 'read_facebook_dms', server: 'facebook_mcp', parameters: { limit }, result: 'success', result_details: `${messages.length} messages`, dry_run: isDryRun(), duration_ms: Date.now() - startTime });

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * reply_facebook_dm — Send a DM reply via outgoing queue.
 * Requires human approval.
 */
server.tool(
  'reply_facebook_dm',
  'Send a Facebook DM reply. Requires human approval via plan status.',
  {
    to: z.string().min(1).describe('Recipient name or ID'),
    message: z.string().min(1).describe('Message to send'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
  },
  async ({ to, message, plan_ref, step = 1 }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would send Facebook DM to ${to}: "${message.substring(0, 50)}..."`;
      appendAuditLog({ action: 'reply_facebook_dm', server: 'facebook_mcp', plan_ref, step, parameters: { to, message: message.substring(0, 50) }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({ action: 'reply_facebook_dm', server: 'facebook_mcp', plan_ref, step, parameters: { to }, result: 'failure', result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    const idempotency = checkIdempotency(plan_ref, step, 'reply_facebook_dm');
    if (idempotency.alreadyExecuted) {
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    const timestamp = new Date().toISOString();
    const filename = `REPLY_${to.replace(/\s+/g, '_')}_${Date.now()}.json`;
    const reply = { to, message, timestamp, plan_ref, status: 'queued' };
    fs.writeFileSync(path.join(OUTGOING_DIR, filename), JSON.stringify(reply, null, 2), 'utf-8');

    const result = `Facebook DM reply queued: ${filename}`;
    appendAuditLog({ action: 'reply_facebook_dm', server: 'facebook_mcp', plan_ref, step, parameters: { to, message: message.substring(0, 50) }, result: 'success', result_details: result, dry_run: false, duration_ms: Date.now() - startTime });
    writeCompletionMarker(plan_ref, step, 'reply_facebook_dm', result);

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * facebook_summary — Count posts published, DMs received/sent.
 * Auto-approved (read-only).
 */
server.tool(
  'facebook_summary',
  'Get Facebook activity summary. Auto-approved (read-only).',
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
    appendAuditLog({ action: 'facebook_summary', server: 'facebook_mcp', parameters: {}, result: 'success', result_details: result, dry_run: isDryRun(), duration_ms: Date.now() - startTime });

    return { content: [{ type: 'text', text: result }] };
  }
);

// Start server with stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);
