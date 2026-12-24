"""
Turns a plain-words instruction into a GitHub search.

"python ai agents with more than 500 stars this month" becomes filters, and the filters become a
GitHub query. Rules do the work; a local AI model may fill the same filters instead (see local_ai.py),
so whatever the AI answers can only ever change a search.
"""

from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Any, Optional
from urllib.parse import parse_qs, unquote, urlsplit

LANGUAGES = {
    "python": "Python", "javascript": "JavaScript", "js": "JavaScript", "typescript": "TypeScript", "ts": "TypeScript",
    "java": "Java", "kotlin": "Kotlin", "swift": "Swift", "golang": "Go", "rust": "Rust", "ruby": "Ruby", "php": "PHP",
    "c#": "C#", "csharp": "C#", "c++": "C++", "cpp": "C++", "dart": "Dart", "flutter": "Dart", "scala": "Scala",
    "elixir": "Elixir", "lua": "Lua", "shell": "Shell", "powershell": "PowerShell", "html": "HTML", "css": "CSS",
    "vue": "Vue", "svelte": "Svelte", "zig": "Zig", "jupyter": "Jupyter Notebook",
}
LICENSES = {"mit": "mit", "apache": "apache-2.0", "gpl": "gpl-3.0", "bsd": "bsd-3-clause", "mpl": "mpl-2.0"}
SORTS = ("stars", "forks", "updated", "best")
PERIODS = {"today": 1, "day": 1, "week": 7, "month": 30, "year": 365}
STOP = set(
    "a an the and or of for in on to with without that which who is are was were be been have has having i me my we us our you your it its "
    "this these those some any all please find search show get give list fetch look need want like about using use used based made written built "
    "repo repos repository repositories project projects github code codes open source opensource free good great nice useful "
    "more less than over under above below least most minimum maximum stars star forks fork starred forked popular top best trending "
    "latest newest recent recently new updated created active last past this from by language license licensed help helps can sorted sort order ordered".split()
)

_REPO = r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}"
_FULL_NAME = re.compile(rf"^{_REPO}$")
# github.com itself, not gist.github.com or notgithub.com; "git@github.com:owner/name" is the address git uses
_URL = re.compile(rf"(?<![\w.-])(?:www\.)?github\.com[/:]({_REPO})", re.IGNORECASE)
_ADDRESS = re.compile(r"^(?:https?://)?(?:www\.)?github\.com(?:/\S*)?$", re.IGNORECASE)
_OWNER = re.compile(r"^[A-Za-z0-9][A-Za-z0-9-]{0,38}$")
# First parts of github.com addresses that are GitHub's own pages, not owners
_PAGES = set("topics trending search orgs users collections explore marketplace settings notifications features about pricing login join "
             "sponsors stars issues pulls codespaces new apps enterprise security site customer-stories readme events discussions".split())
_NUMBER = r"(\d[\d,]*(?:\.\d+)?)\s*(k|m)?"


def clean_full_name(value: str) -> Optional[str]:
    """owner/name from a name or a GitHub address; None when it is neither."""
    value = value.strip().rstrip("/")
    match = _URL.search(value)
    name = match.group(1) if match else value
    if match and name.split("/")[0].lower() in _PAGES:
        return None
    name = name.removesuffix(".git").rstrip(".")
    return name if _FULL_NAME.match(name) and name.split("/")[1] not in ("", ".", "..") else None


def project_addresses(text: str) -> list[str]:
    """Every project whose GitHub address is in the text, each once."""
    names = (clean_full_name(f"github.com/{m.group(1)}") for m in _URL.finditer(text))
    found: dict[str, str] = {}
    for name in filter(None, names):
        found.setdefault(name.lower(), name)
    return list(found.values())


def from_address(text: str) -> Optional[dict[str, Any]]:
    """The search behind a GitHub page: an owner, a topic, trending or a search. None when the text is not an address.

    ValueError when the address is a page without projects.
    """
    text = text.strip()
    if not _ADDRESS.match(text):
        return None
    address = urlsplit(text if "://" in text else f"https://{text}")
    parts = [unquote(p) for p in address.path.split("/") if p]
    asked = {key: values[0] for key, values in parse_qs(address.query).items()}
    found = {**empty_filters(), "sort": "stars"}
    page = parts[0].lower() if parts else ""
    if page == "topics" and len(parts) > 1:
        found["topic"] = parts[1].lower()
    elif page == "trending":
        found["created_days"] = {"weekly": 7, "monthly": 30}.get(asked.get("since", ""), 7)
        if len(parts) > 1:
            found["language"] = LANGUAGES.get(parts[1].lower(), parts[1])
    elif page == "search" and asked.get("q", "").strip():
        found["query"] = asked["q"].strip()[:200]
        found["sort"] = asked["s"] if asked.get("s") in SORTS else "best"
    elif page in ("orgs", "users") and len(parts) > 1:
        found["owner"] = parts[1]
    elif page and page not in _PAGES and len(parts) == 1:
        found["owner"] = parts[0]
    else:
        raise ValueError("This GitHub page has no list of projects. Use the address of a project, an owner, a topic or a search.")
    if found["owner"] and not _OWNER.match(found["owner"]):
        raise ValueError("This is not a GitHub owner's address.")
    for key in ("topic", "language"):
        found[key] = re.sub(r"[^\w#+.\- ]+", " ", found[key]).strip()[:80]
    return found


def read(text: str) -> dict[str, Any]:
    """The filters for whatever was typed: a GitHub address or plain words."""
    return from_address(text) or parse(text)


def _number(text: str, unit: Optional[str]) -> int:
    return int(float(text.replace(",", "")) * {"k": 1_000, "m": 1_000_000}.get((unit or "").lower(), 1))


def empty_filters() -> dict[str, Any]:
    return {"keywords": "", "language": "", "license": "", "topic": "", "owner": "", "min_stars": None,
            "max_stars": None, "created_days": None, "pushed_days": None, "beginner": False, "sort": "best"}


def parse(text: str) -> dict[str, Any]:
    """Reads an instruction with fixed rules. Words no rule understands become keywords."""
    found = empty_filters()
    left = f" {text.strip().lower()} "

    def take(pattern: str):
        nonlocal left
        match = re.search(pattern, left)
        if match:
            left = f"{left[:match.start()]} {left[match.end():]}"
        return match

    for key, words in (("min_stars", "more than|over|above|at least|minimum(?: of)?|min|>=?"),
                       ("max_stars", "less than|under|below|at most|fewer than|maximum(?: of)?|max|<=?")):
        match = take(rf"(?:{words})\s*{_NUMBER}\s*\+?\s*stars?\b") or take(rf"stars?\s*(?:{words})\s*{_NUMBER}\b")
        if match:
            found[key] = _number(match.group(1), match.group(2))
    match = take(rf"\b{_NUMBER}\s*\+?\s*stars?\b")
    if match and found["min_stars"] is None:
        found["min_stars"] = _number(match.group(1), match.group(2))

    match = take(r"\btopic[: ]\s*([a-z0-9-]+)")
    if match:
        found["topic"] = match.group(1)
    match = take(r"\b(?:user|owner|org)[: ]\s*([a-z0-9-]+)") or take(r"\b(?:by|from)\s+@?(?!(?:scratch|stars?|forks?|date|name|popularity)\b)([a-z0-9-]+)\s*$")
    if match and match.group(1) not in STOP:
        found["owner"] = match.group(1)
    if take(r"\b(?:good first issues?|beginners?(?: friendly)?|easy to contribute)\b"):
        found["beginner"] = True
    for word, spdx in LICENSES.items():
        if take(rf"\b{word}(?:[- ]?[\d.]+)?[- ]licen[sc]ed?\b"):
            found["license"] = spdx
            break

    days = None
    match = take(r"\b(?:last|past)\s+(\d{1,4})\s+(day|week|month|year)s?\b")
    if match:
        days = min(7300, int(match.group(1)) * PERIODS[match.group(2)])  # GitHub is younger than 20 years
    else:
        match = take(r"\b(?:this|last|past)\s+(day|week|month|year)\b") or take(r"\b(today)\b")
        if match:
            days = PERIODS[match.group(1)]
    is_new = bool(re.search(r"\b(?:new|newest|created)\b", left))
    if days:
        found["created_days" if is_new else "pushed_days"] = days
    elif is_new:
        found["created_days"] = 30

    if re.search(r"\b(?:recent|recently|latest|updated|active|newest)\b", left):
        found["sort"] = "updated"
    elif re.search(r"\b(?:most forked|forks)\b", left):
        found["sort"] = "forks"
    elif re.search(r"\b(?:popular|top|best|trending|most starred|famous)\b", left):
        found["sort"] = "stars"

    if take(r"\bgo (?:lang|language)\b") or take(r"\bin go\b"):
        found["language"] = "Go"
    words = []
    for word in re.findall(r"[a-z0-9#+.\-]+", left):
        word = word.strip(".-")
        if not found["language"] and word in LANGUAGES:
            found["language"] = LANGUAGES[word]
        elif word and word not in STOP:
            words.append(word)
    found["keywords"] = " ".join(words[:8])
    return found


def clean(raw: dict[str, Any]) -> dict[str, Any]:
    """Keeps only known filters with sane values. Used on everything that did not come from parse()."""
    found = empty_filters()
    for key in ("keywords", "language", "license", "topic", "owner"):
        value = raw.get(key)
        if isinstance(value, str):
            # ":" would let a value add its own search qualifier
            found[key] = re.sub(r"[^\w#+.\- ]+", " ", value).strip()[:80]
    if found["language"].lower() in LANGUAGES:
        found["language"] = LANGUAGES[found["language"].lower()]
    for key, top in (("min_stars", 10_000_000), ("max_stars", 10_000_000), ("created_days", 7300), ("pushed_days", 7300)):
        value = raw.get(key)
        if isinstance(value, (int, float)) and not isinstance(value, bool) and 0 < value <= top:
            found[key] = int(value)
    found["beginner"] = raw.get("beginner") is True
    if raw.get("sort") in SORTS:
        found["sort"] = raw["sort"]
    return found


def build_query(filters: dict[str, Any], today: Optional[date] = None) -> str:
    if filters.get("query"):  # copied from a github.com/search address
        return filters["query"]
    today = today or date.today()
    parts = [filters["keywords"]] if filters["keywords"] else []
    for key, name in (("language", "language"), ("license", "license"), ("topic", "topic"), ("owner", "user")):
        if filters[key]:
            value = filters[key]
            parts.append(f'{name}:"{value}"' if " " in value else f"{name}:{value}")
    low, high = filters["min_stars"], filters["max_stars"]
    if low and high:
        parts.append(f"stars:{low}..{high}")
    elif low or high:
        parts.append(f"stars:>={low}" if low else f"stars:<={high}")
    for key, name in (("created_days", "created"), ("pushed_days", "pushed")):
        if filters[key]:
            parts.append(f"{name}:>={(today - timedelta(days=filters[key])).isoformat()}")
    if filters["beginner"]:
        parts.append("good-first-issues:>0")
    # GitHub refuses an empty query
    return " ".join(parts) or "stars:>=1000"


def describe(filters: dict[str, Any]) -> list[str]:
    """The filters as short labels, so the user sees how the instruction was understood."""
    if filters.get("query"):
        return [filters["query"]]
    labels = [f"“{filters['keywords']}”"] if filters["keywords"] else []
    labels += [filters[key] for key in ("language",) if filters[key]]
    if filters["license"]:
        labels.append(f"{filters['license']} licence")
    if filters["topic"]:
        labels.append(f"topic {filters['topic']}")
    if filters["owner"]:
        labels.append(f"by {filters['owner']}")
    if filters["min_stars"]:
        labels.append(f"at least {filters['min_stars']:,} stars")
    if filters["max_stars"]:
        labels.append(f"at most {filters['max_stars']:,} stars")
    if filters["created_days"]:
        labels.append(f"created in the last {filters['created_days']} days")
    if filters["pushed_days"]:
        labels.append(f"updated in the last {filters['pushed_days']} days")
    if filters["beginner"]:
        labels.append("has beginner issues")
    labels.append({"stars": "most stars first", "forks": "most forks first", "updated": "newest update first",
                   "best": "best match first"}[filters["sort"]])
    return labels
