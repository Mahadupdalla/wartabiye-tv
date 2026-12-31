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
#   tools/pages_deploy.sh live              the main commit that is live on the website now (empty if unknown)
#   tools/pages_deploy.sh contains A B      exit 0 when commit B is A or newer than A (B contains A)
#   tools/pages_deploy.sh pack SHA OUT.tar  the site (the files tracked in git, as the legacy build serves them) + deploy.txt
#   tools/pages_deploy.sh wait SHA [SEC]    wait until the live website contains SHA (legacy: ask for a build when idle)
set -u
REPO="${GITHUB_REPOSITORY:-mahadupdalla/wartabiye-tv}"
SITE="${SITE_URL:-https://www.wartabiyetv.com/}"

mode() { local t; t=$(gh api "repos/$REPO/pages" -q .build_type 2>/dev/null | head -1); [ "$t" = workflow ] && echo workflow || echo legacy; }

live() {
  if [ "$(mode)" = workflow ]; then
    # deploy.txt is written into every deployed site by "pack"; the query string skips the CDN copy
    curl -fsS -m 20 "${SITE}deploy.txt?t=$(date +%s%N)" 2>/dev/null | head -c 40 | grep -E '^[0-9a-f]{40}$' || true
  else
    gh api "repos/$REPO/pages/builds/latest" -q 'select(.status=="built") | .commit' 2>/dev/null | grep -E '^[0-9a-f]{40}$' || true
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
  local want=$1 max=${2:-900} start now st m; start=$(date +%s); m=$(mode)
  while :; do
    now=$(live); echo "$(( $(date +%s)-start ))s: waiting for $want | live: ${now:-?} ($m)"
    if contains "$want" "$now"; then echo "live: the website has $want (live $now) after $(( $(date +%s)-start ))s"; return 0; fi
    if [ "$m" = legacy ]; then
      st=$(gh api "repos/$REPO/pages/builds/latest" -q .status 2>/dev/null || true)
      [ "$st" = building ] || [ "$st" = queued ] || gh api -X POST "repos/$REPO/pages/builds" -q .status >/dev/null 2>&1 || true
    fi
    [ $(( $(date +%s)-start )) -ge "$max" ] && { echo "::error::the website does not have $want after ${max}s"; return 1; }
    sleep 10
  done
}

case "${1:-}" in
  mode) mode ;;
  live) live ;;
  contains) contains "${2:-}" "${3:-}" ;;
  pack) pack "$2" "$3" ;;
  wait) wait_live "$2" "${3:-900}" ;;
  *) sed -n '2,16p' "$0"; exit 2 ;;
esac
