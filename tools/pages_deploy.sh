#!/usr/bin/env bash
# GitHub Pages helpers for publish.yml and pages.yml (31 Dec 2026, owner: every post live within 5 minutes).
#
# Pages can be built two ways (repository Settings -> Pages -> Build and deployment -> Source):
#   "Deploy from a branch" (legacy): GitHub builds main after EVERY push and cancels the build that is running. The bots
#       push every 3-5 minutes and one build takes about 4 minutes, so builds were cancelled again and again and a post
#       could wait 25-50 minutes to appear.
#   "GitHub Actions" (workflow): only publish.yml and pages.yml deploy, one after the other, never cancelling each other.
# Every helper works in both modes; the deploy steps only run in the workflow mode.
#
#   tools/pages_deploy.sh mode              legacy | workflow
#   tools/pages_deploy.sh branch            the branch GitHub Pages is built from (legacy mode), e.g. main or site
#   tools/pages_deploy.sh sync SHA          legacy mode with the "site" branch: move "site" forward to SHA (a main commit)
#
# 31 Dec 2026, 22:30-22:48 UTC: the "GitHub Actions" mode was tried and GitHub refused every deploy of the 2 GB site
# ("Deployment failed, try again later"; Pages artifacts are limited to 1 GB). The working fix is a branch of its own:
# Pages builds the "site" branch, which only publish.yml and pages.yml move (fast-forward to a main commit), so the bots'
# pushes to main no longer cancel the Pages build that is running.
#   tools/pages_deploy.sh live              the main commit that is live on the website now (empty if unknown)
#   tools/pages_deploy.sh contains A B      exit 0 when commit B is A or newer than A (B contains A)
#   tools/pages_deploy.sh pack SHA OUT.tar  the site (the files tracked in git, as the legacy build serves them) + deploy.txt
#   tools/pages_deploy.sh wait SHA [SEC]    wait until the live website contains SHA (legacy: ask for a build when idle)
set -u
REPO="${GITHUB_REPOSITORY:-mahadupdalla/wartabiye-tv}"
SITE="${SITE_URL:-https://www.wartabiyetv.com/}"

mode() { local t; t=$(gh api "repos/$REPO/pages" -q .build_type 2>/dev/null | head -1); [ "$t" = workflow ] && echo workflow || echo legacy; }

branch() { gh api "repos/$REPO/pages" -q '.source.branch // empty' 2>/dev/null | grep -E '^[A-Za-z0-9._/-]+$' | head -1; }

sync() {
  # only for a Pages branch other than main; a fast-forward only, so it never goes back to an older commit
  local sha=$1 b; b=$(branch)
  [ "$(mode)" = legacy ] && [ -n "$b" ] && [ "$b" != main ] || { echo "Pages builds ${b:-?} ($(mode)): nothing to move"; return 0; }
  # through the API, fast-forward only (GitHub checks it; a shallow checkout cannot and git push would refuse)
  if gh api -X PATCH "repos/$REPO/git/refs/heads/$b" -f sha="$sha" -F force=false -q .object.sha >/dev/null 2>&1; then echo "$b -> $sha (GitHub Pages builds it now)"; return 0; fi
  if contains "$sha" "$(gh api "repos/$REPO/commits/$b" -q .sha 2>/dev/null)"; then echo "$b already has $sha"; return 0; fi
  echo "::warning::could not move $b to $sha"; return 1
}

live() {
  if [ "$(mode)" = workflow ]; then
    # deploy.txt is written into every deployed site by "pack"; the query string skips the CDN copy
    curl -fsS -m 20 "${SITE}deploy.txt?t=$(date +%s%N)" 2>/dev/null | head -c 40 | grep -E '^[0-9a-f]{40}$' || true
  else
    # the newest FINISHED build ("latest" is often one still building, which said nothing about what is live)
    gh api "repos/$REPO/pages/builds?per_page=20" -q '[.[] | select(.status=="built")][0].commit // empty' 2>/dev/null | grep -E '^[0-9a-f]{40}$' || true
  fi
}

contains() {
  [ -n "${1:-}" ] && [ -n "${2:-}" ] || return 1
  [ "$1" = "$2" ] && return 0
  local rel; rel=$(gh api "repos/$REPO/compare/$1...$2" -q .status 2>/dev/null || true)
  [ "$rel" = identical ] || [ "$rel" = ahead ]
}

pack() {
  local sha=$1 out=$2
  printf '%s\n' "$sha" > deploy.txt
  # same layout as actions/upload-pages-artifact (a plain tar named artifact.tar), only the tracked files
  { git ls-files -z; printf 'deploy.txt\0'; } | tar --null --dereference --hard-dereference -cf "$out" -T -
  rm -f deploy.txt
  ls -la "$out"
}

wait_live() {
  local want=$1 max=${2:-900} start now st m idle=0 asked=0; start=$(date +%s); m=$(mode)
  while :; do
    now=$(live); echo "$(( $(date +%s)-start ))s: waiting for $want | live: ${now:-?} ($m)"
    if contains "$want" "$now"; then echo "live: the website has $want (live $now) after $(( $(date +%s)-start ))s"; return 0; fi
    # Ask for a Pages build only when the branch push started none: after 3 minutes with no build running, and then at
    # most every 5 minutes. (Asking on every check cancelled the build the push had just started, again and again.)
    if [ "$m" = legacy ]; then
      st=$(gh api "repos/$REPO/pages/builds/latest" -q .status 2>/dev/null || true)
      if [ "$st" = building ] || [ "$st" = queued ]; then idle=0; else idle=$(( ${idle:-0} + 10 )); fi
      if [ "$idle" -ge 180 ] && [ $(( $(date +%s) - ${asked:-0} )) -ge 300 ]; then
        gh api -X POST "repos/$REPO/pages/builds" -q .status >/dev/null 2>&1 || true; asked=$(date +%s); idle=0
        echo "asked GitHub for a Pages build (none was running)"
      fi
    fi
    [ $(( $(date +%s)-start )) -ge "$max" ] && { echo "::error::the website does not have $want after ${max}s"; return 1; }
    sleep 10
  done
}

case "${1:-}" in
  mode) mode ;;
  branch) branch ;;
  sync) sync "$2" ;;
  live) live ;;
  contains) contains "${2:-}" "${3:-}" ;;
  pack) pack "$2" "$3" ;;
  wait) wait_live "$2" "${3:-900}" ;;
  *) sed -n '2,16p' "$0"; exit 2 ;;
esac
