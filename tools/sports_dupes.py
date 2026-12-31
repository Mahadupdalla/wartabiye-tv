#!/usr/bin/env python3
"""Same-event check for sports stories (used by tools/sports_gate.py).

Compares each sports story written in this run (new or changed data/news files,
not yet committed) with the sports stories of the last three days (file dates). Two stories
are a likely duplicate result when their titles share the same score and two
names (the gate fails on these). Titles that share three names without a score
are printed as CHECK lines only: they are often different stories about the
same match or player, so read both and skip the new one only if it is the
same event.
File names (slugs) are compared too: five shared words in two slugs is a
DUPLICATE? (the 09:18 run of 31 December 2026 wrote the André Luiz medical at
Napoli again although the 29 December story had it), four is a CHECK line.
PR 544 asked runs to grep for this by hand; the 14:18 run of 30 December 2026 still wrote Benfica 3-1
Sporting a second time, so the gate now checks it itself.

Usage: python3 tools/sports_dupes.py [--not-dup data/news/<file>.json ...]
Prints one "DUPLICATE?" line per suspect result pair and one "CHECK" line per
pair that shares three names, or "no duplicates".
Exit code 1 only when a DUPLICATE? pair is found.
"""
import argparse
import datetime as dt
import glob
import json
import os
import re
import subprocess

STOP = {
    # common words in titles that are not names
    "Premier", "League", "Liga", "Serie", "Champions", "Europa", "Conference", "Cup",
    "Copa", "Ligue", "Bundesliga", "Championship", "FIFA", "UEFA", "CAF", "NBA", "NFL",
    "Kenya", "England", "Spain", "Italy", "France", "Germany", "Saudi", "Afrika", "Africa",
    "January", "February", "March", "April", "May", "June", "July", "August",
    "September", "October", "November", "December", "Janaayo", "Diseembar",
    "Xan", "Rasmi", "Natiijo", "Kulanka", "Kooxda", "Tababare", "Tababaraha",
    "With", "From", "After", "Derby", "Lisbon", "London", "Madrid", "Milan",
}
SCORE = re.compile(r"\b(\d{1,2})\s*[-–]\s*(\d{1,2})\b")
NAME = re.compile(r"\b[A-ZÀ-Ý][\wÀ-ÿ'’]{2,}")


SLUG_STOP = {
    "kadib", "kahor", "cusub", "rasmi", "heshiis", "kulanka", "kooxda", "premier",
    "league", "december", "january", "tababare", "natiijo", "guul", "gool", "laba",
}


def slug_words(path):
    s = os.path.basename(path)[11:-5]  # drop "YYYY-MM-DD-" and ".json"
    return {w for w in s.split("-") if len(w) >= 4 and not w.isdigit() and w not in SLUG_STOP}


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
    except Exception:
        return None
    if d.get("section") != "sports":
        return None
    t = d.get("title") or ""
    return {
        "path": path,
        "title": t,
        "scores": {m.group(1) + "-" + m.group(2) for m in SCORE.finditer(t)},
        "names": {n for n in NAME.findall(t) if n not in STOP},
        "slug": slug_words(path),
    }


def changed_files():
    out = subprocess.run(["git", "status", "--porcelain", "--", "data/news"],
                         capture_output=True, text=True).stdout
    files = []
    for line in out.splitlines():
        p = line[3:].strip()
        if " -> " in p:
            p = p.split(" -> ", 1)[1]
        if p.endswith(".json") and os.path.exists(p):
            files.append(p)
    return files


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--not-dup", action="append", default=[],
                    help="a new file you checked and that has real new facts")
    ap.add_argument("--files", nargs="*", help="new files to check (default: uncommitted data/news files)")
    a = ap.parse_args()
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3)))
    days = [now.date() - dt.timedelta(days=i) for i in range(3)]  # file names carry the day the story was first seen
    pool = []
    for day in days:
        pool += glob.glob(f"data/news/{day.isoformat()}-*.json")
    new = a.files if a.files is not None else changed_files()
    new = [p for p in new if p not in a.not_dup]
    found = 0
    checks = 0
    for p in new:
        n = load(p)
        if not n:
            continue
        for q in pool:
            if os.path.abspath(q) == os.path.abspath(p):
                continue
            o = load(q)
            if not o:
                continue
            shared = n["names"] & o["names"]
            same_score = n["scores"] & o["scores"]
            slug = n["slug"] & o["slug"]
            if len(slug) >= 5:
                found += 1
                print(f"DUPLICATE? {p} looks like {q} (file names share {', '.join(sorted(slug))}): "
                      f"\"{n['title']}\" / \"{o['title']}\"")
            elif same_score and len(shared) >= 2:
                found += 1
                print(f"DUPLICATE? {p} looks like {q} (shared {', '.join(sorted(shared))}, "
                      f"score {', '.join(sorted(same_score))}): "
                      f"\"{n['title']}\" / \"{o['title']}\"")
            elif len(shared) >= 3 or len(slug) >= 4:
                shared = {w.lower() for w in shared} | slug
                checks += 1
                print(f"CHECK {p} and {q} share {', '.join(sorted(shared))}: "
                      f"\"{n['title']}\" / \"{o['title']}\" (same event? then delete the new file)")
    if not found and not checks:
        print("no duplicates")
    return 1 if found else 0


if __name__ == "__main__":
    raise SystemExit(main())
