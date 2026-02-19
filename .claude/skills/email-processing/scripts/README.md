# Email Processing Utility Scripts

These Python scripts provide automated keyword-based classification for the email-processing skill.

## Prerequisites

```bash
pip install pyyaml
```

---

## 1. update_dashboard.py

Automatically generates real-time dashboard statistics from your vault.

### Usage

**Basic usage** (markdown output):
```bash
python update_dashboard.py
```

**JSON output**:
```bash
python update_dashboard.py --format json
```

**Custom vault path**:
```bash
python update_dashboard.py --vault-path "/path/to/vault"
```

**Update Dashboard.md file directly**:
```bash
python update_dashboard.py --update-file
```

### What It Does

1. Counts items in Inbox, Needs_Action, Done folders
2. Reads the 5 most recent inbox emails
3. Identifies high-priority and urgent items by keyword matching
4. Generates formatted statistics output

### Example Output

```
# Dashboard Statistics

**Generated**: 2026-02-12T10:30:00

---

## Folder Counts

- Inbox: 5
- Needs Action: 2
- Done: 12
- **Total**: 19

## Recent Inbox Items (Last 5)

1. **Client proposal review needed**
   - From: sender@company.com
   - Received: 2026-02-12 09:15:00
   - Priority: HIGH

2. **Catch up this weekend?**
   - From: friend@email.com
   - Received: 2026-02-12 08:30:00
   - Priority: MEDIUM

[...]
```

---

## 2. categorize_email.py

Automatically categorizes emails based on keyword/identifier priority rules.

### Usage

**Categorize single email**:
```bash
python categorize_email.py EMAIL_abc123.md
```

**Categorize all emails in Inbox**:
```bash
python categorize_email.py --folder Inbox
```

**Batch process all folders**:
```bash
python categorize_email.py --batch
```

**Dry run (preview without changes)**:
```bash
python categorize_email.py --batch --dry-run
```

**Custom vault path**:
```bash
python categorize_email.py --vault-path "/path/to/vault" --batch
```

### What It Does

1. Reads email frontmatter (from, subject) and body content
2. Scans for keywords using the following hierarchy:
   - **URGENT**: Urgent keywords (urgent, ASAP, deadline, critical, emergency)
   - **HIGH**: Business keywords (project, client, invoice, meeting, proposal) OR security alert keywords
   - **LOW**: Automated sender patterns (no-reply, noreply) OR newsletter keywords (unsubscribe, digest)
   - **MEDIUM**: Default when no strong keywords match
3. Assigns a `category` field (professional, personal, system)
4. Updates frontmatter with `priority`, `category`, and `priority_reason` fields
5. Reports categorization results

### Example Output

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

[Email] Processing: EMAIL_jkl012.md
  From: alerts@security.com
  Subject: Security alert: new device detected
  Priority: HIGH | Category: system
  Reason: Contains security alert keywords
  OK Updated: priority=HIGH, category=system

==================================================
[STATS] CATEGORIZATION SUMMARY
==================================================
Total Emails: 4
  [!] URGENT:  0
  ! HIGH:    2
  [~] MEDIUM:  1
  [-] LOW:     1
==================================================
```

---

## Priority Rules (Keyword-Based)

Both scripts use keyword/identifier rules from the Handbook:

### By Keywords in Subject/Body

- **URGENT**: "urgent", "ASAP", "deadline", "today", "immediate", "critical", "emergency"
  - Response time: 1 hour
  - Highest priority, overrides all other rules

- **HIGH**: "project", "client", "contract", "proposal", "invoice", "deliverable",
  "milestone", "meeting request", "review", "approval"
  - Response time: 4 hours
  - Also triggered by security keywords: "security alert", "suspicious sign-in"

- **MEDIUM**: No strong keyword signals detected (default for unclassified emails)
  - Response time: 24 hours
  - Category: personal

- **LOW**: "unsubscribe", "newsletter", "weekly digest", "view in browser", "automated message"
  - Response time: 48+ hours or archive
  - Category: system

### By Sender Address Patterns

- **LOW**: Sender contains "no-reply", "noreply", "do-not-reply", "mailer-daemon",
  "notifications@", "newsletter@", "marketing@"

---

## Integration with Claude

### Option 1: Manual Execution

```bash
python scripts/categorize_email.py --batch
python scripts/update_dashboard.py
```

### Option 2: Called by Claude

**User**: "Categorize my inbox emails"

**Claude**:
```bash
python scripts/categorize_email.py --folder Inbox
```

### Option 3: Automated (Scheduled)

```bash
# Categorize new emails every 10 minutes
*/10 * * * * cd /path/to/project && python .claude/skills/email-processing/scripts/categorize_email.py --folder Inbox

# Update dashboard every hour
0 * * * * cd /path/to/project && python .claude/skills/email-processing/scripts/update_dashboard.py --update-file
```

---

## Troubleshooting

### "No module named 'yaml'"
```bash
pip install pyyaml
```

### "Folder not found"
Check the vault path is correct:
```bash
python categorize_email.py --vault-path "/path/to/your/vault" --folder Inbox
```

### "No valid frontmatter found"
Ensure email files have proper YAML frontmatter:
```yaml
---
type: email
from: sender@example.com
subject: Email Subject
received: 2026-01-11T23:05:27
status: pending
---
```

### Script runs but no output
Use `--dry-run` flag to see what would happen:
```bash
python categorize_email.py --batch --dry-run
```

---

## Development Notes

### Adding New Keyword Rules

Edit the keyword lists in `categorize_email.py`:

```python
HIGH_KEYWORDS = [
    'project',
    'client',
    'new-business-keyword'  # Add new HIGH keyword
]

LOW_CONTENT_KEYWORDS = [
    'unsubscribe',
    'newsletter',
    'new-automated-pattern'  # Add new LOW keyword
]
```

### Extending update_dashboard.py

Add custom statistics:

```python
def generate_statistics(self) -> Dict:
    stats = {
        # ... existing stats ...
        'custom_metric': self.calculate_custom_metric()
    }
    return stats
```

---

## Best Practices

1. **Always test with --dry-run first** before making changes
2. **Backup vault** before batch operations
3. **Review automated categorizations** to ensure accuracy
4. **Update keyword lists** as your email patterns change
5. **Check script output** for errors or warnings

---

*These scripts are part of the email-processing skill v3.0 for the AI Employee System.*
*All classification is keyword-based — no hardcoded sender names or email addresses.*
