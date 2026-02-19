/**
 * Shared approval checker for MCP servers.
 *
 * Reads plan frontmatter to verify human approval status
 * before allowing action execution.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';

const VAULT_PATH = process.env.VAULT_PATH || './AI_Employee_Vault';

/**
 * Parse YAML frontmatter from a Markdown file.
 *
 * Simple parser — handles key: value pairs (no nested YAML).
 */
function parseFrontmatter(content) {
  if (!content.startsWith('---')) return {};

  const endIdx = content.indexOf('---', 3);
  if (endIdx === -1) return {};

  const yamlText = content.substring(3, endIdx).trim();
  const data = {};

  for (const line of yamlText.split('\n')) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.substring(0, colonIdx).trim();
    let value = line.substring(colonIdx + 1).trim();
    // Remove quotes
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    // Type coercion
    if (value === 'true') value = true;
    else if (value === 'false') value = false;
    else if (value === 'null') value = null;
    else if (/^\d+$/.test(value)) value = parseInt(value, 10);
    data[key] = value;
  }

  return data;
}

/**
 * Check if a plan has been approved for execution.
 *
 * @param {string} planRef - Plan filename (e.g. 'PLAN_gmail_20260212T1035.md')
 * @returns {Object} { approved: boolean, status: string, error?: string }
 */
export function checkApproval(planRef) {
  if (!planRef) {
    return { approved: false, status: 'unknown', error: 'No plan_ref provided' };
  }

  // Search in Plans/ directories
  const searchPaths = [
    join(VAULT_PATH, 'Plans', 'Business', planRef),
    join(VAULT_PATH, 'Plans', 'Personal', planRef),
    join(VAULT_PATH, 'Plans', planRef),
    join(VAULT_PATH, 'Pending_Approval', 'Business', planRef),
    join(VAULT_PATH, 'Pending_Approval', 'Personal', planRef),
  ];

  let planPath = null;
  for (const p of searchPaths) {
    if (existsSync(p)) {
      planPath = p;
      break;
    }
  }

  if (!planPath) {
    return { approved: false, status: 'not_found', error: `Plan not found: ${planRef}` };
  }

  const content = readFileSync(planPath, 'utf-8');
  const frontmatter = parseFrontmatter(content);
  const status = frontmatter.status || 'unknown';

  if (status === 'approved' || status === 'executing') {
    return { approved: true, status };
  }

  return {
    approved: false,
    status,
    error: `APPROVAL_REQUIRED: Plan status is '${status}', expected 'approved' or 'executing'`,
  };
}

/**
 * Check idempotency — whether an action has already been executed.
 *
 * @param {string} planRef - Plan filename.
 * @param {number} step - Step number.
 * @param {string} action - Action name.
 * @returns {{ alreadyExecuted: boolean, cachedResult?: string }}
 */
export function checkIdempotency(planRef, step, action) {
  const markerName = `${planRef}_${step}_${action}.completed`;
  const markerPath = join(VAULT_PATH, 'Logs', markerName);

  if (existsSync(markerPath)) {
    const cached = readFileSync(markerPath, 'utf-8');
    return { alreadyExecuted: true, cachedResult: cached };
  }

  return { alreadyExecuted: false };
}

/**
 * Write a completion marker after successful action execution.
 *
 * @param {string} planRef - Plan filename.
 * @param {number} step - Step number.
 * @param {string} action - Action name.
 * @param {string} result - Result to cache.
 */
export function writeCompletionMarker(planRef, step, action, result) {
  const markerName = `${planRef}_${step}_${action}.completed`;
  const logDir = join(VAULT_PATH, 'Logs');
  if (!existsSync(logDir)) {
    mkdirSync(logDir, { recursive: true });
  }
  writeFileSync(join(logDir, markerName), result, 'utf-8');
}
