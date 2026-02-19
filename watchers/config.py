"""Environment configuration loader for the Personal AI Employee system.

Loads .env file and exposes typed configuration values with defaults.
"""

import os
from pathlib import Path

from dotenv import load_dotenv


def load_config(env_path: str | Path | None = None) -> dict:
    """Load configuration from .env file and environment variables.

    Args:
        env_path: Optional path to .env file. Defaults to .env in project root.

    Returns:
        Dict with all configuration values, typed appropriately.
    """
    if env_path:
        load_dotenv(env_path)
    else:
        load_dotenv()

    return {
        # Vault
        "vault_path": Path(os.getenv("VAULT_PATH", "./AI_Employee_Vault")),
        # Operational
        "dev_mode": os.getenv("DEV_MODE", "true").lower() == "true",
        "log_level": os.getenv("LOG_LEVEL", "INFO").upper(),
        "polling_interval": int(os.getenv("POLLING_INTERVAL", "30")),
        "max_retry_attempts": int(os.getenv("MAX_RETRY_ATTEMPTS", "3")),
        "retry_backoff_base": int(os.getenv("RETRY_BACKOFF_BASE", "2")),
        # Gmail
        "gmail_imap_user": os.getenv("GMAIL_IMAP_USER", ""),
        "gmail_imap_password": os.getenv("GMAIL_IMAP_PASSWORD", ""),
        "gmail_watcher_enabled": os.getenv("GMAIL_WATCHER_ENABLED", "true").lower() == "true",
        # Filesystem
        "fs_watcher_enabled": os.getenv("FS_WATCHER_ENABLED", "true").lower() == "true",
        "fs_watch_directory": Path(os.getenv("FS_WATCH_DIRECTORY", "./watched_files/")),
        # WhatsApp
        "whatsapp_watcher_enabled": os.getenv("WHATSAPP_WATCHER_ENABLED", "false").lower() == "true",
        # LinkedIn
        "linkedin_enabled": os.getenv("LINKEDIN_ENABLED", "false").lower() == "true",
        "linkedin_post_hour": int(os.getenv("LINKEDIN_POST_HOUR", "8")),
        # Facebook
        "facebook_enabled": os.getenv("FACEBOOK_ENABLED", "false").lower() == "true",
        # Instagram
        "instagram_enabled": os.getenv("INSTAGRAM_ENABLED", "false").lower() == "true",
        # Twitter/X
        "twitter_enabled": os.getenv("TWITTER_ENABLED", "false").lower() == "true",
        # Odoo
        "odoo_enabled": os.getenv("ODOO_ENABLED", "false").lower() == "true",
        "odoo_url": os.getenv("ODOO_URL", "http://localhost:8069"),
        "odoo_db": os.getenv("ODOO_DB", "odoo"),
        "odoo_user": os.getenv("ODOO_USER", "admin"),
        "odoo_password": os.getenv("ODOO_PASSWORD", "admin"),
    }
