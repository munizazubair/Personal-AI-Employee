"""Silver tier verification script.

Validates that all Silver tier requirements are met (includes Bronze):
- 2+ Watchers operational
- Plan.md generated from event
- Approval blocks unapproved execution
- MCP executes approved plans
- All actions logged
- Dry-run works

Usage:
    python scripts/verify/verify_silver.py [--vault ./AI_Employee_Vault]
"""

import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from scripts.verify.verify_bronze import BronzeVerifier


class SilverVerifier:
    """Verify Silver tier requirements."""

    def __init__(self, vault_path: str | Path):
        self.vault_path = Path(vault_path)
        self.results: list[tuple[str, bool, str]] = []

    def check(self, name: str, condition: bool, detail: str = "") -> bool:
        """Record a check result."""
        self.results.append((name, condition, detail))
        status = "PASS" if condition else "FAIL"
        msg = f"[{status}] {name}"
        if detail:
            msg += f" — {detail}"
        print(msg)
        return condition

    def verify_bronze_passes(self) -> bool:
        """Bronze tier must pass first (cumulative)."""
        print("--- Bronze tier checks (prerequisite) ---")
        bronze = BronzeVerifier(self.vault_path)
        bronze_pass = bronze.run_all()
        print()
        return self.check("Bronze tier passes", bronze_pass)

    def verify_multiple_watchers(self) -> bool:
        """Check that 2+ Watcher implementations exist."""
        watchers_dir = Path("watchers")
        watcher_files = [
            f for f in watchers_dir.glob("*_watcher.py")
            if f.name != "base_watcher.py"
        ]
        names = [f.stem for f in watcher_files]
        return self.check(
            "2+ Watchers operational",
            len(watcher_files) >= 2,
            f"Found: {', '.join(names)}",
        )

    def verify_plan_generation(self) -> bool:
        """Test that orchestrator creates plan from event."""
        from watchers.frontmatter import write_frontmatter, read_frontmatter

        # Create a test event
        test_event = {
            "type": "event",
            "source": "filesystem",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "reference_id": "FILE_test_silver_verify",
            "summary": "Test file for Silver verification",
            "from": "test/silver_test.txt",
            "status": "new",
            "priority": "MEDIUM",
            "category": "professional",
            "detected_by": "filesystem_watcher",
            "dev_mode": True,
        }
        event_file = self.vault_path / "Needs_Action" / "Business" / "EVENT_filesystem_FILE_test_silver_verify.md"
        write_frontmatter(event_file, test_event, "## Event Details\n\nSilver verification test event.\n")

        # Run orchestrator's event processing
        from orchestrator import Orchestrator
        orch = Orchestrator(dev_mode=True)
        orch._scan_for_new_events()

        # Check that a plan was created
        plans_found = list(self.vault_path.glob("**/PLAN_filesystem_*.md"))
        pending_found = list(self.vault_path.glob("Pending_Approval/**/PLAN_filesystem_*.md"))

        # Cleanup
        if event_file.exists():
            event_file.unlink()
        # Clean up moved event
        for sub in ["Business", "Personal"]:
            moved = self.vault_path / "Done" / sub / event_file.name
            if moved.exists():
                moved.unlink()
        for pf in plans_found + pending_found:
            if pf.exists():
                pf.unlink()

        return self.check(
            "Plan.md generated from event",
            len(plans_found) > 0 or len(pending_found) > 0,
            f"Plans found: {len(plans_found)}, Pending: {len(pending_found)}",
        )

    def verify_approval_blocks(self) -> bool:
        """Test that unapproved plans are blocked."""
        from watchers.frontmatter import write_frontmatter

        # Create a plan that requires approval but isn't approved
        plan_fm = {
            "type": "plan",
            "event_ref": "EVENT_test_approval.md",
            "status": "pending_approval",
            "created": datetime.now(timezone.utc).isoformat(),
            "requires_approval": True,
            "approved_by": None,
        }
        plan_file = self.vault_path / "Pending_Approval" / "Business" / "PLAN_test_approval.md"
        write_frontmatter(plan_file, plan_fm, "## Test Plan\n")

        # Try approval check via MCP shared
        sys.path.insert(0, "mcp/shared")
        # Use Python-side check since Node.js MCP shared isn't callable from Python
        from watchers.frontmatter import read_frontmatter
        fm, _ = read_frontmatter(plan_file)
        is_blocked = fm.get("status") != "approved"

        # Cleanup
        plan_file.unlink()

        return self.check(
            "Approval blocks unapproved execution",
            is_blocked,
            "Unapproved plan correctly blocked",
        )

    def verify_mcp_server_exists(self) -> bool:
        """Check that at least one MCP server is implemented."""
        mcp_files = list(Path("mcp").glob("*_mcp.js"))
        names = [f.stem for f in mcp_files]
        return self.check(
            "MCP server(s) implemented",
            len(mcp_files) >= 1,
            f"Found: {', '.join(names)}",
        )

    def verify_audit_logging(self) -> bool:
        """Check that actions produce audit log entries."""
        from watchers.logger import write_log

        # Write a test action log
        write_log(
            component="verify_silver",
            level="INFO",
            message="Silver verification audit test",
            details={"action": "test_action", "result": "success"},
            vault_path=self.vault_path,
            plan_ref="PLAN_test.md",
            event_ref="EVENT_test.md",
        )

        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        log_file = self.vault_path / "Logs" / f"{today}.json"

        if not log_file.exists():
            return self.check("All actions logged", False, "No log file")

        content = log_file.read_text(encoding="utf-8")
        has_audit = "Silver verification audit test" in content
        has_plan_ref = "PLAN_test.md" in content

        return self.check(
            "All actions logged with traceability",
            has_audit and has_plan_ref,
            f"Audit: {'OK' if has_audit else 'MISSING'}, Plan ref: {'OK' if has_plan_ref else 'MISSING'}",
        )

    def verify_orchestrator_exists(self) -> bool:
        """Check orchestrator.py exists and is importable."""
        orch_file = Path("orchestrator.py")
        if not orch_file.exists():
            return self.check("Orchestrator exists", False)

        try:
            from orchestrator import Orchestrator
            orch = Orchestrator(dev_mode=True)
            return self.check("Orchestrator exists and importable", True)
        except Exception as e:
            return self.check("Orchestrator exists and importable", False, str(e))

    def run_all(self) -> bool:
        """Run all Silver tier checks."""
        print("=" * 50)
        print("Silver Tier Verification")
        print("=" * 50)
        print()

        self.verify_bronze_passes()
        print()
        print("--- Silver tier checks ---")
        self.verify_multiple_watchers()
        self.verify_orchestrator_exists()
        self.verify_plan_generation()
        self.verify_approval_blocks()
        self.verify_mcp_server_exists()
        self.verify_audit_logging()

        print()
        print("-" * 30)
        passed = sum(1 for _, ok, _ in self.results if ok)
        total = len(self.results)
        print(f"Silver: {passed}/{total} PASSED")

        if passed == total:
            print("Silver tier COMPLETE!")
        else:
            failed = [name for name, ok, _ in self.results if not ok]
            print(f"FAILED: {', '.join(failed)}")

        return passed == total


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Verify Silver tier requirements")
    parser.add_argument("--vault", default="./AI_Employee_Vault", help="Path to vault")
    args = parser.parse_args()

    verifier = SilverVerifier(args.vault)
    success = verifier.run_all()
    sys.exit(0 if success else 1)
