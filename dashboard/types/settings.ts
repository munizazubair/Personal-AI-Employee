export interface Settings {
  [key: string]: string | boolean | number | undefined;
  VAULT_PATH: string;
  DEV_MODE: boolean;
  LOG_LEVEL: string;
  POLLING_INTERVAL: number;
  GMAIL_WATCHER_ENABLED: boolean;
  FS_WATCHER_ENABLED: boolean;
  WHATSAPP_WATCHER_ENABLED: boolean;
  LINKEDIN_ENABLED: boolean;
  FACEBOOK_ENABLED: boolean;
  INSTAGRAM_ENABLED: boolean;
  TWITTER_ENABLED: boolean;
  ODOO_URL: string;
  ODOO_DB: string;
  ODOO_ENABLED: boolean;
}
