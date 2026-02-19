"""E2E test for all 3 channels: Email, WhatsApp, LinkedIn."""
import json
import os
import sys
from pathlib import Path
from datetime import datetime, timezone

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from watchers.frontmatter import read_frontmatter, update_frontmatter, write_frontmatter
from orchestrator import Orchestrator

vault = Path("./AI_Employee_Vault")
today = datetime.now().strftime("%Y%m%d")


def cleanup_before():
    """Clean outgoing queues and today's linkedin plans."""
    for ch in ["whatsapp", "linkedin"]:
        d = Path(f"watchers/outgoing/{ch}")
        if d.exists():
            for f in d.iterdir():
                f.unlink()
    for folder in ["Pending_Approval/Business", "Plans/Business", "Done/Business"]:
        d = vault / folder
        if d.exists():
            for f in d.glob(f"PLAN_linkedin_*{today}*.md"):
                f.unlink()


def cleanup_after(*paths):
    """Remove test event files."""
    for f in paths:
        if f.exists():
            f.unlink()
    for sub in ["Business", "Personal"]:
        for pattern in ["EVENT_*TEST*", "EVENT_*REJECT*"]:
            for d in [vault / "Done" / sub, vault / "Needs_Action" / sub]:
                for f in d.glob(pattern):
                    f.unlink()


def test_email(o):
    print()
    print("[A] EMAIL TEST")
    print("-" * 40)

    email_event_name = f"EVENT_gmail_TEST_{today}.md"
    email_event_path = vault / "Needs_Action" / "Business" / email_event_name
    write_frontmatter(email_event_path, {
        "type": "event",
        "source": "gmail",
        "status": "new",
        "priority": "normal",
        "reference_id": f"gmail-test-{today}",
        "from": "John Smith <john.smith@example.com>",
        "summary": "Project proposal discussion",
        "created": datetime.now(timezone.utc).isoformat(),
    }, """## Event Details

**From**: John Smith <john.smith@example.com>
**Subject**: Project proposal for Q2
**Date**: 2026-02-14

Hi, I wanted to discuss the project proposal for Q2. Can we schedule a meeting?
""")
    print(f"  Created test email event: {email_event_name}")

    o._scan_for_new_events()
    print("  Scanned for events")

    email_plans = sorted(
        (vault / "Pending_Approval" / "Business").glob(f"PLAN_gmail_*{today}*.md"),
        key=lambda p: p.stat().st_mtime,
    )
    assert email_plans, "FAIL: No email plan created"
    plan = email_plans[-1]
    fm, body = read_frontmatter(plan)
    print(f"  Plan created: {plan.name}")
    print(f"  Status: {fm.get('status')}")

    reply = o._parse_reply_from_plan(body)
    assert reply, "FAIL: No reply parsed from email plan"
    print(f"  Reply to: {reply['to']}")
    print(f"  Subject: {reply['subject']}")
    print(f"  Channel: {reply['channel']}")
    assert reply["channel"] == "email"
    assert reply["to"] == "john.smith@example.com"

    # Simulate approval
    content = plan.read_text(encoding="utf-8")
    plan.write_text(content.replace("- [ ] **Approve**", "- [x] **Approve**"), encoding="utf-8")
    o._check_approved_plans()

    in_done = list((vault / "Done" / "Business").glob(plan.name))
    assert in_done, "FAIL: Email plan not moved to Done"
    print("  APPROVED -> email sent -> moved to Done")
    print("  PASS [A] EMAIL")
    return email_event_path


def test_whatsapp(o):
    print()
    print("[B] WHATSAPP TEST")
    print("-" * 40)

    wa_event_name = f"EVENT_whatsapp_TEST_{today}.md"
    wa_event_path = vault / "Needs_Action" / "Personal" / wa_event_name
    write_frontmatter(wa_event_path, {
        "type": "event",
        "source": "whatsapp",
        "status": "new",
        "priority": "normal",
        "reference_id": f"wa-test-{today}",
        "from": "+1234567890",
        "from_name": "Test Contact",
        "summary": "WhatsApp from Test Contact: Hey, can we meet tomorrow?",
        "created": datetime.now(timezone.utc).isoformat(),
    }, """## Event Details

**From**: Test Contact (+1234567890)
**Message**: Hey, can we meet tomorrow? I have something important to discuss.
**Date**: 2026-02-14
""")
    print(f"  Created test WhatsApp event: {wa_event_name}")

    o._scan_for_new_events()
    print("  Scanned for events")

    wa_plans = sorted(
        (vault / "Pending_Approval" / "Personal").glob(f"PLAN_whatsapp_*{today}*.md"),
        key=lambda p: p.stat().st_mtime,
    )
    assert wa_plans, "FAIL: No WhatsApp plan created"
    plan = wa_plans[-1]
    fm, body = read_frontmatter(plan)
    print(f"  Plan created: {plan.name}")

    reply = o._parse_reply_from_plan(body)
    assert reply, "FAIL: No reply parsed from WhatsApp plan"
    print(f"  Reply to: {reply['to']}")
    print(f"  Channel: {reply['channel']}")
    assert reply["channel"] == "whatsapp"

    # Approve
    content = plan.read_text(encoding="utf-8")
    plan.write_text(content.replace("- [ ] **Approve**", "- [x] **Approve**"), encoding="utf-8")
    o._check_approved_plans()

    wa_queue = list(Path("watchers/outgoing/whatsapp").glob("REPLY_*.json"))
    assert wa_queue, "FAIL: No WhatsApp JSON queued"
    wa_data = json.loads(wa_queue[-1].read_text(encoding="utf-8"))
    print(f"  WhatsApp JSON queued: {wa_queue[-1].name}")
    print(f"  To: {wa_data['to']}")
    print(f"  Status: {wa_data['status']}")
    assert wa_data["status"] == "queued"
    assert wa_data["to"] == "+1234567890"
    print("  PASS [B] WHATSAPP")
    return wa_event_path


def test_linkedin(o):
    print()
    print("[C] LINKEDIN TEST")
    print("-" * 40)

    o._check_linkedin_drafts()
    li_plans = list((vault / "Pending_Approval" / "Business").glob(f"PLAN_linkedin_*{today}*.md"))
    assert li_plans, "FAIL: No LinkedIn draft created"
    plan = li_plans[-1]
    fm, body = read_frontmatter(plan)
    print(f"  Draft created: {plan.name}")
    print(f"  Category: {fm.get('post_category')}")

    reply = o._parse_reply_from_plan(body)
    assert reply and reply["channel"] == "linkedin", "FAIL: LinkedIn content not parsed"
    print(f"  Channel: {reply['channel']}")
    print(f"  Post length: {len(reply['body'])} chars")
    assert "Tick" not in reply["body"], "FAIL: Decision text leaked into post"
    assert "checkbox" not in reply["body"], "FAIL: Decision text leaked into post"
    assert len(reply["body"]) > 100, f"FAIL: Post too short ({len(reply['body'])} chars)"

    # Approve
    content = plan.read_text(encoding="utf-8")
    plan.write_text(content.replace("- [ ] **Approve**", "- [x] **Approve**"), encoding="utf-8")
    o._check_approved_plans()

    li_queue = list(Path("watchers/outgoing/linkedin").glob("POST_*.json"))
    assert li_queue, "FAIL: No LinkedIn JSON queued"
    li_data = json.loads(li_queue[-1].read_text(encoding="utf-8"))
    print(f"  LinkedIn JSON queued: {li_queue[-1].name}")
    print(f"  Status: {li_data['status']}")
    print(f"  Content length: {len(li_data['content'])} chars")
    assert li_data["status"] == "queued"
    assert "Tick" not in li_data["content"], "FAIL: Decision text in queued JSON"
    print("  PASS [C] LINKEDIN")


def test_linkedin_dedup(o):
    print()
    print("[D] LINKEDIN DEDUP TEST")
    print("-" * 40)
    should = o._should_generate_linkedin_draft()
    print(f"  Should generate again: {should}")
    assert not should, "FAIL: Dedup broken"
    print("  PASS [D] DEDUP")


def test_reject(o):
    print()
    print("[E] REJECT FLOW TEST")
    print("-" * 40)

    reject_event_name = f"EVENT_gmail_REJECT_{today}.md"
    reject_event_path = vault / "Needs_Action" / "Business" / reject_event_name
    write_frontmatter(reject_event_path, {
        "type": "event",
        "source": "gmail",
        "status": "new",
        "priority": "normal",
        "reference_id": f"reject-test-{today}",
        "from": "Jane Doe <jane@example.com>",
        "summary": "Unwanted proposal",
        "created": datetime.now(timezone.utc).isoformat(),
    }, """## Event Details

**From**: Jane Doe <jane@example.com>
**Subject**: Unwanted proposal
**Date**: 2026-02-14

Not interested in this.
""")
    o._scan_for_new_events()

    reject_plans = sorted(
        (vault / "Pending_Approval" / "Business").glob(f"PLAN_gmail_*{today}*.md"),
        key=lambda p: p.stat().st_mtime,
    )
    assert reject_plans, "FAIL: No plan created for reject test"
    plan = reject_plans[-1]
    print(f"  Plan: {plan.name}")

    content = plan.read_text(encoding="utf-8")
    content = content.replace("- [ ] **Reject**", "- [x] **Reject**")
    plan.write_text(content, encoding="utf-8")
    o._check_approved_plans()

    in_done = list((vault / "Done" / "Business").glob(plan.name))
    assert in_done, "FAIL: Rejected plan not archived to Done"
    print("  Rejected plan moved to Done/")
    print("  PASS [E] REJECT")
    return reject_event_path


def main():
    cleanup_before()
    o = Orchestrator()

    print("=" * 60)
    print("E2E TEST: All 3 Channels + Dedup + Reject")
    print("=" * 60)

    paths_to_clean = []
    passed = 0
    total = 5

    try:
        paths_to_clean.append(test_email(o))
        passed += 1
    except AssertionError as e:
        print(f"  {e}")

    try:
        paths_to_clean.append(test_whatsapp(o))
        passed += 1
    except AssertionError as e:
        print(f"  {e}")

    try:
        test_linkedin(o)
        passed += 1
    except AssertionError as e:
        print(f"  {e}")

    try:
        test_linkedin_dedup(o)
        passed += 1
    except AssertionError as e:
        print(f"  {e}")

    try:
        paths_to_clean.append(test_reject(o))
        passed += 1
    except AssertionError as e:
        print(f"  {e}")

    cleanup_after(*[p for p in paths_to_clean if p])

    print()
    print("=" * 60)
    print(f"RESULTS: {passed}/{total} PASSED")
    print("=" * 60)

    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()
