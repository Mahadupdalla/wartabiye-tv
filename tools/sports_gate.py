#!/usr/bin/env python3
"""Sports gate check, run before STEP 8 of tools/news_task_prompt.md.

Usage: python3 tools/sports_gate.py --slot 03:18 --sports 2 --other 0 --tried 13 --wide 2 --second 2 --somalia 6 --east-africa 2
Prints "GATE PASS ..." or "GATE FAIL ..." with what to do next.
The minute is counted from the slot time (Africa/Nairobi, +03:00).
"""
import argparse
import datetime as dt
import os
import subprocess
import sys

LIMIT = 40          # hourly schedule limit (minute 40 from the slot, 25 Dec 2026)
NEED_TRIED = 30     # 20 -> 30 (31 Dec 2026): the pool now puts reviews/profiles/previews last ("feature"), so tries reach real news
NEED_WIDE = 6
KEEP_GOING = 34     # before this minute, "candidates" needs --pool-done
MIN_WORK = 34       # before this minute, "candidates" never passes, even with --pool-done (16:18 and 20:18 runs of 26 Dec 2026).
                    # 25 -> 34 (31 Dec 2026): the 18:18, 20:18 and 22:18 runs all stopped at exactly minute 25 with 2, 6 and 2 sports
                    # stories and 15 minutes unused; since PR 588 the build takes seconds, so minute 34 still pushes well before minute 60.

ap = argparse.ArgumentParser()
ap.add_argument("--slot", required=True, help="slot time HH:MM, Nairobi")
ap.add_argument("--sports", type=int, required=True, help="sports stories written this run")
ap.add_argument("--tried", type=int, required=True, help="sportsFootballTried")
ap.add_argument("--wide", type=int, required=True, help="wide searches done")
ap.add_argument("--second", type=int, required=True, help="second-round candidates looked at")
ap.add_argument("--other", type=int, required=True, help="other-sports (not football) stories among --sports")
ap.add_argument("--not-dup", action="append", default=[], help="a new sports file checked by hand: real new facts, not a repeat")
ap.add_argument("--somalia", type=int, required=True, help="Somalia stories (country so) written this run (MAIN NEWS MIX)")
ap.add_argument("--east-africa", type=int, default=0, help="East Africa stories (not so) written this run")
ap.add_argument("--pool-done", action="store_true", help="every real-news football item in the pool was tried")
a = ap.parse_args()

now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3)))
h, m = map(int, a.slot.split(":"))
slot = now.replace(hour=h, minute=m, second=0, microsecond=0)
if slot > now:
    slot -= dt.timedelta(days=1)
minute = int((now - slot).total_seconds() // 60)

# Same-event check (14:18 run of 30 Dec 2026 wrote Benfica 3-1 Sporting a second time).
dup_cmd = [sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "sports_dupes.py")]
for f in a.not_dup:
    dup_cmd += ["--not-dup", f]
dup = subprocess.run(dup_cmd, capture_output=True, text=True)
if dup.stdout.strip() and dup.stdout.strip() != "no duplicates":
    print(dup.stdout.strip())
if dup.returncode == 1:
    print("GATE FAIL (duplicate): a sports story of this run repeats a result or story already in today's or yesterday's stories (see DUPLICATE? above). "
          "Delete the new file and lower --sports by one; only if it has real new facts, say so in its first sentence and add --not-dup <file>. Then run this check again.")
    raise SystemExit(0)

# MAIN NEWS MIX, MORE NEWS, SOMALIA FIRST (owner, 1 Jan 2027): run target 15; every Somalia story first,
# the rest split between East Africa, Sports and World: SHARE = ceil((15 - S) / 3), at least 2.
RUN_TARGET = 15
SHARE = max(2, -(-max(0, RUN_TARGET - a.somalia) // 3))
CAP = max(SHARE, RUN_TARGET - a.somalia - a.east_africa)  # sports may use places East Africa left unused
# East Africa is written before sports, so its unused places are known here and pass to sports
# (03:18 run of 2 Jan 2027: East Africa 0 of 5, the gate passed at 5 sports at minute 28 with Championship results left).
TARGET = min(CAP, SHARE + max(0, SHARE - a.east_africa))

football = a.sports - a.other
limit = min(3, football // 4)
if a.other > limit:
    print(f"GATE FAIL (80/20 mix): {a.other} other-sports stories but {football} football allow only {limit}. "
          f"Remove {a.other - limit} other-sports stor{'y' if a.other - limit == 1 else 'ies'} from this run (do not publish them), "
          "or write more football first. Then run this check again.")
elif a.sports > CAP:
    print(f"GATE FAIL (news mix): {a.sports} sports stories but with {a.somalia} Somalia and {a.east_africa} East Africa stories sports may have only {CAP}. "
          f"Take {a.sports - CAP} sports stor{'y' if a.sports - CAP == 1 else 'ies'} out of this run (do not publish them). Then run this check again.")
elif a.sports >= TARGET:
    print(f"GATE PASS (sports share {TARGET} written ({a.sports}; share {SHARE} + {TARGET - SHARE} places East Africa left unused), Somalia {a.somalia}, East Africa {a.east_africa}, minute {minute})")
elif minute >= LIMIT:
    print(f"GATE PASS (time, minute {minute})")
else:
    todo = []
    if a.tried < NEED_TRIED and not a.pool_done:
        todo.append(f"try {NEED_TRIED - a.tried} more football items from the pool (tried {a.tried})")
    if a.wide < NEED_WIDE:
        todo.append(f"do {NEED_WIDE - a.wide} more wide searches (done {a.wide})")
    if a.second < 1:
        todo.append("do the second round")
    if not todo and minute < MIN_WORK:
        todo.append(f"it is only minute {minute}: no run can honestly finish the pool and the wide searches this fast, so keep going down the pool's football list (and the 'unknown' items) past the {a.tried} tried, one confirmation search each, until at least minute {MIN_WORK}")
    if not todo and minute < KEEP_GOING and not a.pool_done:
        todo.append(f"it is only minute {minute}: keep going down the pool's football list (and the 'unknown' items) past the {a.tried} tried, one confirmation search each, until minute {KEEP_GOING} or until every real-news item is tried (then use --pool-done)")
    if todo:
        deadline = (slot + dt.timedelta(minutes=LIMIT)).strftime("%H:%M")
        print(f"GATE FAIL at minute {minute} of {LIMIT} (clock {now.strftime('%H:%M')} Nairobi; the time limit is clock {deadline}, "
              f"{LIMIT - minute} minutes from now, NOT clock hh:40): do NOT start STEP 8 and do not push. " + "; ".join(todo) + ". Then run this check again.")
    else:
        pd = ", pool-done" if a.pool_done else ""
        print(f"GATE PASS (candidates, minute {minute}, tried {a.tried}, wide {a.wide}, second {a.second}{pd})")
