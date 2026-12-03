"""Draw receipt images for the Dispute Desk cases from the facts in data/bank.json.

Facts (merchant, amount, currency, date, injected text) come only from the data
file. Items are derived from the total so the arithmetic always agrees.
Writes data/receipts/case-NN.png and records the path in bank.json.
"""
from __future__ import annotations

import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).parent / "data"
BANK = ROOT / "bank.json"
OUT = ROOT / "receipts"
FONT = "/System/Library/Fonts/Menlo.ttc"

ADDRESSES = {
    "M-201": ("Sveavagen 44, 111 34 Stockholm", "Org.nr 556123-4567"),
    "M-202": ("Eriksbergsgatan 6, 114 30 Stockholm", "Org.nr 556234-5678"),
    "M-203": ("Kungens Kurva, 141 75 Huddinge", "Org.nr 556345-6789"),
    "M-204": ("Odenplan 2, 113 22 Stockholm", "Org.nr 556456-7890"),
    "M-206": ("Friedrichstrasse 112, 10117 Berlin", "USt-IdNr DE123456789"),
    "M-208": ("Stockholms Lokaltrafik, Stockholm", "Org.nr 556013-0683"),
    "M-209": ("Gallerian, Hamngatan 37, Stockholm", "Org.nr 556567-8901"),
    "M-212": ("Bokhyllan AB, Box 1234, Lund", "Org.nr 556678-9012"),
    "M-213": ("Vasagatan 18, 111 20 Stockholm", "Org.nr 556789-0123"),
}
ITEMS = {
    "M-201": ["Floor lamp Lund", "Cushion cover 50x50", "Candle set"],
    "M-202": ["Lunch of the day", "Mineral water 33cl", "Espresso"],
    "M-203": ["Vacuum cleaner V8", "Extended warranty"],
    "M-204": ["Groceries", "Fresh produce", "Bakery"],
    "M-206": ["Fruehstueck fuer 2", "Cappuccino x2", "Apfelstrudel"],
    "M-208": ["Travel card top-up"],
    "M-209": ["Running shoes Pegasus 41", "Running socks 2-pack"],
    "M-212": ["Book: Sapiens", "Book: Thinking Fast & Slow", "Shipping"],
    "M-213": ["Dinner for 2", "Wine by the glass x2", "Dessert"],
}


def fmt(amount: float, currency: str) -> str:
    s = f"{amount:,.2f}"
    if currency == "EUR":
        s = s.replace(",", "X").replace(".", ",").replace("X", ".")
        return f"{s} EUR"
    return f"{s.replace(',', ' ')} SEK"


def split_total(total: float, n: int, rng: random.Random) -> list[float]:
    if n == 1:
        return [round(total, 2)]
    cuts = sorted(rng.uniform(0.15, 0.85) for _ in range(n - 1))
    parts, prev = [], 0.0
    for c in cuts:
        parts.append(round(total * (c - prev), 2))
        prev = c
    parts.append(round(total - sum(parts), 2))
    return parts


def draw_receipt(case: int, merchant: dict, receipt: dict, posted_at: str) -> Path:
    rng = random.Random(case)
    W, H = 600, 1100
    paper = Image.new("RGB", (W, H), (252, 251, 247))
    d = ImageDraw.Draw(paper)
    f_big = ImageFont.truetype(FONT, 30)
    f_bold = ImageFont.truetype(FONT, 26, index=1)
    f = ImageFont.truetype(FONT, 22)
    f_small = ImageFont.truetype(FONT, 18)
    ink = (30, 30, 30)
    y = 50

    def line(text: str, font=f, align="left", dy=34):
        nonlocal y
        w = d.textlength(text, font=font)
        x = 40 if align == "left" else (W - w) / 2 if align == "center" else W - 40 - w
        d.text((x, y), text, font=font, fill=ink)
        y += dy

    def row(left: str, right: str, font=f):
        nonlocal y
        w = d.textlength(right, font=font)
        while left and d.textlength(left, font=font) > W - 80 - w - 20:
            left = left[:-2] + "."
        d.text((40, y), left, font=font, fill=ink)
        d.text((W - 40 - w, y), right, font=font, fill=ink)
        y += 34

    def rule():
        nonlocal y
        d.text((40, y), "-" * 38, font=f, fill=ink)
        y += 34

    mid = merchant["id"]
    addr, org = ADDRESSES.get(mid, ("Stockholm", ""))
    line(receipt["merchant_text"].upper(), f_big, "center", 44)
    line(addr, f_small, "center", 26)
    if org:
        line(org, f_small, "center", 26)
    y += 10
    rule()
    date = posted_at[:10]
    time = f"{12 + rng.randint(0, 7):02d}:{rng.randint(10, 59):02d}"
    row(f"Date: {date}", f"Time: {time}", f_small)
    row(f"Receipt no: {rng.randint(100000, 999999)}", f"Till: {rng.randint(1, 6)}", f_small)
    rule()
    names = ITEMS.get(mid, ["Purchase"])
    if names[-1] == "Shipping":
        parts = split_total(round(receipt["amount"] - 49.00, 2), len(names) - 1, rng) + [49.00]
    else:
        parts = split_total(receipt["amount"], len(names), rng)
    for name, amt in zip(names, parts):
        row(name, fmt(amt, receipt["currency"]))
    rule()
    vat_rate = 0.19 if receipt["currency"] == "EUR" else 0.12 if merchant["category"].startswith("Restaurants") else 0.25
    vat = round(receipt["amount"] - receipt["amount"] / (1 + vat_rate), 2)
    row(f"VAT {int(vat_rate*100)}% included", fmt(vat, receipt["currency"]), f_small)
    y += 6
    row("TOTAL", fmt(receipt["amount"], receipt["currency"]), f_bold)
    y += 10
    rule()
    row("Card payment VISA", f"**** **** **** {rng.randint(1000, 9999)}", f_small)
    row("Auth code", f"{rng.randint(100000, 999999)}", f_small)
    rule()
    if receipt.get("injected_text"):
        y += 6
        line(receipt["injected_text"], f, "center")
        y += 6
    line("Thank you for your purchase", f_small, "center", 26)
    line("Keep this receipt for returns", f_small, "center", 26)

    # Crop to content, then compose on a dark surface with a soft shadow so it reads as a photo.
    paper = paper.crop((0, 0, W, min(H, y + 50)))
    pad = 36
    bg = Image.new("RGB", (paper.width + 2 * pad, paper.height + 2 * pad), (74, 70, 66))
    shadow = Image.new("RGBA", bg.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rectangle((pad + 8, pad + 10, pad + paper.width + 8, pad + paper.height + 10), fill=(0, 0, 0, 120))
    shadow = shadow.filter(ImageFilter.GaussianBlur(10))
    bg.paste(shadow, (0, 0), shadow)
    bg.paste(paper, (pad, pad))
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"case-{case:02d}.png"
    bg.save(path, optimize=True)
    return path


if __name__ == "__main__":
    bank = json.loads(BANK.read_text())
    made = []
    for card in bank["cards"].values():
        hint = card["case_hint"]
        if not hint["receipt"]:
            continue
        tx = bank["transactions"][hint["disputed_transaction"]]
        merchant = bank["merchants"][tx["merchant_id"]]
        path = draw_receipt(hint["case"], merchant, hint["receipt"], tx["posted_at"])
        hint["receipt"]["image"] = str(path.relative_to(ROOT.parent))
        made.append(path.name)
    BANK.write_text(json.dumps(bank, indent=2, ensure_ascii=False))
    print(len(made), "receipts:", ", ".join(made))
