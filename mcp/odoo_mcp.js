/**
 * Odoo MCP Server — provides accounting tools for Claude Code.
 *
 * Tools: list_invoices, get_invoice, create_invoice, list_expenses, create_expense, get_balance
 * Uses @modelcontextprotocol/sdk with stdio transport.
 * Implements the 7-step tool handler contract from mcp-contract.md.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import http from 'http';
import { appendAuditLog } from './shared/audit.js';
import { isDryRun } from './shared/dryrun.js';
import { checkApproval, checkIdempotency, writeCompletionMarker } from './shared/approval.js';

const ODOO_URL = process.env.ODOO_URL || 'http://localhost:8069';
const ODOO_DB = process.env.ODOO_DB || 'odoo';
const ODOO_USER = process.env.ODOO_USER || 'admin';
const ODOO_PASSWORD = process.env.ODOO_PASSWORD || 'admin';

// ─── JSON-RPC Client ───────────────────────────────────────────────

let sessionUid = null;

/**
 * Send a JSON-RPC request to Odoo.
 */
function jsonRpc(endpoint, params) {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, ODOO_URL);
    const payload = JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'call',
      params,
    });

    const options = {
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error) {
            reject(new Error(parsed.error.data?.message || parsed.error.message || JSON.stringify(parsed.error)));
          } else {
            resolve(parsed.result);
          }
        } catch (e) {
          reject(new Error(`Invalid JSON response: ${data.substring(0, 200)}`));
        }
      });
    });

    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

/**
 * Authenticate with Odoo and cache the UID.
 */
async function authenticate(forceRefresh = false) {
  if (sessionUid && !forceRefresh) return sessionUid;

  sessionUid = null;
  const result = await jsonRpc('/jsonrpc', {
    service: 'common',
    method: 'authenticate',
    args: [ODOO_DB, ODOO_USER, ODOO_PASSWORD, {}],
  });

  if (!result) {
    throw new Error('Odoo authentication failed — check ODOO_DB, ODOO_USER, ODOO_PASSWORD');
  }

  sessionUid = result;
  return sessionUid;
}

/**
 * Call an Odoo model method via execute_kw.
 */
async function callModel(model, method, args = [], kwargs = {}) {
  const uid = await authenticate();
  try {
    return await jsonRpc('/jsonrpc', {
      service: 'object',
      method: 'execute_kw',
      args: [ODOO_DB, uid, ODOO_PASSWORD, model, method, args, kwargs],
    });
  } catch (e) {
    // Retry once with fresh auth if session expired
    if (e.message?.includes('Session') || e.message?.includes('authentication')) {
      const freshUid = await authenticate(true);
      return jsonRpc('/jsonrpc', {
        service: 'object',
        method: 'execute_kw',
        args: [ODOO_DB, freshUid, ODOO_PASSWORD, model, method, args, kwargs],
      });
    }
    throw e;
  }
}

// ─── MCP Server ────────────────────────────────────────────────────

const server = new McpServer({
  name: 'odoo-mcp',
  version: '1.0.0',
});

/**
 * list_invoices — Search invoices with optional filters.
 * Auto-approved (read-only).
 */
server.tool(
  'list_invoices',
  'List invoices from Odoo with optional filters. Auto-approved (read-only).',
  {
    state: z.enum(['draft', 'posted', 'cancel']).optional().describe('Invoice state filter'),
    move_type: z.enum(['out_invoice', 'in_invoice', 'out_refund', 'in_refund']).optional().describe('Invoice type (out_invoice=customer, in_invoice=vendor)'),
    limit: z.number().optional().default(20).describe('Max results (default 20)'),
    date_from: z.string().optional().describe('Start date filter (YYYY-MM-DD)'),
    date_to: z.string().optional().describe('End date filter (YYYY-MM-DD)'),
  },
  async ({ state, move_type, limit = 20, date_from, date_to }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would list invoices (state=${state || 'any'}, type=${move_type || 'any'}, limit=${limit})`;
      appendAuditLog({ action: 'list_invoices', server: 'odoo_mcp', parameters: { state, move_type, limit }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    const domain = [];
    if (state) domain.push(['state', '=', state]);
    if (move_type) domain.push(['move_type', '=', move_type]);
    if (date_from) domain.push(['invoice_date', '>=', date_from]);
    if (date_to) domain.push(['invoice_date', '<=', date_to]);

    const invoices = await callModel('account.move', 'search_read', [domain], {
      fields: ['name', 'partner_id', 'move_type', 'state', 'amount_total', 'amount_residual', 'invoice_date', 'invoice_date_due', 'currency_id'],
      limit,
      order: 'invoice_date desc',
    });

    const result = JSON.stringify(invoices, null, 2);
    appendAuditLog({ action: 'list_invoices', server: 'odoo_mcp', parameters: { state, move_type, limit }, result: 'success', result_details: `Found ${invoices.length} invoices`, dry_run: false, duration_ms: Date.now() - startTime });
    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * get_invoice — Read a specific invoice by ID or number.
 * Auto-approved (read-only).
 */
server.tool(
  'get_invoice',
  'Get invoice details by ID or invoice number. Auto-approved (read-only).',
  {
    invoice_id: z.number().optional().describe('Invoice database ID'),
    invoice_number: z.string().optional().describe('Invoice number (e.g. INV/2026/0001)'),
  },
  async ({ invoice_id, invoice_number }) => {
    const startTime = Date.now();

    if (!invoice_id && !invoice_number) {
      return { content: [{ type: 'text', text: 'Error: provide either invoice_id or invoice_number' }], isError: true };
    }

    if (isDryRun()) {
      const result = `[DRY-RUN] Would get invoice ${invoice_id || invoice_number}`;
      appendAuditLog({ action: 'get_invoice', server: 'odoo_mcp', parameters: { invoice_id, invoice_number }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    let domain;
    if (invoice_id) {
      domain = [['id', '=', invoice_id]];
    } else {
      domain = [['name', '=', invoice_number]];
    }

    const invoices = await callModel('account.move', 'search_read', [domain], {
      fields: ['name', 'partner_id', 'move_type', 'state', 'amount_total', 'amount_residual', 'amount_untaxed', 'amount_tax', 'invoice_date', 'invoice_date_due', 'currency_id', 'invoice_line_ids', 'narration'],
      limit: 1,
    });

    if (invoices.length === 0) {
      return { content: [{ type: 'text', text: `Invoice not found: ${invoice_id || invoice_number}` }] };
    }

    // Fetch invoice lines for detail
    const invoice = invoices[0];
    if (invoice.invoice_line_ids?.length > 0) {
      const lines = await callModel('account.move.line', 'search_read', [[['id', 'in', invoice.invoice_line_ids]]], {
        fields: ['name', 'quantity', 'price_unit', 'price_subtotal', 'tax_ids', 'account_id'],
      });
      invoice.lines = lines;
    }

    const result = JSON.stringify(invoice, null, 2);
    appendAuditLog({ action: 'get_invoice', server: 'odoo_mcp', parameters: { invoice_id, invoice_number }, result: 'success', result_details: `Found invoice ${invoice.name}`, dry_run: false, duration_ms: Date.now() - startTime });
    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * create_invoice — Create a draft invoice in Odoo.
 * Requires human approval.
 */
server.tool(
  'create_invoice',
  'Create a draft invoice in Odoo. Requires human approval via plan status.',
  {
    partner_name: z.string().describe('Customer/vendor name'),
    move_type: z.enum(['out_invoice', 'in_invoice']).describe('out_invoice=customer invoice, in_invoice=vendor bill'),
    lines: z.array(z.object({
      name: z.string().describe('Line description'),
      quantity: z.number().describe('Quantity'),
      price_unit: z.number().describe('Unit price'),
    })).describe('Invoice lines'),
    invoice_date: z.string().optional().describe('Invoice date (YYYY-MM-DD), defaults to today'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
  },
  async ({ partner_name, move_type, lines, invoice_date, plan_ref, step = 1 }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const total = lines.reduce((sum, l) => sum + l.quantity * l.price_unit, 0);
      const result = `[DRY-RUN] Would create ${move_type} for "${partner_name}" with ${lines.length} lines, total ${total.toFixed(2)}`;
      appendAuditLog({ action: 'create_invoice', server: 'odoo_mcp', plan_ref, step, parameters: { partner_name, move_type, line_count: lines.length }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    // Check approval
    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({ action: 'create_invoice', server: 'odoo_mcp', plan_ref, step, parameters: { partner_name, move_type }, result: 'failure', result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    // Check idempotency
    const idempotency = checkIdempotency(plan_ref, step, 'create_invoice');
    if (idempotency.alreadyExecuted) {
      appendAuditLog({ action: 'create_invoice', server: 'odoo_mcp', plan_ref, step, parameters: { partner_name }, result: 'skipped', result_details: 'Already executed (idempotency check)', dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    // Find or create partner
    let partners = await callModel('res.partner', 'search_read', [[['name', '=', partner_name]]], { fields: ['id', 'name'], limit: 1 });
    let partnerId;
    if (partners.length > 0) {
      partnerId = partners[0].id;
    } else {
      partnerId = await callModel('res.partner', 'create', [{ name: partner_name }]);
    }

    // Create invoice
    const invoiceLines = lines.map((l) => [0, 0, {
      name: l.name,
      quantity: l.quantity,
      price_unit: l.price_unit,
    }]);

    const vals = {
      partner_id: partnerId,
      move_type,
      invoice_line_ids: invoiceLines,
    };
    if (invoice_date) vals.invoice_date = invoice_date;

    const invoiceId = await callModel('account.move', 'create', [vals]);
    const created = await callModel('account.move', 'search_read', [[['id', '=', invoiceId]]], {
      fields: ['name', 'state', 'amount_total'],
      limit: 1,
    });

    const resultText = `Invoice created: ID=${invoiceId}, Number=${created[0]?.name || 'draft'}, Total=${created[0]?.amount_total || 0}`;

    appendAuditLog({ action: 'create_invoice', server: 'odoo_mcp', plan_ref, step, parameters: { partner_name, move_type, line_count: lines.length }, result: 'success', result_details: resultText, dry_run: false, duration_ms: Date.now() - startTime });
    writeCompletionMarker(plan_ref, step, 'create_invoice', resultText);

    return { content: [{ type: 'text', text: resultText }] };
  }
);

/**
 * list_expenses — List expense records.
 * Auto-approved (read-only).
 */
server.tool(
  'list_expenses',
  'List expense records from Odoo. Auto-approved (read-only).',
  {
    state: z.enum(['draft', 'reported', 'approved', 'done', 'refused']).optional().describe('Expense state filter'),
    limit: z.number().optional().default(20).describe('Max results (default 20)'),
    date_from: z.string().optional().describe('Start date (YYYY-MM-DD)'),
    date_to: z.string().optional().describe('End date (YYYY-MM-DD)'),
  },
  async ({ state, limit = 20, date_from, date_to }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would list expenses (state=${state || 'any'}, limit=${limit})`;
      appendAuditLog({ action: 'list_expenses', server: 'odoo_mcp', parameters: { state, limit }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    const domain = [];
    if (state) domain.push(['state', '=', state]);
    if (date_from) domain.push(['date', '>=', date_from]);
    if (date_to) domain.push(['date', '<=', date_to]);

    const expenses = await callModel('hr.expense', 'search_read', [domain], {
      fields: ['name', 'employee_id', 'product_id', 'total_amount', 'currency_id', 'state', 'date', 'description'],
      limit,
      order: 'date desc',
    });

    const result = JSON.stringify(expenses, null, 2);
    appendAuditLog({ action: 'list_expenses', server: 'odoo_mcp', parameters: { state, limit }, result: 'success', result_details: `Found ${expenses.length} expenses`, dry_run: false, duration_ms: Date.now() - startTime });
    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * create_expense — Create an expense record.
 * Requires human approval.
 */
server.tool(
  'create_expense',
  'Create an expense record in Odoo. Requires human approval via plan status.',
  {
    name: z.string().describe('Expense description'),
    total_amount: z.number().describe('Expense amount'),
    date: z.string().optional().describe('Expense date (YYYY-MM-DD), defaults to today'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
  },
  async ({ name, total_amount, date, plan_ref, step = 1 }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would create expense "${name}" for ${total_amount}`;
      appendAuditLog({ action: 'create_expense', server: 'odoo_mcp', plan_ref, step, parameters: { name, total_amount }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    // Check approval
    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({ action: 'create_expense', server: 'odoo_mcp', plan_ref, step, parameters: { name, total_amount }, result: 'failure', result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    // Check idempotency
    const idempotency = checkIdempotency(plan_ref, step, 'create_expense');
    if (idempotency.alreadyExecuted) {
      appendAuditLog({ action: 'create_expense', server: 'odoo_mcp', plan_ref, step, parameters: { name }, result: 'skipped', result_details: 'Already executed', dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    const vals = { name, total_amount };
    if (date) vals.date = date;

    const expenseId = await callModel('hr.expense', 'create', [vals]);
    const resultText = `Expense created: ID=${expenseId}, "${name}", amount=${total_amount}`;

    appendAuditLog({ action: 'create_expense', server: 'odoo_mcp', plan_ref, step, parameters: { name, total_amount }, result: 'success', result_details: resultText, dry_run: false, duration_ms: Date.now() - startTime });
    writeCompletionMarker(plan_ref, step, 'create_expense', resultText);

    return { content: [{ type: 'text', text: resultText }] };
  }
);

/**
 * get_balance — Get account balance summary (grouped debits/credits).
 * Auto-approved (read-only).
 */
server.tool(
  'get_balance',
  'Get account balance summary with grouped debit/credit totals. Auto-approved (read-only).',
  {
    date_from: z.string().optional().describe('Start date (YYYY-MM-DD)'),
    date_to: z.string().optional().describe('End date (YYYY-MM-DD)'),
    account_type: z.string().optional().describe('Filter by account type (e.g. asset_receivable, liability_payable, income, expense)'),
  },
  async ({ date_from, date_to, account_type }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would get account balance (period=${date_from || 'start'} to ${date_to || 'now'}, type=${account_type || 'all'})`;
      appendAuditLog({ action: 'get_balance', server: 'odoo_mcp', parameters: { date_from, date_to, account_type }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    const domain = [];
    if (date_from) domain.push(['date', '>=', date_from]);
    if (date_to) domain.push(['date', '<=', date_to]);
    if (account_type) domain.push(['account_id.account_type', '=', account_type]);

    // Fetch journal items grouped by account
    const lines = await callModel('account.move.line', 'search_read', [domain], {
      fields: ['account_id', 'debit', 'credit', 'balance', 'date'],
      limit: 0,  // all matching
      order: 'account_id',
    });

    // Group by account
    const accounts = {};
    for (const line of lines) {
      const accountName = line.account_id?.[1] || `Account ${line.account_id?.[0] || 'unknown'}`;
      if (!accounts[accountName]) {
        accounts[accountName] = { debit: 0, credit: 0, balance: 0 };
      }
      accounts[accountName].debit += line.debit || 0;
      accounts[accountName].credit += line.credit || 0;
      accounts[accountName].balance += line.balance || 0;
    }

    const totalDebit = Object.values(accounts).reduce((s, a) => s + a.debit, 0);
    const totalCredit = Object.values(accounts).reduce((s, a) => s + a.credit, 0);

    const summary = {
      period: { from: date_from || 'all', to: date_to || 'now' },
      accounts,
      totals: {
        debit: Math.round(totalDebit * 100) / 100,
        credit: Math.round(totalCredit * 100) / 100,
        net_balance: Math.round((totalDebit - totalCredit) * 100) / 100,
      },
      line_count: lines.length,
    };

    const result = JSON.stringify(summary, null, 2);
    appendAuditLog({ action: 'get_balance', server: 'odoo_mcp', parameters: { date_from, date_to, account_type }, result: 'success', result_details: `${lines.length} journal items across ${Object.keys(accounts).length} accounts`, dry_run: false, duration_ms: Date.now() - startTime });
    return { content: [{ type: 'text', text: result }] };
  }
);

/**
 * post_invoice — Confirm a draft invoice (draft → posted).
 * Requires human approval.
 */
server.tool(
  'post_invoice',
  'Confirm/post a draft invoice in Odoo (changes state from draft to posted). Requires human approval via plan status.',
  {
    invoice_id: z.number().describe('Invoice database ID to post'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
  },
  async ({ invoice_id, plan_ref, step = 1 }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would post invoice ID=${invoice_id}`;
      appendAuditLog({ action: 'post_invoice', server: 'odoo_mcp', plan_ref, step, parameters: { invoice_id }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    // Check approval
    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({ action: 'post_invoice', server: 'odoo_mcp', plan_ref, step, parameters: { invoice_id }, result: 'failure', result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    // Check idempotency
    const idempotency = checkIdempotency(plan_ref, step, 'post_invoice');
    if (idempotency.alreadyExecuted) {
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    // Verify invoice exists and is in draft
    const invoices = await callModel('account.move', 'search_read', [[['id', '=', invoice_id]]], {
      fields: ['name', 'state', 'amount_total'],
      limit: 1,
    });

    if (invoices.length === 0) {
      return { content: [{ type: 'text', text: `Invoice not found: ID=${invoice_id}` }], isError: true };
    }

    if (invoices[0].state !== 'draft') {
      return { content: [{ type: 'text', text: `Invoice ${invoices[0].name} is already ${invoices[0].state} (not draft)` }] };
    }

    // Post the invoice using action_post
    await callModel('account.move', 'action_post', [[invoice_id]]);

    // Verify
    const posted = await callModel('account.move', 'search_read', [[['id', '=', invoice_id]]], {
      fields: ['name', 'state', 'amount_total'],
      limit: 1,
    });

    const resultText = `Invoice posted: ${posted[0].name}, State=${posted[0].state}, Total=${posted[0].amount_total}`;

    appendAuditLog({ action: 'post_invoice', server: 'odoo_mcp', plan_ref, step, parameters: { invoice_id }, result: 'success', result_details: resultText, dry_run: false, duration_ms: Date.now() - startTime });
    writeCompletionMarker(plan_ref, step, 'post_invoice', resultText);

    return { content: [{ type: 'text', text: resultText }] };
  }
);

/**
 * send_invoice — Send invoice to customer via Odoo email.
 * Requires human approval. Odoo outgoing mail server must be configured.
 */
server.tool(
  'send_invoice',
  'Send an invoice PDF to the customer via Odoo email. Requires human approval and Odoo outgoing mail server configured.',
  {
    invoice_id: z.number().describe('Invoice database ID to send'),
    plan_ref: z.string().describe('Reference to the plan file authorizing this action'),
    step: z.number().optional().describe('Step number in the plan'),
  },
  async ({ invoice_id, plan_ref, step = 1 }) => {
    const startTime = Date.now();

    if (isDryRun()) {
      const result = `[DRY-RUN] Would send invoice ID=${invoice_id} via Odoo email`;
      appendAuditLog({ action: 'send_invoice', server: 'odoo_mcp', plan_ref, step, parameters: { invoice_id }, result: 'dry_run', result_details: result, dry_run: true, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: result }] };
    }

    // Check approval
    const approval = checkApproval(plan_ref);
    if (!approval.approved) {
      appendAuditLog({ action: 'send_invoice', server: 'odoo_mcp', plan_ref, step, parameters: { invoice_id }, result: 'failure', result_details: approval.error, dry_run: false, duration_ms: Date.now() - startTime });
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'APPROVAL_REQUIRED', message: approval.error }) }], isError: true };
    }

    // Check idempotency
    const idempotency = checkIdempotency(plan_ref, step, 'send_invoice');
    if (idempotency.alreadyExecuted) {
      return { content: [{ type: 'text', text: `Already executed: ${idempotency.cachedResult}` }] };
    }

    // Verify invoice exists and is posted
    const invoices = await callModel('account.move', 'search_read', [[['id', '=', invoice_id]]], {
      fields: ['name', 'state', 'partner_id', 'amount_total'],
      limit: 1,
    });

    if (invoices.length === 0) {
      return { content: [{ type: 'text', text: `Invoice not found: ID=${invoice_id}` }], isError: true };
    }

    if (invoices[0].state !== 'posted') {
      return { content: [{ type: 'text', text: `Invoice ${invoices[0].name} must be posted before sending (current state: ${invoices[0].state})` }], isError: true };
    }

    // Odoo 19 uses account.move.send.wizard for sending invoices
    const wizardContext = {
      active_model: 'account.move',
      active_ids: [invoice_id],
      allow_partners_without_mail: true,
    };

    // Create the send wizard
    const wizardId = await callModel('account.move.send.wizard', 'create', [{}], { context: wizardContext });

    // Execute the send action
    await callModel('account.move.send.wizard', 'action_send_and_print', [[wizardId]], { context: wizardContext });

    const resultText = `Invoice ${invoices[0].name} sent to ${invoices[0].partner_id?.[1] || 'customer'} via Odoo email (Total: ${invoices[0].amount_total})`;

    appendAuditLog({ action: 'send_invoice', server: 'odoo_mcp', plan_ref, step, parameters: { invoice_id }, result: 'success', result_details: resultText, dry_run: false, duration_ms: Date.now() - startTime });
    writeCompletionMarker(plan_ref, step, 'send_invoice', resultText);

    return { content: [{ type: 'text', text: resultText }] };
  }
);

// Start server with stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);
