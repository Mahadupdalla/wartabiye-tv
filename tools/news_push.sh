#!/bin/sh
# Push the news run's commit to main without ever pushing git conflict markers (31 Dec 2026: the 13:18 and 14:18 runs
# got a rejected push, ran `git pull --rebase`, and the clash left "<<<<<<< HEAD" lines in data/news.json, data/lite/,
# data/story/ and some articles, which were pushed and broke the site until a clean re-push).
#   sh tools/news_push.sh
# On a rejected push it rebases on the newest main. Where both sides changed the same file, main's version is kept
# (it holds the photo jobs' and the owner's newer work) except data/status.json and data/world/status.json, which keep
# this run's version; then every generated file is BUILT AGAIN with tools/build_news.py instead of being merged.
# Before every push it refuses any file with conflict markers. Exit 0 pushed; 1 network/push kept failing;
# 3 conflict markers found (nothing pushed: fix the named files, never push them).
GEN='data/news.json data/news-lite.json data/news-parts data/lite data/story data/attribution-report.json'
# (31 Dec 2026) a build leaves generated files changed but not committed (data/attribution-report.json above all); git
# then refused the rebase, silently, and every try rebuilt on the old main and was rejected again. They are put back to
# the committed version before each rebase (they are built again right after it), and a rebase that does not leave
# this run on top of main stops the script instead of pushing in a loop. The rebuild is quick from the second build
# on: tools/attribution.py keeps its results in .cache/attribution/ (about 15 s instead of 8 minutes).
reset_generated() {
  for g in $GEN data/ads.json data/videos.json; do git checkout -q HEAD -- "$g" 2>/dev/null; done
  git clean -fdq -- $GEN 2>/dev/null
}
check() {
  bad=$(python3 tools/conflict_markers.py unpushed origin/main) || {
    echo "STOP: conflict markers in: $bad"; echo "nothing was pushed"; exit 3; }
}
for d in 2 4 8 16 30 0; do
  git fetch -q origin main || { [ "$d" = 0 ] && exit 1; sleep "$d"; continue; }
  if ! git merge-base --is-ancestor origin/main HEAD; then
    reset_generated
    if ! git rebase -q origin/main >/dev/null 2>&1; then
      # resolve every stop of the rebase: during a rebase "--ours" is main, "--theirs" is this run's commit
      while [ -d .git/rebase-merge ] || [ -d .git/rebase-apply ]; do
        for f in $(git diff --name-only --diff-filter=U); do
          case "$f" in
            data/status.json|data/world/status.json) git checkout -q --theirs -- "$f" 2>/dev/null || git rm -q -- "$f" ;;
            *) git checkout -q --ours -- "$f" 2>/dev/null || git rm -q -- "$f" ;;
          esac
          git add -- "$f" 2>/dev/null
        done
        GIT_EDITOR=true git rebase --continue >/dev/null 2>&1 || {
          [ -z "$(git diff --name-only --diff-filter=U)" ] && GIT_EDITOR=true git rebase --skip >/dev/null 2>&1; }
      done
    fi
    if ! git merge-base --is-ancestor origin/main HEAD; then
      echo "STOP: the rebase on origin/main did not happen; uncommitted changes:"; git status --short | head -20
      echo "nothing was pushed"; exit 1
    fi
    # the generated files are rebuilt from the articles, never merged
    python3 tools/build_news.py >/dev/null || { echo "build_news failed after the rebase"; exit 1; }
    for g in $GEN; do git add -A -- "$g" 2>/dev/null; done
    git diff --cached --quiet || git commit -q -m "$(git log -1 --format=%s | sed 's/: dib-u-dhis$//'): dib-u-dhis"
  fi
  check
  git push -q origin HEAD:main && { echo "pushed $(git rev-parse --short HEAD)"; exit 0; }
  [ "$d" = 0 ] || sleep "$d"
done
exit 1
