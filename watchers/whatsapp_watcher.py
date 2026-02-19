"""WhatsApp Watcher (Mock Mode) — monitors a drop folder for simulated messages.

Per research.md Layer 1 strategy: monitors watchers/incoming/whatsapp/
for dropped .json files simulating WhatsApp messages. This avoids
WhatsApp API dependency during hackathon.

Drop a .json file like:
{
    "id": "WA_12345",
    "from": "+1234567890",
    "from_name": "John Doe",
    "message": "Can you send the invoice?",
    "timestamp": "2026-02-12T10:30:00Z"
}
"""

import json
from datetime import datetime, timezone
from pathlib import Path

from watchers.base_watcher import BaseWatcher, WatcherError
from watchers.gmail_watcher import _classify_priority, _classify_category


class WhatsAppWatcher(BaseWatcher):
    """Mock WhatsApp Watcher that monitors a drop folder for .json files."""

    @property
    def source_name(self) -> str:
        return "whatsapp"

    def __init__(self, config: dict | None = None):
        super().__init__(config)
        self.inbox_dir = Path("watchers/incoming/whatsapp")
        self.inbox_dir.mkdir(parents=True, exist_ok=True)
        self._processed_files: set[str] = set()

    def poll(self) -> list[dict]:
        """Scan inbox directory for new .json message files."""
        raw_events = []

        try:
            for json_file in self.inbox_dir.glob("*.json"):
                if str(json_file) in self._processed_files:
                    continue

                try:
                    data = json.loads(json_file.read_text(encoding="utf-8"))
                    data["_source_file"] = str(json_file)
                    raw_events.append(data)
                    self._processed_files.add(str(json_file))
                except json.JSONDecodeError as e:
                    self.log_activity("WARNING", f"Invalid JSON in {json_file.name}: {e}", {
                        "error_category": "Data",
                        "file": str(json_file),
                    })
                except Exception as e:
                    self.log_activity("WARNING", f"Error reading {json_file.name}: {e}", {
                        "error_category": "Data",
                    })
        except OSError as e:
            raise WatcherError(f"Filesystem access error: {e}", "Transient")

        return raw_events

    def _extract_event_data(self, raw_event: dict) -> tuple[dict, str]:
        """Transform mock WhatsApp message into Event frontmatter and body."""
        msg_id = raw_event.get("id", f"WA_{hash(str(raw_event)) & 0xFFFF:04x}")
        reference_id = f"WA_{msg_id}" if not msg_id.startswith("WA_") else msg_id

        sender = raw_event.get("from", "unknown")
        sender_name = raw_event.get("from_name", sender)
        message = raw_event.get("message", "")
        timestamp = raw_event.get("timestamp", datetime.now(timezone.utc).isoformat())

        summary = f"WhatsApp from {sender_name}: {message}"[:200]

        # Classify using same keywords as Gmail
        classify_text = message
        priority = _classify_priority(classify_text)
        category = _classify_category(classify_text)

        frontmatter = {
            "type": "event",
            "source": "whatsapp",
            "timestamp": timestamp,
            "reference_id": reference_id,
            "summary": summary,
            "from": sender,
            "from_name": sender_name,
            "status": "new",
            "priority": priority,
            "category": category,
            "priority_reason": "Keyword match in message content",
            "detected_by": "whatsapp_watcher",
        }

        body = f"""## Event Details

**From**: {sender_name} ({sender})
**Message**: {message}
**Received**: {timestamp}

## Raw Metadata

- Message ID: {msg_id}
- Source file: {raw_event.get('_source_file', 'unknown')}
"""
        return frontmatter, body


if __name__ == "__main__":
    watcher = WhatsAppWatcher()
    watcher.start()
