"""Makes a README readable inside the portal: plain Markdown with full, safe addresses."""

from __future__ import annotations

import html
import re
from urllib.parse import urljoin, urlsplit

from features.github_monitor.client import FILES

_CODE = re.compile(r"(^(?:```|~~~).*?^(?:```|~~~)[ \t]*$|`[^`\n]+`)", re.M | re.S)
_DEFINITION = re.compile(r"^[ ]{0,3}\[([^\]\n]+)\]:[ \t]*<?(\S+?)>?(?:[ \t]+[\"'(].*)?$", re.M)
_TAGS = ("a|abbr|b|big|blockquote|center|dd|del|details|div|dl|dt|em|figcaption|figure|font|footer|header|hr|i|iframe|ins|kbd|li|mark|nav|ol|"
         "p|picture|pre|q|s|samp|script|section|small|source|span|strong|style|sub|summary|sup|table|tbody|td|tfoot|th|thead|tr|tt|u|ul|video")


def _attribute(tag: str, name: str) -> str:
    match = re.search(rf"\b{name}\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))", tag, re.I)
    return html.unescape(next((g for g in match.groups() if g), "")).strip() if match else ""


def _address(target: str, base: str) -> str:
    """A full web address, "#part" inside the text, or "" for anything a browser could run."""
    target = target.strip().strip("<>")
    if target.startswith("#"):
        return target
    full = urljoin(base, target.lstrip("/") if not target.startswith("//") else target)
    return full.replace(" ", "%20").replace("(", "%28").replace(")", "%29") if urlsplit(full).scheme in ("http", "https") else ""


def _image(match: re.Match) -> str:
    """An HTML picture as Markdown. Its width is kept as "#w=120" behind the address, which the portal's renderer reads."""
    width = re.match(r"\d+(?!\d*%)", _attribute(match[0], "width"))
    alt = re.sub(r"[\[\]\n]", " ", _attribute(match[0], "alt"))
    return f"![{alt}]({_attribute(match[0], 'src')}{f'#w={width[0]}' if width else ''})"


def _heading(match: re.Match) -> str:
    """An HTML heading as Markdown. One that holds only a picture, such as a logo, stays a picture: headings show only words."""
    inner = " ".join(match[2].split())
    if re.fullmatch(r"(?:<a\b[^>]*>)?\s*(?:<picture\b.*?>|<source\b[^>]*>|\s)*!\[[^\]]*\]\([^)]*\)\s*(?:</picture>\s*)?(?:</a>)?", inner, re.I):
        return f"\n\n{inner}\n\n"
    return f"\n\n{'#' * int(match[1])} {inner}\n\n"


def _prose(text: str, defined: dict[str, str], links: str, images: str) -> str:
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = _DEFINITION.sub("", text)
    # Indented text inside HTML is not code
    text = re.sub(r"<(p|div|center|h[1-6]|table|ul|ol|details)\b[^>]*>.*?</\1>", lambda m: re.sub(r"\n[ \t]+", "\n", m[0]), text, flags=re.I | re.S)
    text = re.sub(rf"^[ \t]+(?=</?(?:{_TAGS}|img|br)\b)", "", text, flags=re.M | re.I)
    text = re.sub(r"<img\b[^>]*>", _image, text, flags=re.I)
    text = re.sub(r"<(script|style)\b.*?</\1>", "", text, flags=re.I | re.S)
    text = re.sub(r"<h([1-6])\b[^>]*>(.*?)</h\1>", _heading, text, flags=re.I | re.S)
    text = re.sub(r"(<a\b[^>]*>)(.*?)</a>", lambda m: f"[{' '.join(m[2].split())}]({_attribute(m[1], 'href')})" if _attribute(m[1], "href") else m[2],
                  text, flags=re.I | re.S)
    text = re.sub(r"</(?:p|div|li|tr|summary)>", "\n\n", text, flags=re.I)
    text = re.sub(rf"</?(?:{_TAGS})\b[^>]*>", "", text, flags=re.I)
    # A picture inside a link (<a><picture>…</picture></a>) leaves spaces that stop it from being read as a linked picture
    text = re.sub(r"\[\s+(!\[[^\]\n]*\]\([^)\s]*\))\s*\]\(|\[(!\[[^\]\n]*\]\([^)\s]*\))\s+\]\(", lambda m: f"[{m[1] or m[2]}](", text)
    # [text][name] and [name][] use an address written elsewhere in the file
    text = re.sub(r"\[((?:!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])|[^\[\]])+)\]\[([^\]]*)\]",
                  lambda m: f"[{m[1]}]({defined[(m[2] or m[1]).lower()]})" if (m[2] or m[1]).lower() in defined else m[0], text)
    text = re.sub(r"!\[([^\]]*)\]\[([^\]]*)\]", lambda m: f"![{m[1]}]({defined.get((m[2] or m[1]).lower(), '')})", text)

    def absolute(match: re.Match) -> str:
        target = re.split(r"\s+[\"']", match[1].strip())[0]
        return f"]({_address(target, links)})"

    def picture(match: re.Match) -> str:
        address = _address(re.split(r"\s+[\"']", match[2].strip())[0], images)
        return f"![{match[1]}]({address})" if address.startswith("http") else match[1]

    text = re.sub(r"!\[([^\]]*)\]\(([^)]*)\)", picture, text)
    text = re.sub(r"\]\(([^()\s]*(?:\([^()]*\))?[^()]*)\)", absolute, text)
    text = re.sub(r"\[([^\[\]]*)\]\(\)", r"\1", text)  # an address that was refused leaves only its words
    text = re.sub(r"(?<![\w(\[\"'=/])(https?://[^\s<>()\[\]`\"']+[^\s<>()\[\]`\"'.,;:!?*_])", r"[\1](\1)", text)
    return html.unescape(re.sub(r"\n{3,}", "\n\n", text))


_ITEM = re.compile(r"^(\s*)([-*+]|\d+[.)])\s+(.*)$")
_RULE = re.compile(r"^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$")


def layout(text: str) -> str:
    """One line for each paragraph, list item, quote and table row, which is how the portal's Markdown parser reads them.

    READMEs are often wrapped at 80 letters, so without this every line would become a paragraph of its own.
    """
    lines = text.expandtabs(4).splitlines()
    out: list[str] = []
    held: list[str] = []  # the paragraph, item or quote that is being put together
    indents: list[int] = []  # how far the open list levels are indented

    def flush() -> None:
        if held:
            out.append("".join(held).rstrip())
            held.clear()

    def hold(line: str) -> None:
        hard = line.endswith("  ") or line.endswith("\\")
        joint = "" if not held or held[-1].endswith(("<br>", " ")) else " "
        held.append(joint + line.strip().rstrip("\\") + ("<br>" if hard else ""))

    def end() -> None:
        while held and held[-1].endswith("<br>"):
            held[-1] = held[-1][:-4]
        flush()

    i = 0
    while i < len(lines):
        line = lines[i]
        plain = line.strip()
        fence = re.match(r"\s*(`{3,}|~{3,})\s*(.*)$", line)
        if fence:
            end()
            body, margin = [], len(line) - len(line.lstrip())
            i += 1
            while i < len(lines) and not re.match(rf"\s*{re.escape(fence[1][0])}{{{len(fence[1])},}}\s*$", lines[i]):
                body.append(lines[i][min(margin, len(lines[i]) - len(lines[i].lstrip())):])
                i += 1
            # A line that starts with ``` inside longer fences would end the block too early
            out.extend(["```" + (fence[2].split() or [""])[0].strip("{}."), *(b.replace("```", "\u200b```") for b in body), "```"])
        elif not plain:
            end()
            out.append("")
        elif line.startswith("    ") and not held and not indents:  # code that is only indented
            body = []
            while i < len(lines) and (lines[i].startswith("    ") or not lines[i].strip()):
                body.append(lines[i][4:])
                i += 1
            out.extend(["```", *"\n".join(body).rstrip().splitlines(), "```"])
            continue
        elif re.match(r"#{1,6}\s", plain):
            end()
            indents.clear()
            out.append(re.sub(r"\s+#+$", "", plain))
        elif held and re.fullmatch(r"=+|-{2,}", plain) and not _ITEM.match(held[0]):
            title = "".join(held).replace("<br>", " ")
            held.clear()
            out.append(f"{'#' if plain[0] == '=' else '##'} {title}")
        elif "|" in line and i + 1 < len(lines) and "|" in lines[i + 1] and _RULE.match(lines[i + 1]):
            end()
            while i < len(lines) and "|" in lines[i]:
                row = lines[i].strip().replace("\\|", "\u2502")
                out.append(f"|{row.removeprefix('|').removesuffix('|')}|")
                i += 1
            out.append("")
            continue
        elif plain.startswith(">"):
            end()
            kind = ""
            while i < len(lines) and lines[i].strip().startswith(">"):
                said = re.sub(r"^(?:>\s?)+", "", lines[i].strip())
                mark = re.match(r"\[!(\w+)\]\s*", said)
                if mark:
                    kind, said = f"[!{mark[1].upper()}] ", said[mark.end():]
                item = _ITEM.match(said)
                if (not said.strip() or item) and held:
                    held[0] = f"> {kind}{held[0]}"
                    end()
                if said.strip():
                    hold(f"• {item[3]}" if item else said)
                i += 1
            if held:
                held[0] = f"> {kind}{held[0]}"
                end()
            continue
        elif re.fullmatch(r"(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,}", plain):
            end()
            indents.clear()
            out.append("---")
        elif _ITEM.match(line):
            end()
            space, sign, said = _ITEM.match(line).groups()
            while indents and len(space) < indents[-1]:
                indents.pop()
            if not indents or len(space) >= indents[-1] + 2:
                indents.append(len(space))
            held.append(f"{'  ' * (len(indents) - 1)}{sign if sign[0].isdigit() else '-'} ")
            hold(said)
        else:
            if not held and not line.startswith(" "):
                indents.clear()
            hold(line)
        i += 1
    end()
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()


def tidy(text: str, full_name: str, branch: str) -> str:
    branch = branch or "HEAD"
    links, images = f"https://github.com/{full_name}/blob/{branch}/", f"{FILES}/{full_name}/{branch}/"
    defined = {m[1].lower(): m[2] for m in _DEFINITION.finditer(text)}
    parts = _CODE.split(text)
    return "".join(part if i % 2 else _prose(part, defined, links, images) for i, part in enumerate(parts)).strip()
