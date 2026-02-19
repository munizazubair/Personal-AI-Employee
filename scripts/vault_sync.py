"""Git-based vault sync between cloud and local environments.

Cloud pushes changes on a schedule, local pulls and pushes approvals.
Local-wins conflict resolution: local changes override cloud changes.

Usage:
    python scripts/vault_sync.py --mode push   # Cloud: commit + push
    python scripts/vault_sync.py --mode pull   # Local: pull changes
    python scripts/vault_sync.py --mode sync   # Full bidirectional sync
"""

import argparse
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from watchers.logger import write_log


def run_git(args: list[str], cwd: str | Path = ".") -> tuple[int, str, str]:
    """Run a git command and return (returncode, stdout, stderr)."""
    result = subprocess.run(
        ["git"] + args,
        cwd=str(cwd),
        capture_output=True,
        text=True,
        timeout=60,
    )
    return result.returncode, result.stdout.strip(), result.stderr.strip()


def vault_push(vault_path: Path) -> bool:
    """Commit and push vault changes (cloud mode)."""
    cwd = vault_path

    # Check for changes
    code, stdout, _ = run_git(["status", "--porcelain"], cwd)
    if not stdout:
        return True  # Nothing to push

    # Stage all vault changes
    run_git(["add", "-A"], cwd)

    # Commit
    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    code, _, stderr = run_git(
        ["commit", "-m", f"vault sync: cloud update {timestamp}"],
        cwd,
    )
    if code != 0 and "nothing to commit" not in stderr:
        write_log("vault_sync", "ERROR", f"Commit failed: {stderr}", vault_path=vault_path)
        return False

    # Push
    code, _, stderr = run_git(["push"], cwd)
    if code != 0:
        write_log("vault_sync", "ERROR", f"Push failed: {stderr}", vault_path=vault_path)
        return False

    write_log("vault_sync", "INFO", "Vault pushed to remote", vault_path=vault_path)
    return True


def vault_pull(vault_path: Path) -> bool:
    """Pull vault changes with local-wins conflict resolution."""
    cwd = vault_path

    # Stash local changes
    run_git(["stash"], cwd)

    # Pull from remote
    code, _, stderr = run_git(["pull", "--no-rebase"], cwd)

    if code != 0:
        # Conflict — use local-wins strategy
        write_log("vault_sync", "WARNING", "Merge conflict detected, using local-wins", vault_path=vault_path)

        # Create backup branch for cloud version
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M")
        run_git(["branch", f"cloud-backup-{timestamp}"], cwd)

        # Reset to local version
        run_git(["merge", "--abort"], cwd)
        run_git(["stash", "pop"], cwd)

        write_log("vault_sync", "INFO",
                  f"Conflict resolved: local wins, cloud version saved to cloud-backup-{timestamp}",
                  vault_path=vault_path)
        return True

    # Pop stashed changes
    run_git(["stash", "pop"], cwd)
    write_log("vault_sync", "INFO", "Vault pulled from remote", vault_path=vault_path)
    return True


def vault_sync(vault_path: Path) -> bool:
    """Full bidirectional sync: pull then push."""
    pull_ok = vault_pull(vault_path)
    push_ok = vault_push(vault_path)
    return pull_ok and push_ok


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Vault sync via Git")
    parser.add_argument("--mode", choices=["push", "pull", "sync"], default="sync", help="Sync mode")
    parser.add_argument("--vault", default="./AI_Employee_Vault", help="Path to vault")
    args = parser.parse_args()

    vault = Path(args.vault)

    if args.mode == "push":
        success = vault_push(vault)
    elif args.mode == "pull":
        success = vault_pull(vault)
    else:
        success = vault_sync(vault)

    print(f"Vault sync ({args.mode}): {'SUCCESS' if success else 'FAILED'}")
    sys.exit(0 if success else 1)
