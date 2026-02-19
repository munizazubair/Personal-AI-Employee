# Handbook Reference - Keyword-Based Priority Rules & Guidelines

This file contains keyword-based priority rules, email categories, and tone guidelines for the AI Employee System.

**Load this file when**: Categorizing emails, drafting responses, or determining appropriate tone.

---

## Email Categories & Priority Rules

Classification is based on **keywords and identifiers** found in the email subject, body, and sender address — not on specific sender names.

### 1. PROFESSIONAL / BUSINESS EMAILS

**Identifier**: Subject or body contains business keywords
**Priority**: HIGH
**Response Time**: Within 4 hours during business hours

**Detection Keywords** (any match triggers this category):
- `project`, `client`, `contract`, `proposal`, `invoice`
- `deliverable`, `milestone`, `budget`, `scope`, `requirement`
- `presentation`, `review`, `approval`, `sign-off`
- `meeting request`, `conference`, `agenda`, `action item`
- `partnership`, `collaboration`, `stakeholder`

**Tone for Drafts**:
- Professional but warm
- Collaborative and solution-oriented
- Use phrases like "I'd be happy to", "Let me get that to you", "Thanks for reaching out"
- Keep responses concise and action-focused

**Common Request Types**:

**Project Files/Documents**:
- Acknowledge receipt immediately
- Specify when you'll deliver
- If file is missing, check your system first before confirming
- Draft template: "Hi, thanks for following up! I'll send over the requested document within the next hour. Apologies for the delay!"

**Meeting/Speaking Invitations**:
- Check calendar availability first
- Confirm dates/times clearly
- Show enthusiasm but remain professional
- Draft template: "Thanks for the invitation! I'd love to join. The proposed time works perfectly for me. Looking forward to it!"

**Action Items**:
- Always create calendar events for confirmed meetings
- Set reminders 24 hours before speaking engagements
- Track deliverables (presentations, files, etc.)

---

### 2. PERSONAL / CASUAL EMAILS

**Identifier**: No business keywords detected; casual language patterns
**Priority**: MEDIUM
**Response Time**: Within 24 hours

**Detection Keywords** (suggest personal category):
- `catch up`, `hang out`, `plans`, `weekend`, `dinner`
- `how are you`, `long time`, `birthday`, `congratulations`
- Emails from addresses not matching system/automated patterns
  and lacking any business keywords

**Tone for Drafts**:
- Friendly and casual
- Can use contractions and informal language
- More conversational, less formal structure

**Common Request Types**:

**Scheduling (Casual)**:
- Respond with 2-3 specific time options
- Confirm timezone if needed
- Draft template: "Hey! I'm free Thursday at 2 PM or Friday at 3 PM. Let me know what works better for you!"

**Informational Content**:
- Usually FYI, no immediate action needed
- Archive after reading
- If interesting, add to "Read Later" or create summary note
- Action: Move to Done after review

**Test/Trivial Messages**:
- No response needed unless specifically requested
- Action: Archive immediately

---

### 3. SYSTEM / AUTOMATED EMAILS

**Identifier**: Sender address or content contains automated indicators
**Priority**: LOW (HIGH for security alerts — see below)
**Response Time**: 48+ hours or auto-archive

**Detection Keywords — Sender Address**:
- `no-reply`, `noreply`, `do-not-reply`, `mailer-daemon`
- `notifications@`, `alerts@`, `digest@`, `newsletter@`
- `marketing@`, `support@`, `info@`, `updates@`

**Detection Keywords — Content**:
- `unsubscribe`, `view in browser`, `email preferences`
- `weekly digest`, `newsletter`, `monthly update`
- `this is an automated message`, `do not reply`

**Processing Rules**:

**Security Alerts** (override to HIGH):
- Keywords: `security alert`, `suspicious sign-in`, `password changed`, `new device`, `unauthorized access`
- Review immediately
- Verify if action was authorized
- If suspicious: Flag for manual review
- If expected (like OAuth app access): Archive
- Action: Create security log entry if needed

**Notifications**:
- Calendar reminders → sync to calendar
- Drive/storage notifications → check if action needed
- Marketing emails → Auto-archive

**Tone for Drafts**:
- N/A (automated senders typically don't accept replies)

---

## Priority Matrix

| Priority   | Response Time  | Detection Method                                                         |
|------------|----------------|--------------------------------------------------------------------------|
| **URGENT** | Within 1 hour  | Keywords: "urgent", "ASAP", "deadline today", "immediate", "emergency"   |
| **HIGH**   | Within 4 hours | Business keywords OR security alert keywords in subject/body             |
| **MEDIUM** | Within 24 hours| No business keywords, no automated indicators (default for unknown)      |
| **LOW**    | 48+ hours      | Automated sender indicators OR newsletter/notification keywords          |

---

## Draft Response Guidelines

### Standard Opening Phrases

**Professional** (emails classified as business/professional):
- "Thanks for reaching out!"
- "I appreciate you following up on this."
- "Great to hear from you!"

**Personal** (emails classified as casual/personal):
- "Hey!"
- "Hi there!"
- "Thanks for the message!"

### Standard Closing Phrases

**Professional**:
- "Let me know if you need anything else."
- "Looking forward to connecting."
- "Feel free to reach out with any questions."

**Personal**:
- "Let me know!"
- "Talk soon!"
- "Cheers!"

### Action-Oriented Language

Always include:
- Clear next steps
- Specific timeframes
- Confirmation of what was requested

**Example**:
> "I'll send the report by end of day Thursday. I'll include the Q4 metrics and the revised forecast. Let me know if you need anything else in the meantime!"

---

## Workflow Rules

### When Email Arrives:

1. **Scan for keywords** in subject, body, and sender address
2. **Assign priority** using the keyword-based matrix
3. **Assign category** (professional, personal, system)
4. **Check for action items**:
   - Meeting request keywords → Check calendar
   - File request keywords → Locate file
   - Question patterns → Research answer
   - No action keywords → Note and archive

### Moving Between Folders:

- **Keep in Inbox**: Requires your action or decision
- **Move to Needs_Action**: Has clear action items, waiting on external factors
- **Move to Done**: Completed, responded, or archived

### Auto-Archive Triggers:

- Emails matching system/automated patterns (after review)
- Newsletter content (after review)
- Security alerts (after verification)
- Emails older than 7 days in Done folder

---

## Special Instructions

### Meeting Invitations:

- Always confirm timezone (EST/PST/UTC)
- Offer 2-3 alternative times if primary doesn't work
- Create calendar event immediately upon confirmation
- Set reminder 24 hours before

### File/Document Requests:

- Acknowledge within 1 hour
- Set delivery deadline (within 24 hours unless urgent)
- Verify file exists before confirming
- Follow up if file wasn't sent within promised timeframe

### Technical/Project Discussions:

- Be specific and detailed
- Use bullet points for clarity
- Include relevant links or references
- Confirm understanding of requirements

---

## Red Flags (Manual Review Required)

Flag for immediate manual review if:

- Unexpected security alerts
- Urgent requests from unknown senders
- Large file attachments from unknown sources
- Payment or financial information requests
- Unusual language patterns from known contacts
- Requests to bypass normal procedures

---

## Keyword Detection Rules

### Upgrade to URGENT if subject/content contains:

**Time-sensitive**:
- "urgent", "ASAP", "asap"
- "deadline", "due today", "due tomorrow"
- "immediate", "right away", "now"
- "critical", "emergency", "high priority"

**Meeting/Schedule (time-critical)**:
- "meeting today", "call in 30 minutes"
- "confirm ASAP", "need response today"

### Classify as HIGH (Professional) if contains:

**Business/Project**:
- "project", "client", "contract", "proposal"
- "invoice", "deliverable", "milestone", "budget"
- "scope", "requirement", "stakeholder"

**Meetings/Reviews**:
- "meeting request", "conference", "agenda"
- "presentation", "review", "approval"
- "partnership", "collaboration"

### Classify as LOW (System/Automated) if contains:

**Sender Patterns**:
- "no-reply", "noreply", "do-not-reply"
- "notifications@", "mailer-daemon"

**Content Patterns**:
- "unsubscribe", "view in browser"
- "weekly digest", "newsletter"
- "this is an automated message"

### Identify as MEETING REQUEST if contains:

- "meeting", "schedule", "calendar"
- "coffee chat", "call", "zoom"
- "available", "free time", "book time"
- Dates/times: "Thursday at 2 PM", "next week"

### Identify as FILE REQUEST if contains:

- "send me", "need the file", "attach"
- "document", "PDF", "report", "presentation"
- "can you share", "forward the"

### Identify as NEWSLETTER if contains:

- "unsubscribe", "view in browser"
- "weekly digest", "newsletter"
- "marketing", "promotional"

---

## Performance Metrics

Track these metrics for optimization:

- Average response time by category (professional, personal, system)
- Number of emails processed per day
- Action items completed vs pending
- Meetings scheduled successfully
- Files delivered on time

**Goal**: Keep inbox at zero daily, all HIGH priority items responded within 4 hours.

---

## Testing Examples

### Example 1: Business Email (HIGH)
**Subject**: "Project Alpha deliverable review"
**Body**: "Hi, can you send the client proposal by Friday?"
**Expected Priority**: HIGH
**Expected Category**: Professional
**Reason**: Contains "project", "deliverable", "client", "proposal"

### Example 2: Urgent Email (URGENT)
**Subject**: "URGENT: Deadline moved to today"
**Body**: "The client needs the report ASAP"
**Expected Priority**: URGENT
**Expected Category**: Professional
**Reason**: Contains "urgent", "deadline", "today", "ASAP", "client"

### Example 3: Personal Email (MEDIUM)
**Subject**: "Catch up this weekend?"
**Body**: "Hey! It's been a while. Want to grab dinner Saturday?"
**Expected Priority**: MEDIUM
**Expected Category**: Personal
**Reason**: Contains "catch up", "weekend", "dinner"; no business keywords

### Example 4: Newsletter (LOW)
**Subject**: "Your weekly tech digest"
**Body**: "Top stories this week... [unsubscribe]"
**Expected Priority**: LOW
**Expected Category**: System
**Reason**: Contains "weekly digest", "unsubscribe"

### Example 5: Security Alert (HIGH override)
**Subject**: "Security alert: New sign-in from unknown device"
**Body**: "A new device signed into your account..."
**Expected Priority**: HIGH (overrides LOW for system emails)
**Expected Category**: System (security)
**Reason**: Contains "security alert", "new sign-in", "unknown device"

---

*This handbook evolves as email patterns change. Update keyword rules based on new scenarios and requirements.*
