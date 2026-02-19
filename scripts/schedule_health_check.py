"""Periodic health check script for Watcher monitoring and stale plan notification.

Run via Task Scheduler or cron at regular intervals (e.g., every 5 minutes).
Checks watcher heartbeats and surfaces stale plans.

Usage:
    python scripts/schedule_health_check.py [--vault ./AI_Employee_Vault]
"""

import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from watchers.frontmatter import read_frontmatter
from watchers.logger import write_log


def check_watcher_heartbeats(vault_path: Path, max_age_minutes: int = 10) -> list[str]:
    """Check if watchers have recent heartbeat log entries."""
    issues = []
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    log_file = vault_path / "Logs" / f"{today}.json"

    if not log_file.exists():
        issues.append("No log file for today — system may not be running")
        return issues

    # Parse recent log entries
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=max_age_minutes)
    watchers_seen: dict[str, str] = {}

    for line in log_file.read_text(encoding="utf-8").strip().split("\n"):
        if not line:
            continue
        try:
            entry = json.loads(line)
            if entry.get("message") == "heartbeat":
                component = entry.get("component", "")
                timestamp = entry.get("timestamp", "")
                watchers_seen[component] = timestamp
        except json.JSONDecodeError:
            continue

    # Check which watchers have recent heartbeats
    expected_watchers = ["gmail_watcher", "filesystem_watcher"]
    for watcher in expected_watchers:
        if watcher not in watchers_seen:
            issues.append(f"{watcher}: No heartbeat found in today's logs")
        else:
            last_hb = datetime.fromisoformat(watchers_seen[watcher])
            if last_hb < cutoff:
                age = int((datetime.now(timezone.utc) - last_hb).total_seconds() / 60)
                issues.append(f"{watcher}: Last heartbeat {age} minutes ago (threshold: {max_age_minutes})")

    return issues


def check_stale_plans(vault_path: Path, stale_hours: int = 24) -> list[str]:
    """Find plans pending approval for longer than stale_hours."""
    issues = []
    cutoff = datetime.now(timezone.utc) - timedelta(hours=stale_hours)

    for subfolder in ["Business", "Personal"]:
        pending_dir = vault_path / "Pending_Approval" / subfolder
        if not pending_dir.exists():
            continue
        for plan_file in pending_dir.glob("PLAN_*.md"):
            try:
                fm, _ = read_frontmatter(plan_file)
                created = fm.get("created", "")
                if created:
                    created_dt = datetime.fromisoformat(created)
                    if created_dt < cutoff:
                        hours = int((datetime.now(timezone.utc) - created_dt).total_seconds() / 3600)
                        issues.append(f"Stale plan: {plan_file.name} — pending for {hours} hours")
            except Exception:
                pass

    return issues


def main():
    import argparse

    parser = argparse.ArgumentParser(description="System health check")
    parser.add_argument("--vault", default="./AI_Employee_Vault", help="Path to vault")
    args = parser.parse_args()

    vault_path = Path(args.vault)
    all_issues = []

    heartbeat_issues = check_watcher_heartbeats(vault_path)
    all_issues.extend(heartbeat_issues)

    stale_issues = check_stale_plans(vault_path)
    all_issues.extend(stale_issues)

    if all_issues:
        print("HEALTH CHECK — Issues found:")
        for issue in all_issues:
            print(f"  - {issue}")
        write_log("health_check", "WARNING", f"Health check found {len(all_issues)} issues", {
            "issues": all_issues,
        }, vault_path=vault_path)
    else:
        print("HEALTH CHECK — All systems healthy")
        write_log("health_check", "INFO", "Health check passed", vault_path=vault_path)


if __name__ == "__main__":
    main()
