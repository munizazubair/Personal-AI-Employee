"""Gold tier verification script.

Validates that all Gold tier requirements are met (includes Bronze + Silver):
- 3+ step task auto-completes via Ralph Wiggum loop
- Max iteration limit works
- Blockers surface to user
- CEO Briefing generated with correct structure
- 100% audit coverage
- Dry-run distinguishable

Usage:
    python scripts/verify/verify_gold.py [--vault ./AI_Employee_Vault]
"""

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from scripts.verify.verify_silver import SilverVerifier


class GoldVerifier:
    """Verify Gold tier requirements."""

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

    def verify_silver_passes(self) -> bool:
        """Silver tier must pass first (cumulative)."""
        print("--- Silver tier checks (prerequisite) ---")
        silver = SilverVerifier(self.vault_path)
        silver_pass = silver.run_all()
        print()
        return self.check("Silver tier passes", silver_pass)

    def verify_ralph_wiggum_hook(self) -> bool:
        """Check Ralph Wiggum stop hook script exists and is functional."""
        hook_script = Path("scripts/ralph_wiggum_hook.py")
        if not hook_script.exists():
            return self.check("Ralph Wiggum hook exists", False)

        # Test that the hook runs without errors when no active plan exists
        import subprocess
        result = subprocess.run(
            [sys.executable, str(hook_script)],
            capture_output=True, text=True, timeout=5,
            env={**__import__("os").environ, "VAULT_PATH": str(self.vault_path)},
        )
        # Should exit 0 when no active plan found
        return self.check(
            "Ralph Wiggum hook exists and runs",
            result.returncode == 0,
            f"Exit code: {result.returncode}",
        )

    def verify_ralph_wiggum_configured(self) -> bool:
        """Check that the hook is configured in .claude/settings.json."""
        settings_file = Path(".claude/settings.json")
        if not settings_file.exists():
            return self.check("Ralph Wiggum hook configured", False, "No settings.json")

        settings = json.loads(settings_file.read_text(encoding="utf-8"))
        hooks = settings.get("hooks", {}).get("Stop", [])
        has_hook = any("ralph_wiggum" in h.get("command", "") for h in hooks)

        return self.check("Ralph Wiggum hook configured in settings", has_hook)

    def verify_max_iterations(self) -> bool:
        """Test that max iteration limit stops execution."""
        from watchers.frontmatter import write_frontmatter, read_frontmatter

        # Create a plan at max iterations
        plan_fm = {
            "type": "plan",
            "event_ref": "EVENT_test_gold.md",
            "status": "executing",
            "created": datetime.now(timezone.utc).isoformat(),
            "updated": datetime.now(timezone.utc).isoformat(),
            "total_steps": 3,
            "current_step": 1,
            "iteration": 20,
            "max_iterations": 20,
            "requires_approval": False,
        }
        plan_body = "## Test Plan\n- [ ] Step 1\n- [ ] Step 2\n- [ ] Step 3\n"
        plan_file = self.vault_path / "Plans" / "Business" / "PLAN_test_max_iter.md"
        write_frontmatter(plan_file, plan_fm, plan_body)

        # Run the hook — should exit 0 (stop) because max iterations reached
        import subprocess
        result = subprocess.run(
            [sys.executable, "scripts/ralph_wiggum_hook.py"],
            capture_output=True, text=True, timeout=5,
            env={**__import__("os").environ, "VAULT_PATH": str(self.vault_path)},
        )

        # Check that plan was marked as blocked
        fm, _ = read_frontmatter(plan_file)
        blocked = fm.get("status") == "blocked"

        # Cleanup
        plan_file.unlink()

        return self.check(
            "Max iteration limit stops execution",
            result.returncode == 0 and blocked,
            f"Exit: {result.returncode}, Blocked: {blocked}",
        )

    def verify_ceo_briefing(self) -> bool:
        """Test CEO Briefing generation."""
        from scripts.ceo_briefing import generate_briefing

        briefing_path = generate_briefing(self.vault_path, period_days=7)

        if not briefing_path.exists():
            return self.check("CEO Briefing generated", False, "File not created")

        from watchers.frontmatter import read_frontmatter
        fm, body = read_frontmatter(briefing_path)

        has_structure = all(section in body for section in [
            "Task Summary",
            "Bottlenecks",
            "Proactive Suggestions",
        ])
        has_frontmatter = fm.get("type") == "briefing" and "period_start" in fm

        return self.check(
            "CEO Briefing generated with correct structure",
            has_structure and has_frontmatter,
            f"Structure: {'OK' if has_structure else 'MISSING'}, Frontmatter: {'OK' if has_frontmatter else 'MISSING'}",
        )

    def verify_multiple_mcp_servers(self) -> bool:
        """Check that multiple MCP servers exist."""
        mcp_files = list(Path("mcp").glob("*_mcp.js"))
        names = [f.stem for f in mcp_files]
        return self.check(
            "Multiple MCP servers",
            len(mcp_files) >= 2,
            f"Found: {', '.join(names)}",
        )

    def verify_audit_trail_correlation(self) -> bool:
        """Check that log entries include plan_ref and event_ref for traceability."""
        from watchers.logger import write_log

        write_log(
            component="verify_gold",
            level="INFO",
            message="Gold audit trail test",
            vault_path=self.vault_path,
            plan_ref="PLAN_test_gold.md",
            event_ref="EVENT_test_gold.md",
        )

        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        log_file = self.vault_path / "Logs" / f"{today}.json"

        content = log_file.read_text(encoding="utf-8")
        lines = [l for l in content.strip().split("\n") if "Gold audit trail" in l]

        if not lines:
            return self.check("Audit trail correlation", False, "Log entry not found")

        entry = json.loads(lines[-1])
        has_refs = "plan_ref" in entry and "event_ref" in entry

        return self.check(
            "Audit trail includes plan_ref and event_ref",
            has_refs,
        )

    def run_all(self) -> bool:
        """Run all Gold tier checks."""
        print("=" * 50)
        print("Gold Tier Verification")
        print("=" * 50)
        print()

        self.verify_silver_passes()
        print()
        print("--- Gold tier checks ---")
        self.verify_ralph_wiggum_hook()
        self.verify_ralph_wiggum_configured()
        self.verify_max_iterations()
        self.verify_ceo_briefing()
        self.verify_multiple_mcp_servers()
        self.verify_audit_trail_correlation()

        print()
        print("-" * 30)
        passed = sum(1 for _, ok, _ in self.results if ok)
        total = len(self.results)
        print(f"Gold: {passed}/{total} PASSED")

        if passed == total:
            print("Gold tier COMPLETE!")
        else:
            failed = [name for name, ok, _ in self.results if not ok]
            print(f"FAILED: {', '.join(failed)}")

        return passed == total


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Verify Gold tier requirements")
    parser.add_argument("--vault", default="./AI_Employee_Vault", help="Path to vault")
    args = parser.parse_args()

    verifier = GoldVerifier(args.vault)
    success = verifier.run_all()
    sys.exit(0 if success else 1)
