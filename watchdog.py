"""Watchdog — monitors the orchestrator process and restarts on crash.

Provides a supervisor layer that ensures the orchestrator keeps running.

Usage:
    python watchdog.py [--dev]
"""

import argparse
import os
import signal
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from watchers.logger import write_log

VAULT_PATH = Path(os.getenv("VAULT_PATH", "./AI_Employee_Vault"))
MAX_RESTARTS = 10
RESTART_COOLDOWN = 30  # seconds between restart attempts


def main():
    parser = argparse.ArgumentParser(description="Watchdog for orchestrator process")
    parser.add_argument("--dev", action="store_true", help="Pass --dev to orchestrator")
    args = parser.parse_args()

    restart_count = 0
    orchestrator_cmd = [sys.executable, "orchestrator.py"]
    if args.dev:
        orchestrator_cmd.append("--dev")

    write_log("watchdog", "INFO", "Watchdog started", {
        "max_restarts": MAX_RESTARTS,
        "command": " ".join(orchestrator_cmd),
    }, vault_path=VAULT_PATH)

    while restart_count < MAX_RESTARTS:
        print(f"[Watchdog] Starting orchestrator (attempt {restart_count + 1}/{MAX_RESTARTS})")

        try:
            process = subprocess.Popen(orchestrator_cmd)
            exit_code = process.wait()

            if exit_code == 0:
                write_log("watchdog", "INFO", "Orchestrator exited normally",
                          vault_path=VAULT_PATH)
                break

            restart_count += 1
            write_log("watchdog", "WARNING",
                      f"Orchestrator crashed (exit code: {exit_code}), restarting ({restart_count}/{MAX_RESTARTS})",
                      {"exit_code": exit_code, "restart_count": restart_count},
                      vault_path=VAULT_PATH)

            print(f"[Watchdog] Orchestrator crashed (exit {exit_code}), restarting in {RESTART_COOLDOWN}s...")
            time.sleep(RESTART_COOLDOWN)

        except KeyboardInterrupt:
            write_log("watchdog", "INFO", "Watchdog interrupted by user", vault_path=VAULT_PATH)
            if process and process.poll() is None:
                process.terminate()
                process.wait(timeout=5)
            break

    if restart_count >= MAX_RESTARTS:
        write_log("watchdog", "ERROR",
                  f"Orchestrator exceeded max restarts ({MAX_RESTARTS}), watchdog stopping",
                  vault_path=VAULT_PATH)
        print(f"[Watchdog] Max restarts ({MAX_RESTARTS}) exceeded. Stopping.")
        sys.exit(1)


if __name__ == "__main__":
    main()
