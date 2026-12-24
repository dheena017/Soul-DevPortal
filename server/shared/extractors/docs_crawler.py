"""
Docs Hierarchical Crawler.
Crawls the 4 main categories in Soul-DevPortal-Docs/, extracts topics, tabs, and GFM markdown blocks.
"""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any, Dict, List

from shared.extractors.markdown_parser import extract_markdown_meta
from shared.extractors.packages_crawler import _get_path_meta


CATEGORY_TITLES = {
    "01-project-architecture": "Project Architecture",
    "02-packages-architecture": "Packages Architecture",
    "03-networking-and-ports": "Networking & Ports",
    "04-cheatsheets": "Cheatsheets",
}


def crawl_docs_hierarchy(docs_root: Path) -> List[Dict[str, Any]]:
    """Crawls Soul-DevPortal-Docs/ returning 4 main navigation categories, topics, and tabs."""
    categories: List[Dict[str, Any]] = []
    if not docs_root.is_dir():
        return categories

    for cat_dir in sorted(docs_root.iterdir()):
        if not cat_dir.is_dir() or cat_dir.name.startswith("."):
            continue

        cat_id = cat_dir.name
        cat_title = CATEGORY_TITLES.get(cat_id, cat_id.split("-", 1)[-1].replace("-", " ").title())

        topics: List[Dict[str, Any]] = []
        root_tabs: List[Dict[str, Any]] = []

        for item in sorted(cat_dir.iterdir()):
            if item.is_dir() and not item.name.startswith("."):
                topic_id = item.name
                topic_title = topic_id.replace("-", " ").title()
                tabs: List[Dict[str, Any]] = []

                for md_file in sorted(item.glob("*.md")):
                    tab_id = md_file.stem
                    tab_title = "Specification" if tab_id == "main" else "Rules & Invariants" if tab_id == "rules" else tab_id.replace("-", " ").title()
                    try:
                        content = md_file.read_text(encoding="utf-8")
                        title, desc, headings = extract_markdown_meta(content, tab_title)
                    except Exception:
                        title, desc, headings = tab_title, "", []

                    tabs.append({
                        "id": tab_id,
                        "label": tab_title,
                        "title": title,
                        "description": desc,
                        "filename": md_file.name,
                        "relativePath": f"{cat_id}/{topic_id}/{md_file.name}",
                        "headings": headings,
                    })

                topics.append({
                    "id": topic_id,
                    "title": topic_title,
                    "tabs": tabs,
                })

            elif item.is_file() and item.suffix == ".md":
                tab_id = item.stem
                tab_title = tab_id.replace("-", " ").title()
                try:
                    content = item.read_text(encoding="utf-8")
                    title, desc, headings = extract_markdown_meta(content, tab_title)
                except Exception:
                    title, desc, headings = tab_title, "", []

                root_tabs.append({
                    "id": tab_id,
                    "label": tab_title,
                    "title": title,
                    "description": desc,
                    "filename": item.name,
                    "relativePath": f"{cat_id}/{item.name}",
                    "headings": headings,
                })

        categories.append({
            "id": cat_id,
            "title": cat_title,
            "topics": topics,
            "rootTabs": root_tabs,
        })

    return categories


def crawl_doc_guides(docs_root: Path) -> List[Dict[str, Any]]:
    """
    One entry per docs folder that has a guide.json: what a person wrote there (title, icon, topics...)
    plus what is read from the folder itself (file paths, section count, read time, last change).
    """
    guides: List[Dict[str, Any]] = []
    if not docs_root.is_dir():
        return guides

    for folder in sorted(d for d in docs_root.iterdir() if d.is_dir() and not d.name.startswith(".")):
        guide_file = folder / "guide.json"
        if not guide_file.is_file():
            continue
        try:
            meta = json.loads(guide_file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue

        main_text = ""
        try:
            main_text = (folder / "main.md").read_text(encoding="utf-8")
        except OSError:
            pass
        words = len(re.findall(r"\w+", main_text))

        guides.append({
            **meta,
            "id": meta.get("id") or folder.name,
            "slug": meta.get("slug") or meta.get("id") or folder.name,
            "title": meta.get("title") or CATEGORY_TITLES.get(folder.name, folder.name),
            "aliases": list(dict.fromkeys([*meta.get("aliases", []), folder.name])),
            "folder": folder.name,
            "filename": f"{folder.name}/main.md",
            "mainFile": f"{folder.name}/main.md",
            "rulesFile": f"{folder.name}/golden-rules.md",
            "sectionsCount": len(re.findall(r"^## ", main_text, flags=re.M)),
            "readTime": f"{max(1, math.ceil(words / 200))} min read",
            **_get_path_meta(folder),
        })
    return guides
