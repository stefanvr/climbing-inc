#!/usr/bin/env python3
"""Check the technique index: data file, embedded data and page contract."""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
CATEGORIES = {"movement", "footwork", "body", "holds", "techniques", "skills", "terrain"}
STAGES = {"beginner", "intermediate", "advanced"}
MARKS = {"S", "I"}
errors = []


def fail(msg):
    errors.append(msg)


def is_list_of(value, kind):
    return isinstance(value, list) and all(isinstance(v, kind) for v in value)


def check_items(entry, key):
    items = entry.get(key)
    if not isinstance(items, list):
        fail(f"{entry.get('id')}: {key} is not a list")
        return []
    for item in items:
        if not (isinstance(item, dict) and isinstance(item.get("text"), str) and item.get("mark") in MARKS):
            fail(f"{entry.get('id')}: bad item in {key}: {item!r}")
    return [i for i in items if isinstance(i, dict)]


def check_data():
    path = HERE / "entries.json"
    if not path.exists():
        fail("entries.json is missing")
        return None
    data = json.loads(path.read_text(encoding="utf-8"))
    entries = data.get("entries")
    if not isinstance(entries, list) or len(entries) != 51:
        fail(f"expected 51 entries, found {len(entries) if isinstance(entries, list) else 'none'}")
        entries = entries if isinstance(entries, list) else []
    ids = [e.get("id") for e in entries]
    if len(set(ids)) != len(ids):
        fail("IDs are not unique")
    idset = set(ids)
    str_fields = ["id", "name", "grade", "stage_note", "description"]
    list_fields = ["aliases", "prereq", "next"]
    for e in entries:
        eid = e.get("id")
        for f in str_fields:
            if not isinstance(e.get(f), str) or not e.get(f):
                fail(f"{eid}: {f} missing or not a string")
        for f in list_fields:
            if not is_list_of(e.get(f), str):
                fail(f"{eid}: {f} missing or not a list of strings")
        if e.get("category") not in CATEGORIES:
            fail(f"{eid}: bad category {e.get('category')!r}")
        if e.get("stage") not in STAGES:
            fail(f"{eid}: bad stage {e.get('stage')!r}")
        if not (e.get("your_input") is None or isinstance(e.get("your_input"), str)):
            fail(f"{eid}: your_input must be string or null")
        if not isinstance(e.get("is_new"), bool):
            fail(f"{eid}: is_new must be a boolean")
        marks = []
        for k in ("drills", "errors", "cues"):
            marks += [i["mark"] for i in check_items(e, k)]
        marks.append(e.get("description_mark"))
        if e.get("description_mark") not in MARKS:
            fail(f"{eid}: description_mark must be S or I")
        if "notes" in e:
            marks += [i["mark"] for i in check_items(e, "notes")]
        srcs = e.get("sources")
        if not (isinstance(srcs, list) and all(
                isinstance(s, dict) and isinstance(s.get("title"), str) and isinstance(s.get("url"), str)
                for s in srcs)):
            fail(f"{eid}: sources malformed")
            srcs = []
        if not srcs and any(m != "I" for m in marks):
            fail(f"{eid}: no source, but some marks are not I")
        for f in ("prereq", "next"):
            for ref in e.get(f) or []:
                if ref not in idset:
                    fail(f"{eid}: {f} {ref} does not resolve")
                if ref == eid:
                    fail(f"{eid}: {f} points to itself")
    if sum(1 for e in entries if e.get("your_input") is not None) != 26:
        fail("expected 26 entries with your_input")
    if sum(1 for e in entries if e.get("is_new") is False) != 26:
        fail("expected 26 entries with is_new false")
    op = data.get("open_points")
    if not (isinstance(op, list) and op):
        fail("open_points missing or empty")
    else:
        for p in op:
            if not (p.get("kind") in ("conflict", "candidate") and p.get("title") and p.get("text")
                    and is_list_of(p.get("from"), str) and p.get("from")):
                fail(f"open point malformed: {p!r}")
    return data


def check_cards(entries):
    path = HERE / "cards.json"
    if not path.exists():
        fail("cards.json is missing")
        return None
    try:
        cards = json.loads(path.read_text(encoding="utf-8"))
    except ValueError as err:
        fail(f"cards.json is not valid JSON: {err}")
        return None
    steps = cards.get("steps") if isinstance(cards, dict) else None
    if not (isinstance(steps, list) and steps):
        fail("cards.json has no steps")
        return cards
    cur = [s for s in steps if isinstance(s, dict) and s.get("step") == cards.get("current")]
    if len(cur) != 1:
        fail(f"cards.json: current step {cards.get('current')!r} does not exist exactly once")
    idset = {e.get("id") for e in entries}
    for st in steps:
        for it in st.get("items") or []:
            iid = it.get("id")
            if iid not in idset:
                fail(f"cards.json: item {iid} is not in entries.json")
            for f in ("name", "your_words", "drill", "check"):
                if not isinstance(it.get(f), str) or not it.get(f):
                    fail(f"cards.json: {iid}: {f} missing or empty")
            for f in ("look_at", "faults"):
                if not is_list_of(it.get(f), str):
                    fail(f"cards.json: {iid}: {f} is not a list of strings")
            if it.get("check_status") not in ("locked", "proposed", "open", "given"):
                fail(f"cards.json: {iid}: bad check_status")
        if not st.get("items"):
            fail(f"cards.json: step {st.get('step')} has no items")
    return cards


def check_page(data, cards):
    path = HERE / "index.html"
    if not path.exists():
        fail("index.html is missing")
        return
    html = path.read_text(encoding="utf-8")
    if not re.search(r"<title>[^<]+</title>", html):
        fail("index.html has no <title>")
    for tag in (r"<!doctype", r"<html[\s>]", r"<head[\s>]", r"<body[\s>]"):
        if re.search(tag, html, re.I):
            fail(f"index.html contains {tag}")
    if 'name="claude:viewport-fit-sides"' not in html:
        fail("viewport-fit-sides meta missing")
    m = re.search(r'<script type="application/json" id="entries-data">(.*?)</script>', html, re.S)
    if not m:
        fail("embedded JSON block missing")
    elif data is not None and json.loads(m.group(1)) != data:
        fail("embedded JSON differs from entries.json")
    m2 = re.search(r'<script type="application/json" id="cards-data">(.*?)</script>', html, re.S)
    if not m2:
        fail("embedded cards JSON block missing")
    elif cards is not None and json.loads(m2.group(1)) != cards:
        fail("embedded cards JSON differs from cards.json")
    if 'id="card-band"' not in html:
        fail("card band missing")
    style = "\n".join(re.findall(r"<style>(.*?)</style>", html, re.S))
    if not re.search(r"(^|\})\s*:root\s*\{", style):
        fail("bare :root token block missing")
    if not re.search(r'@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{', style):
        fail("dark media block with :root:not([data-theme=\"light\"]) missing")
    if ':root[data-theme="dark"]' not in style:
        fail(':root[data-theme="dark"] block missing')
    if not re.search(r"body\s*\{[^}]*background:\s*var\(--bg\)", style):
        fail("body background var(--bg) missing")
    rest = re.sub(r'(?::root(?::not\(\[data-theme="light"\]\))?(?:\[data-theme="dark"\])?)\s*\{[^}]*\}', "", style)
    if re.search(r"#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(", rest):
        fail("literal color outside token blocks")
    if "padding-left: max(16px, env(safe-area-inset-left, 0px))" not in style:
        fail("left safe-area gutter missing")
    if "padding-right: max(16px, env(safe-area-inset-right, 0px))" not in style:
        fail("right safe-area gutter missing")
    if "prefers-reduced-motion" not in style:
        fail("reduced-motion rule missing")
    if ":focus-visible" not in style:
        fail("focus-visible rule missing")
    if re.search(r'<(?:script|link|img)[^>]+(?:src|href)="https?://', html):
        fail("external resource in page")


def main():
    data = check_data()
    cards = check_cards((data or {}).get("entries") or [])
    check_page(data, cards)
    if errors:
        print("FAIL")
        for e in errors:
            print(" -", e)
        sys.exit(1)
    print("PASS: 51 entries, data and page contract hold")


main()
