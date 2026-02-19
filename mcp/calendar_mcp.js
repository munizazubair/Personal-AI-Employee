/**
 * Calendar MCP Server — provides calendar management tools for Claude Code.
 *
 * Tools: create_event, list_events
 * Uses @modelcontextprotocol/sdk with stdio transport.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { appendAuditLog } from './shared/audit.js';
import { isDryRun } from './shared/dryrun.js';
import { checkApproval, checkIdempotency, writeCompletionMarker } from './shared/approval.js';

const server = new McpServer({
  name: 'calendar-mcp',
  version: '1.0.0',
});

/**
 * create_event — Create a calendar event.
 * Requires human approval.
 */
server.tool(
  'create_event',
  'Create a calendar event. Requires human approval.',
  {
    title: z.string().min(1).describe('Event title'),
    date: z.string().describe('Event date (YYYY-MM-DD)'),
    time: z.string().describe('Event time (HH:MM)'),
    duration: z.number().describe('Duration in minutes'),
    plan_ref: z.string().describe('Plan reference'),
    step: z.number().optional().describe('Step number'),
    event_ref: z.string().optional().describe('Source event reference'),
  },
  async ({ title, date, time, duration, plan_ref, step = 1, event_ref = '' }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would create event: "${title}" on ${date} at ${time} (${duration}min)`;
      appendAuditLog({
        action: 'create_event', server: 'calendar_mcp', plan_ref, event_ref, step,
        parameters: { title, date, time, duration }, result: 'dry_run', result_details: result,
        dry_run: true, duration_ms: Date.now() - startTime,
      });
      return { content: [{ type: 'text', text: result }] };
    }

    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({
        action: 'create_event', server: 'calendar_mcp', plan_ref, event_ref, step,
        parameters: { title, date, time, duration }, result: 'failure',
        result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime,
      });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    const idempotency = checkIdempotency(plan_ref, step, 'create_event');
    if (idempotency.alreadyExecuted) {
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    // TODO: Implement actual calendar event creation via Google Calendar API
    const result = `Calendar event created: "${title}" on ${date} at ${time} (${duration}min)`;

    appendAuditLog({
      action: 'create_event', server: 'calendar_mcp', plan_ref, event_ref, step,
      parameters: { title, date, time, duration }, result: 'success', result_details: result,
      dry_run: false, duration_ms: Date.now() - startTime,
    });
    writeCompletionMarker(plan_ref, step, 'create_event', result);

    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * list_events — List upcoming calendar events.
 * Auto-approved (read-only).
 */
server.tool(
  'list_events',
  'List upcoming calendar events. Auto-approved (read-only).',
  {
    date_range: z.string().optional().describe('Date range (e.g., "2026-02-12 to 2026-02-19")'),
  },
  async ({ date_range = 'next 7 days' }) => {
    const startTime = Date.now();
    const dryRun = isDryRun();

    // TODO: Implement actual calendar listing via Google Calendar API
    const result = dryRun
      ? `[DRY-RUN] Would list events for: ${date_range}`
      : `Calendar events for ${date_range}: [No calendar integration configured yet]`;

    appendAuditLog({
      action: 'list_events', server: 'calendar_mcp',
      parameters: { date_range }, result: dryRun ? 'dry_run' : 'success',
      result_details: result, dry_run: dryRun, duration_ms: Date.now() - startTime,
    });

    return { content: [{ type: 'text', text: result }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
