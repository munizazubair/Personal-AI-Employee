export interface PlanFrontmatter {
  type: "plan";
  action: string;
  status: "pending_approval" | "approved" | "in_progress" | "completed" | "blocked" | "paused" | "rejected";
  created: string;
  updated?: string;
  max_iterations?: number;
  current_step?: number;
}

export interface VaultPlan {
  id: string;
  filename: string;
  folder: "Business" | "Personal";
  location: "Plans" | "Pending_Approval";
  frontmatter: PlanFrontmatter;
  body: string;
}
