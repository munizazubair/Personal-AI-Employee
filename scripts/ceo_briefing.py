"""CEO Briefing Generator — produces periodic summary documents.

Reads vault Logs/ and Done/ for the period, counts tasks, identifies
bottlenecks, and generates proactive suggestions.

Usage:
    python scripts/ceo_briefing.py [--vault ./AI_Employee_Vault] [--days 7]
"""

import argparse
import json
import os
import sys
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from watchers.frontmatter import read_frontmatter, write_frontmatter
from watchers.logger import write_log


def _odoo_jsonrpc(url: str, service: str, method: str, args: list) -> object:
    """Send a JSON-RPC request to Odoo."""
    payload = json.dumps({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "call",
        "params": {"service": service, "method": method, "args": args},
    }).encode("utf-8")
    req = urllib.request.Request(
        f"{url}/jsonrpc",
        data=payload,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        result = json.loads(resp.read())
    if result.get("error"):
        raise RuntimeError(result["error"].get("data", {}).get("message", str(result["error"])))
    return result.get("result")


def _fetch_odoo_financials(period_start: str, period_end: str) -> str:
    """Fetch financial summary from Odoo for the given period.

    Returns a markdown string for the Financial Summary section.
    Uses only stdlib urllib — no additional dependencies.
    """
    odoo_url = os.getenv("ODOO_URL", "http://localhost:8069")
    odoo_db = os.getenv("ODOO_DB", "odoo")
    odoo_user = os.getenv("ODOO_USER", "admin")
    odoo_password = os.getenv("ODOO_PASSWORD", "admin")

    try:
        # Authenticate
        uid = _odoo_jsonrpc(odoo_url, "common", "authenticate", [odoo_db, odoo_user, odoo_password, {}])
        if not uid:
            return "*(Odoo authentication failed — check credentials)*"

        # Fetch posted invoices in period
        invoices = _odoo_jsonrpc(odoo_url, "object", "execute_kw", [
            odoo_db, uid, odoo_password,
            "account.move", "search_read",
            [[
                ["state", "=", "posted"],
                ["invoice_date", ">=", period_start],
                ["invoice_date", "<=", period_end],
            ]],
            {"fields": ["move_type", "amount_total", "amount_residual", "name"]},
        ])

        revenue = 0.0
        payables = 0.0
        receivables = 0.0
        customer_invoices = 0
        vendor_bills = 0

        for inv in (invoices or []):
            if inv.get("move_type") == "out_invoice":
                revenue += inv.get("amount_total", 0)
                receivables += inv.get("amount_residual", 0)
                customer_invoices += 1
            elif inv.get("move_type") == "in_invoice":
                payables += inv.get("amount_total", 0)
                vendor_bills += 1

        return f"""| Metric | Amount |
|--------|--------|
| Revenue (invoiced) | {revenue:,.2f} |
| Accounts Receivable | {receivables:,.2f} |
| Accounts Payable | {payables:,.2f} |
| Customer Invoices | {customer_invoices} |
| Vendor Bills | {vendor_bills} |
| Net Position | {revenue - payables:,.2f} |"""

    except Exception as exc:
        return f"*(Odoo financial data unavailable: {exc})*"


def generate_briefing(vault_path: Path, period_days: int = 7) -> Path:
    """Generate a CEO Briefing for the specified period.

    Args:
        vault_path: Path to the AI_Employee_Vault.
        period_days: Number of days to cover (default: 7).

    Returns:
        Path to the generated briefing file.
    """
    now = datetime.now(timezone.utc)
    period_start = now - timedelta(days=period_days)

    # Collect metrics
    tasks_completed = 0
    tasks_pending = 0
    tasks_blocked = 0
    events_detected = 0
    actions_logged = 0
    sources: Counter = Counter()
    priorities: Counter = Counter()
    bottlenecks: list[str] = []
    recent_completions: list[dict] = []

    # Count completed tasks in Done/
    for subfolder in ["Business", "Personal"]:
        done_dir = vault_path / "Done" / subfolder
        if done_dir.exists():
            for md_file in done_dir.glob("*.md"):
                try:
                    fm, _ = read_frontmatter(md_file)
                    if fm.get("type") == "event":
                        tasks_completed += 1
                        sources[fm.get("source", "unknown")] += 1
                        recent_completions.append({
                            "name": md_file.name,
                            "summary": fm.get("summary", "")[:80],
                            "priority": fm.get("priority", "unassigned"),
                        })
                except Exception:
                    pass

    # Count pending tasks in Needs_Action/
    for subfolder in ["Business", "Personal"]:
        na_dir = vault_path / "Needs_Action" / subfolder
        if na_dir.exists():
            for md_file in na_dir.glob("EVENT_*.md"):
                tasks_pending += 1
                try:
                    fm, _ = read_frontmatter(md_file)
                    priorities[fm.get("priority", "unassigned")] += 1
                    events_detected += 1
                except Exception:
                    pass

    # Count pending approval (potential bottlenecks)
    for subfolder in ["Business", "Personal"]:
        pa_dir = vault_path / "Pending_Approval" / subfolder
        if pa_dir.exists():
            for md_file in pa_dir.glob("PLAN_*.md"):
                try:
                    fm, _ = read_frontmatter(md_file)
                    created = fm.get("created", "")
                    if created:
                        created_dt = datetime.fromisoformat(created)
                        hours = int((now - created_dt).total_seconds() / 3600)
                        if hours > 24:
                            bottlenecks.append(
                                f"{md_file.name}: pending approval for {hours} hours"
                            )
                    tasks_blocked += 1
                except Exception:
                    pass

    # Count log entries for the period
    log_dir = vault_path / "Logs"
    if log_dir.exists():
        for log_file in log_dir.glob("*.json"):
            try:
                for line in log_file.read_text(encoding="utf-8").strip().split("\n"):
                    if line:
                        entry = json.loads(line)
                        if entry.get("action"):
                            actions_logged += 1
            except Exception:
                pass

    # Generate suggestions
    suggestions: list[str] = []
    if tasks_blocked > 0:
        suggestions.append(f"{tasks_blocked} plans awaiting approval — review pending items")
    if priorities.get("URGENT", 0) > 0:
        suggestions.append(f"{priorities['URGENT']} URGENT items detected — prioritize review")
    if tasks_pending > 10:
        suggestions.append(f"{tasks_pending} items in queue — consider batch processing")
    if not suggestions:
        suggestions.append("All systems running smoothly — no action needed")

    # Format the briefing
    period_start_str = period_start.strftime("%Y-%m-%d")
    period_end_str = now.strftime("%Y-%m-%d")

    # Priority breakdown
    priority_rows = ""
    for p in ["URGENT", "HIGH", "MEDIUM", "LOW", "unassigned"]:
        count = priorities.get(p, 0)
        if count > 0:
            priority_rows += f"| {p} | {count} |\n"

    # Source breakdown
    source_rows = ""
    for src, count in sources.most_common():
        source_rows += f"| {src} | {count} |\n"

    # Recent completions list
    completions_list = ""
    for item in recent_completions[:10]:
        completions_list += f"- **[{item['priority']}]** {item['summary']}\n"
    if not completions_list:
        completions_list = "- No completed tasks this period\n"

    # Bottlenecks list
    bottleneck_list = ""
    for b in bottlenecks[:5]:
        bottleneck_list += f"- {b}\n"
    if not bottleneck_list:
        bottleneck_list = "- No bottlenecks detected\n"

    # Suggestions list
    suggestion_list = ""
    for s in suggestions:
        suggestion_list += f"- {s}\n"

    # Fetch Odoo financials if enabled
    odoo_enabled = os.getenv("ODOO_ENABLED", "false").lower() == "true"
    if odoo_enabled:
        financial_summary = _fetch_odoo_financials(period_start_str, period_end_str)
    else:
        financial_summary = "*(Odoo integration not enabled — set ODOO_ENABLED=true)*"

    briefing_frontmatter = {
        "type": "briefing",
        "period_start": period_start_str,
        "period_end": period_end_str,
        "generated": now.isoformat(),
        "status": "generated",
    }

    briefing_body = f"""# CEO Briefing: {period_start_str} to {period_end_str}

## Task Summary

| Metric | Count |
|--------|-------|
| Tasks Completed | {tasks_completed} |
| Tasks Pending | {tasks_pending} |
| Tasks Blocked/Awaiting Approval | {tasks_blocked} |
| Events Detected | {events_detected} |
| Actions Logged | {actions_logged} |

## Priority Breakdown

| Priority | Count |
|----------|-------|
{priority_rows if priority_rows else "| — | 0 |\n"}

## Source Breakdown

| Source | Events |
|--------|--------|
{source_rows if source_rows else "| — | 0 |\n"}

## Bottlenecks

{bottleneck_list}

## Proactive Suggestions

{suggestion_list}

## Recent Completions

{completions_list}

## Financial Summary

{financial_summary}

---

*Generated automatically by the CEO Briefing system on {now.strftime('%Y-%m-%d %H:%M UTC')}*
"""

    # Write briefing
    briefing_filename = f"CEO_Briefing_{period_end_str}.md"
    briefing_path = vault_path / "Briefings" / briefing_filename
    write_frontmatter(briefing_path, briefing_frontmatter, briefing_body)

    # Log the generation
    write_log(
        component="ceo_briefing",
        level="INFO",
        message=f"CEO Briefing generated: {briefing_filename}",
        details={
            "period": f"{period_start_str} to {period_end_str}",
            "tasks_completed": tasks_completed,
            "tasks_pending": tasks_pending,
            "tasks_blocked": tasks_blocked,
        },
        vault_path=vault_path,
    )

    print(f"CEO Briefing generated: {briefing_path}")
    return briefing_path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate CEO Briefing")
    parser.add_argument("--vault", default="./AI_Employee_Vault", help="Path to vault")
    parser.add_argument("--days", type=int, default=7, help="Period in days (default: 7)")
    args = parser.parse_args()

    generate_briefing(Path(args.vault), args.days)
