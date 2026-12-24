"""Tests for instant local desktop commands (no LLM calls)."""

from __future__ import annotations

from features.assistant.instant_commands import is_browser, match_instant


def test_scroll_and_repeat():
    down = match_instant("scroll down 4")
    assert down and down.kind == "scroll" and down.dy == -4

    up = match_instant("Hey Soul, scroll up a little please")
    assert up and up.kind == "scroll" and up.dy == 2

    half = match_instant("scroll down half a page")
    assert half and half.kind == "scroll" and half.dy < 0

    again = match_instant("again", last_scroll=(10.0, 0, -6), now=15.0)
    assert again and again.kind == "scroll" and again.dy == -6

    more = match_instant("a little more", last_scroll=(10.0, 0, -6), now=15.0)
    assert more and more.kind == "scroll" and more.dy == -3

    expired = match_instant("again", last_scroll=(10.0, 0, -6), now=30.0)
    assert expired is None


def test_tabs_zoom_keys_and_clicks():
    assert match_instant("next tab").key == "ctrl+tab"
    assert match_instant("previous tab").key == "ctrl+shift+tab"
    assert match_instant("zoom in").key == "ctrl+="
    assert match_instant("zoom out").key == "ctrl+-"
    assert match_instant("press ctrl+l").key == "ctrl+l"
    assert match_instant("press banana") is None
    assert match_instant("click").kind == "click"
    assert match_instant("double click").kind == "double_click"
    assert match_instant("right click here").kind == "right_click"


def test_browser_only_shortcuts():
    assert is_browser("chrome.exe")
    assert is_browser("msedge.exe")
    assert not is_browser("notepad.exe")

    assert match_instant("new tab", app="chrome.exe").key == "ctrl+t"
    assert match_instant("reload", app="chrome.exe").key == "ctrl+r"
    assert match_instant("go back", app="msedge.exe").key == "alt+left"
    assert match_instant("new tab", app="notepad.exe") is None
    assert match_instant("find", app="notepad.exe") is None
    assert match_instant("undo", app="notepad.exe").key == "ctrl+z"
