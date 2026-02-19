#!/usr/bin/env python3
"""
Email Categorization Script for AI Employee System

This script automatically categorizes emails based on keyword/identifier rules:
- Scans subject and body for business, personal, and system keywords
- Checks sender address for automated/system indicators
- Assigns priority (URGENT, HIGH, MEDIUM, LOW)
- Assigns category (professional, personal, system)
- Updates email frontmatter with priority and category fields

Usage:
    python categorize_email.py EMAIL_FILE.md
    python categorize_email.py --folder Inbox
    python categorize_email.py --batch --dry-run
"""

import os
import re
import yaml
import argparse
from pathlib import Path
from typing import Dict, Optional, List


class EmailCategorizer:
    """Categorize emails based on keyword/identifier priority rules."""

    # Keywords that indicate URGENT priority (override all others)
    URGENT_KEYWORDS = [
        'urgent',
        'asap',
        'deadline',
        'due today',
        'due tomorrow',
        'immediate',
        'right away',
        'critical',
        'emergency',
        'high priority'
    ]

    # Keywords that indicate HIGH priority (professional/business)
    HIGH_KEYWORDS = [
        'project',
        'client',
        'contract',
        'proposal',
        'invoice',
        'deliverable',
        'milestone',
        'budget',
        'scope',
        'requirement',
        'stakeholder',
        'meeting request',
        'conference',
        'agenda',
        'action item',
        'presentation',
        'review',
        'approval',
        'sign-off',
        'partnership',
        'collaboration'
    ]

    # Keywords that indicate HIGH priority (security alerts override LOW)
    SECURITY_KEYWORDS = [
        'security alert',
        'suspicious sign-in',
        'password changed',
        'new device',
        'unauthorized access',
        'account compromised',
        'verify your identity'
    ]

    # Sender patterns that indicate LOW priority (system/automated)
    LOW_SENDER_PATTERNS = [
        'no-reply',
        'noreply',
        'do-not-reply',
        'mailer-daemon',
        'notifications@',
        'alerts@',
        'digest@',
        'newsletter@',
        'marketing@',
        'updates@'
    ]

    # Content keywords that indicate LOW priority (newsletters/automated)
    LOW_CONTENT_KEYWORDS = [
        'unsubscribe',
        'view in browser',
        'email preferences',
        'weekly digest',
        'newsletter',
        'monthly update',
        'this is an automated message',
        'do not reply'
    ]

    def __init__(self, vault_path: str):
        self.vault_path = Path(vault_path)

    def read_email_file(self, file_path: Path) -> Optional[Dict]:
        """Read email file and extract frontmatter + content."""
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                content = f.read()

            # Extract YAML frontmatter
            match = re.match(r'^---\s*\n(.*?)\n---\s*\n(.*)$', content, re.DOTALL)
            if not match:
                print(f"WARNING: No valid frontmatter found in {file_path.name}")
                return None

            frontmatter_text = match.group(1)
            body = match.group(2)

            frontmatter = yaml.safe_load(frontmatter_text)

            # Convert datetime objects to strings
            if frontmatter and 'received' in frontmatter:
                received = frontmatter['received']
                if hasattr(received, 'isoformat'):
                    frontmatter['received'] = received.isoformat()

            return {
                'frontmatter': frontmatter,
                'body': body,
                'frontmatter_text': frontmatter_text,
                'full_content': content
            }
        except Exception as e:
            print(f"ERROR reading {file_path}: {e}")
            return None

    def _text_contains_any(self, text: str, keywords: List[str]) -> bool:
        """Check if text contains any of the given keywords."""
        text_lower = text.lower()
        return any(kw in text_lower for kw in keywords)

    def categorize_email(self, email_data: Dict) -> tuple:
        """
        Categorize email using keyword/identifier rules.

        Returns:
            tuple: (priority, category, reason)

        Priority hierarchy:
        1. URGENT: Contains urgent keywords (overrides all)
        2. HIGH: Contains business keywords OR security alert keywords
        3. LOW: Sender matches automated patterns OR content has newsletter keywords
        4. MEDIUM: Default (no strong keyword signals)
        """
        frontmatter = email_data['frontmatter']
        email_from = frontmatter.get('from', '')
        subject = frontmatter.get('subject', '')
        body = email_data['body']
        combined_text = f"{subject} {body}"

        # 1. Check for URGENT keywords in subject or body
        if self._text_contains_any(combined_text, self.URGENT_KEYWORDS):
            return ('URGENT', 'professional', 'Contains urgent keywords')

        # 2. Check for security alert keywords (HIGH, category: system)
        if self._text_contains_any(combined_text, self.SECURITY_KEYWORDS):
            return ('HIGH', 'system', 'Contains security alert keywords')

        # 3. Check for business/professional keywords (HIGH)
        if self._text_contains_any(combined_text, self.HIGH_KEYWORDS):
            return ('HIGH', 'professional', 'Contains business keywords')

        # 4. Check for automated sender patterns (LOW)
        if self._text_contains_any(email_from, self.LOW_SENDER_PATTERNS):
            return ('LOW', 'system', 'Automated sender pattern detected')

        # 5. Check for newsletter/automated content keywords (LOW)
        if self._text_contains_any(combined_text, self.LOW_CONTENT_KEYWORDS):
            return ('LOW', 'system', 'Contains newsletter/automated keywords')

        # 6. Default: MEDIUM, personal
        return ('MEDIUM', 'personal', 'No strong keyword signals (default)')

    def update_frontmatter(self, file_path: Path, priority: str,
                           category: str, reason: str,
                           dry_run: bool = False) -> bool:
        """Update email file with priority and category fields."""
        email_data = self.read_email_file(file_path)
        if not email_data:
            return False

        frontmatter = email_data['frontmatter']

        # Check if priority already exists and matches
        existing_priority = frontmatter.get('priority')
        existing_category = frontmatter.get('category')
        if existing_priority == priority and existing_category == category:
            print(f"  OK Priority/category unchanged: {priority}/{category}")
            return True

        if existing_priority and existing_priority != priority:
            print(f"  Updating priority: {existing_priority} -> {priority}")
        if existing_category and existing_category != category:
            print(f"  Updating category: {existing_category} -> {category}")

        # Update fields
        frontmatter['priority'] = priority
        frontmatter['priority_reason'] = reason
        frontmatter['category'] = category

        # Reconstruct file content
        new_frontmatter = yaml.dump(
            frontmatter, default_flow_style=False, allow_unicode=True
        )
        new_content = f"---\n{new_frontmatter}---\n{email_data['body']}"

        if dry_run:
            print(f"  [DRY RUN] Would set priority: {priority}, "
                  f"category: {category}")
            return True

        try:
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(new_content)
            print(f"  OK Updated: priority={priority}, category={category}")
            return True
        except Exception as e:
            print(f"  ERROR writing file: {e}")
            return False

    def categorize_single_file(self, file_path: Path,
                               dry_run: bool = False) -> Optional[str]:
        """Categorize a single email file."""
        print(f"\n[Email] Processing: {file_path.name}")

        email_data = self.read_email_file(file_path)
        if not email_data:
            return None

        frontmatter = email_data['frontmatter']
        print(f"  From: {frontmatter.get('from', 'Unknown')}")
        print(f"  Subject: {frontmatter.get('subject', 'No subject')}")

        # Categorize by keywords
        priority, category, reason = self.categorize_email(email_data)
        print(f"  Priority: {priority} | Category: {category}")
        print(f"  Reason: {reason}")

        # Update file
        self.update_frontmatter(file_path, priority, category, reason,
                                dry_run)

        return priority

    def categorize_folder(self, folder_name: str,
                          dry_run: bool = False) -> Dict[str, int]:
        """Categorize all emails in a folder."""
        folder_path = self.vault_path / folder_name

        if not folder_path.exists():
            print(f"ERROR Folder not found: {folder_path}")
            return {}

        email_files = list(folder_path.glob("EMAIL_*.md"))
        print(f"\n[Folder] Processing folder: {folder_name}")
        print(f"   Found {len(email_files)} email files")

        priority_counts = {'URGENT': 0, 'HIGH': 0, 'MEDIUM': 0, 'LOW': 0}

        for file_path in email_files:
            priority = self.categorize_single_file(file_path, dry_run)
            if priority:
                priority_counts[priority] += 1

        return priority_counts

    def print_summary(self, counts: Dict[str, int]):
        """Print categorization summary."""
        print("\n" + "=" * 50)
        print("[STATS] CATEGORIZATION SUMMARY")
        print("=" * 50)
        total = sum(counts.values())
        print(f"Total Emails: {total}")
        print(f"  [!] URGENT:  {counts['URGENT']}")
        print(f"  ! HIGH:    {counts['HIGH']}")
        print(f"  [~] MEDIUM:  {counts['MEDIUM']}")
        print(f"  [-] LOW:     {counts['LOW']}")
        print("=" * 50)


def main():
    """Main entry point for the script."""
    parser = argparse.ArgumentParser(
        description='Categorize emails by priority based on keyword rules'
    )
    parser.add_argument(
        'file',
        nargs='?',
        help='Specific email file to categorize'
    )
    parser.add_argument(
        '--vault-path',
        default=r'C:\Users\SIBGHAT\OneDrive\Documents\Obsidian Vault'
                r'\AI-Employee-Vault',
        help='Path to Obsidian vault'
    )
    parser.add_argument(
        '--folder',
        choices=['Inbox', 'Needs_Action', 'Done'],
        help='Process all emails in specified folder'
    )
    parser.add_argument(
        '--batch',
        action='store_true',
        help='Process all folders (Inbox, Needs_Action)'
    )
    parser.add_argument(
        '--dry-run',
        action='store_true',
        help='Show what would be done without making changes'
    )

    args = parser.parse_args()

    # Initialize categorizer
    categorizer = EmailCategorizer(args.vault_path)

    try:
        if args.file:
            # Categorize single file
            file_path = Path(args.file)
            if not file_path.exists():
                print(f"ERROR File not found: {file_path}")
                return 1
            categorizer.categorize_single_file(file_path, args.dry_run)

        elif args.folder:
            # Categorize specific folder
            counts = categorizer.categorize_folder(args.folder, args.dry_run)
            categorizer.print_summary(counts)

        elif args.batch:
            # Categorize all folders
            all_counts = {'URGENT': 0, 'HIGH': 0, 'MEDIUM': 0, 'LOW': 0}

            for folder in ['Inbox', 'Needs_Action']:
                counts = categorizer.categorize_folder(folder, args.dry_run)
                for priority, count in counts.items():
                    all_counts[priority] += count

            categorizer.print_summary(all_counts)

        else:
            print("ERROR Please specify a file, folder, or use --batch")
            print("   Examples:")
            print("     python categorize_email.py EMAIL_123.md")
            print("     python categorize_email.py --folder Inbox")
            print("     python categorize_email.py --batch --dry-run")
            return 1

    except Exception as e:
        print(f"ERROR Error: {e}")
        return 1

    return 0


if __name__ == '__main__':
    exit(main())
