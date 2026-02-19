"""Platinum tier verification script.

Validates that all Platinum tier requirements are met (includes all lower tiers):
- Dockerfile and docker-compose.yml exist
- Vault sync script exists
- Cloud configuration exists
- Work-zone enforcement works (cloud blocks sensitive actions)
- Conflict resolution strategy defined

Usage:
    python scripts/verify/verify_platinum.py [--vault ./AI_Employee_Vault]
"""

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

from scripts.verify.verify_gold import GoldVerifier


class PlatinumVerifier:
    """Verify Platinum tier requirements."""

    def __init__(self, vault_path: str | Path):
        self.vault_path = Path(vault_path)
        self.results: list[tuple[str, bool, str]] = []

    def check(self, name: str, condition: bool, detail: str = "") -> bool:
        self.results.append((name, condition, detail))
        status = "PASS" if condition else "FAIL"
        msg = f"[{status}] {name}"
        if detail:
            msg += f" — {detail}"
        print(msg)
        return condition

    def verify_gold_passes(self) -> bool:
        print("--- Gold tier checks (prerequisite) ---")
        gold = GoldVerifier(self.vault_path)
        gold_pass = gold.run_all()
        print()
        return self.check("Gold tier passes", gold_pass)

    def verify_docker_files(self) -> bool:
        dockerfile = Path("Dockerfile")
        compose = Path("docker-compose.yml")
        both_exist = dockerfile.exists() and compose.exists()

        details = []
        if dockerfile.exists():
            content = dockerfile.read_text(encoding="utf-8")
            has_python = "python" in content.lower()
            has_node = "node" in content.lower()
            details.append(f"Dockerfile: Python={'OK' if has_python else 'MISSING'}, Node={'OK' if has_node else 'MISSING'}")
        else:
            details.append("Dockerfile: MISSING")

        if compose.exists():
            details.append("docker-compose.yml: present")
        else:
            details.append("docker-compose.yml: MISSING")

        return self.check("Docker files exist", both_exist, "; ".join(details))

    def verify_vault_sync(self) -> bool:
        sync_script = Path("scripts/vault_sync.py")
        if not sync_script.exists():
            return self.check("Vault sync script exists", False)

        content = sync_script.read_text(encoding="utf-8")
        has_push = "vault_push" in content
        has_pull = "vault_pull" in content
        has_conflict = "local-wins" in content or "local wins" in content

        return self.check(
            "Vault sync with local-wins conflict resolution",
            has_push and has_pull and has_conflict,
            f"Push: {'OK' if has_push else 'MISSING'}, Pull: {'OK' if has_pull else 'MISSING'}, Conflict: {'OK' if has_conflict else 'MISSING'}",
        )

    def verify_cloud_config(self) -> bool:
        cloud_env = Path(".env.cloud")
        exists = cloud_env.exists()

        if exists:
            content = cloud_env.read_text(encoding="utf-8")
            has_zone = "ZONE=cloud" in content
            blocks_sensitive = "ALLOW_SENSITIVE_ACTIONS=false" in content
            return self.check(
                "Cloud configuration exists",
                has_zone and blocks_sensitive,
                f"Zone: {'OK' if has_zone else 'MISSING'}, Blocks sensitive: {'OK' if blocks_sensitive else 'MISSING'}",
            )
        return self.check("Cloud configuration exists", False)

    def verify_work_zone_enforcement(self) -> bool:
        """Test that cloud zone blocks sensitive action execution."""
        from orchestrator import Orchestrator

        # Set cloud zone environment
        original_zone = os.environ.get("ZONE")
        original_allow = os.environ.get("ALLOW_SENSITIVE_ACTIONS")
        os.environ["ZONE"] = "cloud"
        os.environ["ALLOW_SENSITIVE_ACTIONS"] = "false"

        try:
            orch = Orchestrator(dev_mode=True)
            is_cloud = orch.zone == "cloud"
            blocks_sensitive = not orch.allow_sensitive

            return self.check(
                "Work-zone enforcement (cloud blocks sensitive)",
                is_cloud and blocks_sensitive,
                f"Zone: {orch.zone}, Allow sensitive: {orch.allow_sensitive}",
            )
        finally:
            if original_zone is not None:
                os.environ["ZONE"] = original_zone
            elif "ZONE" in os.environ:
                del os.environ["ZONE"]
            if original_allow is not None:
                os.environ["ALLOW_SENSITIVE_ACTIONS"] = original_allow
            elif "ALLOW_SENSITIVE_ACTIONS" in os.environ:
                del os.environ["ALLOW_SENSITIVE_ACTIONS"]

    def run_all(self) -> bool:
        print("=" * 50)
        print("Platinum Tier Verification")
        print("=" * 50)
        print()

        self.verify_gold_passes()
        print()
        print("--- Platinum tier checks ---")
        self.verify_docker_files()
        self.verify_vault_sync()
        self.verify_cloud_config()
        self.verify_work_zone_enforcement()

        print()
        print("-" * 30)
        passed = sum(1 for _, ok, _ in self.results if ok)
        total = len(self.results)
        print(f"Platinum: {passed}/{total} PASSED")

        if passed == total:
            print("Platinum tier COMPLETE!")
        else:
            failed = [name for name, ok, _ in self.results if not ok]
            print(f"FAILED: {', '.join(failed)}")

        return passed == total


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Verify Platinum tier requirements")
    parser.add_argument("--vault", default="./AI_Employee_Vault", help="Path to vault")
    args = parser.parse_args()

    verifier = PlatinumVerifier(args.vault)
    success = verifier.run_all()
    sys.exit(0 if success else 1)
