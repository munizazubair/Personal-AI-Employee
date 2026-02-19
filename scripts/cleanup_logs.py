"""Log cleanup script — delete log files older than 90 days.

Enforces FR-023: Audit logs retained for minimum 90 days.
Run periodically via Task Scheduler or cron.

Usage:
    python scripts/cleanup_logs.py [--days 90] [--dry-run]
"""

import argparse
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from watchers.logger import write_log


def cleanup_logs(vault_path: str | Path, retention_days: int = 90, dry_run: bool = False) -> int:
    """Delete log files older than retention_days.

    Args:
        vault_path: Path to the AI_Employee_Vault.
        retention_days: Number of days to retain logs (default: 90).
        dry_run: If True, only report what would be deleted.

    Returns:
        Number of files deleted (or would be deleted in dry-run).
    """
    log_dir = Path(vault_path) / "Logs"
    if not log_dir.exists():
        print(f"Log directory does not exist: {log_dir}")
        return 0

    cutoff_date = datetime.now(timezone.utc) - timedelta(days=retention_days)
    deleted_count = 0

    for log_file in log_dir.glob("*.json"):
        # Parse date from filename (YYYY-MM-DD.json)
        try:
            file_date_str = log_file.stem  # e.g. "2026-02-12"
            file_date = datetime.strptime(file_date_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        except ValueError:
            continue  # Skip non-date files (e.g. completion markers)

        if file_date < cutoff_date:
            if dry_run:
                print(f"[DRY-RUN] Would delete: {log_file}")
            else:
                log_file.unlink()
                print(f"Deleted: {log_file}")
            deleted_count += 1

    action = "would delete" if dry_run else "deleted"
    print(f"\nCleanup complete: {action} {deleted_count} log file(s) older than {retention_days} days")

    write_log(
        component="cleanup_logs",
        level="INFO",
        message=f"Log cleanup: {action} {deleted_count} files older than {retention_days} days",
        vault_path=Path(vault_path),
        dry_run=dry_run,
    )

    return deleted_count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Clean up old log files")
    parser.add_argument("--days", type=int, default=90, help="Retention period in days (default: 90)")
    parser.add_argument("--dry-run", action="store_true", help="Report only, don't delete")
    parser.add_argument("--vault", default="./AI_Employee_Vault", help="Path to vault")
    args = parser.parse_args()

    cleanup_logs(args.vault, args.days, args.dry_run)
