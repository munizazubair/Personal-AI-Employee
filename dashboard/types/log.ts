export interface LogEntry {
  timestamp: string;
  action: string;
  server: string;
  parameters?: Record<string, unknown>;
  result: "success" | "dry_run" | "error";
  result_details?: string;
  dry_run?: boolean;
  duration_ms?: number;
  plan_ref?: string;
  step?: number;
}
