#!/bin/sh
# Push the photo job's commit to main (photos-now, photos-backlog, photos-plan).
# 30 Dec 2026: build_news + check_site after each rebase takes several minutes; main moved again meanwhile (news runs,
# status commits), so every push was rejected and the photo-plan job ran out of time with 4 photos done but not pushed.
# Now the site check runs again only when the newer main brought other photos (img/news or the image registry);
# otherwise the commit is rebased and pushed straight away.
# Exit 0 pushed, 1 push kept failing, 2 the site check fails on the combined result (reset to origin/main, not pushed).
checked=""
for d in 2 4 8 8 16 16 30; do
  if git pull -q --rebase origin main; then
    if [ -z "$checked" ] || [ -n "$(git diff --name-only "$checked" origin/main -- img/news data/image-registry.json)" ]; then
      sh tools/recheck_push.sh || { git reset -q --hard origin/main; exit 2; }
      checked=$(git rev-parse origin/main)
    fi
    git push -q origin HEAD:main && exit 0
  fi
  git rebase --abort >/dev/null 2>&1 || true
  sleep $d
done
exit 1
