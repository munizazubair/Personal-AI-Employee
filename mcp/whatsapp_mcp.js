/**
 * WhatsApp MCP Server — provides WhatsApp action tools for Claude Code.
 *
 * Tools: send_whatsapp, read_whatsapp_messages, reply_whatsapp, whatsapp_summary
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
const INCOMING_DIR = path.join(PROJECT_ROOT, 'watchers', 'incoming', 'whatsapp');
const OUTGOING_DIR = path.join(PROJECT_ROOT, 'watchers', 'outgoing', 'whatsapp');

// Ensure directories exist
for (const dir of [INCOMING_DIR, OUTGOING_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const server = new McpServer({
  name: 'whatsapp-mcp',
  version: '1.0.0',
});

/**
 * send_whatsapp — Send a WhatsApp message.
 * Requires human approval.
 */
server.tool(
  'send_whatsapp',
  'Send a WhatsApp message. Requires human approval via plan status.',
  {
    to: z.string().min(1).describe('Recipient name or phone number'),
    message: z.string().min(1).describe('Message to send'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
  },
  async ({ to, message, plan_ref, step = 1 }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would send WhatsApp message to ${to}: "${message.substring(0, 50)}..."`;
      appendAuditLog({ action: 'send_whatsapp', server: 'whatsapp_mcp', plan_ref, step, parameters: { to, message: message.substring(0, 50) }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({ action: 'send_whatsapp', server: 'whatsapp_mcp', plan_ref, step, parameters: { to }, result: 'failure', result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    const idempotency = checkIdempotency(plan_ref, step, 'send_whatsapp');
    if (idempotency.alreadyExecuted) {
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    const timestamp = new Date().toISOString();
    const filename = `REPLY_${to.replace(/\s+/g, '_')}_${Date.now()}.json`;
    const reply = { to, message, timestamp, plan_ref, status: 'queued' };
    fs.writeFileSync(path.join(OUTGOING_DIR, filename), JSON.stringify(reply, null, 2), 'utf-8');

    const result = `WhatsApp message queued: ${filename}`;
    appendAuditLog({ action: 'send_whatsapp', server: 'whatsapp_mcp', plan_ref, step, parameters: { to, message: message.substring(0, 50) }, result: 'success', result_details: result, dry_run: false, duration_ms: Date.now() - startTime });
    writeCompletionMarker(plan_ref, step, 'send_whatsapp', result);

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * read_whatsapp_messages — List recent incoming messages.
 * Auto-approved (read-only).
 */
server.tool(
  'read_whatsapp_messages',
  'List recent WhatsApp messages from incoming directory. Auto-approved (read-only).',
  {
    limit: z.number().optional().default(20).describe('Max number of messages to return'),
  },
  async ({ limit }) => {
    const startTime = Date.now();

    let files;
    try {
      files = fs.readdirSync(INCOMING_DIR)
        .filter((f) => f.startsWith('msg_') && f.endsWith('.json'))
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
    appendAuditLog({ action: 'read_whatsapp_messages', server: 'whatsapp_mcp', parameters: { limit }, result: 'success', result_details: `${messages.length} messages`, dry_run: isDryRun(), duration_ms: Date.now() - startTime });

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * reply_whatsapp — Reply to a WhatsApp message.
 * Requires human approval.
 */
server.tool(
  'reply_whatsapp',
  'Send a WhatsApp reply message. Requires human approval via plan status.',
  {
    to: z.string().min(1).describe('Recipient name or phone number'),
    message: z.string().min(1).describe('Message to send'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
  },
  async ({ to, message, plan_ref, step = 1 }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would reply on WhatsApp to ${to}: "${message.substring(0, 50)}..."`;
      appendAuditLog({ action: 'reply_whatsapp', server: 'whatsapp_mcp', plan_ref, step, parameters: { to, message: message.substring(0, 50) }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({ action: 'reply_whatsapp', server: 'whatsapp_mcp', plan_ref, step, parameters: { to }, result: 'failure', result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    const idempotency = checkIdempotency(plan_ref, step, 'reply_whatsapp');
    if (idempotency.alreadyExecuted) {
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    const timestamp = new Date().toISOString();
    const filename = `REPLY_${to.replace(/\s+/g, '_')}_${Date.now()}.json`;
    const reply = { to, message, timestamp, plan_ref, status: 'queued' };
    fs.writeFileSync(path.join(OUTGOING_DIR, filename), JSON.stringify(reply, null, 2), 'utf-8');

    const result = `WhatsApp reply queued: ${filename}`;
    appendAuditLog({ action: 'reply_whatsapp', server: 'whatsapp_mcp', plan_ref, step, parameters: { to, message: message.substring(0, 50) }, result: 'success', result_details: result, dry_run: false, duration_ms: Date.now() - startTime });
    writeCompletionMarker(plan_ref, step, 'reply_whatsapp', result);

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * whatsapp_summary — Count messages received/sent.
 * Auto-approved (read-only).
 */
server.tool(
  'whatsapp_summary',
  'Get WhatsApp activity summary. Auto-approved (read-only).',
  {},
  async () => {
    const startTime = Date.now();

    let incomingFiles = [];
    let outgoingReplies = [];

    try { incomingFiles = fs.readdirSync(INCOMING_DIR).filter((f) => f.endsWith('.json') && f !== 'processed_ids.json'); } catch { /* empty */ }
    try { outgoingReplies = fs.readdirSync(OUTGOING_DIR).filter((f) => f.startsWith('REPLY_')); } catch { /* empty */ }

    const sentReplies = outgoingReplies.filter((f) => {
      try { return JSON.parse(fs.readFileSync(path.join(OUTGOING_DIR, f), 'utf-8')).status === 'sent'; } catch { return false; }
    });

    const summary = {
      messages_received: incomingFiles.length,
      replies_queued: outgoingReplies.length - sentReplies.length,
      replies_sent: sentReplies.length,
    };

    const result = JSON.stringify(summary, null, 2);
    appendAuditLog({ action: 'whatsapp_summary', server: 'whatsapp_mcp', parameters: {}, result: 'success', result_details: result, dry_run: isDryRun(), duration_ms: Date.now() - startTime });

    return { content: [{ type: 'text', text: result }] };
  }
);

// Start server with stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);
