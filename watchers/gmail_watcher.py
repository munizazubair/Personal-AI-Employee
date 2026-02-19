"""Gmail Watcher — monitors Gmail inbox via IMAP for new emails.

Uses short-lived IMAP connections (connect → search → fetch → disconnect)
per research.md decision: IMAP for hackathon, Gmail API as upgrade path.

Requires GMAIL_IMAP_USER and GMAIL_IMAP_PASSWORD in .env.
"""

import email
import email.header
import imaplib
import re
from datetime import datetime, timezone

from watchers.base_watcher import BaseWatcher, WatcherError


# Priority keywords (from Company_Handbook.md)
PRIORITY_KEYWORDS = {
    "URGENT": ["urgent", "emergency", "asap", "critical", "immediately"],
    "HIGH": ["important", "deadline", "overdue", "invoice", "payment"],
    "MEDIUM": ["meeting", "schedule", "update", "review", "request"],
    "LOW": ["newsletter", "notification", "info", "fyi"],
}

# Category keywords
CATEGORY_KEYWORDS = {
    "professional": [
        "invoice", "client", "meeting", "project", "deadline",
        "payment", "contract", "proposal", "business",
    ],
    "personal": [
        "family", "appointment", "doctor", "school", "birthday", "vacation",
        "hey", "hello", "hi", "how are you", "miss you",
        "dinner", "lunch", "hangout", "party", "weekend", "friend",
        "mom", "dad", "love", "home", "gym", "trip",
    ],
    "system": [
        "error", "alert", "notification", "system", "backup",
    ],
}


def _decode_header(header_value: str) -> str:
    """Decode an email header value (handles encoded words)."""
    if not header_value:
        return ""
    decoded_parts = email.header.decode_header(header_value)
    parts = []
    for part, charset in decoded_parts:
        if isinstance(part, bytes):
            parts.append(part.decode(charset or "utf-8", errors="replace"))
        else:
            parts.append(part)
    return " ".join(parts)


def _classify_priority(text: str) -> str:
    """Classify email priority based on keyword matching."""
    lower_text = text.lower()
    for priority, keywords in PRIORITY_KEYWORDS.items():
        if any(kw in lower_text for kw in keywords):
            return priority
    return "unassigned"


def _classify_category(text: str) -> str:
    """Classify email category based on keyword matching."""
    lower_text = text.lower()
    for category, keywords in CATEGORY_KEYWORDS.items():
        if any(kw in lower_text for kw in keywords):
            return category
    return "unassigned"


def _extract_body(msg: email.message.Message) -> str:
    """Extract plain text body from email message."""
    if msg.is_multipart():
        for part in msg.walk():
            content_type = part.get_content_type()
            if content_type == "text/plain":
                payload = part.get_payload(decode=True)
                if payload:
                    charset = part.get_content_charset() or "utf-8"
                    return payload.decode(charset, errors="replace")
        # Fallback: try HTML
        for part in msg.walk():
            if part.get_content_type() == "text/html":
                payload = part.get_payload(decode=True)
                if payload:
                    charset = part.get_content_charset() or "utf-8"
                    html = payload.decode(charset, errors="replace")
                    # Simple HTML stripping
                    return re.sub(r"<[^>]+>", "", html)
    else:
        payload = msg.get_payload(decode=True)
        if payload:
            charset = msg.get_content_charset() or "utf-8"
            return payload.decode(charset, errors="replace")
    return ""


class GmailWatcher(BaseWatcher):
    """Monitors Gmail inbox for unread emails via IMAP.

    Uses short-lived connections per poll cycle to avoid
    persistent connection reliability issues.
    """

    @property
    def source_name(self) -> str:
        return "gmail"

    def __init__(self, config: dict | None = None):
        super().__init__(config)
        self.imap_user = self.config["gmail_imap_user"]
        self.imap_password = self.config["gmail_imap_password"]
        self._processed_ids: set[str] = set()

    def poll(self) -> list[dict]:
        """Connect to Gmail IMAP, search for UNSEEN emails, fetch and return them."""
        if not self.imap_user or not self.imap_password:
            raise WatcherError("Gmail credentials not configured", "Authentication")

        if self.dev_mode:
            # In DEV_MODE, we still connect but use readonly mode
            pass

        try:
            # Short-lived connection: connect → search → fetch → disconnect
            imap = imaplib.IMAP4_SSL("imap.gmail.com")
            try:
                imap.login(self.imap_user, self.imap_password)
            except imaplib.IMAP4.error as e:
                raise WatcherError(f"IMAP login failed: {e}", "Authentication")

            try:
                imap.select("INBOX", readonly=True)  # readonly preserves unread state
                _, message_ids = imap.search(None, "UNSEEN")

                if not message_ids[0]:
                    return []

                raw_events = []
                for msg_id in message_ids[0].split():
                    msg_id_str = msg_id.decode()

                    # Skip already-processed messages
                    if msg_id_str in self._processed_ids:
                        continue

                    _, msg_data = imap.fetch(msg_id, "(RFC822)")
                    if not msg_data or not msg_data[0]:
                        continue

                    raw_email = msg_data[0][1]
                    msg = email.message_from_bytes(raw_email)

                    # Extract the Message-ID header as the reference_id
                    message_id = msg.get("Message-ID", msg_id_str)
                    # Clean the message ID (remove angle brackets)
                    message_id = message_id.strip("<>").replace("@", "_at_").replace(".", "_")
                    # Truncate to reasonable length for filename
                    if len(message_id) > 60:
                        message_id = message_id[:60]

                    raw_events.append({
                        "imap_id": msg_id_str,
                        "message_id": message_id,
                        "msg": msg,
                    })

                    self._processed_ids.add(msg_id_str)

                return raw_events

            finally:
                try:
                    imap.close()
                except Exception:
                    pass
                imap.logout()

        except WatcherError:
            raise
        except imaplib.IMAP4.error as e:
            raise WatcherError(f"IMAP error: {e}", "Transient")
        except OSError as e:
            raise WatcherError(f"Network error: {e}", "Transient")

    def _extract_event_data(self, raw_event: dict) -> tuple[dict, str]:
        """Transform raw email data into Event frontmatter and body."""
        msg = raw_event["msg"]
        reference_id = f"MSG_{raw_event['message_id']}"

        subject = _decode_header(msg.get("Subject", "(no subject)"))
        sender = _decode_header(msg.get("From", "unknown"))
        date_str = msg.get("Date", "")
        body = _extract_body(msg)

        # Parse email date or use current time
        try:
            parsed_date = email.utils.parsedate_to_datetime(date_str)
            timestamp = parsed_date.astimezone(timezone.utc).isoformat()
        except Exception:
            timestamp = datetime.now(timezone.utc).isoformat()

        # Create summary (first 200 chars of subject + body)
        summary_text = f"{subject} — {body[:150]}" if body else subject
        summary = summary_text[:200]

        # Classify
        classify_text = f"{subject} {body[:500]}"
        priority = _classify_priority(classify_text)
        category = _classify_category(classify_text)

        frontmatter = {
            "type": "event",
            "source": "gmail",
            "timestamp": timestamp,
            "reference_id": reference_id,
            "summary": summary,
            "from": sender,
            "status": "new",
            "priority": priority,
            "category": category,
            "priority_reason": f"Keyword match in {'subject' if _classify_priority(subject) != 'unassigned' else 'body'}",
            "detected_by": "gmail_watcher",
        }

        body_md = f"""## Event Details

**Subject**: {subject}
**From**: {sender}
**Date**: {date_str}

{body}

## Raw Metadata

- Message ID: {raw_event['message_id']}
- IMAP ID: {raw_event['imap_id']}
"""

        return frontmatter, body_md


if __name__ == "__main__":
    watcher = GmailWatcher()
    watcher.start()
