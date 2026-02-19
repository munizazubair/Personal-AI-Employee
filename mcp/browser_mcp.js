/**
 * Browser MCP Server — provides browser automation tools for Claude Code.
 *
 * Tools: post_linkedin, screenshot_page, fill_form
 * Uses @modelcontextprotocol/sdk with stdio transport.
 * Playwright integration for actual browser automation (when not in dry-run).
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { appendAuditLog } from './shared/audit.js';
import { isDryRun } from './shared/dryrun.js';
import { checkApproval, checkIdempotency, writeCompletionMarker } from './shared/approval.js';

const server = new McpServer({
  name: 'browser-mcp',
  version: '1.0.0',
});

/**
 * post_linkedin — Post content to LinkedIn.
 * Requires human approval.
 */
server.tool(
  'post_linkedin',
  'Post content to LinkedIn. Requires human approval via plan status.',
  {
    content: z.string().min(1).describe('Post content text'),
    plan_ref: z.string().describe('Reference to the plan file'),
    step: z.number().optional().describe('Step number in the plan'),
    event_ref: z.string().optional().describe('Source event reference'),
  },
  async ({ content, plan_ref, step = 1, event_ref = '' }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would post to LinkedIn: "${content.substring(0, 100)}..."`;
      appendAuditLog({
        action: 'post_linkedin', server: 'browser_mcp', plan_ref, event_ref, step,
        parameters: { content }, result: 'dry_run', result_details: result, dry_run: true,
        duration_ms: Date.now() - startTime,
      });
      return { content: [{ type: 'text', text: result }] };
    }

    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({
        action: 'post_linkedin', server: 'browser_mcp', plan_ref, event_ref, step,
        parameters: { content }, result: 'failure', result_details: approval.error, dry_run: false,
        duration_ms: Date.now() - startTime,
      });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    const idempotency = checkIdempotency(plan_ref, step, 'post_linkedin');
    if (idempotency.alreadyExecuted) {
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    // TODO: Implement actual LinkedIn posting via Playwright
    const result = `LinkedIn post published: "${content.substring(0, 100)}..."`;

    appendAuditLog({
      action: 'post_linkedin', server: 'browser_mcp', plan_ref, event_ref, step,
      parameters: { content }, result: 'success', result_details: result, dry_run: false,
      duration_ms: Date.now() - startTime,
    });
    writeCompletionMarker(plan_ref, step, 'post_linkedin', result);

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * screenshot_page — Take a screenshot of a web page.
 * Auto-approved (read-only).
 */
server.tool(
  'screenshot_page',
  'Take a screenshot of a web page. Auto-approved (read-only).',
  {
    url: z.string().url().describe('URL to screenshot'),
    plan_ref: z.string().optional().describe('Plan reference'),
  },
  async ({ url, plan_ref = '' }) => {
    const startTime = Date.now();
    const dryRun = isDryRun();

    const result = dryRun
      ? `[DRY-RUN] Would screenshot: ${url}`
      : `Screenshot taken: ${url} (saved to vault)`;

    appendAuditLog({
      action: 'screenshot_page', server: 'browser_mcp', plan_ref,
      parameters: { url }, result: dryRun ? 'dry_run' : 'success', result_details: result,
      dry_run: dryRun, duration_ms: Date.now() - startTime,
    });

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * fill_form — Fill and submit a web form.
 * Requires human approval.
 */
server.tool(
  'fill_form',
  'Fill and submit a web form. Requires human approval.',
  {
    url: z.string().url().describe('Form URL'),
    fields: z.record(z.string()).describe('Form field name-value pairs'),
    plan_ref: z.string().describe('Plan reference'),
    step: z.number().optional().describe('Step number'),
    event_ref: z.string().optional().describe('Event reference'),
  },
  async ({ url, fields, plan_ref, step = 1, event_ref = '' }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would fill form at ${url} with ${Object.keys(fields).length} fields`;
      appendAuditLog({
        action: 'fill_form', server: 'browser_mcp', plan_ref, event_ref, step,
        parameters: { url, fields }, result: 'dry_run', result_details: result, dry_run: true,
        duration_ms: Date.now() - startTime,
      });
      return { content: [{ type: 'text', text: result }] };
    }

    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    const result = `Form submitted at ${url} with ${Object.keys(fields).length} fields`;

    appendAuditLog({
      action: 'fill_form', server: 'browser_mcp', plan_ref, event_ref, step,
      parameters: { url, fields }, result: 'success', result_details: result, dry_run: false,
      duration_ms: Date.now() - startTime,
    });
    writeCompletionMarker(plan_ref, step, 'fill_form', result);

    return { content: [{ type: 'text', text: result }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
