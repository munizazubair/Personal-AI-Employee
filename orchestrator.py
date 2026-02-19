"""Orchestrator — coordinates Watchers, monitors vault, manages task lifecycle.

Spawns Watchers as multiprocessing child processes (FR-006 independence).
Monitors Needs_Action/ for new events. Manages the Perception-Reasoning-Action pipeline.

Usage:
    python orchestrator.py [--dev]
"""

import argparse
import hashlib
import json
import multiprocessing
import os
import random
import re
import shutil
import signal
import smtplib
import subprocess
import sys
import time
from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

from watchers.config import load_config
from watchers.frontmatter import read_frontmatter, update_frontmatter
from watchers.logger import write_log


class Orchestrator:
    """Central coordinator for the Personal AI Employee system."""

    def __init__(self, config: dict | None = None, dev_mode: bool | None = None):
        self.config = config or load_config()
        if dev_mode is not None:
            self.config["dev_mode"] = dev_mode
            os.environ["DEV_MODE"] = str(dev_mode).lower()
        self.vault_path: Path = self.config["vault_path"]
        self.zone = os.getenv("ZONE", "local")  # "local" or "cloud"
        self.allow_sensitive = os.getenv("ALLOW_SENSITIVE_ACTIONS", "true").lower() == "true"
        self._processes: dict[str, multiprocessing.Process] = {}
        self._running = False

    def log(self, level: str, message: str, details: dict | None = None) -> None:
        """Write orchestrator log entry and print to console."""
        write_log("orchestrator", level, message, details, vault_path=self.vault_path)
        ts = datetime.now().strftime("%H:%M:%S")
        print(f"[{ts}] [{level}] {message}")

    def start(self) -> None:
        """Start the orchestrator and all enabled watchers."""
        self._running = True
        mode = "DEV (dry-run)" if self.config.get("dev_mode") else "PRODUCTION"
        print(f"\n=== Personal AI Employee — Orchestrator ===")
        print(f"Mode: {mode} | Zone: {self.zone} | Vault: {self.vault_path}")
        print(f"Polling every {self.config.get('polling_interval', 30)}s")
        print(f"Press Ctrl+C to stop.\n")
        self.log("INFO", "Orchestrator starting", {
            "dev_mode": self.config["dev_mode"],
            "vault_path": str(self.vault_path),
        })

        # Register signal handlers for graceful shutdown
        signal.signal(signal.SIGINT, self._handle_shutdown)
        signal.signal(signal.SIGTERM, self._handle_shutdown)

        # Start enabled watchers
        self._start_watchers()

        # Start WhatsApp bridge (Node.js process) if enabled
        self._whatsapp_bridge_proc = None
        if self.config.get("whatsapp_watcher_enabled", False):
            self._start_whatsapp_bridge()

        # Start LinkedIn bridge (Node.js process) if enabled
        self._linkedin_bridge_proc = None
        if self.config.get("linkedin_enabled", False):
            self._start_linkedin_bridge()

        # Start Facebook bridge (Node.js process) if enabled
        self._facebook_bridge_proc = None
        if self.config.get("facebook_enabled", False):
            self._start_facebook_bridge()

        # Start Instagram bridge (Node.js process) if enabled
        self._instagram_bridge_proc = None
        if self.config.get("instagram_enabled", False):
            self._start_instagram_bridge()

        # Start Twitter/X bridge (Node.js process) if enabled
        self._twitter_bridge_proc = None
        if self.config.get("twitter_enabled", False):
            self._start_twitter_bridge()

        # Main loop: monitor vault and manage processes
        self._run_main_loop()

    def stop(self) -> None:
        """Stop all watchers and the orchestrator."""
        self._running = False
        self.log("INFO", "Orchestrator stopping")

        for name, process in self._processes.items():
            if process.is_alive():
                self.log("INFO", f"Stopping {name}")
                process.terminate()
                process.join(timeout=5)
                if process.is_alive():
                    process.kill()

        self._processes.clear()

        # Stop WhatsApp bridge
        if hasattr(self, '_whatsapp_bridge_proc') and self._whatsapp_bridge_proc:
            self.log("INFO", "Stopping WhatsApp bridge")
            self._whatsapp_bridge_proc.terminate()
            try:
                self._whatsapp_bridge_proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self._whatsapp_bridge_proc.kill()
            self._whatsapp_bridge_proc = None

        # Stop LinkedIn bridge
        if hasattr(self, '_linkedin_bridge_proc') and self._linkedin_bridge_proc:
            self.log("INFO", "Stopping LinkedIn bridge")
            self._linkedin_bridge_proc.terminate()
            try:
                self._linkedin_bridge_proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self._linkedin_bridge_proc.kill()
            self._linkedin_bridge_proc = None

        # Stop Facebook bridge
        if hasattr(self, '_facebook_bridge_proc') and self._facebook_bridge_proc:
            self.log("INFO", "Stopping Facebook bridge")
            self._facebook_bridge_proc.terminate()
            try:
                self._facebook_bridge_proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self._facebook_bridge_proc.kill()
            self._facebook_bridge_proc = None

        # Stop Instagram bridge
        if hasattr(self, '_instagram_bridge_proc') and self._instagram_bridge_proc:
            self.log("INFO", "Stopping Instagram bridge")
            self._instagram_bridge_proc.terminate()
            try:
                self._instagram_bridge_proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self._instagram_bridge_proc.kill()
            self._instagram_bridge_proc = None

        # Stop Twitter/X bridge
        if hasattr(self, '_twitter_bridge_proc') and self._twitter_bridge_proc:
            self.log("INFO", "Stopping Twitter bridge")
            self._twitter_bridge_proc.terminate()
            try:
                self._twitter_bridge_proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self._twitter_bridge_proc.kill()
            self._twitter_bridge_proc = None

        self.log("INFO", "Orchestrator stopped")

    def _handle_shutdown(self, signum, frame) -> None:
        """Handle shutdown signals."""
        self.log("INFO", f"Received signal {signum}, shutting down")
        self.stop()
        sys.exit(0)

    def _start_watchers(self) -> None:
        """Start all enabled watcher processes."""
        watcher_configs = [
            ("gmail_watcher", self.config.get("gmail_watcher_enabled", False), "watchers.gmail_watcher", "GmailWatcher"),
            ("filesystem_watcher", self.config.get("fs_watcher_enabled", False), "watchers.filesystem_watcher", "FilesystemWatcher"),
            ("whatsapp_watcher", self.config.get("whatsapp_watcher_enabled", False), "watchers.whatsapp_watcher", "WhatsAppWatcher"),
        ]

        for name, enabled, module_name, class_name in watcher_configs:
            if enabled:
                self._spawn_watcher(name, module_name, class_name)
            else:
                self.log("INFO", f"{name} is disabled, skipping")

    def _spawn_watcher(self, name: str, module_name: str, class_name: str) -> None:
        """Spawn a watcher as a child process."""
        process = multiprocessing.Process(
            target=_run_watcher_process,
            args=(module_name, class_name, dict(self.config)),
            name=name,
            daemon=True,
        )
        process.start()
        self._processes[name] = process
        self.log("INFO", f"Started {name} (PID: {process.pid})")

    def _start_whatsapp_bridge(self) -> None:
        """Start the WhatsApp Playwright bridge as a subprocess."""
        bridge_script = Path("mcp/whatsapp_bridge.js")
        node_bin = shutil.which("node")

        if not bridge_script.exists():
            self.log("WARNING", "WhatsApp bridge script not found at mcp/whatsapp_bridge.js")
            return

        if not node_bin:
            self.log("WARNING", "Node.js not found — cannot start WhatsApp bridge")
            return

        session_dir = Path(".whatsapp-session")
        has_session = (session_dir / "Default").exists()

        args = [node_bin, str(bridge_script)]
        if not has_session:
            self.log("INFO", "No WhatsApp session found — browser will open for QR scan")

        try:
            self._whatsapp_bridge_proc = subprocess.Popen(
                args,
                stdout=None,  # Inherit stdout so bridge output is visible
                stderr=None,  # Inherit stderr
            )
            self.log("INFO", f"WhatsApp bridge started (PID: {self._whatsapp_bridge_proc.pid})", {
                "headed": not has_session,
            })
        except Exception as e:
            self.log("ERROR", f"Failed to start WhatsApp bridge: {e}")

    def _check_whatsapp_bridge(self) -> None:
        """Check if WhatsApp bridge is still running, restart if crashed."""
        if not self._whatsapp_bridge_proc:
            return

        retcode = self._whatsapp_bridge_proc.poll()
        if retcode is not None:
            self.log("WARNING", f"WhatsApp bridge exited (code {retcode}), restarting")
            self._start_whatsapp_bridge()

    def _start_linkedin_bridge(self) -> None:
        """Start the LinkedIn Playwright bridge as a subprocess."""
        bridge_script = Path("mcp/linkedin_bridge.js")
        node_bin = shutil.which("node")

        if not bridge_script.exists():
            self.log("WARNING", "LinkedIn bridge script not found at mcp/linkedin_bridge.js")
            return

        if not node_bin:
            self.log("WARNING", "Node.js not found — cannot start LinkedIn bridge")
            return

        session_dir = Path(".linkedin-session")
        has_session = (session_dir / "Default").exists()

        args = [node_bin, str(bridge_script)]
        if not has_session:
            self.log("INFO", "No LinkedIn session found — browser will open for manual login")

        try:
            self._linkedin_bridge_proc = subprocess.Popen(
                args,
                stdout=None,  # Inherit stdout so bridge output is visible
                stderr=None,  # Inherit stderr
            )
            self.log("INFO", f"LinkedIn bridge started (PID: {self._linkedin_bridge_proc.pid})", {
                "headed": not has_session,
            })
        except Exception as e:
            self.log("ERROR", f"Failed to start LinkedIn bridge: {e}")

    def _check_linkedin_bridge(self) -> None:
        """Check if LinkedIn bridge is still running, restart if crashed."""
        if not hasattr(self, '_linkedin_bridge_proc') or not self._linkedin_bridge_proc:
            return

        retcode = self._linkedin_bridge_proc.poll()
        if retcode is not None:
            self.log("WARNING", f"LinkedIn bridge exited (code {retcode}), restarting")
            self._start_linkedin_bridge()

    def _start_facebook_bridge(self) -> None:
        """Start the Facebook Playwright bridge as a subprocess."""
        bridge_script = Path("mcp/facebook_bridge.js")
        node_bin = shutil.which("node")

        if not bridge_script.exists():
            self.log("WARNING", "Facebook bridge script not found at mcp/facebook_bridge.js")
            return

        if not node_bin:
            self.log("WARNING", "Node.js not found — cannot start Facebook bridge")
            return

        session_dir = Path(".facebook-session")
        has_session = (session_dir / "Default").exists()

        args = [node_bin, str(bridge_script)]
        if not has_session:
            self.log("INFO", "No Facebook session found — browser will open for manual login")

        try:
            self._facebook_bridge_proc = subprocess.Popen(
                args,
                stdout=None,
                stderr=None,
            )
            self.log("INFO", f"Facebook bridge started (PID: {self._facebook_bridge_proc.pid})", {
                "headed": not has_session,
            })
        except Exception as e:
            self.log("ERROR", f"Failed to start Facebook bridge: {e}")

    def _check_facebook_bridge(self) -> None:
        """Check if Facebook bridge is still running, restart if crashed."""
        if not hasattr(self, '_facebook_bridge_proc') or not self._facebook_bridge_proc:
            return

        retcode = self._facebook_bridge_proc.poll()
        if retcode is not None:
            self.log("WARNING", f"Facebook bridge exited (code {retcode}), restarting")
            self._start_facebook_bridge()

    def _start_instagram_bridge(self) -> None:
        """Start the Instagram Playwright bridge as a subprocess."""
        bridge_script = Path("mcp/instagram_bridge.js")
        node_bin = shutil.which("node")

        if not bridge_script.exists():
            self.log("WARNING", "Instagram bridge script not found at mcp/instagram_bridge.js")
            return

        if not node_bin:
            self.log("WARNING", "Node.js not found — cannot start Instagram bridge")
            return

        session_dir = Path(".instagram-session")
        has_session = (session_dir / "Default").exists()

        args = [node_bin, str(bridge_script)]
        if not has_session:
            self.log("INFO", "No Instagram session found — browser will open for manual login")

        try:
            self._instagram_bridge_proc = subprocess.Popen(
                args,
                stdout=None,
                stderr=None,
            )
            self.log("INFO", f"Instagram bridge started (PID: {self._instagram_bridge_proc.pid})", {
                "headed": not has_session,
            })
        except Exception as e:
            self.log("ERROR", f"Failed to start Instagram bridge: {e}")

    def _check_instagram_bridge(self) -> None:
        """Check if Instagram bridge is still running, restart if crashed."""
        if not hasattr(self, '_instagram_bridge_proc') or not self._instagram_bridge_proc:
            return

        retcode = self._instagram_bridge_proc.poll()
        if retcode is not None:
            self.log("WARNING", f"Instagram bridge exited (code {retcode}), restarting")
            self._start_instagram_bridge()

    def _start_twitter_bridge(self) -> None:
        """Start the Twitter/X Playwright bridge as a subprocess."""
        bridge_script = Path("mcp/twitter_bridge.js")
        node_bin = shutil.which("node")

        if not bridge_script.exists():
            self.log("WARNING", "Twitter bridge script not found at mcp/twitter_bridge.js")
            return

        if not node_bin:
            self.log("WARNING", "Node.js not found — cannot start Twitter bridge")
            return

        session_dir = Path(".twitter-session")
        has_session = (session_dir / "Default").exists()

        args = [node_bin, str(bridge_script)]
        if not has_session:
            self.log("INFO", "No Twitter session found — browser will open for manual login")

        try:
            self._twitter_bridge_proc = subprocess.Popen(
                args,
                stdout=None,
                stderr=None,
            )
            self.log("INFO", f"Twitter bridge started (PID: {self._twitter_bridge_proc.pid})", {
                "headed": not has_session,
            })
        except Exception as e:
            self.log("ERROR", f"Failed to start Twitter bridge: {e}")

    def _check_twitter_bridge(self) -> None:
        """Check if Twitter bridge is still running, restart if crashed."""
        if not hasattr(self, '_twitter_bridge_proc') or not self._twitter_bridge_proc:
            return

        retcode = self._twitter_bridge_proc.poll()
        if retcode is not None:
            self.log("WARNING", f"Twitter bridge exited (code {retcode}), restarting")
            self._start_twitter_bridge()

    def _run_main_loop(self) -> None:
        """Main orchestrator loop — monitor processes and vault state."""
        check_interval = self.config.get("polling_interval", 30)

        while self._running:
            try:
                # Check watcher health and restart if needed
                self._check_watcher_health()

                # Check WhatsApp bridge health
                self._check_whatsapp_bridge()

                # Check LinkedIn bridge health
                self._check_linkedin_bridge()

                # Check Facebook bridge health
                self._check_facebook_bridge()

                # Check Instagram bridge health
                self._check_instagram_bridge()

                # Check Twitter bridge health
                self._check_twitter_bridge()

                # Scan for new events in Needs_Action/
                self._scan_for_new_events()

                # Check for approved plans in Pending_Approval/
                self._check_approved_plans()

                # Generate daily LinkedIn post draft if due
                self._check_linkedin_drafts()

                # Check for stale plans
                self._check_stale_plans()

            except Exception as e:
                self.log("ERROR", f"Main loop error: {e}", {
                    "error_category": "System",
                })

            time.sleep(check_interval)

    def _check_watcher_health(self) -> None:
        """Restart crashed watchers."""
        for name, process in list(self._processes.items()):
            if not process.is_alive():
                exit_code = process.exitcode
                self.log("WARNING", f"{name} crashed (exit code: {exit_code}), restarting", {
                    "watcher": name,
                    "exit_code": exit_code,
                })
                # Find original config to respawn
                module_map = {
                    "gmail_watcher": ("watchers.gmail_watcher", "GmailWatcher"),
                    "filesystem_watcher": ("watchers.filesystem_watcher", "FilesystemWatcher"),
                    "whatsapp_watcher": ("watchers.whatsapp_watcher", "WhatsAppWatcher"),
                }
                if name in module_map:
                    module_name, class_name = module_map[name]
                    self._spawn_watcher(name, module_name, class_name)

    def _detect_event_checkbox(self, body: str) -> str | None:
        """Detect action checkbox ticks in event body.

        Returns 'done', 'create_plan', 'ignore', or None.
        """
        for line in body.splitlines():
            stripped = line.strip()
            if stripped.startswith("- [x]") or stripped.startswith("- [X]"):
                lower = stripped.lower()
                if "done" in lower and "archive" in lower:
                    return "done"
                if "create plan" in lower:
                    return "create_plan"
                if "ignore" in lower or "dismiss" in lower:
                    return "ignore"
        return None

    def _scan_for_new_events(self) -> None:
        """Scan Needs_Action/ for unprocessed events and checkbox actions."""
        for subfolder in ["Business", "Personal"]:
            needs_action_dir = self.vault_path / "Needs_Action" / subfolder
            if not needs_action_dir.exists():
                continue

            for event_file in needs_action_dir.glob("EVENT_*.md"):
                try:
                    frontmatter, body = read_frontmatter(event_file)

                    # Check for user checkbox actions first
                    decision = self._detect_event_checkbox(body)
                    if decision == "done" or decision == "ignore":
                        update_frontmatter(event_file, {"status": "done"})
                        dest = self.vault_path / "Done" / subfolder / event_file.name
                        event_file.rename(dest)
                        action = "archived" if decision == "done" else "ignored"
                        self.log("INFO", f"Event {action} via checkbox: {event_file.name}")
                        continue
                    elif decision == "create_plan":
                        if frontmatter.get("status") != "processing":
                            self._process_new_event(event_file, frontmatter, body, subfolder)
                        continue

                    # Normal flow: process new events
                    if frontmatter.get("status") == "new":
                        self._process_new_event(event_file, frontmatter, body, subfolder)
                except Exception as e:
                    self.log("ERROR", f"Error processing {event_file.name}: {e}", {
                        "error_category": "Data",
                    })

    def _process_new_event(self, event_file: Path, frontmatter: dict, body: str, category: str) -> None:
        """Process a new event — update status and prepare for reasoning."""
        reference_id = frontmatter.get("reference_id", "unknown")

        # Mark as processing
        update_frontmatter(event_file, {"status": "processing"})

        self.log("INFO", f"Processing event: {reference_id}", {
            "event_file": event_file.name,
            "source": frontmatter.get("source"),
            "priority": frontmatter.get("priority"),
            "category": category,
        })

        # Create a plan stub for Claude to reason about
        self._create_plan_stub(event_file, frontmatter, body, category)

    def _extract_message_details(self, event_fm: dict, event_body: str) -> dict | None:
        """Extract sender details from a gmail or whatsapp event for auto-reply drafting.

        Returns dict with 'to', 'name', 'subject', 'original_body', 'channel' (email/whatsapp).
        """
        source = event_fm.get("source", "")

        if source == "whatsapp":
            sender = event_fm.get("from", "")
            name = event_fm.get("from_name", sender)
            message = ""
            for line in event_body.splitlines():
                if line.strip().startswith("**Message**:"):
                    message = line.replace("**Message**:", "").strip()
                    break
            if not name and not sender:
                return None
            return {
                "to": name or sender,
                "name": name,
                "subject": f"WhatsApp from {name}",
                "original_body": message,
                "channel": "whatsapp",
            }

        if source != "gmail":
            return None

        sender = event_fm.get("from", "")
        # Skip automated/noreply senders
        skip_patterns = ["noreply", "no-reply", "notification", "mailer-daemon",
                         "facebookmail", "linkedin", "instagram", "google.com",
                         "anthropic", "claude.com", "pageupdates"]
        if any(p in sender.lower() for p in skip_patterns):
            return None

        # Extract email address from "Name <email>" format
        match = re.search(r'[\w.\-+]+@[\w.\-]+\.\w+', sender)
        if not match:
            return None

        email_addr = match.group(0)

        # Extract name
        name_match = re.match(r'^([^<]+)<', sender)
        name = name_match.group(1).strip() if name_match else email_addr.split("@")[0]

        # Extract subject from body
        subject = ""
        body_text = ""
        for line in event_body.splitlines():
            if line.strip().startswith("**Subject**:"):
                subject = line.replace("**Subject**:", "").strip()
            elif line.strip().startswith("**From**:") or line.strip().startswith("**Date**:"):
                continue
            elif line.strip().startswith("## Raw Metadata"):
                break
            elif line.strip().startswith("## Event Details"):
                continue
            elif line.strip() and not line.startswith("**"):
                body_text += line.strip() + " "

        body_text = body_text.strip()[:300]

        return {
            "to": email_addr,
            "name": name,
            "subject": subject,
            "original_body": body_text,
            "channel": "email",
        }

    def _draft_reply(self, email_details: dict) -> str:
        """Generate a simple auto-reply based on email content."""
        name = email_details["name"].split()[0]  # First name only
        subject = email_details["subject"]
        original = email_details["original_body"]

        # Detect intent from subject/body and draft appropriate reply
        text = f"{subject} {original}".lower()

        if any(w in text for w in ["invoice", "payment", "pay", "bill"]):
            reply = f"Hi {name},\n\nThank you for sending this. I've received the invoice and will review it shortly. I'll get back to you once it's been processed.\n\nBest regards"
        elif any(w in text for w in ["meeting", "schedule", "call", "appointment"]):
            reply = f"Hi {name},\n\nThanks for reaching out about scheduling. Let me check my availability and I'll get back to you with some times that work.\n\nBest regards"
        elif any(w in text for w in ["urgent", "asap", "emergency", "immediately"]):
            reply = f"Hi {name},\n\nI've received your urgent message and will look into this right away. I'll follow up as soon as I have more information.\n\nBest regards"
        elif any(w in text for w in ["project", "brief", "deadline", "deliverable"]):
            reply = f"Hi {name},\n\nThank you for the update on the project. I've noted the details and will review them. I'll reach out if I have any questions.\n\nBest regards"
        elif any(w in text for w in ["invitation", "invite", "speaking", "event"]):
            reply = f"Hi {name},\n\nThank you for the invitation! I appreciate you thinking of me. Let me review the details and I'll confirm my availability soon.\n\nBest regards"
        elif any(w in text for w in ["test", "testing"]):
            reply = f"Hi {name},\n\nGot your test email! Everything is working on my end. Let me know if you need anything.\n\nBest regards"
        elif any(w in text for w in ["hello", "hi", "hey", "greetings"]):
            reply = f"Hi {name},\n\nThanks for reaching out! Hope you're doing well. Is there anything I can help you with?\n\nBest regards"
        else:
            reply = f"Hi {name},\n\nThank you for your email. I've received it and will review the details. I'll get back to you shortly.\n\nBest regards"

        return reply

    def _create_plan_stub(self, event_file: Path, event_fm: dict, event_body: str, category: str) -> None:
        """Create a Plan.md stub — auto-drafts replies for email events."""
        from watchers.frontmatter import write_frontmatter as write_fm

        timestamp_short = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M")
        source = event_fm.get("source", "unknown")
        plan_filename = f"PLAN_{source}_{timestamp_short}.md"

        # Check if this is a real email that needs a reply
        email_details = self._extract_message_details(event_fm, event_body)

        # Determine if this event likely requires approval
        summary = event_fm.get("summary", "")
        requires_approval = email_details is not None or any(kw in summary.lower() for kw in [
            "send", "reply", "post", "publish", "pay", "invoice", "transfer", "delete",
        ])

        plan_frontmatter = {
            "type": "plan",
            "event_ref": event_file.name,
            "status": "draft",
            "created": datetime.now(timezone.utc).isoformat(),
            "updated": datetime.now(timezone.utc).isoformat(),
            "total_steps": 2 if email_details else 0,
            "current_step": 0,
            "iteration": 0,
            "max_iterations": 20,
            "requires_approval": requires_approval,
            "approved_by": None,
            "approved_at": None,
            "category": category.lower() if category in ("Business", "Personal") else "professional",
        }

        # Build the plan body
        if email_details:
            reply_text = self._draft_reply(email_details)
            reply_subject = f"Re: {email_details['subject']}" if not email_details['subject'].startswith("Re:") else email_details['subject']

            plan_body = f"""## Plan: Reply to {email_details['name']} — "{email_details['subject']}"

**Source Event**: [[{event_file.name}]]
**Generated**: {datetime.now(timezone.utc).isoformat()}
**Summary**: {event_fm.get('summary', 'No summary')}

### Decision

> Tick **one** checkbox below. The orchestrator will detect your choice automatically.

- [ ] **Approve** — send the reply below
- [ ] **Reject** — archive without sending

### Drafted Reply

**To**: {email_details['name']} <{email_details['to']}>
**Subject**: {reply_subject}

> {chr(10).join('> ' + line if line else '>' for line in reply_text.splitlines())}

### Steps

- [ ] Step 1: Send reply email to {email_details['to']} with subject "{reply_subject}"
- [ ] Step 2: Log action to audit trail

### Completion Criteria

- [ ] Event processed and appropriate action taken
- [ ] Audit log entry created
"""
        else:
            plan_body = f"""## Plan: Process {source} event

**Source Event**: [[{event_file.name}]]
**Generated**: {datetime.now(timezone.utc).isoformat()}
**Summary**: {event_fm.get('summary', 'No summary')}

### Decision

> Tick **one** checkbox below. The orchestrator will detect your choice automatically.

- [ ] **Approve** — execute this plan
- [ ] **Reject** — archive without executing

### Context

{event_body[:500]}

### Steps

*No action required — notification only.*

### Completion Criteria

- [ ] Event processed and appropriate action taken
- [ ] Audit log entry created
"""

        # Email replies always go to Pending_Approval (need human consent to send)
        subfolder = "Business" if category == "Business" else "Personal"
        if requires_approval:
            plan_path = self.vault_path / "Pending_Approval" / subfolder / plan_filename
            plan_frontmatter["status"] = "pending_approval"
        else:
            plan_path = self.vault_path / "Plans" / subfolder / plan_filename
            plan_frontmatter["status"] = "draft"

        write_fm(plan_path, plan_frontmatter, plan_body)

        # Update event with plan reference
        update_frontmatter(event_file, {"plan_ref": plan_filename})

        self.log("INFO", f"Plan created: {plan_filename}", {
            "event_ref": event_file.name,
            "requires_approval": requires_approval,
            "plan_path": str(plan_path),
        })

    def _detect_checkbox_decision(self, body: str) -> str | None:
        """Detect approve/reject checkbox ticks in plan body.

        Returns 'approved', 'rejected', or None if no decision yet.
        """
        for line in body.splitlines():
            stripped = line.strip()
            if stripped.startswith("- [x]") or stripped.startswith("- [X]"):
                lower = stripped.lower()
                if "approve" in lower:
                    return "approved"
                if "reject" in lower:
                    return "rejected"
        return None

    def _check_approved_plans(self) -> None:
        """Check for plans that have been approved and are ready for execution."""
        for subfolder in ["Business", "Personal"]:
            # Check Plans/ for approved or checkbox-decided plans
            plans_dir = self.vault_path / "Plans" / subfolder
            if plans_dir.exists():
                for plan_file in plans_dir.glob("PLAN_*.md"):
                    try:
                        fm, body = read_frontmatter(plan_file)
                        status = fm.get("status", "")

                        # Check frontmatter status first, then checkbox fallback
                        if status == "approved":
                            self._execute_plan(plan_file, fm, body)
                        elif status not in ("executing", "completed"):
                            decision = self._detect_checkbox_decision(body)
                            if decision == "approved":
                                update_frontmatter(plan_file, {"status": "approved"})
                                self.log("INFO", f"Plan approved via checkbox: {plan_file.name}")
                                fm["status"] = "approved"
                                self._execute_plan(plan_file, fm, body)
                            elif decision == "rejected":
                                update_frontmatter(plan_file, {"status": "rejected"})
                                dest = self.vault_path / "Done" / subfolder / plan_file.name
                                plan_file.rename(dest)
                                self.log("INFO", f"Plan rejected via checkbox: {plan_file.name}")
                    except Exception as e:
                        self.log("ERROR", f"Error checking plan {plan_file.name}: {e}")

            # Check Pending_Approval/ for status changes or checkbox decisions
            pending_dir = self.vault_path / "Pending_Approval" / subfolder
            if pending_dir.exists():
                for plan_file in pending_dir.glob("PLAN_*.md"):
                    try:
                        fm, body = read_frontmatter(plan_file)
                        status = fm.get("status", "")

                        # Check checkbox decision if still pending
                        if status == "pending_approval":
                            decision = self._detect_checkbox_decision(body)
                            if decision:
                                update_frontmatter(plan_file, {"status": decision})
                                status = decision

                        if status == "approved":
                            # Move to Plans/ and execute
                            dest = self.vault_path / "Plans" / subfolder / plan_file.name
                            plan_file.rename(dest)
                            self.log("INFO", f"Plan approved, moved to Plans/: {plan_file.name}")
                            self._execute_plan(dest, fm, body)

                        elif status == "rejected":
                            # Move to Done/ and archive
                            dest = self.vault_path / "Done" / subfolder / plan_file.name
                            plan_file.rename(dest)
                            self.log("INFO", f"Plan rejected, archived to Done/: {plan_file.name}", {
                                "rejection_reason": fm.get("rejection_reason", ""),
                            })
                    except Exception as e:
                        self.log("ERROR", f"Error checking pending plan {plan_file.name}: {e}")

    def _parse_reply_from_plan(self, body: str) -> dict | None:
        """Extract reply details from a plan's Drafted Reply section.

        Returns dict with 'to', 'subject', 'body', 'channel' (email/whatsapp/linkedin).
        """
        lines = body.splitlines()
        to_addr = None
        subject = None
        channel = "email"
        reply_lines = []
        in_reply = False
        platform = None
        in_content_section = False

        for line in lines:
            stripped = line.strip()

            # Detect platform marker
            if stripped.startswith("**Platform**:"):
                platform_value = stripped.replace("**Platform**:", "").strip().lower()
                if platform_value in ("linkedin", "facebook", "instagram", "twitter", "twitter/x", "x"):
                    platform = platform_value if platform_value not in ("twitter/x", "x") else "twitter"
                    channel = platform

            # Track section headers — for LinkedIn, only collect from Post Content / Drafted Reply
            elif stripped.startswith("### Post Content") or stripped.startswith("### Drafted Reply"):
                in_content_section = True
                continue
            elif stripped.startswith("### ") and in_content_section:
                # Reached the next section — stop if already collecting
                if in_reply:
                    break
                in_content_section = False

            # Parse To: and Subject: in the Drafted Reply section
            elif stripped.startswith("**To**:"):
                # Try email first
                email_match = re.search(r'[\w.\-+]+@[\w.\-]+\.\w+', stripped)
                if email_match:
                    to_addr = email_match.group(0)
                    channel = "email"
                else:
                    # Try phone number (WhatsApp)
                    phone_match = re.search(r'\+?[\d\-\s]{7,}', stripped)
                    if phone_match:
                        to_addr = phone_match.group(0).strip()
                        channel = "whatsapp"
                    else:
                        # WhatsApp contact name (e.g. "**To**: Sheebu <Sheebu>")
                        name_match = re.search(r'\*\*To\*\*:\s*(.+?)(?:\s*<.*>)?$', stripped)
                        if name_match:
                            to_addr = name_match.group(1).strip()
                            channel = "whatsapp"

            elif stripped.startswith("**Subject**:"):
                subject = stripped.replace("**Subject**:", "").strip()

            # Collect quoted reply/post body (lines starting with >)
            elif stripped.startswith(">") and in_content_section and (to_addr or platform == "linkedin"):
                # For LinkedIn posts, collect after "### Post Content"
                # For email/whatsapp, collect after To + Subject are set
                if platform == "linkedin" or (to_addr and subject):
                    in_reply = True
                    text = re.sub(r'^[>\s]+', '', stripped)
                    reply_lines.append(text)

            elif in_reply and stripped == "":
                if reply_lines and reply_lines[-1] != "":
                    reply_lines.append("")

            elif in_reply and not stripped.startswith(">") and stripped.startswith("###"):
                break

        # Social media post (LinkedIn, Facebook, Instagram, Twitter) — no to_addr or subject needed
        if platform in ("linkedin", "facebook", "instagram", "twitter") and reply_lines:
            while reply_lines and reply_lines[-1] == "":
                reply_lines.pop()
            return {
                "to": None,
                "subject": None,
                "body": "\n".join(reply_lines),
                "channel": "linkedin",
            }

        if to_addr and subject and reply_lines:
            while reply_lines and reply_lines[-1] == "":
                reply_lines.pop()
            return {
                "to": to_addr,
                "subject": subject,
                "body": "\n".join(reply_lines),
                "channel": channel,
            }
        return None

    def _send_email(self, to: str, subject: str, body: str) -> bool:
        """Send an email via Gmail SMTP. Returns True on success."""
        smtp_user = self.config.get("gmail_imap_user", "")
        smtp_pass = self.config.get("gmail_imap_password", "")

        if not smtp_user or not smtp_pass:
            self.log("ERROR", "Cannot send email: Gmail credentials not configured")
            return False

        try:
            msg = MIMEMultipart()
            msg["From"] = smtp_user
            msg["To"] = to
            msg["Subject"] = subject
            msg.attach(MIMEText(body, "plain"))

            server = smtplib.SMTP_SSL("smtp.gmail.com", 465)
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_user, to, msg.as_string())
            server.quit()

            self.log("INFO", f"Email sent: {subject} -> {to}", {
                "action": "send_email",
                "to": to,
                "subject": subject,
            })
            return True

        except Exception as e:
            self.log("ERROR", f"Failed to send email: {e}", {
                "action": "send_email",
                "to": to,
                "subject": subject,
                "error": str(e),
            })
            return False

    def _send_whatsapp(self, to: str, body: str, plan_ref: str) -> bool:
        """Queue a WhatsApp reply for the Playwright bridge to send."""
        outgoing_dir = Path("watchers/outgoing/whatsapp")
        outgoing_dir.mkdir(parents=True, exist_ok=True)

        timestamp = datetime.now(timezone.utc).isoformat()
        filename = f"REPLY_{to.replace('+', '')}_{datetime.now().strftime('%Y%m%dT%H%M%S')}.json"
        reply = {
            "to": to,
            "message": body,
            "timestamp": timestamp,
            "plan_ref": plan_ref,
            "status": "queued",
        }

        outgoing_path = outgoing_dir / filename
        outgoing_path.write_text(json.dumps(reply, indent=2), encoding="utf-8")

        self.log("INFO", f"WhatsApp reply queued: {filename} -> {to}", {
            "action": "send_whatsapp",
            "to": to,
            "outgoing_file": str(outgoing_path),
        })
        return True

    def _send_facebook(self, content: str, plan_ref: str) -> bool:
        """Queue a Facebook post for the Playwright bridge to publish."""
        outgoing_dir = Path("watchers/outgoing/facebook")
        outgoing_dir.mkdir(parents=True, exist_ok=True)

        timestamp = datetime.now(timezone.utc).isoformat()
        filename = f"POST_{datetime.now().strftime('%Y%m%dT%H%M%S')}.json"
        post = {
            "content": content,
            "timestamp": timestamp,
            "plan_ref": plan_ref,
            "status": "queued",
        }

        outgoing_path = outgoing_dir / filename
        outgoing_path.write_text(json.dumps(post, indent=2), encoding="utf-8")

        self.log("INFO", f"Facebook post queued: {filename}", {
            "action": "send_facebook",
            "outgoing_file": str(outgoing_path),
        })
        return True

    def _send_facebook_dm(self, to: str, body: str, plan_ref: str) -> bool:
        """Queue a Facebook DM reply for the Playwright bridge to send."""
        outgoing_dir = Path("watchers/outgoing/facebook")
        outgoing_dir.mkdir(parents=True, exist_ok=True)

        timestamp = datetime.now(timezone.utc).isoformat()
        filename = f"REPLY_{to.replace(' ', '_')}_{datetime.now().strftime('%Y%m%dT%H%M%S')}.json"
        reply = {
            "to": to,
            "message": body,
            "timestamp": timestamp,
            "plan_ref": plan_ref,
            "status": "queued",
        }

        outgoing_path = outgoing_dir / filename
        outgoing_path.write_text(json.dumps(reply, indent=2), encoding="utf-8")

        self.log("INFO", f"Facebook DM reply queued: {filename} -> {to}", {
            "action": "send_facebook_dm",
            "to": to,
            "outgoing_file": str(outgoing_path),
        })
        return True

    def _send_instagram(self, content: str, image_path: str, plan_ref: str) -> bool:
        """Queue an Instagram post for the Playwright bridge to publish."""
        outgoing_dir = Path("watchers/outgoing/instagram")
        outgoing_dir.mkdir(parents=True, exist_ok=True)

        timestamp = datetime.now(timezone.utc).isoformat()
        filename = f"POST_{datetime.now().strftime('%Y%m%dT%H%M%S')}.json"
        post = {
            "content": content,
            "image_path": image_path,
            "timestamp": timestamp,
            "plan_ref": plan_ref,
            "status": "queued",
        }

        outgoing_path = outgoing_dir / filename
        outgoing_path.write_text(json.dumps(post, indent=2), encoding="utf-8")

        self.log("INFO", f"Instagram post queued: {filename}", {
            "action": "send_instagram",
            "outgoing_file": str(outgoing_path),
        })
        return True

    def _send_instagram_dm(self, to: str, body: str, plan_ref: str) -> bool:
        """Queue an Instagram DM reply for the Playwright bridge to send."""
        outgoing_dir = Path("watchers/outgoing/instagram")
        outgoing_dir.mkdir(parents=True, exist_ok=True)

        timestamp = datetime.now(timezone.utc).isoformat()
        filename = f"REPLY_{to.replace(' ', '_')}_{datetime.now().strftime('%Y%m%dT%H%M%S')}.json"
        reply = {
            "to": to,
            "message": body,
            "timestamp": timestamp,
            "plan_ref": plan_ref,
            "status": "queued",
        }

        outgoing_path = outgoing_dir / filename
        outgoing_path.write_text(json.dumps(reply, indent=2), encoding="utf-8")

        self.log("INFO", f"Instagram DM reply queued: {filename} -> {to}", {
            "action": "send_instagram_dm",
            "to": to,
            "outgoing_file": str(outgoing_path),
        })
        return True

    def _send_tweet(self, content: str, plan_ref: str) -> bool:
        """Queue a tweet for the Playwright bridge to publish."""
        outgoing_dir = Path("watchers/outgoing/twitter")
        outgoing_dir.mkdir(parents=True, exist_ok=True)

        timestamp = datetime.now(timezone.utc).isoformat()
        filename = f"POST_{datetime.now().strftime('%Y%m%dT%H%M%S')}.json"
        post = {
            "content": content[:280],  # Enforce 280 char limit
            "timestamp": timestamp,
            "plan_ref": plan_ref,
            "status": "queued",
        }

        outgoing_path = outgoing_dir / filename
        outgoing_path.write_text(json.dumps(post, indent=2), encoding="utf-8")

        self.log("INFO", f"Tweet queued: {filename}", {
            "action": "send_tweet",
            "outgoing_file": str(outgoing_path),
        })
        return True

    def _send_twitter_dm(self, to: str, body: str, plan_ref: str) -> bool:
        """Queue a Twitter DM reply for the Playwright bridge to send."""
        outgoing_dir = Path("watchers/outgoing/twitter")
        outgoing_dir.mkdir(parents=True, exist_ok=True)

        timestamp = datetime.now(timezone.utc).isoformat()
        filename = f"REPLY_{to.replace('@', '').replace(' ', '_')}_{datetime.now().strftime('%Y%m%dT%H%M%S')}.json"
        reply = {
            "to": to,
            "message": body,
            "timestamp": timestamp,
            "plan_ref": plan_ref,
            "status": "queued",
        }

        outgoing_path = outgoing_dir / filename
        outgoing_path.write_text(json.dumps(reply, indent=2), encoding="utf-8")

        self.log("INFO", f"Twitter DM reply queued: {filename} -> {to}", {
            "action": "send_twitter_dm",
            "to": to,
            "outgoing_file": str(outgoing_path),
        })
        return True

    def _send_linkedin(self, content: str, plan_ref: str) -> bool:
        """Queue a LinkedIn post for the Playwright bridge to publish."""
        outgoing_dir = Path("watchers/outgoing/linkedin")
        outgoing_dir.mkdir(parents=True, exist_ok=True)

        timestamp = datetime.now(timezone.utc).isoformat()
        filename = f"POST_{datetime.now().strftime('%Y%m%dT%H%M%S')}.json"
        post = {
            "content": content,
            "timestamp": timestamp,
            "plan_ref": plan_ref,
            "status": "queued",
        }

        outgoing_path = outgoing_dir / filename
        outgoing_path.write_text(json.dumps(post, indent=2), encoding="utf-8")

        self.log("INFO", f"LinkedIn post queued: {filename}", {
            "action": "send_linkedin",
            "outgoing_file": str(outgoing_path),
        })
        return True

    def _execute_plan(self, plan_file: Path, frontmatter: dict, body: str) -> None:
        """Execute an approved plan."""
        # Work-zone enforcement: cloud can only draft, not execute sensitive actions
        if self.zone == "cloud" and not self.allow_sensitive and frontmatter.get("requires_approval"):
            self.log("INFO", f"Cloud zone: skipping sensitive plan execution: {plan_file.name}", {
                "zone": self.zone,
                "plan_ref": plan_file.name,
            })
            return

        update_frontmatter(plan_file, {
            "status": "executing",
            "updated": datetime.now(timezone.utc).isoformat(),
        })

        self.log("INFO", f"Executing plan: {plan_file.name}", {
            "event_ref": frontmatter.get("event_ref"),
            "total_steps": frontmatter.get("total_steps", 0),
            "plan_ref": plan_file.name,
        })

        # Execute actions based on plan content
        reply_data = self._parse_reply_from_plan(body)

        if self.config["dev_mode"]:
            if reply_data:
                if reply_data["channel"] in ("linkedin", "facebook", "instagram", "twitter"):
                    self.log("INFO", f"[DRY-RUN] Would post to {reply_data['channel']}: \"{reply_data['body'][:60]}...\"", {
                        "plan_ref": plan_file.name,
                        "dry_run": True,
                        "action": f"send_{reply_data['channel']}",
                    })
                else:
                    self.log("INFO", f"[DRY-RUN] Would send {reply_data['channel']}: {reply_data['subject']} -> {reply_data['to']}", {
                        "plan_ref": plan_file.name,
                        "dry_run": True,
                        "action": f"send_{reply_data['channel']}",
                    })
            else:
                self.log("INFO", f"[DRY-RUN] Plan execution simulated: {plan_file.name}", {
                    "plan_ref": plan_file.name,
                    "dry_run": True,
                })
        else:
            # Real execution
            if reply_data:
                if reply_data["channel"] == "email":
                    self._send_email(reply_data["to"], reply_data["subject"], reply_data["body"])
                elif reply_data["channel"] == "whatsapp":
                    self._send_whatsapp(reply_data["to"], reply_data["body"], plan_file.name)
                elif reply_data["channel"] == "linkedin":
                    self._send_linkedin(reply_data["body"], plan_file.name)
                elif reply_data["channel"] == "facebook":
                    self._send_facebook(reply_data["body"], plan_file.name)
                elif reply_data["channel"] == "instagram":
                    self._send_instagram(reply_data["body"], "", plan_file.name)
                elif reply_data["channel"] == "twitter":
                    self._send_tweet(reply_data["body"], plan_file.name)

        # Move to Done/
        subfolder = "Business" if "Business" in str(plan_file) else "Personal"
        done_path = self.vault_path / "Done" / subfolder / plan_file.name
        update_frontmatter(plan_file, {
            "status": "completed",
            "updated": datetime.now(timezone.utc).isoformat(),
        })
        plan_file.rename(done_path)

        # Also move the source event to Done/
        event_ref = frontmatter.get("event_ref", "")
        if event_ref:
            for sub in ["Business", "Personal"]:
                event_path = self.vault_path / "Needs_Action" / sub / event_ref
                if event_path.exists():
                    update_frontmatter(event_path, {"status": "done"})
                    event_done = self.vault_path / "Done" / sub / event_ref
                    event_path.rename(event_done)
                    break

        self.log("INFO", f"Plan completed: {plan_file.name}")

    # ── LinkedIn daily draft generation ──────────────────────────────

    LINKEDIN_POST_TEMPLATES = [
        {
            "category": "AI Insight",
            "description": "Trend observation + business implication + CTA",
            "topics": [
                ("Most businesses are still using AI like it's 2023", [
                    "They bolt ChatGPT onto existing workflows and call it \"AI transformation.\"",
                    "",
                    "Here's what actually moves the needle:",
                    "",
                    "→ Automate the boring stuff first (data entry, scheduling, triage)",
                    "→ Build AI into the process, not on top of it",
                    "→ Measure time saved, not \"AI features shipped\"",
                    "",
                    "The companies winning with AI aren't the ones with the fanciest models.",
                    "They're the ones who understood the problem first.",
                    "",
                    "What's one process in your business that still runs on copy-paste?",
                ]),
                ("The real AI advantage isn't the technology — it's the speed of iteration", [
                    "Every company has access to the same models.",
                    "The same APIs. The same cloud providers.",
                    "",
                    "So what separates the winners?",
                    "",
                    "→ They ship small experiments weekly, not big projects quarterly",
                    "→ They let AI handle the 80% and focus humans on the 20% that matters",
                    "→ They measure outcomes, not outputs",
                    "",
                    "AI doesn't reward the biggest budget.",
                    "It rewards the fastest learner.",
                    "",
                    "How quickly is your team iterating on AI solutions?",
                ]),
                ("AI won't replace your job. But someone using AI will.", [
                    "This isn't a threat — it's an observation.",
                    "",
                    "The professionals I see thriving right now:",
                    "",
                    "→ Use AI to draft, then apply their expertise to refine",
                    "→ Automate their repetitive tasks so they can focus on strategy",
                    "→ Treat AI as a junior team member, not a magic oracle",
                    "",
                    "The gap between AI-augmented professionals and everyone else",
                    "is growing every month.",
                    "",
                    "What's one task you've delegated to AI this week?",
                ]),
            ],
        },
        {
            "category": "Problem-Solution",
            "description": "Common IT pain point + how AI/automation solves it",
            "topics": [
                ("Your team spends 10+ hours a week on tasks AI could handle in minutes", [
                    "I see it in almost every IT department I work with:",
                    "",
                    "• Manual ticket triage and routing",
                    "• Copy-pasting data between systems",
                    "• Writing the same status update emails",
                    "• Monitoring dashboards for anomalies",
                    "",
                    "None of this requires human judgment. All of it steals time from work that does.",
                    "",
                    "The fix isn't a massive AI project.",
                    "It's picking ONE repetitive task and automating it this week.",
                    "",
                    "Start small. Measure the hours saved. Scale what works.",
                    "",
                    "What's the most repetitive task in your workflow right now?",
                ]),
                ("\"We tried AI and it didn't work\" — I hear this every week", [
                    "When I dig deeper, the story is usually the same:",
                    "",
                    "→ They started with the hardest problem, not the easiest win",
                    "→ They expected 100% accuracy from day one",
                    "→ They didn't change the process around the AI",
                    "",
                    "AI isn't plug-and-play. It's a capability multiplier.",
                    "",
                    "The companies that succeed with AI:",
                    "1. Start with a boring, repetitive problem",
                    "2. Accept 80% accuracy and improve from there",
                    "3. Redesign the workflow, don't just add AI to the old one",
                    "",
                    "What was your first AI experiment — and what did you learn?",
                ]),
            ],
        },
        {
            "category": "Framework/Tip",
            "description": "Numbered list of actionable advice",
            "topics": [
                ("5 signs your business is ready for AI automation", [
                    "Not every company needs AI right now. But if you check 3 or more of these,",
                    "you're leaving money on the table:",
                    "",
                    "1. Your team does the same task more than 20 times a week",
                    "2. You have data in spreadsheets that nobody analyses",
                    "3. Customer response time is measured in days, not hours",
                    "4. Your best people spend time on admin instead of strategy",
                    "5. You've said \"we should automate that\" more than once this month",
                    "",
                    "The ROI on AI isn't theoretical anymore.",
                    "It's measurable from week one — if you pick the right starting point.",
                    "",
                    "How many of these apply to your business?",
                ]),
                ("The 3-step framework I use to evaluate any AI tool", [
                    "There are thousands of AI tools launching every week.",
                    "Here's how I cut through the noise:",
                    "",
                    "Step 1: Does it solve a problem I already have?",
                    "(If not, it's a solution looking for a problem. Skip it.)",
                    "",
                    "Step 2: Can I measure the time or money it saves in 30 days?",
                    "(If the ROI is vague, the tool probably is too.)",
                    "",
                    "Step 3: Does it integrate with my existing workflow?",
                    "(If it requires rebuilding everything, the switching cost kills the value.)",
                    "",
                    "Simple framework. Saves hours of shiny-object chasing.",
                    "",
                    "What's your process for evaluating new tech?",
                ]),
            ],
        },
        {
            "category": "Industry Observation",
            "description": "What's changing in IT/AI and why it matters",
            "topics": [
                ("The IT department of 2026 looks nothing like 2020", [
                    "6 years ago, IT was a cost center. Now it's a growth engine.",
                    "",
                    "What changed:",
                    "",
                    "→ Cloud made infrastructure a commodity",
                    "→ AI made automation accessible to non-engineers",
                    "→ Remote work made digital operations non-negotiable",
                    "→ Data became the actual product, not just a byproduct",
                    "",
                    "The companies still treating IT as \"the people who fix printers\"",
                    "are falling behind companies that treat IT as strategy.",
                    "",
                    "If your IT team isn't driving revenue conversations,",
                    "you're underusing your most powerful department.",
                    "",
                    "How has the role of IT changed in your organization?",
                ]),
                ("We're entering the era of the \"AI-native\" business", [
                    "Not AI-assisted. Not AI-enhanced. AI-native.",
                    "",
                    "What does that mean?",
                    "",
                    "→ Every process starts with: \"Can AI do this?\"",
                    "→ Humans handle exceptions, not the rule",
                    "→ Data pipelines are first-class infrastructure",
                    "→ The org chart includes AI agents alongside people",
                    "",
                    "This isn't science fiction. Companies are already operating this way.",
                    "",
                    "The question isn't whether this shift will happen.",
                    "It's whether you'll lead it or react to it.",
                    "",
                    "Is your business AI-assisted or AI-native?",
                ]),
            ],
        },
        {
            "category": "Case Study Hook",
            "description": "\"Here's what happened when...\" storytelling format",
            "topics": [
                ("Here's what happened when a 5-person team automated their client onboarding", [
                    "Before: 3 hours per new client. Manual emails, forms, follow-ups.",
                    "After: 20 minutes. AI handles intake, scheduling, and welcome sequences.",
                    "",
                    "The result?",
                    "",
                    "→ 85% less time on admin per client",
                    "→ Clients started faster (and happier)",
                    "→ The team took on 40% more clients without hiring",
                    "",
                    "The automation wasn't complex. It was:",
                    "• A form → CRM sync",
                    "• An AI-drafted welcome email sequence",
                    "• A calendar booking link with auto-reminders",
                    "",
                    "Sometimes the biggest ROI comes from the most boring workflows.",
                    "",
                    "What's your client onboarding process look like today?",
                ]),
                ("A business owner told me: \"AI is too expensive for a company our size\"", [
                    "Their team of 12 was spending 15 hours/week on manual data entry.",
                    "",
                    "We set up a simple automation pipeline:",
                    "→ OCR for invoice processing",
                    "→ AI classification for expense categories",
                    "→ Auto-sync to their accounting software",
                    "",
                    "Cost: under €200/month in API fees.",
                    "Savings: 15 hours × €35/hour = €525/week.",
                    "",
                    "ROI was positive in the first week.",
                    "",
                    "AI isn't expensive. Doing things manually is.",
                    "",
                    "What's a manual task in your business that feels too small to automate?",
                ]),
            ],
        },
        {
            "category": "Myth Buster",
            "description": "Debunk a common misconception about AI/IT",
            "topics": [
                ("\"You need a data science team to use AI\" — this hasn't been true for 2 years", [
                    "The barrier to AI adoption used to be technical talent.",
                    "Now it's willingness to experiment.",
                    "",
                    "Today you can:",
                    "",
                    "→ Build AI workflows with no-code tools (Make, n8n, Zapier)",
                    "→ Use pre-trained models via simple API calls",
                    "→ Deploy AI agents that understand plain English instructions",
                    "→ Automate document processing without writing a single line of code",
                    "",
                    "You don't need a PhD in machine learning.",
                    "You need someone who understands your business problems",
                    "and is willing to test AI solutions for 2 weeks.",
                    "",
                    "What's stopping your team from running a small AI experiment?",
                ]),
                ("\"AI will make mistakes so we can't trust it\"", [
                    "Humans also make mistakes. We just don't track them as carefully.",
                    "",
                    "The real question isn't: \"Is AI perfect?\"",
                    "It's: \"Is AI better than our current process?\"",
                    "",
                    "A data entry clerk has a 1-4% error rate on repetitive tasks.",
                    "AI + human review typically achieves under 0.5%.",
                    "",
                    "The winning formula isn't AI alone or humans alone.",
                    "It's AI doing the heavy lifting + humans reviewing the exceptions.",
                    "",
                    "Stop comparing AI to perfection.",
                    "Compare it to what you're doing today.",
                    "",
                    "Where could AI + human review outperform your current process?",
                ]),
            ],
        },
        {
            "category": "Future Prediction",
            "description": "Where the industry is heading + what to do now",
            "topics": [
                ("By 2028, every professional will have a personal AI assistant", [
                    "Not a chatbot. A real assistant that:",
                    "",
                    "→ Reads and prioritizes your emails",
                    "→ Drafts replies in your voice",
                    "→ Schedules meetings and handles follow-ups",
                    "→ Monitors your projects and flags risks",
                    "→ Creates reports from raw data automatically",
                    "",
                    "This isn't a prediction — it's already happening in early-adopter companies.",
                    "",
                    "The professionals who learn to work WITH AI assistants now",
                    "will have an unfair advantage for the next decade.",
                    "",
                    "The ones who wait will spend years catching up.",
                    "",
                    "Are you building your AI workflow now or waiting for \"the right time\"?",
                ]),
                ("The next wave of IT isn't about technology — it's about integration", [
                    "Most businesses don't need MORE tools. They need their existing tools to talk to each other.",
                    "",
                    "The biggest opportunity in IT right now:",
                    "",
                    "→ Connecting CRM to project management to invoicing",
                    "→ Making data flow automatically between departments",
                    "→ Eliminating the \"copy-paste\" layer between systems",
                    "→ Using AI as the glue that translates between platforms",
                    "",
                    "The companies that nail integration will outperform",
                    "the ones chasing the latest shiny tool every time.",
                    "",
                    "How many manual \"bridges\" exist between your business systems?",
                ]),
            ],
        },
    ]

    LINKEDIN_HASHTAGS = [
        "#AI #Automation #DigitalTransformation #ITConsulting #BusinessGrowth",
        "#AI #BusinessAutomation #TechStrategy #Innovation #FutureOfWork",
        "#ArtificialIntelligence #ITStrategy #Productivity #SmallBusiness #Automation",
        "#AI #TechLeadership #DigitalStrategy #BusinessIntelligence #Growth",
        "#AIAutomation #ITConsulting #WorkSmarter #ProcessAutomation #TechTrends",
    ]

    def _should_generate_linkedin_draft(self) -> bool:
        """Check if a LinkedIn draft was already generated today.

        Scans Pending_Approval/Business/, Plans/Business/, and Done/Business/
        for PLAN_linkedin_*.md files with today's date prefix.
        """
        today_prefix = datetime.now().strftime("%Y%m%d")

        for folder_name in ["Pending_Approval", "Plans", "Done"]:
            search_dir = self.vault_path / folder_name / "Business"
            if not search_dir.exists():
                continue
            for f in search_dir.glob("PLAN_linkedin_*.md"):
                # Filenames: PLAN_linkedin_20260214T0800.md
                if today_prefix in f.name:
                    return False  # already generated today

        return True

    def _generate_linkedin_draft(self) -> None:
        """Pick a post template and generate a LinkedIn plan file in Pending_Approval/Business/."""
        from watchers.frontmatter import write_frontmatter as write_fm

        # Deterministic daily rotation: use day-of-year to pick category
        day_of_year = datetime.now().timetuple().tm_yday
        category_index = day_of_year % len(self.LINKEDIN_POST_TEMPLATES)
        template = self.LINKEDIN_POST_TEMPLATES[category_index]

        # Pick a topic within the category using a hash of the date for variety
        date_str = datetime.now().strftime("%Y-%m-%d")
        topic_hash = int(hashlib.md5(date_str.encode()).hexdigest(), 16)
        topic_index = topic_hash % len(template["topics"])
        hook, body_lines = template["topics"][topic_index]

        # Pick hashtags
        hashtag_index = day_of_year % len(self.LINKEDIN_HASHTAGS)
        hashtags = self.LINKEDIN_HASHTAGS[hashtag_index]

        # Build post content
        post_lines = [hook, ""] + body_lines + ["", hashtags]
        post_content = "\n".join(post_lines)

        # Build the plan file
        timestamp_short = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M")
        plan_filename = f"PLAN_linkedin_{timestamp_short}.md"

        plan_frontmatter = {
            "type": "plan",
            "event_ref": None,
            "status": "pending_approval",
            "created": datetime.now(timezone.utc).isoformat(),
            "updated": datetime.now(timezone.utc).isoformat(),
            "total_steps": 2,
            "current_step": 0,
            "iteration": 0,
            "max_iterations": 20,
            "requires_approval": True,
            "approved_by": None,
            "approved_at": None,
            "category": "business",
            "post_category": template["category"],
        }

        quoted_content = "\n".join(f"> {line}" if line else ">" for line in post_content.splitlines())

        plan_body = f"""## Plan: LinkedIn Post — {template['category']}

**Platform**: LinkedIn
**Generated**: {datetime.now(timezone.utc).isoformat()}
**Category**: {template['category']} — {template['description']}

### Decision

> Tick **one** checkbox below. The orchestrator will detect your choice automatically.

- [ ] **Approve** — publish this post to LinkedIn
- [ ] **Reject** — discard without posting

### Post Content

{quoted_content}

### Steps

- [ ] Step 1: Publish post to LinkedIn via Playwright bridge
- [ ] Step 2: Log action to audit trail

### Completion Criteria

- [ ] Post published successfully on LinkedIn
- [ ] Audit log entry created
"""

        plan_path = self.vault_path / "Pending_Approval" / "Business" / plan_filename
        plan_path.parent.mkdir(parents=True, exist_ok=True)
        write_fm(plan_path, plan_frontmatter, plan_body)

        self.log("INFO", f"LinkedIn draft generated: {plan_filename}", {
            "category": template["category"],
            "plan_path": str(plan_path),
        })

    def _check_linkedin_drafts(self) -> None:
        """Check if it's time to generate a daily LinkedIn post draft."""
        if not self.config.get("linkedin_enabled", False):
            return

        current_hour = datetime.now().hour
        post_hour = self.config.get("linkedin_post_hour", 8)

        if current_hour < post_hour:
            return

        if self._should_generate_linkedin_draft():
            self._generate_linkedin_draft()

    def _check_stale_plans(self) -> None:
        """Log warnings for plans pending approval for >24 hours."""
        from datetime import timedelta

        cutoff = datetime.now(timezone.utc) - timedelta(hours=24)

        for subfolder in ["Business", "Personal"]:
            pending_dir = self.vault_path / "Pending_Approval" / subfolder
            if not pending_dir.exists():
                continue

            for plan_file in pending_dir.glob("PLAN_*.md"):
                try:
                    fm, _ = read_frontmatter(plan_file)
                    created = fm.get("created", "")
                    if created:
                        created_dt = datetime.fromisoformat(created)
                        if created_dt < cutoff:
                            self.log("WARNING", f"Stale plan detected: {plan_file.name}", {
                                "created": created,
                                "hours_pending": int((datetime.now(timezone.utc) - created_dt).total_seconds() / 3600),
                                "plan_ref": plan_file.name,
                            })
                except Exception:
                    pass


def _run_watcher_process(module_name: str, class_name: str, config: dict) -> None:
    """Entry point for watcher child processes."""
    import importlib

    # Convert Path objects back (they don't serialize well through multiprocessing)
    for key in ["vault_path", "fs_watch_directory"]:
        if key in config and isinstance(config[key], str):
            config[key] = Path(config[key])

    module = importlib.import_module(module_name)
    watcher_class = getattr(module, class_name)
    watcher = watcher_class(config)
    watcher.start()


def main():
    parser = argparse.ArgumentParser(description="Personal AI Employee Orchestrator")
    parser.add_argument("--dev", action="store_true", help="Run in DEV_MODE (dry-run)")
    args = parser.parse_args()

    orchestrator = Orchestrator(dev_mode=args.dev or None)
    orchestrator.start()


if __name__ == "__main__":
    main()
