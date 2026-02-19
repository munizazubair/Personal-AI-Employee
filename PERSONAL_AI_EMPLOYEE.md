# Personal AI Employee Hackathon 0: Building Autonomous FTEs (Full-Time Equivalent) in 2026

**Tagline:** Your life and business on autopilot. Local-first, agent-driven, human-in-the-loop.

This document serves as a comprehensive architectural blueprint and hackathon guide for building a "Digital FTE" (Full-Time Equivalent). It proposes a futuristic, local-first approach to automation where an AI agent—powered by Claude Code and Obsidian—proactively manages personal and business affairs 24/7. Think of it as hiring a senior employee who figures out how to solve the problems.

## Hackathon Concept

This hackathon takes the concept of a "Personal AI Employee" to its logical extreme. It proactively manages your personal affairs (Gmail, WhatsApp, Bank) and business (Social Media, Payments, Project Tasks) using Claude Code as the executor and Obsidian as the management dashboard.

**Standout Idea:** "Monday Morning CEO Briefing" where the AI audits bank transactions and tasks autonomously, transforming it from a chatbot to a proactive business partner.

## Architecture & Tech Stack

* **The Brain:** Claude Code as the reasoning engine. Ralph Wiggum Stop hook ensures task iteration until completion.
* **Memory/GUI:** Obsidian for local Markdown dashboard.
* **Senses (Watchers):** Python scripts monitor Gmail, WhatsApp, and file systems.
* **Hands (MCP):** Model Context Protocol servers for external actions.

This design addresses the "lazy agent" problem using Watchers to wake the agent and Ralph Wiggum loop to keep it working autonomously.

## Digital FTE vs Human FTE

| Feature       | Human FTE      | Digital FTE (Custom Agent) |
| ------------- | -------------- | -------------------------- |
| Availability  | 40 hrs/week    | 168 hrs/week (24/7)        |
| Monthly Cost  | $4,000–$8,000+ | $500–$2,000                |
| Ramp-up Time  | 3–6 months     | Instant (via SKILL.md)     |
| Consistency   | 85–95%         | 99%+                       |
| Scaling       | Linear         | Exponential                |
| Cost per Task | ~$3–$6         | ~$0.25–$0.50               |
| Annual Hours  | ~2,000         | ~8,760                     |

**Key Insight:** Digital FTEs work nearly 9,000 hours/year at ~85–90% cost reduction per task.

## Prerequisites & Setup

### Software

| Component      | Requirement         | Purpose                          |
| -------------- | ------------------- | -------------------------------- |
| Claude Code    | Active subscription | Primary reasoning engine         |
| Obsidian       | v1.10.6+            | Knowledge base & dashboard       |
| Python         | 3.13+               | Sentinel scripts & orchestration |
| Node.js        | v24+ LTS            | MCP servers & automation         |
| GitHub Desktop | Latest              | Version control                  |

### Skill Level

* Command-line proficiency
* Basic API understanding
* No prior AI/ML required
* Able to prompt Claude Code

## Hackathon Tiers

### Bronze (Foundation)

* Obsidian vault with Dashboard.md and Company_Handbook.md
* One Watcher script (Gmail or File System)
* Claude reads/writes to vault
* Basic folder structure: /Inbox, /Needs_Action, /Done

### Silver (Functional Assistant)

* All Bronze features
* Two or more Watcher scripts
* LinkedIn auto-posting
* Claude Plan.md creation
* One MCP server
* Human-in-loop approval
* Basic scheduling

### Gold (Autonomous Employee)

* Full personal + business integration
* Accounting system (Odoo 19+) via MCP
* Social media posting and summaries
* Multiple MCP servers
* Weekly CEO Briefing
* Ralph Wiggum loop for autonomous tasks
* Comprehensive audit logging

### Platinum (Always-On Cloud + Local Executive)

* 24/7 Cloud deployment
* Work-Zone specialization (Cloud drafts, Local approves)
* Vault sync via Git/Syncthing
* Odoo integration with cloud/local split for actions
* Optional A2A messaging upgrade

## Project Structure



Personal-AI-Employee/
├──.claude
|   ├──commands
|   |  └──sp.   (sp commands)
|   |
|   └── skills
|       ├── email_skill
|       ├── finance_skill
|       └── social_skill
|
├──.specify
|   ├──memory/
|   ├──scripts/
|   └──templates/
|
├── pyproject.toml           
├── .python-version  
├── CLAUDE.md
├──README.md  
├── .venv/                   
├── .env   
|                 
├── orchestrator.py         
├── watchdog.py             
│
├── watchers/               
│   ├── base_watcher.py     
│   ├── gmail_watcher.py
│   ├── whatsapp_watcher.py
│   └── filesystem_watcher.py
│
├── mcp/  
|   ├──.mcp.json
|   ├── email_mcp.js    
│   └── browser_mcp.js     
│
└── AI_Employee_Vault/                  
    ├── Dashboard.md         
    ├── Company_Handbook.md  
    ├── Business_Goals.md  
    | 
    ├── /Needs_Action/      
    │   ├── /Business/
    │   └── /Personal/
    |
    ├── /Plans/             
    │   ├── /Business/
    │   └── /Personal/
    |
    ├── /Pending_Approval/ 
    │   ├── /Business/
    │   └── /Personal/
    |
    ├── /Done/               
    │   ├── /Business/
    │   └── /Personal/
    |
    └── /Logs/     
         

## Core Architecture

1. **Local Engine (Obsidian + Claude)**

   * Dashboard.md and Company_Handbook.md
   * Claude Code uses Ralph Wiggum loop for multi-step tasks

2. **Perception → Reasoning → Action**

   **A. Watchers**

   * Gmail, WhatsApp, and file system
   * Python sentinel scripts create .md files in /Needs_Action

   **B. Reasoning**

   * Claude reads Needs_Action, creates Plan.md

   **C. Action (MCP Servers)**

   * Email, WhatsApp, Browser/Payment, Calendar, Slack
   * Human-in-loop for sensitive actions

   **D. Ralph Wiggum Loop**

   * Stop hook pattern to iterate until tasks complete

3. **Operations**

   * Continuous (Python Watchers)
   * Scheduled (Cron / Task Scheduler)
   * Project-based (Manual file drop)

4. **Business Handover & CEO Briefing**

   * Weekly automated report: revenue, bottlenecks, proactive suggestions
   * Templates: Business_Goals.md, CEO Briefings

## Security & Privacy

* **Credential Management:** Use environment variables, .env file (never commit)
* **Sandboxing:** DEV_MODE, dry-run flag, separate test accounts
* **Audit Logging:** /Vault/Logs/YYYY-MM-DD.json, 90-day retention
* **Permission Boundaries:** Auto-approve vs require approval per action

## Error Handling & Recovery

* Categories: Transient, Authentication, Logic, Data, System
* Retry logic: exponential backoff
* Graceful degradation
* Watchdog process to monitor and restart critical scripts

## Learning Resources

### Core Learning

* Claude + Obsidian integration, MCP server building, Agent Teams, Gmail API, Playwright

### Deep Dive

* MCP Server Development, Production Automation, Security Best Practices, Agent Architecture

## Hackathon Rules & Judging

* Code must be original or attributed
* Claude Code primary reasoning engine
* Include documentation & demo video

**Judging Criteria:** Functionality 30%, Innovation 25%, Practicality 20%, Security 15%, Documentation 10%

**Submission:** GitHub repo, README, Demo video, Security disclosure, Tier declaration

## Example End-to-End Flow

1. **Detection:** WhatsApp Watcher detects "invoice" keyword → creates Needs_Action md
2. **Reasoning:** Claude generates Plan.md with steps
3. **Approval:** Human-in-loop moves approval file to /Approved
4. **Action:** MCP server sends email, logs transaction

---

*This document serves as the master reference for the Personal AI Employee project. Place it at the root of your project to provide Claude with full context and architecture guidance.*

