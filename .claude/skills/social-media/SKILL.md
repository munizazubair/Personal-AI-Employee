---
name: social-media
description: Manages social media content creation, posting, and DM workflows across LinkedIn, Facebook, Instagram, and Twitter/X. Drafts, reviews, and publishes posts via approval workflow.
tier: gold
version: 2.0.0
triggers:
  - /social
  - linkedin post
  - facebook post
  - instagram post
  - tweet
  - post to social
  - social summary
  - draft linkedin
  - draft facebook
  - draft instagram
  - draft tweet
  - review posts
  - read facebook dms
  - read instagram dms
  - read twitter dms
---

# Social Media Skill (Gold Tier)

Manages social media content creation, publishing, and DM workflows. Supports LinkedIn, Facebook, Instagram, and Twitter/X via Playwright browser bridges.

---

## System Architecture

### Components
- **Bridges**: Playwright-based automation per platform (`mcp/*_bridge.js`)
- **MCP Servers**: Tool interfaces per platform (`mcp/*_mcp.js`)
- **Orchestrator**: `orchestrator.py` — executes approved posts, manages bridge lifecycles
- **Vault workflow**: Draft -> Pending_Approval -> Done

### Supported Platforms

| Platform | Status | Bridge | MCP Server | Tools |
|----------|--------|--------|------------|-------|
| LinkedIn | Active | `mcp/linkedin_bridge.js` | — | Post |
| Facebook | Active | `mcp/facebook_bridge.js` | `mcp/facebook_mcp.js` | Post, Read DMs, Reply DM, Summary |
| Instagram | Active | `mcp/instagram_bridge.js` | `mcp/instagram_mcp.js` | Post (image+caption), Read DMs, Reply DM, Summary |
| Twitter/X | Active | `mcp/twitter_bridge.js` | `mcp/twitter_mcp.js` | Post (280 chars), Read DMs, Reply DM, Summary |

---

## Workflow 1: Generate Post Draft

**Triggers**: "linkedin post", "facebook post", "instagram post", "tweet", "draft [platform]"

### Steps:
1. Ask user for post topic or let AI generate based on recent business activity
2. Generate post content following platform best practices:
   - **LinkedIn**: Hook -> Value -> CTA, 1300 chars optimal, 3-5 hashtags
   - **Facebook**: Conversational tone, can be longer form
   - **Instagram**: Requires image_path + caption, visual-first content
   - **Twitter/X**: Max 280 characters, concise and punchy
3. Create draft file: `Pending_Approval/Business/PLAN_[platform]_YYYYMMDDTHHMMSS.md`
4. Tell user: "Post drafted. Review and check Approve in Obsidian to publish."

---

## Workflow 2: Review Pending Posts

**Triggers**: "review posts", "pending social", "what posts are waiting"

### Steps:
1. List files matching `Pending_Approval/Business/PLAN_[platform]_*`
2. For each pending post: show preview, creation date, approval status
3. Ask user to approve, edit, or delete

---

## Workflow 3: Read DMs

**Triggers**: "read facebook dms", "read instagram dms", "read twitter dms"

### Steps:
1. Use the platform's `read_*_dms` MCP tool
2. Display messages with sender, timestamp, content
3. Ask if user wants to reply to any

---

## Workflow 4: Reply to DM

**Triggers**: "reply facebook dm", "reply instagram dm", "reply twitter dm"

### Steps:
1. Draft reply message
2. Create plan with approval checkbox
3. On approval, queue via `reply_*_dm` MCP tool
4. Bridge sends the DM

---

## Workflow 5: Social Media Summary

**Triggers**: "social summary", "social media report", "post history"

### Steps:
1. Call each platform's `*_summary` MCP tool
2. Count posts in Done/ matching each platform
3. Report per-platform:
   - Posts published / queued
   - DMs received / replied
   - Posts awaiting approval

---

## MCP Tools Reference

### Facebook (`facebook-mcp`)
| Tool | Description | Approval |
|------|-------------|----------|
| `post_facebook` | Create a Facebook post (text) | Required |
| `read_facebook_dms` | List recent DMs from incoming dir | Auto (read-only) |
| `reply_facebook_dm` | Send DM reply via outgoing queue | Required |
| `facebook_summary` | Count posts published, DMs received/sent | Auto (read-only) |

### Instagram (`instagram-mcp`)
| Tool | Description | Approval |
|------|-------------|----------|
| `post_instagram` | Create Instagram post (image + caption required) | Required |
| `read_instagram_dms` | List recent DMs from incoming dir | Auto (read-only) |
| `reply_instagram_dm` | Send DM reply via outgoing queue | Required |
| `instagram_summary` | Count posts, DMs received/sent | Auto (read-only) |

### Twitter/X (`twitter-mcp`)
| Tool | Description | Approval |
|------|-------------|----------|
| `post_tweet` | Create a tweet (text, max 280 chars) | Required |
| `read_twitter_dms` | List recent DMs from incoming dir | Auto (read-only) |
| `reply_twitter_dm` | Send DM reply via outgoing queue | Required |
| `twitter_summary` | Count tweets, DMs received/sent | Auto (read-only) |

---

## Quick Reference

| User Says | Action |
|-----------|--------|
| "Create a LinkedIn post about X" | Generate draft -> Pending_Approval |
| "Post to Facebook about Y" | Generate Facebook draft -> Pending_Approval |
| "Post to Instagram" | Ask for image + caption -> Pending_Approval |
| "Tweet about Z" | Generate tweet (280 chars) -> Pending_Approval |
| "Read Facebook DMs" | Call `read_facebook_dms` |
| "Read Instagram DMs" | Call `read_instagram_dms` |
| "Read Twitter DMs" | Call `read_twitter_dms` |
| "Reply to [name] on Facebook" | Draft reply -> approval -> send |
| "Social media summary" | Call all `*_summary` tools |
| "Review pending posts" | List drafts in Pending_Approval |

---

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `LINKEDIN_ENABLED` | `false` | Enable LinkedIn functionality |
| `LINKEDIN_POST_HOUR` | `8` | Hour (24h) for daily draft generation |
| `FACEBOOK_ENABLED` | `false` | Enable Facebook functionality |
| `INSTAGRAM_ENABLED` | `false` | Enable Instagram functionality |
| `TWITTER_ENABLED` | `false` | Enable Twitter/X functionality |

---

## Bridge Setup (per platform)

1. Set `[PLATFORM]_ENABLED=true` in `.env`
2. Run the bridge: `node mcp/[platform]_bridge.js`
3. Complete manual login in the browser window (first run only)
4. Session persists in `.[platform]-session/` directory
5. Subsequent runs reuse the session automatically

---

*Social Media Skill v2.0 - Gold Tier*
*Supports: LinkedIn, Facebook, Instagram, Twitter/X*
*All posts require HITL approval via vault workflow*
*DMs: read (auto) + reply (approval required)*
