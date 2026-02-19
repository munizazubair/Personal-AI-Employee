/**
 * Shared audit logging utility for MCP servers.
 *
 * Appends JSON Lines to AI_Employee_Vault/Logs/YYYY-MM-DD.json
 * with secret redaction per mcp-contract.md.
 */

import { writeFileSync, appendFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';

const VAULT_PATH = process.env.VAULT_PATH || './AI_Employee_Vault';

/**
 * Get today's log file path.
 */
function getLogFilePath() {
  const logDir = join(VAULT_PATH, 'Logs');
  if (!existsSync(logDir)) {
    mkdirSync(logDir, { recursive: true });
  }
  const today = new Date().toISOString().split('T')[0];
  return join(logDir, `${today}.json`);
}

/**
 * Redact email address: s***@e***.com
 */
function redactEmail(email) {
  if (!email || !email.includes('@')) return '[REDACTED]';
  const [local, domain] = email.split('@');
  const domainParts = domain.split('.');
  return `${local[0]}***@${domainParts[0][0]}***.${domainParts.slice(1).join('.')}`;
}

/**
 * Redact phone number: show last 4 digits only.
 */
function redactPhone(phone) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '[REDACTED]';
  return `***-***-${digits.slice(-4)}`;
}

/**
 * Redact sensitive fields in parameter objects.
 */
export function redactSecrets(params) {
  const redacted = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value !== 'string') {
      redacted[key] = value;
    } else if (['api_key', 'password', 'token', 'secret'].includes(key)) {
      redacted[key] = '[REDACTED]';
    } else if (['to', 'from', 'email'].includes(key) && value.includes('@')) {
      redacted[key] = redactEmail(value);
    } else if (['phone', 'phone_number'].includes(key)) {
      redacted[key] = redactPhone(value);
    } else if (key === 'body' && value.length > 50) {
      redacted[key] = value.substring(0, 50) + '[TRUNCATED]';
    } else {
      redacted[key] = value;
    }
  }
  return redacted;
}

/**
 * Append a structured audit log entry.
 *
 * @param {Object} entry - Log entry with action, server, parameters, etc.
 */
export function appendAuditLog(entry) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    ...entry,
    parameters: entry.parameters ? redactSecrets(entry.parameters) : {},
  };

  const logFile = getLogFilePath();
  appendFileSync(logFile, JSON.stringify(logEntry) + '\n', 'utf-8');
  return logEntry;
}
