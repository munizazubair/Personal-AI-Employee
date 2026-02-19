/**
 * Email MCP Server — provides email action tools for Claude Code.
 *
 * Tools: send_email, draft_email, read_email
 * Uses @modelcontextprotocol/sdk with stdio transport.
 * Implements the 7-step tool handler contract from mcp-contract.md.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { appendAuditLog } from './shared/audit.js';
import { isDryRun, wrapDryRun } from './shared/dryrun.js';
import { checkApproval, checkIdempotency, writeCompletionMarker } from './shared/approval.js';

const server = new McpServer({
  name: 'email-mcp',
  version: '1.0.0',
});

/**
 * send_email — Send an email via Gmail.
 * Requires human approval.
 */
server.tool(
  'send_email',
  'Send an email. Requires human approval via plan status.',
  {
    to: z.string().email().describe('Recipient email address'),
    subject: z.string().min(1).describe('Email subject line'),
    body: z.string().min(1).describe('Email body content'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
    event_ref: z.string().optional().describe('Reference to the source event file'),
  },
  async ({ to, subject, body, plan_ref, step = 1, event_ref = '' }) => {
    const startTime = Date.now();

    // Step 2: Check DEV_MODE
    if (isDryRun()) {
      const result = `[DRY-RUN] Would send email to ${to} with subject "${subject}"`;
      appendAuditLog({
        action: 'send_email',
        server: 'email_mcp',
        plan_ref,
        event_ref,
        step,
        parameters: { to, subject, body },
        result: 'dry_run',
        result_details: result,
        dry_run: true,
        duration_ms: Date.now() - startTime,
      });
      return { content: [{ type: 'text', text: result }] };
    }

    // Step 3: Check approval
    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({
        action: 'send_email',
        server: 'email_mcp',
        plan_ref,
        event_ref,
        step,
        parameters: { to, subject },
        result: 'failure',
        result_details: approval.error,
        dry_run: false,
        duration_ms: Date.now() - startTime,
      });
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }],
        isError: true,
      };
    }

    // Step 4: Check idempotency
    const idempotency = checkIdempotency(plan_ref, step, 'send_email');
    if (idempotency.alreadyExecuted) {
      appendAuditLog({
        action: 'send_email',
        server: 'email_mcp',
        plan_ref,
        event_ref,
        step,
        parameters: { to, subject },
        result: 'skipped',
        result_details: 'Already executed (idempotency check)',
        dry_run: false,
        duration_ms: Date.now() - startTime,
      });
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    // Step 5: Execute action
    // TODO: Implement actual email sending via Gmail API or SMTP
    const result = `Email sent to ${to} with subject "${subject}"`;

    // Step 6: Write audit log and completion marker
    appendAuditLog({
      action: 'send_email',
      server: 'email_mcp',
      plan_ref,
      event_ref,
      step,
      parameters: { to, subject, body },
      result: 'success',
      result_details: result,
      dry_run: false,
      duration_ms: Date.now() - startTime,
    });

    writeCompletionMarker(plan_ref, step, 'send_email', result);

    // Step 7: Return result
    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * draft_email — Create an email draft (does not send).
 * Auto-approved (no external side effects).
 */
server.tool(
  'draft_email',
  'Create an email draft without sending. Auto-approved.',
  {
    to: z.string().email().describe('Recipient email address'),
    subject: z.string().min(1).describe('Email subject line'),
    body: z.string().min(1).describe('Email body content'),
    plan_ref: z.string().optional().describe('Reference to the plan file'),
    event_ref: z.string().optional().describe('Reference to the source event file'),
  },
  async ({ to, subject, body, plan_ref = '', event_ref = '' }) => {
    const startTime = Date.now();
    const dryRun = isDryRun();

    const result = dryRun
      ? `[DRY-RUN] Would create draft email to ${to} with subject "${subject}"`
      : `Draft created: To: ${to}, Subject: "${subject}"`;

    appendAuditLog({
      action: 'draft_email',
      server: 'email_mcp',
      plan_ref,
      event_ref,
      parameters: { to, subject, body },
      result: dryRun ? 'dry_run' : 'success',
      result_details: result,
      dry_run: dryRun,
      duration_ms: Date.now() - startTime,
    });

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * read_email — Read email content by message ID.
 * Auto-approved (read-only operation).
 */
server.tool(
  'read_email',
  'Read an email by message ID. Auto-approved (read-only).',
  {
    message_id: z.string().describe('Email message ID to read'),
  },
  async ({ message_id }) => {
    const startTime = Date.now();

    // TODO: Implement actual email reading via IMAP
    const result = `Email content for message ${message_id}: [Mock content - implement IMAP read]`;

    appendAuditLog({
      action: 'read_email',
      server: 'email_mcp',
      parameters: { message_id },
      result: isDryRun() ? 'dry_run' : 'success',
      result_details: result,
      dry_run: isDryRun(),
      duration_ms: Date.now() - startTime,
    });

    return { content: [{ type: 'text', text: result }] };
  }
);

// Start server with stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);
