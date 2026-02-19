export interface BriefingFrontmatter {
  type: "briefing";
  period_start: string;
  period_end: string;
  generated: string;
  status: string;
}

export interface VaultBriefing {
  id: string;
  filename: string;
  frontmatter: BriefingFrontmatter;
  body: string;
}
