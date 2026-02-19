export interface EventFrontmatter {
  type: "event";
  source: string;
  timestamp: string;
  reference_id: string;
  summary: string;
  from: string;
  status: "pending" | "processing" | "done" | "error";
  priority: "URGENT" | "HIGH" | "MEDIUM" | "LOW" | "unassigned";
  category: string;
  priority_reason?: string;
  detected_by?: string;
  dev_mode?: boolean;
  plan_ref?: string;
}

export interface VaultEvent {
  id: string;
  filename: string;
  folder: "Business" | "Personal";
  frontmatter: EventFrontmatter;
  body: string;
}
