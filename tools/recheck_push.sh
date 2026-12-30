#!/bin/sh
# Run by the photo workflows (photos-now, photos-backlog, photos-plan) right after `git pull --rebase` onto the newest
# main and before `git push`. 30 Dec 2026: two photo jobs ran at the same time and each gave
# File:Mogadishu_Skyline_20th_picture.jpg to a different story (28 and 29 Dec); each passed its own site check, both were
# pushed, and the site check then stopped every publish. The check is run again on the combined result: when it fails,
# the job does not push (its drafts stay in Sugaya sawir and are tried again with another photo).
python3 tools/build_news.py >/dev/null && python3 tools/check_site.py >/dev/null
rc=$?
[ $rc = 0 ] || { echo "::warning::after the rebase the site check fails (another photo job used the same photo): not pushed"; python3 tools/check_site.py | grep -v '^WARNING' | tail -3; }
git checkout -q -- . 2>/dev/null; git clean -qf data/lite data/story 2>/dev/null
exit $rc
