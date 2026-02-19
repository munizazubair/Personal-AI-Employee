"""YAML frontmatter parser and writer for Markdown files.

Supports reading and writing Event/Plan files with YAML frontmatter
delimited by '---' markers.
"""

from pathlib import Path

import yaml


def read_frontmatter(file_path: str | Path) -> tuple[dict, str]:
    """Read YAML frontmatter and body from a Markdown file.

    Args:
        file_path: Path to the .md file.

    Returns:
        Tuple of (frontmatter_dict, body_string).
        Returns ({}, full_content) if no frontmatter found.
    """
    file_path = Path(file_path)
    content = file_path.read_text(encoding="utf-8")

    if not content.startswith("---"):
        return {}, content

    # Find the closing --- delimiter
    end_idx = content.index("---", 3)
    if end_idx == -1:
        return {}, content

    yaml_text = content[3:end_idx].strip()
    body = content[end_idx + 3:].lstrip("\n")

    frontmatter = yaml.safe_load(yaml_text) or {}
    return frontmatter, body


def write_frontmatter(
    file_path: str | Path,
    data: dict,
    body: str = "",
) -> Path:
    """Write a Markdown file with YAML frontmatter.

    Args:
        file_path: Path to write the .md file.
        data: Dict to serialize as YAML frontmatter.
        body: Markdown body content after the frontmatter.

    Returns:
        Path to the written file.
    """
    file_path = Path(file_path)
    file_path.parent.mkdir(parents=True, exist_ok=True)

    yaml_text = yaml.dump(
        data,
        default_flow_style=False,
        allow_unicode=True,
        sort_keys=False,
    ).rstrip("\n")

    content = f"---\n{yaml_text}\n---\n\n{body}"
    file_path.write_text(content, encoding="utf-8")
    return file_path


def update_frontmatter(
    file_path: str | Path,
    updates: dict,
) -> dict:
    """Update specific frontmatter fields in an existing file.

    Args:
        file_path: Path to the .md file.
        updates: Dict of fields to update/add.

    Returns:
        The updated frontmatter dict.
    """
    frontmatter, body = read_frontmatter(file_path)
    frontmatter.update(updates)
    write_frontmatter(file_path, frontmatter, body)
    return frontmatter
