"""Structured JSON logging utility for the Personal AI Employee system.

All components log to AI_Employee_Vault/Logs/YYYY-MM-DD.json as JSON Lines.
"""

import json
import os
from datetime import datetime, timezone
from pathlib import Path


def _get_vault_path() -> Path:
    """Get vault path from environment or default."""
    return Path(os.getenv("VAULT_PATH", "./AI_Employee_Vault"))


def _get_log_file_path(vault_path: Path | None = None) -> Path:
    """Get today's log file path."""
    if vault_path is None:
        vault_path = _get_vault_path()
    log_dir = vault_path / "Logs"
    log_dir.mkdir(parents=True, exist_ok=True)
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return log_dir / f"{today}.json"


def write_log(
    component: str,
    level: str,
    message: str,
    details: dict | None = None,
    *,
    vault_path: Path | None = None,
    plan_ref: str | None = None,
    event_ref: str | None = None,
    dry_run: bool | None = None,
) -> None:
    """Append a structured JSON log entry to today's log file.

    Args:
        component: The system component producing the log (e.g. 'gmail_watcher').
        level: Log level — INFO, WARNING, ERROR, DEBUG.
        message: Human-readable log message.
        details: Optional dict with additional context.
        vault_path: Override vault path (for testing).
        plan_ref: Optional plan file reference for traceability.
        event_ref: Optional event file reference for traceability.
        dry_run: If True, marks entry as dry-run. Auto-detected from DEV_MODE if None.
    """
    if dry_run is None:
        dry_run = os.getenv("DEV_MODE", "false").lower() == "true"

    entry = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "component": component,
        "level": level.upper(),
        "message": message,
    }

    if details:
        entry["details"] = details
    if plan_ref:
        entry["plan_ref"] = plan_ref
    if event_ref:
        entry["event_ref"] = event_ref
    if dry_run:
        entry["dry_run"] = True

    log_file = _get_log_file_path(vault_path)

    with open(log_file, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def redact_email(email: str) -> str:
    """Redact email address per mcp-contract.md rules."""
    if "@" not in email:
        return "[REDACTED]"
    local, domain = email.split("@", 1)
    domain_parts = domain.split(".", 1)
    return f"{local[0]}***@{domain_parts[0][0]}***.{domain_parts[1] if len(domain_parts) > 1 else '***'}"


def redact_phone(phone: str) -> str:
    """Redact phone number — show last 4 digits only."""
    digits = "".join(c for c in phone if c.isdigit())
    if len(digits) < 4:
        return "[REDACTED]"
    return f"***-***-{digits[-4:]}"


def redact_secrets(params: dict) -> dict:
    """Redact sensitive fields in parameter dicts for audit logging."""
    redacted = {}
    for key, value in params.items():
        if not isinstance(value, str):
            redacted[key] = value
        elif key in ("api_key", "password", "token", "secret"):
            redacted[key] = "[REDACTED]"
        elif key in ("to", "from", "email") and "@" in value:
            redacted[key] = redact_email(value)
        elif key in ("phone", "phone_number"):
            redacted[key] = redact_phone(value)
        elif key == "body" and len(value) > 50:
            redacted[key] = value[:50] + "[TRUNCATED]"
        else:
            redacted[key] = value
    return redacted
