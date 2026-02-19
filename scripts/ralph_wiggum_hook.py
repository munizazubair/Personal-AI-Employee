"""Ralph Wiggum Stop Hook — keeps Claude working on multi-step plans.

This script runs as a Claude Code Stop hook. When Claude is about to stop,
it checks if the current plan has remaining incomplete steps. If so, it
outputs a continuation prompt to keep Claude working.

Implements the Ralph Wiggum loop pattern from research.md Section 3:
- Read active plan from vault
- Check step completion via checkboxes
- Output continuation message if incomplete
- Enforce max iteration limit (default: 20)
- Detect and surface blockers

Configuration in .claude/settings.json:
{
  "hooks": {
    "Stop": [{
      "matcher": "",
      "command": "python scripts/ralph_wiggum_hook.py"
    }]
  }
}
"""

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

# Add project root to path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from watchers.config import load_config
from watchers.frontmatter import read_frontmatter, update_frontmatter
from watchers.logger import write_log

# Configuration
MAX_ITERATIONS_DEFAULT = 20


def find_active_plan(vault_path: Path) -> Path | None:
    """Find the most recent active plan (status: executing or approved)."""
    candidates = []

    for subfolder in ["Business", "Personal"]:
        plans_dir = vault_path / "Plans" / subfolder
        if not plans_dir.exists():
            continue
        for plan_file in plans_dir.glob("PLAN_*.md"):
            try:
                fm, _ = read_frontmatter(plan_file)
                status = fm.get("status", "")
                if status in ("executing", "approved"):
                    candidates.append((plan_file, fm))
            except Exception:
                continue

    if not candidates:
        return None

    # Return the most recently updated plan
    candidates.sort(key=lambda x: x[1].get("updated", ""), reverse=True)
    return candidates[0][0]


def count_completion(body: str) -> tuple[int, int, list[str]]:
    """Count completed and total checkboxes in plan body.

    Returns:
        (completed, total, remaining_items)
    """
    completed = 0
    total = 0
    remaining = []

    for line in body.split("\n"):
        stripped = line.strip()
        if stripped.startswith("- [x]") or stripped.startswith("- [X]"):
            completed += 1
            total += 1
        elif stripped.startswith("- [ ]"):
            total += 1
            remaining.append(stripped[5:].strip())

    return completed, total, remaining


def check_for_blockers(body: str) -> list[str]:
    """Detect blocker indicators in the plan body."""
    blockers = []
    blocker_keywords = ["BLOCKED", "FAILED", "ERROR", "cannot proceed", "waiting for"]

    for line in body.split("\n"):
        lower = line.lower().strip()
        if any(kw.lower() in lower for kw in blocker_keywords):
            blockers.append(line.strip())

    return blockers


def main():
    """Main hook logic — check plan completion and decide whether to continue."""
    try:
        config = load_config()
    except Exception:
        config = {"vault_path": Path("./AI_Employee_Vault"), "dev_mode": True}

    vault_path = config["vault_path"]

    # Find active plan
    active_plan = find_active_plan(vault_path)
    if not active_plan:
        # No active plan — allow Claude to stop normally
        sys.exit(0)

    fm, body = read_frontmatter(active_plan)
    iteration = fm.get("iteration", 0)
    max_iterations = fm.get("max_iterations", MAX_ITERATIONS_DEFAULT)
    status = fm.get("status", "")

    # Check if user paused the plan
    if status == "paused":
        sys.exit(0)

    # Check iteration limit
    if iteration >= max_iterations:
        write_log(
            "ralph_wiggum",
            "WARNING",
            f"Max iterations ({max_iterations}) reached for {active_plan.name}",
            {"plan_ref": active_plan.name, "iteration": iteration},
            vault_path=vault_path,
        )
        update_frontmatter(active_plan, {"status": "blocked", "updated": datetime.now(timezone.utc).isoformat()})
        # Allow Claude to stop
        sys.exit(0)

    # Count completion
    completed, total, remaining = count_completion(body)

    if total == 0:
        # No checkboxes found — allow Claude to stop
        sys.exit(0)

    if completed >= total:
        # All steps complete — allow Claude to stop
        update_frontmatter(active_plan, {
            "status": "completed",
            "updated": datetime.now(timezone.utc).isoformat(),
        })
        write_log(
            "ralph_wiggum",
            "INFO",
            f"Plan completed: {active_plan.name} ({completed}/{total} steps)",
            {"plan_ref": active_plan.name, "iteration": iteration},
            vault_path=vault_path,
        )
        sys.exit(0)

    # Check for blockers
    blockers = check_for_blockers(body)
    if blockers:
        write_log(
            "ralph_wiggum",
            "WARNING",
            f"Blockers detected in {active_plan.name}",
            {"plan_ref": active_plan.name, "blockers": blockers},
            vault_path=vault_path,
        )
        update_frontmatter(active_plan, {"status": "blocked", "updated": datetime.now(timezone.utc).isoformat()})
        # Output blocker info and let user decide
        print(f"Plan {active_plan.name} has blockers: {'; '.join(blockers[:3])}")
        sys.exit(0)

    # Incomplete steps remain — output continuation prompt
    iteration += 1
    update_frontmatter(active_plan, {
        "iteration": iteration,
        "updated": datetime.now(timezone.utc).isoformat(),
    })

    write_log(
        "ralph_wiggum",
        "INFO",
        f"Continuing plan: {active_plan.name} (iteration {iteration}/{max_iterations}, {completed}/{total} steps done)",
        {"plan_ref": active_plan.name, "iteration": iteration, "remaining": remaining[:5]},
        vault_path=vault_path,
    )

    # Output continuation message — this keeps Claude working
    remaining_text = "\n".join(f"  - {item}" for item in remaining[:5])
    print(
        f"Continue working on plan {active_plan.name}. "
        f"Progress: {completed}/{total} steps complete (iteration {iteration}/{max_iterations}). "
        f"Remaining steps:\n{remaining_text}"
    )


if __name__ == "__main__":
    main()
