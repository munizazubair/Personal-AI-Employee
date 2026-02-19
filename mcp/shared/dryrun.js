/**
 * Shared dry-run utility for MCP servers.
 *
 * When DEV_MODE=true, actions are simulated instead of executed.
 */

/**
 * Check if the system is in dry-run / dev mode.
 */
export function isDryRun() {
  return (process.env.DEV_MODE || 'true').toLowerCase() === 'true';
}

/**
 * Wrap an action with dry-run support.
 *
 * If DEV_MODE is active, returns a simulated result without executing.
 * Otherwise, executes the action function and returns its result.
 *
 * @param {string} actionName - Name of the action being performed.
 * @param {Object} params - Parameters for the action.
 * @param {Function} actionFn - Async function to execute if not dry-run.
 * @returns {Object} Result object with { success, result, dry_run }.
 */
export async function wrapDryRun(actionName, params, actionFn) {
  if (isDryRun()) {
    return {
      success: true,
      result: `[DRY-RUN] Would execute ${actionName} with params: ${JSON.stringify(params)}`,
      dry_run: true,
    };
  }

  const result = await actionFn(params);
  return {
    success: true,
    result,
    dry_run: false,
  };
}
