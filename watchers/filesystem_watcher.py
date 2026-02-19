"""Filesystem Watcher — monitors a directory for new/modified files.

Uses the watchdog library for filesystem events. Creates event files
in the vault when files are created or modified in the watched directory.
"""

import os
import time
from datetime import datetime, timezone
from pathlib import Path

from watchers.base_watcher import BaseWatcher, WatcherError


class FilesystemWatcher(BaseWatcher):
    """Monitors a configurable directory for file changes."""

    @property
    def source_name(self) -> str:
        return "filesystem"

    def __init__(self, config: dict | None = None):
        super().__init__(config)
        self.watch_directory = Path(self.config.get("fs_watch_directory", "./watched_files/"))
        self.watch_directory.mkdir(parents=True, exist_ok=True)
        self._seen_files: dict[str, float] = {}  # filename -> last mtime

    def poll(self) -> list[dict]:
        """Scan watched directory for new or modified files."""
        if not self.watch_directory.exists():
            return []

        raw_events = []

        try:
            for file_path in self.watch_directory.iterdir():
                if file_path.is_file() and not file_path.name.startswith("."):
                    mtime = file_path.stat().st_mtime
                    key = str(file_path)

                    if key not in self._seen_files or self._seen_files[key] < mtime:
                        self._seen_files[key] = mtime
                        raw_events.append({
                            "file_path": str(file_path),
                            "filename": file_path.name,
                            "mtime": mtime,
                            "size": file_path.stat().st_size,
                            "content": self._read_file_safely(file_path),
                        })
        except OSError as e:
            raise WatcherError(f"Filesystem access error: {e}", "Transient")

        return raw_events

    def _extract_event_data(self, raw_event: dict) -> tuple[dict, str]:
        """Transform filesystem event into Event frontmatter and body."""
        filename = raw_event["filename"]
        # Clean filename for use as reference_id
        safe_name = filename.replace(" ", "_").replace(".", "_")
        reference_id = f"FILE_{safe_name}"
        content = raw_event.get("content", "")

        summary = f"File detected: {filename}"
        if content:
            summary = f"{filename} — {content[:150]}"
        summary = summary[:200]

        frontmatter = {
            "type": "event",
            "source": "filesystem",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "reference_id": reference_id,
            "summary": summary,
            "from": raw_event["file_path"],
            "status": "new",
            "priority": "MEDIUM",
            "category": "professional",
            "detected_by": "filesystem_watcher",
        }

        body = f"""## Event Details

**File**: {raw_event['file_path']}
**Size**: {raw_event['size']} bytes
**Modified**: {datetime.fromtimestamp(raw_event['mtime'], tz=timezone.utc).isoformat()}

{content}

## Raw Metadata

- Filename: {filename}
- File path: {raw_event['file_path']}
- File size: {raw_event['size']} bytes
"""
        return frontmatter, body

    @staticmethod
    def _read_file_safely(file_path: Path, max_size: int = 50000) -> str:
        """Read file content safely with size limit."""
        try:
            if file_path.stat().st_size > max_size:
                return f"[File too large: {file_path.stat().st_size} bytes, showing first {max_size} bytes]\n" + \
                       file_path.read_text(encoding="utf-8", errors="replace")[:max_size]
            return file_path.read_text(encoding="utf-8", errors="replace")
        except Exception:
            return "[Binary or unreadable file]"


if __name__ == "__main__":
    watcher = FilesystemWatcher()
    watcher.start()
