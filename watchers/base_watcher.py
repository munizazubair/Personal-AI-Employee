"""Base Watcher abstract class — defines the interface all Watchers must implement.

Implements the Watcher Contract (specs/001-personal-ai-employee/contracts/watcher-contract.md):
- poll(), create_event_file(), is_duplicate(), log_activity()
- Error handling with categories and exponential backoff
- Heartbeat logging every 5 minutes
- DEV_MODE support
- Independence via multiprocessing (each Watcher runs in its own process)
"""

import hashlib
import os
import time
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from pathlib import Path

from watchers.config import load_config
from watchers.frontmatter import read_frontmatter, write_frontmatter
from watchers.logger import write_log


class WatcherError(Exception):
    """Base exception for Watcher errors with category classification."""

    def __init__(self, message: str, category: str = "Logic"):
        super().__init__(message)
        self.category = category  # Transient, Authentication, Logic, Data, System


class BaseWatcher(ABC):
    """Abstract base class for all Watchers.

    Subclasses must implement:
        - source_name (property): Unique identifier for the source.
        - poll(): Check source for new raw events.
        - _extract_event_data(raw_event): Transform raw event to frontmatter dict + body.
    """

    def __init__(self, config: dict | None = None):
        self.config = config or load_config()
        self.vault_path: Path = self.config["vault_path"]
        self.dev_mode: bool = self.config["dev_mode"]
        self.polling_interval: int = self.config["polling_interval"]
        self.max_retry_attempts: int = self.config["max_retry_attempts"]
        self.retry_backoff_base: int = self.config["retry_backoff_base"]

        self._running = False
        self._events_detected_today = 0
        self._errors_today = 0
        self._start_time: float | None = None
        self._last_heartbeat: float = 0
        self._last_detection: str | None = None
        self._heartbeat_interval = 300  # 5 minutes

    @property
    @abstractmethod
    def source_name(self) -> str:
        """Unique identifier for this watcher's source (e.g. 'gmail', 'filesystem')."""
        ...

    @abstractmethod
    def poll(self) -> list[dict]:
        """Check source for new events. Return list of raw event dicts.

        Must be implemented by subclasses. Should not raise exceptions
        for transient failures — use retry logic internally or let the
        run loop handle retries.
        """
        ...

    @abstractmethod
    def _extract_event_data(self, raw_event: dict) -> tuple[dict, str]:
        """Transform a raw event into (frontmatter_dict, body_markdown).

        Args:
            raw_event: Raw event from poll().

        Returns:
            Tuple of (frontmatter dict matching Event schema, markdown body).
        """
        ...

    def start(self) -> None:
        """Start the Watcher polling loop."""
        self._running = True
        self._start_time = time.time()
        self.log_activity("INFO", f"{self.source_name}_watcher started, polling every {self.polling_interval}s")
        self.run()

    def stop(self) -> None:
        """Stop the Watcher gracefully."""
        self._running = False
        self.log_activity("INFO", f"{self.source_name}_watcher stopped")

    def run(self) -> None:
        """Main polling loop with error handling and heartbeat."""
        consecutive_errors = 0

        while self._running:
            try:
                # Heartbeat check
                now = time.time()
                if now - self._last_heartbeat >= self._heartbeat_interval:
                    self._log_heartbeat()
                    self._last_heartbeat = now

                # Poll for events
                raw_events = self.poll()
                consecutive_errors = 0  # Reset on success

                # Process each event
                for raw_event in raw_events:
                    self._process_event(raw_event)

            except WatcherError as e:
                self._errors_today += 1
                self._handle_error(e, consecutive_errors)
                consecutive_errors += 1

                if e.category == "Authentication":
                    self.log_activity("ERROR", f"Authentication failure — stopping watcher", {
                        "error_category": e.category,
                        "error_message": str(e),
                    })
                    self.stop()
                    return

                if e.category == "System":
                    self.log_activity("ERROR", f"System error — letting watchdog restart", {
                        "error_category": e.category,
                        "error_message": str(e),
                    })
                    raise

            except Exception as e:
                self._errors_today += 1
                consecutive_errors += 1
                self.log_activity("ERROR", f"Unexpected error: {e}", {
                    "error_category": "System",
                    "error_message": str(e),
                })
                if consecutive_errors > self.max_retry_attempts:
                    raise

            # Wait for next poll cycle
            time.sleep(self.polling_interval)

    def _process_event(self, raw_event: dict) -> Path | None:
        """Process a single raw event: deduplicate, create file, log."""
        try:
            frontmatter, body = self._extract_event_data(raw_event)
            reference_id = frontmatter.get("reference_id", "")

            if self.is_duplicate(reference_id):
                self.log_activity("INFO", f"Duplicate skipped: {reference_id}")
                return None

            file_path = self.create_event_file(frontmatter, body)
            self._events_detected_today += 1
            self._last_detection = datetime.now(timezone.utc).isoformat()
            self.log_activity("INFO", f"Event detected: {reference_id} from {self.source_name}", {
                "reference_id": reference_id,
                "file_path": str(file_path),
            })
            return file_path

        except Exception as e:
            self.log_activity("ERROR", f"Error processing event: {e}", {
                "error_category": "Data",
                "error_message": str(e),
            })
            return None

    def create_event_file(self, frontmatter: dict, body: str) -> Path:
        """Write a structured .md event file to the vault.

        Args:
            frontmatter: YAML frontmatter dict matching Event schema.
            body: Markdown body content.

        Returns:
            Path to the created file.
        """
        reference_id = frontmatter.get("reference_id", "unknown")
        filename = f"EVENT_{self.source_name}_{reference_id}.md"

        # Determine category subfolder
        category = frontmatter.get("category", "unassigned")
        source = frontmatter.get("source", "")
        if category == "personal":
            subfolder = "Personal"
        elif category in ("professional", "system"):
            subfolder = "Business"
        elif source == "whatsapp":
            subfolder = "Personal"  # WhatsApp defaults to Personal
        else:
            subfolder = "Business"  # Email/system defaults to Business

        file_path = self.vault_path / "Needs_Action" / subfolder / filename

        # Ensure required fields
        frontmatter.setdefault("type", "event")
        frontmatter.setdefault("source", self.source_name)
        frontmatter.setdefault("timestamp", datetime.now(timezone.utc).isoformat())
        frontmatter.setdefault("status", "new")
        frontmatter.setdefault("priority", "unassigned")
        frontmatter.setdefault("category", "unassigned")
        frontmatter.setdefault("detected_by", f"{self.source_name}_watcher")

        if self.dev_mode:
            frontmatter["dev_mode"] = True

        # Add action checkboxes for Obsidian navigation
        action_section = """
### Action

> Tick one checkbox. The orchestrator moves the file automatically.

- [ ] **Done** — archive this event (move to Done/)
- [ ] **Create Plan** — generate a plan for this event
- [ ] **Ignore** — dismiss without action (move to Done/)
"""
        body_with_actions = action_section + "\n" + body

        write_frontmatter(file_path, frontmatter, body_with_actions)
        return file_path

    def is_duplicate(self, reference_id: str) -> bool:
        """Check if an event with this reference_id already exists in the vault."""
        if not reference_id:
            return False

        pattern = f"EVENT_{self.source_name}_{reference_id}.md"

        # Search across all vault locations
        search_dirs = [
            self.vault_path / "Needs_Action" / "Business",
            self.vault_path / "Needs_Action" / "Personal",
            self.vault_path / "Done" / "Business",
            self.vault_path / "Done" / "Personal",
        ]

        for search_dir in search_dirs:
            if (search_dir / pattern).exists():
                return True

        return False

    def log_activity(self, level: str, message: str, details: dict | None = None) -> None:
        """Write a log entry to the vault logs."""
        write_log(
            component=f"{self.source_name}_watcher",
            level=level,
            message=message,
            details=details,
            vault_path=self.vault_path,
        )

    def _log_heartbeat(self) -> None:
        """Log a heartbeat entry with status details."""
        uptime = int(time.time() - self._start_time) if self._start_time else 0
        self.log_activity("INFO", "heartbeat", {
            "status": "running",
            "source": self.source_name,
            "polling_interval_sec": self.polling_interval,
            "last_detection": self._last_detection,
            "events_detected_today": self._events_detected_today,
            "errors_today": self._errors_today,
            "uptime_sec": uptime,
        })

    def _handle_error(self, error: WatcherError, consecutive_errors: int) -> None:
        """Handle errors with exponential backoff for transient failures."""
        if error.category == "Transient" and consecutive_errors < self.max_retry_attempts:
            delay = self.retry_backoff_base * (2 ** consecutive_errors)
            self.log_activity("WARNING", f"Transient error, retrying in {delay}s", {
                "error_category": error.category,
                "error_message": str(error),
                "retry_attempt": consecutive_errors + 1,
                "next_retry_sec": delay,
            })
            time.sleep(delay)
        elif error.category in ("Logic", "Data"):
            self.log_activity("WARNING", f"Skipping event due to {error.category} error", {
                "error_category": error.category,
                "error_message": str(error),
            })

    @staticmethod
    def content_hash(content: str) -> str:
        """Compute SHA-256 hash of content for cross-source deduplication."""
        return hashlib.sha256(content.encode("utf-8")).hexdigest()[:16]
