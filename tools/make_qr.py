"""Make the table QR codes and printable table tents.

  py -P tools/make_qr.py            -> docs/qr/table-N.svg + .png (reads tables/keys from docs/js/core.js)
  py -P tools/make_qr.py --print    -> also Elementa_Table_QR_Codes.pdf + qr-cards/Table-N.png, and the Leaf Club
                                       poster + table cards: Elementa_Leaf_Club_QR.pdf + qr-cards/Leaf-Club-*.png
                                       (needs the preview server on http://localhost:4491 and system Chrome)
  Also makes docs/qr/loyalty.svg + .png (the Leaf Club loyalty QR -> BASE + loyalty.html).
"""
import re
import sys
from pathlib import Path

import segno

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
BASE = "https://zeus-shourya.github.io/elementa-order/"   # change when moving to order.elementafarms.com
INK = "#211A16"


def tables():
    src = (DOCS / "js" / "core.js").read_text(encoding="utf-8")
    return [(int(i), n, a, k) for i, n, a, k in re.findall(r"\{ id: (\d+), name: '([^']+)', area: '([^']+)', key: '([a-z0-9]+)' \}", src)]


def make_codes():
    out = DOCS / "qr"
    out.mkdir(exist_ok=True)
    for tid, name, area, key in tables():
        url = f"{BASE}?t={tid}&k={key}"
        q = segno.make(url, error="q", micro=False)
        q.save(out / f"table-{tid}.svg", scale=10, border=2, dark=INK, light="#ffffff")
        q.save(out / f"table-{tid}.png", scale=24, border=3, dark=INK, light="#ffffff")
        print(f"{name:8s} {area:13s} {url}  (version {q.version})")
    url = f"{BASE}loyalty.html"
    q = segno.make(url, error="q", micro=False)
    q.save(out / "loyalty.svg", scale=10, border=2, dark=INK, light="#ffffff")
    q.save(out / "loyalty.png", scale=24, border=3, dark=INK, light="#ffffff")
    print(f"Leaf Club              {url}  (version {q.version})")


def print_tents():
    from playwright.sync_api import sync_playwright
    cards = ROOT / "qr-cards"
    cards.mkdir(exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        pg = b.new_page(viewport={"width": 900, "height": 1200}, device_scale_factor=3)
        pg.goto("http://localhost:4491/tables.html", wait_until="networkidle")
        pg.evaluate("document.fonts.ready")
        pg.wait_for_timeout(800)
        for i, el in enumerate(pg.query_selector_all(".tent"), start=1):
            el.screenshot(path=str(cards / f"Table-{i}.png"))
        pg.emulate_media(media="print")
        pg.pdf(path=str(ROOT / "Elementa_Table_QR_Codes.pdf"), format="A4", print_background=True, prefer_css_page_size=True)
        pg.emulate_media(media="screen")
        pg.goto("http://localhost:4491/loyalty-qr.html", wait_until="networkidle")
        pg.evaluate("document.fonts.ready")
        pg.wait_for_timeout(800)
        pg.query_selector("#poster").screenshot(path=str(cards / "Leaf-Club-Poster.png"))
        pg.query_selector(".tc").screenshot(path=str(cards / "Leaf-Club-Table-Card.png"))
        pg.emulate_media(media="print")
        pg.pdf(path=str(ROOT / "Elementa_Leaf_Club_QR.pdf"), format="A4", print_background=True, prefer_css_page_size=True)
        b.close()
    print("tents ->", ROOT / "Elementa_Table_QR_Codes.pdf", "+", ROOT / "Elementa_Leaf_Club_QR.pdf", "and", cards)


if __name__ == "__main__":
    make_codes()
    if "--print" in sys.argv:
        print_tents()
