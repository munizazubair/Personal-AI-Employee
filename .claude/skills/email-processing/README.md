# Email Processing Skill - Full Implementation

**Version**: 3.0 (Keyword-Based Classification)
**Created**: 2026-01-11
**Updated**: 2026-02-12
**Status**: Production Ready

---

## Overview

The **email-processing** skill provides complete workflow management for the AI Employee System, including Gmail email capture, Obsidian vault organization, **keyword-based priority categorization**, and real-time dashboard updates.

**v3.0 Change**: All sender-specific rules replaced with keyword/identifier-based classification. Priority is determined by content keywords (business, personal, system), not hardcoded names or email addresses.

---

## Structure

```
email-processing/
├── SKILL.md                    # Main skill instructions
├── HANDBOOK_REFERENCE.md       # Keyword-based priority rules & tone guidelines
├── DASHBOARD_QUERIES.md        # Dataview query templates (priority-field based)
├── README.md                   # This file
└── scripts/
    ├── update_dashboard.py     # Auto-generate dashboard statistics
    ├── categorize_email.py     # Auto-categorize emails by keywords
    └── README.md               # Script usage documentation
```

---

## Features

### Core Workflows

1. **Process Inbox Items**
   - Count and list emails
   - Read frontmatter (from, subject, received)
   - Apply keyword-based priority rules
   - Update frontmatter with priority and category fields
   - Provide categorization summary

2. **Update Dashboard**
   - Count items in all folders
   - List recent inbox items
   - Identify high-priority items by keyword matching
   - Update Dashboard.md with real data

3. **Move Emails Between Folders**
   - Move to Needs_Action (requires action)
   - Move to Done (completed/archived)
   - Batch operations support
   - Status updates in frontmatter

### Progressive Disclosure

The skill uses **progressive disclosure** to load content only when needed:

- **Level 1 (Always loaded)**: Skill metadata (~100 tokens)
- **Level 2 (On trigger)**: SKILL.md main instructions (~2,000 tokens)
- **Level 3+ (As needed)**: Reference files and scripts

**Files loaded on-demand**:
- `HANDBOOK_REFERENCE.md` - When categorizing emails or drafting responses
- `DASHBOARD_QUERIES.md` - When building Dataview queries
- `scripts/*.py` - Executed without loading code into context

### Automation Scripts

**categorize_email.py**:
- Scans subject, body, and sender address for keywords
- Assigns priority (URGENT/HIGH/MEDIUM/LOW) and category (professional/personal/system)
- Updates frontmatter with priority, category, and reason fields
- Batch processing and dry-run mode support

**update_dashboard.py**:
- Counts folder items automatically
- Reads recent email details
- Identifies high-priority items by keyword matching
- Outputs markdown or JSON format

---

## Installation

### Prerequisites

```bash
pip install pyyaml
```

### Verify Installation

```bash
# Check skill is recognized
ls .claude/skills/email-processing/

# Test scripts
python .claude/skills/email-processing/scripts/update_dashboard.py --help
python .claude/skills/email-processing/scripts/categorize_email.py --help
```

---

## Usage

### Manual (Via Claude)

```
"Process my inbox items"
"Update my dashboard"
"Categorize emails by priority"
"Show me urgent emails"
"Move completed emails to Done"
```

### Automated (Scripts)

```bash
# Categorize all inbox emails by keywords
python scripts/categorize_email.py --folder Inbox

# Update dashboard statistics
python scripts/update_dashboard.py

# Dry run (preview without changes)
python scripts/categorize_email.py --batch --dry-run
```

---

## Priority Rules (Keyword-Based)

### By Keywords in Subject/Body

| Keywords | Priority | Category | Response Time |
|----------|----------|----------|---------------|
| urgent, ASAP, deadline, critical, emergency | URGENT | professional | 1 hour |
| project, client, invoice, meeting, proposal | HIGH | professional | 4 hours |
| security alert, suspicious sign-in | HIGH | system | Immediate |
| *(no strong keywords detected)* | MEDIUM | personal | 24 hours |
| unsubscribe, newsletter, weekly digest | LOW | system | 48+ hours |

### By Sender Address Patterns

| Pattern | Priority | Category |
|---------|----------|----------|
| no-reply, noreply, mailer-daemon | LOW | system |
| notifications@, newsletter@, marketing@ | LOW | system |

**Complete rules**: See [HANDBOOK_REFERENCE.md](HANDBOOK_REFERENCE.md)

---

## Vault Structure

```
AI-Employee-Vault/
├── Inbox/              # New emails (status: pending)
├── Needs_Action/       # Actionable items (status: in_progress)
├── Done/               # Completed (status: completed/archived)
├── Dashboard.md        # Command center
└── Handbook.md         # Processing rules
```

**Email File Format** (v3.0):
```yaml
---
type: email
from: sender@example.com
subject: Project Alpha deliverable review
received: 2026-01-11T23:05:27
status: pending
priority: HIGH
priority_reason: Contains business keywords
category: professional
---

## Email Content
[Email body]

## Suggested Actions
- [ ] Action items
```

---

## Examples

### Example 1: Process Inbox (Keyword-Based)

**User**: "Process my inbox items"

**Claude executes**:
1. Counts 8 emails in Inbox
2. Reads frontmatter and scans for keywords
3. Applies keyword rules:
   - "Urgent project deadline" → URGENT (contains "urgent", "project", "deadline")
   - "Client proposal review" → HIGH (contains "client", "proposal", "review")
   - "Catch up this weekend" → MEDIUM (no business keywords)
   - "Your weekly tech digest" → LOW (contains "weekly digest")
4. Updates frontmatter with priority + category
5. Reports summary:
   - URGENT: 1
   - HIGH: 1
   - MEDIUM: 1
   - LOW: 5

### Example 2: Automated Script

**Command**: `python scripts/categorize_email.py --folder Inbox`

**Output**:
```
[Folder] Processing folder: Inbox
   Found 4 email files

[Email] Processing: EMAIL_abc123.md
  From: sender@company.com
  Subject: Project Alpha deliverable review
  Priority: HIGH | Category: professional
  Reason: Contains business keywords
  OK Updated: priority=HIGH, category=professional

[Email] Processing: EMAIL_def456.md
  From: friend@email.com
  Subject: Catch up this weekend?
  Priority: MEDIUM | Category: personal
  Reason: No strong keyword signals (default)
  OK Updated: priority=MEDIUM, category=personal

[Email] Processing: EMAIL_ghi789.md
  From: no-reply@service.com
  Subject: Your weekly newsletter
  Priority: LOW | Category: system
  Reason: Automated sender pattern detected
  OK Updated: priority=LOW, category=system

==================================================
[STATS] CATEGORIZATION SUMMARY
==================================================
Total Emails: 4
  [!] URGENT:  0
  ! HIGH:    1
  [~] MEDIUM:  1
  [-] LOW:     2
==================================================
```

---

## Testing & Validation

### Test Commands

```bash
# Test skill structure
ls -R .claude/skills/email-processing/

# Test scripts
python scripts/update_dashboard.py --help
python scripts/categorize_email.py --help

# Dry run
python scripts/categorize_email.py --batch --dry-run

# Live test with actual vault
python scripts/update_dashboard.py
```

### Test Cases for Keyword Classification

| Test Input (Subject) | Expected Priority | Expected Category | Key Keywords |
|----------------------|-------------------|-------------------|--------------|
| "Urgent project deadline moved" | URGENT | professional | urgent, project, deadline |
| "Client proposal review needed" | HIGH | professional | client, proposal, review |
| "Security alert: new device" | HIGH | system | security alert, new device |
| "Catch up this weekend?" | MEDIUM | personal | *(none matched)* |
| "Your weekly tech digest" | LOW | system | weekly digest |
| From: no-reply@service.com | LOW | system | no-reply sender pattern |

### Validation Checklist

- Skill metadata valid (name, description)
- SKILL.md contains no hardcoded sender names
- HANDBOOK_REFERENCE.md uses keyword-based rules only
- DASHBOARD_QUERIES.md uses priority/category frontmatter fields
- Scripts use keyword lists (no hardcoded names/emails)
- Progressive disclosure implemented
- Error handling in scripts
- Documentation complete

---

## Version History

**v3.0** (2026-02-12) - Keyword-Based Classification
- Replaced all sender-specific rules with keyword/identifier rules
- Added `category` frontmatter field (professional/personal/system)
- Updated Dataview queries to use `priority` and `category` fields
- Added security alert keyword detection (HIGH override for system emails)
- Added testing examples for keyword classification
- Removed all hardcoded personal names and email addresses

**v2.2** (2026-01-15) - Logging + Checkbox Auto-Send
- Added file logging system
- Checkbox auto-send via Gmail Watcher

**v1.0** (2026-01-11) - Full Implementation
- Initial SKILL.md with 3 workflows
- Sender-based priority rules
- Dataview query templates
- Automation scripts

---

*The email-processing skill is fully implemented with keyword-based classification and ready to use!*

Try it: `"Process my inbox items"`
