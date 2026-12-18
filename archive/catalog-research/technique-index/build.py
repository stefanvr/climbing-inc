#!/usr/bin/env python3
"""Build index.html from template.html and entries.json."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent

LIGHT = """
  color-scheme: light;
  --bg: #f3f6f8; --paper: #ffffff; --ink: #202a35; --muted: #5b6b7a; --line: #d9e1e8;
  --blue: #eaf2fb; --green: #eaf5ef; --amber: #fff4df;
  --tag-bg: #edf1f4; --tag-ink: #344555; --link: #245d8c; --callout-line: #527fa7;
  --head-bg: #172b3b; --head-ink: #ffffff; --head-muted: #d5e0e8;
  --focus: #1a6fd1; --input-line: #9fb0bf; --green-line: #2f8a5b;
  --badge-s-bg: #dff1e6; --badge-s-ink: #1d5c3a; --badge-i-bg: #fbe9c9; --badge-i-ink: #6f4300;
  --chip-on-bg: #172b3b; --chip-on-ink: #ffffff; --new-bg: #fff4df; --new-ink: #7a4b00;
"""

DARK = """
  color-scheme: dark;
  --bg: #0f161d; --paper: #17212b; --ink: #e4ebf1; --muted: #9bacbb; --line: #2c3a47;
  --blue: #16293b; --green: #15302a; --amber: #3a2e14;
  --tag-bg: #243241; --tag-ink: #c9d6e2; --link: #8ec1ee; --callout-line: #5f93c2;
  --head-bg: #1c3347; --head-ink: #f2f6f9; --head-muted: #b9c9d6;
  --focus: #6fb2f5; --input-line: #4a5d70; --green-line: #4fb584;
  --badge-s-bg: #1c3a2a; --badge-s-ink: #a6e0bf; --badge-i-bg: #473412; --badge-i-ink: #f3cf8a;
  --chip-on-bg: #d5e4f1; --chip-on-ink: #0f161d; --new-bg: #3a2e14; --new-ink: #f3cf8a;
"""


def main():
    data = json.loads((HERE / "entries.json").read_text(encoding="utf-8"))
    cards = json.loads((HERE / "cards.json").read_text(encoding="utf-8"))
    blob = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    cblob = json.dumps(cards, ensure_ascii=False).replace("</", "<\\/")
    page = (HERE / "template.html").read_text(encoding="utf-8")
    page = page.replace("__LIGHT__", LIGHT).replace("__DARK__", DARK).replace("__DATA__", blob).replace("__CARDS__", cblob)
    (HERE / "index.html").write_text(page, encoding="utf-8")
    print("index.html written,", len(page), "bytes")


main()
