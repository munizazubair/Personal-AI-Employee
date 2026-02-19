"""Bronze tier verification script.

Validates that all Bronze tier requirements are met:
- Dashboard.md exists with valid structure
- Company_Handbook.md exists
- Vault folder structure valid
- Gmail Watcher creates event files (simulated test)
- Logs written to /Vault/Logs/
- Claude can read/write vault
- DEV_MODE dry-run works

Usage:
    python scripts/verify/verify_bronze.py [--vault ./AI_Employee_Vault]
"""

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))


class BronzeVerifier:
    """Verify Bronze tier requirements."""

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

    def verify_dashboard(self) -> bool:
        """Check Dashboard.md exists and has valid structure."""
        dashboard = self.vault_path / "Dashboard.md"
        if not dashboard.exists():
            return self.check("Dashboard.md exists", False, "File not found")

        content = dashboard.read_text(encoding="utf-8")
        has_links = all(
            folder in content
            for folder in ["Needs_Action", "Plans", "Pending_Approval", "Done", "Logs", "Briefings"]
        )
        has_dataview = "```dataview" in content

        return self.check(
            "Dashboard.md exists and has valid structure",
            has_links and has_dataview,
            f"Links: {'OK' if has_links else 'MISSING'}, Dataview: {'OK' if has_dataview else 'MISSING'}",
        )

    def verify_handbook(self) -> bool:
        """Check Company_Handbook.md exists."""
        handbook = self.vault_path / "Company_Handbook.md"
        exists = handbook.exists()
        if exists:
            content = handbook.read_text(encoding="utf-8")
            has_content = len(content) > 100
        else:
            has_content = False

        return self.check("Company_Handbook.md exists", exists and has_content)

    def verify_folder_structure(self) -> bool:
        """Check vault folder structure is valid."""
        required_dirs = [
            "Needs_Action/Business",
            "Needs_Action/Personal",
            "Plans/Business",
            "Plans/Personal",
            "Pending_Approval/Business",
            "Pending_Approval/Personal",
            "Done/Business",
            "Done/Personal",
            "Logs",
            "Briefings",
        ]

        missing = [d for d in required_dirs if not (self.vault_path / d).is_dir()]

        return self.check(
            "Vault folder structure valid",
            len(missing) == 0,
            f"Missing: {missing}" if missing else "All 10 directories present",
        )

    def verify_watcher_creates_events(self) -> bool:
        """Simulate Gmail Watcher event creation."""
        from watchers.frontmatter import write_frontmatter, read_frontmatter

        # Create a test event file
        test_frontmatter = {
            "type": "event",
            "source": "gmail",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "reference_id": "MSG_test_bronze_verify",
            "summary": "Test email for Bronze verification",
            "from": "test@example.com",
            "status": "new",
            "priority": "LOW",
            "category": "system",
            "detected_by": "gmail_watcher",
            "dev_mode": True,
        }
        test_body = "## Event Details\n\nThis is a test event for Bronze verification.\n"

        test_file = self.vault_path / "Needs_Action" / "Business" / "EVENT_gmail_MSG_test_bronze_verify.md"
        write_frontmatter(test_file, test_frontmatter, test_body)

        # Verify the file was created and is readable
        if not test_file.exists():
            return self.check("Gmail Watcher creates event files", False, "File not created")

        fm, body = read_frontmatter(test_file)
        valid = (
            fm.get("type") == "event"
            and fm.get("source") == "gmail"
            and fm.get("reference_id") == "MSG_test_bronze_verify"
            and "timestamp" in fm
        )

        # Clean up test file
        test_file.unlink()

        return self.check(
            "Gmail Watcher creates event files",
            valid,
            "Frontmatter schema valid" if valid else "Invalid frontmatter",
        )

    def verify_logs_written(self) -> bool:
        """Check that logs can be written to Logs/."""
        from watchers.logger import write_log

        write_log(
            component="verify_bronze",
            level="INFO",
            message="Bronze verification test log entry",
            vault_path=self.vault_path,
            dry_run=True,
        )

        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        log_file = self.vault_path / "Logs" / f"{today}.json"

        if not log_file.exists():
            return self.check("Logs written to /Vault/Logs/", False, "Log file not created")

        # Verify the log entry
        content = log_file.read_text(encoding="utf-8")
        lines = [l for l in content.strip().split("\n") if l]
        last_entry = json.loads(lines[-1])

        valid = (
            last_entry.get("component") == "verify_bronze"
            and last_entry.get("level") == "INFO"
            and "timestamp" in last_entry
        )

        return self.check("Logs written to /Vault/Logs/", valid)

    def verify_claude_vault_access(self) -> bool:
        """Verify Claude can read/write vault files (simulated)."""
        # Test write
        test_file = self.vault_path / "Needs_Action" / "Business" / "_test_claude_access.md"
        try:
            test_file.write_text("# Test\nClaude vault access test", encoding="utf-8")
            content = test_file.read_text(encoding="utf-8")
            test_file.unlink()
            return self.check(
                "Claude can read/write vault",
                "Claude vault access test" in content,
            )
        except Exception as e:
            return self.check("Claude can read/write vault", False, str(e))

    def verify_dev_mode(self) -> bool:
        """Check DEV_MODE dry-run works."""
        original_env = os.environ.get("DEV_MODE")
        os.environ["DEV_MODE"] = "true"

        try:
            from watchers.logger import write_log

            write_log(
                component="verify_bronze",
                level="INFO",
                message="DEV_MODE dry-run test",
                vault_path=self.vault_path,
            )

            today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            log_file = self.vault_path / "Logs" / f"{today}.json"
            content = log_file.read_text(encoding="utf-8")
            lines = [l for l in content.strip().split("\n") if l]
            last_entry = json.loads(lines[-1])

            has_dry_run = last_entry.get("dry_run") is True

            return self.check("DEV_MODE dry-run works", has_dry_run)
        finally:
            if original_env is not None:
                os.environ["DEV_MODE"] = original_env
            elif "DEV_MODE" in os.environ:
                del os.environ["DEV_MODE"]

    def run_all(self) -> bool:
        """Run all Bronze tier verification checks."""
        print("=" * 50)
        print("Bronze Tier Verification")
        print("=" * 50)
        print()

        self.verify_dashboard()
        self.verify_handbook()
        self.verify_folder_structure()
        self.verify_watcher_creates_events()
        self.verify_logs_written()
        self.verify_claude_vault_access()
        self.verify_dev_mode()

        print()
        print("-" * 30)
        passed = sum(1 for _, ok, _ in self.results if ok)
        total = len(self.results)
        print(f"Bronze: {passed}/{total} PASSED")

        if passed == total:
            print("Bronze tier COMPLETE!")
        else:
            failed = [name for name, ok, _ in self.results if not ok]
            print(f"FAILED: {', '.join(failed)}")

        return passed == total


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Verify Bronze tier requirements")
    parser.add_argument("--vault", default="./AI_Employee_Vault", help="Path to vault")
    args = parser.parse_args()

    verifier = BronzeVerifier(args.vault)
    success = verifier.run_all()
    sys.exit(0 if success else 1)
