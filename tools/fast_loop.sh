#!/usr/bin/env bash
# The 5-minute source check, day and night (owner's rule, 8 Nov 2026: 24/7, no overnight pause).
#
# GitHub's own "*/5" schedule does not fire on this repository (on 8 Nov 2026 it did not start a single run all day), so
# .github/workflows/fast-sources.yml runs this loop instead: ONE job checks every source at :00, :05, :10 ... (wall clock,
# so UTC and Africa/Nairobi give the same minutes), for about 5.5 hours, then the workflow starts the next job. The
# workflow's concurrency group keeps exactly one loop running; a second start waits in the queue and never runs a check
# at the same time.
#
# Each check: cheap feed reads only (no AI), also the LIVE News wire and Video News feeds (tools/live_feeds_cycle.sh). New, genuinely fresh stories are handed to the news task (branch world-feed);
# when nothing is new the check simply ends. A failed check is logged and the next one retries in 5 minutes.
#
#   LOOP_MINUTES   how long this job keeps checking (default 330)
#   FORCE          "true" = check even outside operating hours (data/schedule.json "hours"; "24/7" = always open)
#   GH_TOKEN, REPO the job's token and owner/name (set by the workflow)
set -u
cd "$GITHUB_WORKSPACE"
LOOP_MINUTES=${LOOP_MINUTES:-330}
FORCE=${FORCE:-false}
REMOTE="https://x-access-token:${GH_TOKEN}@github.com/${REPO}.git"
BOT=(-c user.name=wartabiye-bot -c user.email=41898282+github-actions[bot]@users.noreply.github.com)
end=$(( $(date +%s) + LOOP_MINUTES * 60 ))
mkdir -p /tmp/fast
n=0

restore_state() {
  # previous monitor state (branch fast-feed): seen ids, tracked stories, run log
  if git fetch -q origin fast-feed 2>/dev/null; then
    for f in state.json candidates.json alerts.txt sports-writer-state.json sports-writer-status.json sports-results-status.json news-writer-state.json news-writer-status.json watchdog.json automation-status.json; do git show origin/fast-feed:$f > /tmp/fast/$f 2>/dev/null || rm -f /tmp/fast/$f; done
  fi
}

sports_cycle() {
  # 1. LIVE Sports scores (football-data.org): only with the secret; the LIVE Sports page otherwise uses its open data
  if [ -n "${FOOTBALL_DATA_TOKEN:-}" ]; then
    node tools/sports_feed.mjs || echo "sports feed failed this time"
    git add -A data/sports-feed 2>/dev/null || true
  fi
  # 2. automatic match-result reports (tools/sports_results.py): finished matches, verified data, nine languages
  [ -s /tmp/fast/sports-results-status.json ] || cp data/world/sports-results-status.json /tmp/fast/ 2>/dev/null || true
  SPORTS_RESULTS_STATUS=/tmp/fast/sports-results-status.json python3 tools/sports_results.py | tee /tmp/sports-results.txt || echo "sports results failed this time"
  new=$(grep -c '^wrote ' /tmp/sports-results.txt 2>/dev/null || true); new=${new:-0}
  if [ "$new" -gt 0 ]; then
    if python3 tools/build_news.py >/dev/null && python3 tools/check_site.py >/dev/null; then
      git add data/news/*-natiijo-*.json
    else
      echo "result reports did not pass the site check: not published"; git checkout -q -- data/news.json $(git ls-files data/news-parts data/news-lite.json data/lite data/story); git clean -qf data/news data/news-parts data/lite data/story; new=0
    fi
  fi
  # the result-check status for /admin/: with every new report, otherwise about once an hour
  rold=$(python3 -c "import json;print(json.load(open('data/world/sports-results-status.json')).get('lastCheckAt',''))" 2>/dev/null || true)
  rage=$(python3 -c "import datetime;o='$rold';print(9999 if not o else int((datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(o)).total_seconds()//60))")
  if [ -s /tmp/fast/sports-results-status.json ] && { [ "$new" -gt 0 ] || [ "$rage" -ge 55 ]; }; then
    cp /tmp/fast/sports-results-status.json data/world/ && git add data/world/sports-results-status.json
  fi
  git diff --cached --quiet && return 0
  msg="Ciyaaraha: xogta natiijooyinka"; [ "$new" -gt 0 ] && msg="Ciyaaraha: $new natiijo cusub (warbixin toos ah)"
  git "${BOT[@]}" commit -q -m "$msg" || return 1
  # the rebuilt data/news.json etc. are not committed (the publish workflow builds them): drop them, or the rebase
  # refuses to start ("cannot pull with rebase: You have unstaged changes", seen 9 Nov 09:35 UTC: 3 reports lost)
  git reset -q --hard HEAD; git clean -qf data/news-parts data/lite data/story 2>/dev/null || true
  push_main || return 1
  if [ "$new" -gt 0 ]; then
    # a push made with the job's token starts no workflow: start the publish workflow (pages, bell, push alerts)
    gh workflow run publish.yml --repo "$REPO" --ref main || echo "could not start the publish workflow"
  else
    gh api -X POST "repos/${REPO}/pages/builds" -q .status >/dev/null 2>&1 || true
  fi
}

jobs_starter_cycle() {
  # the Jobs page (shaqooyin/) gets new jobs every hour (.github/workflows/jobs.yml, its own hourly schedule); GitHub's
  # schedule does not always fire on this repository, so this loop starts it when the last read is over 70 minutes old
  [ -f data/jobs/feed.json ] || return 0
  age=$(python3 -c "import json,datetime as d;t=json.load(open('data/jobs/feed.json')).get('checkedAt') or '2000-01-01T00:00:00Z';print(int((d.datetime.now(d.timezone.utc)-d.datetime.fromisoformat(t.replace('Z','+00:00'))).total_seconds()//60))" 2>/dev/null || echo 0)
  [ "${age:-0}" -gt 70 ] || return 0
  [ "$(cat /tmp/fast/jobs-started 2>/dev/null)" = "$(date -u +%Y%m%d%H)" ] && return 0
  date -u +%Y%m%d%H > /tmp/fast/jobs-started
  gh workflow run jobs.yml --repo "$REPO" --ref main && echo "jobs: last read ${age} min ago, started the hourly jobs update" || echo "could not start the jobs workflow"
}

photo_rescue_cycle() {
  # photos for the news task's fresh drafts (Sugaya sawir), twice an hour: the news task's machine often gets HTTP 429 from
  # Wikimedia Commons and Openverse (the 00:08 run of 24 Nov 2026 kept 7 of 14 stories as drafts); GitHub's runners do not.
  # Only a certain match is attached (same rule as enforce), and attach() publishes only drafts the news task wrote in the
  # last 24 hours that nobody held or edited.
  # every 10 minutes (was 30: the news run of 06:08 on 8 Dec 2026 left 12 of 13 stories waiting for hours)
  [ $(( 10#$(date -u +%M) % 10 )) -lt 5 ] || return 0
  # the photo check (tools/image_system.py download) needs Pillow; the monitor's runner does not have it by default (24 Nov
  # 2026: every rescue try ended "not a photo the site can show")
  python3 -c "import PIL" 2>/dev/null || python3 -m pip install -q pillow || { echo "photo rescue: Pillow could not be installed"; return 0; }
  python3 tools/image_system.py rescue --limit 15 --budget 240 --state /tmp/fast/photo-rescue-state.json | tee /tmp/rescue.txt || return 0
  rm -f img/news/.*.part
  new=$(grep -c '^rescued ' /tmp/rescue.txt 2>/dev/null || true); new=${new:-0}
  [ "$new" -gt 0 ] || { git checkout -q -- data/ img/ 2>/dev/null; git clean -qf img/news 2>/dev/null; return 0; }
  if python3 tools/build_news.py >/dev/null && python3 tools/check_site.py >/dev/null; then
    git add data/news/ img/news/
  else
    echo "rescued photos did not pass the site check: not published"; git checkout -q -- data/ img/ 2>/dev/null; git clean -qf img/news; return 0
  fi
  git diff --cached --quiet && return 0
  git "${BOT[@]}" commit -q -m "Sawirro: $new war oo sugayay sawir ayaa la helay sawir, waana la daabacay" || return 1
  git reset -q --hard HEAD; git clean -qf data/news-parts data/lite data/story 2>/dev/null || true
  push_main || return 1
  gh workflow run publish.yml --repo "$REPO" --ref main || echo "could not start the publish workflow"
}

sports_writer_cycle() {
  # 3. sports NEWS articles (tools/sports_writer.py) on the owner's own Claude API key (secret ANTHROPIC_API_KEY, billed
  #    per use, separate from the owner's Claude plan): the fresh sports stories handed to branch world-feed are checked,
  #    written in Somali + 8 languages and published with a licensed photo, or kept as a draft (Sugaya sawir) with the reason
  # without the key it still runs (no API call): it counts the new sports stories and why each would be skipped
  if [ -z "${ANTHROPIC_API_KEY:-}" ]; then echo "sports writer: off (add the secret ANTHROPIC_API_KEY to switch it on)"
  else python3 -c "import anthropic" 2>/dev/null || python3 -m pip install -q 'anthropic>=2.6,<3' || return 1; fi
  git fetch -q origin world-feed && git show FETCH_HEAD:candidates.json > /tmp/sw-cand.json || { echo "sports writer: no world-feed list"; return 0; }
  [ -s /tmp/fast/sports-writer-state.json ] || echo '{}' > /tmp/fast/sports-writer-state.json
  [ -s /tmp/fast/sports-writer-status.json ] || cp data/world/sports-writer-status.json /tmp/fast/ 2>/dev/null || true
  SPORTS_WRITER_STATUS=/tmp/fast/sports-writer-status.json timeout 600 \
    python3 tools/sports_writer.py --candidates /tmp/sw-cand.json --state /tmp/fast/sports-writer-state.json | tee /tmp/sw.txt
  rm -f img/news/*.part
  new=$(grep -c '^wrote ' /tmp/sw.txt 2>/dev/null || true); new=${new:-0}
  if [ "$new" -gt 0 ]; then
    if python3 tools/build_news.py >/dev/null && python3 tools/check_site.py >/dev/null && python3 tools/translations.py verify >/dev/null; then
      git add data/news/ img/news/
    else
      echo "sports articles did not pass the site check: not published"; git checkout -q -- data/ img/ 2>/dev/null; git clean -qf data/news data/news-parts img/news; new=0
    fi
  fi
  # the counts for /admin/ and the owner: with every new article, otherwise about once an hour
  old=$(python3 -c "import json;print(json.load(open('data/world/sports-writer-status.json')).get('lastCheckAt',''))" 2>/dev/null || true)
  age=$(python3 -c "import datetime;o='$old';print(9999 if not o else int((datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(o)).total_seconds()//60))")
  if [ -s /tmp/fast/sports-writer-status.json ] && { [ "$new" -gt 0 ] || [ "$age" -ge 55 ]; }; then
    cp /tmp/fast/sports-writer-status.json data/world/sports-writer-status.json && git add data/world/sports-writer-status.json
  fi
  git diff --cached --quiet && return 0
  pub=$(grep -c '^wrote .*(published)' /tmp/sw.txt 2>/dev/null || true); pub=${pub:-0}
  msg="Ciyaaraha: xaaladda qoraaga wararka"; [ "$new" -gt 0 ] && msg="Ciyaaraha: $new war cusub ($pub la daabacay, $((new - pub)) sugaya sawir)"
  git "${BOT[@]}" commit -q -m "$msg" || return 1
  # the rebuilt data/news.json etc. are not committed (the publish workflow builds them): drop them, or the rebase
  # refuses to start ("cannot pull with rebase: You have unstaged changes", seen 9 Nov 09:35 UTC: 3 reports lost)
  git reset -q --hard HEAD; git clean -qf data/news-parts data/lite data/story 2>/dev/null || true
  push_main || return 1
  if [ "$pub" -gt 0 ]; then
    gh workflow run publish.yml --repo "$REPO" --ref main || echo "could not start the publish workflow"
  fi
}

news_writer_cycle() {
  # 4. WORLD NEWS and SOMALIA & EAST AFRICA articles (tools/news_writer.py) on the owner's own Claude API key (secret
  #    ANTHROPIC_API_KEY, billed per use, separate from the owner's Claude Max plan). Mode = repository variable
  #    NEWS_WRITER_MODE: "fallback" (default) writes only while the hourly Claude routine has stopped; "always"; "off".
  #    Fresh stories only, duplicates removed first, licensed photo or Sugaya sawir, daily cost cap.
  if [ -z "${ANTHROPIC_API_KEY:-}" ]; then echo "news writer: off (add the secret ANTHROPIC_API_KEY to switch it on)"; return 0; fi
  python3 -c "import anthropic" 2>/dev/null || python3 -m pip install -q 'anthropic>=2.6,<3' || return 1
  git fetch -q origin world-feed && git show FETCH_HEAD:candidates.json > /tmp/nw-cand.json || { echo "news writer: no world-feed list"; return 0; }
  [ -s /tmp/fast/news-writer-state.json ] || echo '{}' > /tmp/fast/news-writer-state.json
  [ -s /tmp/fast/news-writer-status.json ] || cp data/world/news-writer-status.json /tmp/fast/ 2>/dev/null || true
  NEWS_WRITER_STATUS=/tmp/fast/news-writer-status.json timeout 900 \
    python3 tools/news_writer.py --candidates /tmp/nw-cand.json --state /tmp/fast/news-writer-state.json | tee /tmp/nw.txt
  rm -f img/news/*.part
  new=$(grep -c '^wrote ' /tmp/nw.txt 2>/dev/null || true); new=${new:-0}
  if [ "$new" -gt 0 ]; then
    # the same checks as the publish workflow; a bad article is held in Sugaya sawir (tools/quarantine.py), never published
    if python3 tools/build_news.py >/dev/null && { python3 tools/check_site.py >/dev/null || python3 tools/quarantine.py; } && python3 tools/translations.py verify >/dev/null; then
      git add data/news/ img/news/
    else
      echo "news articles did not pass the site check: not published"; git checkout -q -- data/ img/ 2>/dev/null; git clean -qf data/news data/news-parts img/news; new=0
    fi
  fi
  old=$(python3 -c "import json;print(json.load(open('data/world/news-writer-status.json')).get('lastCheckAt',''))" 2>/dev/null || true)
  age=$(python3 -c "import datetime;o='$old';print(9999 if not o else int((datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(o)).total_seconds()//60))")
  if [ -s /tmp/fast/news-writer-status.json ] && { [ "$new" -gt 0 ] || [ "$age" -ge 55 ]; }; then
    cp /tmp/fast/news-writer-status.json data/world/news-writer-status.json && git add data/world/news-writer-status.json
  fi
  git diff --cached --quiet && return 0
  pub=$(grep -c '^wrote .*(published)' /tmp/nw.txt 2>/dev/null || true); pub=${pub:-0}
  msg="Wararka: xaaladda qoraaga wararka"; [ "$new" -gt 0 ] && msg="Wararka (otomaatig): $new war cusub ($pub la daabacay, $((new - pub)) sugaya sawir)"
  git "${BOT[@]}" commit -q -m "$msg" || return 1
  git reset -q --hard HEAD   # drop the rebuilt, uncommitted files so the rebase can start
  push_main || return 1
  if [ "$pub" -gt 0 ]; then
    # a push made with the job's token starts no workflow: start the publish workflow (pages, bell, push alerts)
    gh workflow run publish.yml --repo "$REPO" --ref main || echo "could not start the publish workflow (the watchdog starts it)"
  fi
}

push_main() {
  # push the local commit(s) to main; on a conflict rebase on the newest main and try again (2, 4, 8, 16 s)
  local d
  for d in 2 4 8 16; do
    git pull -q --rebase origin main && git push -q origin HEAD:main && return 0
    git rebase --abort >/dev/null 2>&1 || true
    sleep "$d"
  done
  echo "could not push to main after 4 tries (kept for the next check)"; git reset -q --hard origin/main; return 1
}

sports_pool_cycle() {
  # the checked 24-hour sports list for the 3-hourly news task (owner's decision of 17 November 2026: 15 sports stories
  # every run). The runs start at :18 Africa/Nairobi every 2 hours (01:18, 03:18 ... 23:18 Nairobi = every even UTC
  # hour at :18; owner's decision of 20 Dec 2026); the list is built from :15 of the hour before (every odd UTC hour),
  # once per run, in the background so the 5-minute checks keep their clock. The news task
  # then reads sports-pool.json from branch world-feed in seconds (tools/news_task_prompt.md).
  case $(( 10#$(date -u +%H) )) in 1|3|5|7|9|11|13|15|17|19|21|23) ;; *) return 0 ;; esac
  [ $(( 10#$(date -u +%M) )) -ge 15 ] || return 0
  [ -f /tmp/fast/sports-pool.lock ] && return 0
  built=$(git show FETCH_HEAD:sports-pool.json 2>/dev/null | python3 -c "import json,sys;print(json.load(sys.stdin).get('builtAt',''))" 2>/dev/null || true)
  bage=$(python3 -c "import datetime;o='$built';print(9999 if not o else int((datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(o)).total_seconds()//60))")
  [ "$bage" -ge 90 ] || return 0
  touch /tmp/fast/sports-pool.lock
  ( cd "$GITHUB_WORKSPACE"
    rm -rf /tmp/sp && git worktree add -q -f /tmp/sp HEAD 2>/dev/null || { rm -f /tmp/fast/sports-pool.lock; exit 1; }
    cd /tmp/sp && git fetch -q origin world-feed 2>/dev/null
    if python3 tools/sports_catchup.py --pool /tmp/sports-pool.json --max 600 > /tmp/sports-pool.log 2>&1; then
      for i in 1 2 3; do
        ( rm -rf /tmp/wfp && mkdir /tmp/wfp && cd /tmp/wfp && git init -q
          { git fetch -q "$REMOTE" world-feed && git checkout -q -b world-feed FETCH_HEAD; } || exit 1
          cp /tmp/sports-pool.json sports-pool.json && git add sports-pool.json
          git "${BOT[@]}" commit -q -m "Sports pool for the next news run $(date -u +%FT%TZ)" && git push -q "$REMOTE" world-feed ) && break
        sleep 7
      done
    fi
    tail -1 /tmp/sports-pool.log
    cd "$GITHUB_WORKSPACE" && git worktree remove -f /tmp/sp 2>/dev/null; rm -f /tmp/fast/sports-pool.lock ) &
}

sports_desk_cycle() {
  # Sports Desk (tools/sports_desk.py, owner's request of 25 Dec 2026): the 20 international sports sources of
  # data/sports/desk.json, every 5 minutes. New stories enter Pending Review (/admin/ -> Sports Desk); nothing is published
  # unless the owner approves it, or has switched automatic publishing on and every quality check passes. The queue, the
  # source status and the write requests for the hourly news task live on branch sports-desk (one commit, no history).
  mkdir -p /tmp/desk
  if [ ! -s /tmp/desk/state.json ] && git fetch -q origin sports-desk 2>/dev/null; then
    for f in state.json queue.json; do git show FETCH_HEAD:$f > /tmp/desk/$f 2>/dev/null || rm -f /tmp/desk/$f; done
  fi
  if [ -n "${ANTHROPIC_API_KEY:-}" ]; then python3 -c "import anthropic" 2>/dev/null || python3 -m pip install -q 'anthropic>=2.6,<3' || true; fi
  python3 -c "import PIL" 2>/dev/null || python3 -m pip install -q pillow || true
  if ! timeout 540 python3 tools/sports_desk.py cycle --state /tmp/desk > /tmp/desk.txt 2>&1; then
    tail -20 /tmp/desk.txt; echo "sports desk failed this time (the next check retries)"
    git checkout -q -- data/ img/ 2>/dev/null; git clean -qf data/news img/news 2>/dev/null; return 0
  fi
  head -1 /tmp/desk.txt
  rm -f img/news/*.part img/news/.*.part
  pub=$(grep -c '^published ' /tmp/desk.txt 2>/dev/null || true); pub=${pub:-0}
  drafted=$(grep -c '^drafted ' /tmp/desk.txt 2>/dev/null || true); drafted=${drafted:-0}
  if ! git diff --quiet -- data/news img/news || [ -n "$(git ls-files --others --exclude-standard data/news img/news)" ]; then
    if python3 tools/build_news.py >/dev/null && python3 tools/check_site.py >/dev/null && python3 tools/translations.py verify >/dev/null; then
      git add data/news/ img/news/
      msg="Ciyaaraha (Sports Desk): hubinta qabyada"
      [ "$drafted" -gt 0 ] && msg="Ciyaaraha (Sports Desk): $drafted qabyo cusub (sugaya ansixinta)"
      [ "$pub" -gt 0 ] && msg="Ciyaaraha (Sports Desk): $pub war la daabacay (otomaatig, dhammaan hubinta way gudbeen)"
      git "${BOT[@]}" commit -q -m "$msg" || true
      git reset -q --hard HEAD; git clean -qf data/news-parts data/lite data/story 2>/dev/null || true
      if push_main && [ "$pub" -gt 0 ]; then gh workflow run publish.yml --repo "$REPO" --ref main || echo "could not start the publish workflow"; fi
    else
      echo "sports desk drafts did not pass the site check: not saved"; git checkout -q -- data/ img/ 2>/dev/null; git clean -qf data/news data/news-parts img/news
    fi
  fi
  ( cd /tmp/desk && rm -rf .git && git init -q -b sports-desk && git add state.json queue.json status.json requests.json \
    && git "${BOT[@]}" commit -q -m "Sports Desk $(date -u +%FT%TZ)" && git push -q -f "$REMOTE" sports-desk ) >/dev/null 2>&1 || echo "could not save sports-desk"
}

cycle() {
  cd "$GITHUB_WORKSPACE"
  # the newest main: new articles (for "published / held" tracking), source list changes, monitor fixes
  git fetch -q origin main && git reset -q --hard origin/main || echo "could not update main, checking with the current copy"
  cp /tmp/fast/alerts.txt /tmp/alerts-before.txt 2>/dev/null || : > /tmp/alerts-before.txt
  state=$(python3 tools/fast_monitor.py hours)
  if [ "$state" != open ] && [ "$FORCE" != true ]; then
    echo "$(TZ=Africa/Nairobi date '+%F %H:%M') Africa/Nairobi: outside operating hours, no source checked"; return 0
  fi
  # LIVE News wire + Video News feeds (official publisher RSS / YouTube), same 5-minute clock
  cp tools/live_feeds_cycle.sh /tmp/live_feeds_cycle.sh && bash /tmp/live_feeds_cycle.sh || echo "live feeds failed this time (the next check retries)"
  # LIVE Sports scores (football-data.org, only with the secret FOOTBALL_DATA_TOKEN), same 5-minute clock: GitHub's own
  # 10-minute schedule for sports-feed.yml fires only every few hours on this repository, so the scores are fetched here.
  sports_cycle || echo "sports feed failed this time (the next check retries)"
  python3 tools/fast_monitor.py run --state /tmp/fast $([ "$FORCE" = true ] && echo --force) || { echo "check failed (logged; the next check retries)"; return 1; }

  # fresh articles -> the news task's list (branch world-feed); nothing new = nothing to do, no AI is started
  if python3 -c "import json,sys;sys.exit(0 if json.load(open('/tmp/fast/candidates.json'))['items'] else 1)"; then
    for i in 1 2 3; do
      ( rm -rf /tmp/wf && mkdir /tmp/wf && cd /tmp/wf && git init -q
        { git fetch -q "$REMOTE" world-feed && git checkout -q -b world-feed FETCH_HEAD; } || git checkout -q -b world-feed
        python3 "$GITHUB_WORKSPACE/tools/fast_monitor.py" handoff --fast /tmp/fast/candidates.json --world /tmp/wf/candidates.json
        git add candidates.json
        git diff --cached --quiet && { echo "world-feed list already up to date"; exit 0; }
        git "${BOT[@]}" commit -q -m "5-minute monitor hand-off $(date -u +%FT%TZ)" && git push -q "$REMOTE" world-feed ) && break
      sleep 5
    done
  else
    echo "nothing fresh to hand over"
  fi
  git fetch -q origin world-feed 2>/dev/null || true
  sports_pool_cycle || echo "sports pool failed this time (the next check retries)"

  # sports news articles from the fresh sports stories (Claude API): SWITCHED OFF by the owner's decision of 16 November
  # 2026 ("Leave the separate sports writer off. The main news runs cover sports now."). The 3-hourly news task writes up
  # to 15 sports stories per run. To switch it back on, restore the line below.
  # sports_writer_cycle || echo "sports writer failed this time (the next check retries)"
  echo "sports writer: off (owner's decision of 16 Nov 2026; the 3-hourly news runs cover sports)"
  python3 - <<'PY' || true
import json, os
p = '/tmp/fast/sports-writer-status.json'
try:
    d = json.load(open(p, encoding='utf-8'))
except Exception:
    d = {}
d['mode'] = "off: switched off by the owner on 16 Nov 2026 (the 3-hourly news runs write up to 15 sports stories each)"
os.makedirs('/tmp/fast', exist_ok=True)
json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
PY
  # world and East Africa articles (Claude API, only with the secret; by default only while the hourly routine is down)
  news_writer_cycle || echo "news writer failed this time (the next check retries)"
  git fetch -q origin main && git reset -q --hard origin/main || true
  photo_rescue_cycle || echo "photo rescue failed this time (the next check retries)"
  jobs_starter_cycle || true
  # the 20 international sports sources -> Pending Review (/admin/ -> Sports Desk)
  git fetch -q origin main && git reset -q --hard origin/main || true
  sports_desk_cycle || echo "sports desk failed this time (the next check retries)"
  # publishing watchdog: re-start a failed publish, re-build a stuck GitHub Pages, alert the owner when retries do not help
  git fetch -q origin main && git reset -q --hard origin/main || true
  python3 tools/automation_watchdog.py run --state /tmp/fast || echo "watchdog failed this time (the next check retries)"

  # state and candidates: branch fast-feed, one commit, no history
  ( cd /tmp/fast && rm -rf .git && git init -q -b fast-feed && git add state.json candidates.json fast-status.json alerts.txt README.txt \
    && for f in sports-writer-state.json sports-writer-status.json sports-results-status.json news-writer-state.json news-writer-status.json watchdog.json automation-status.json; do [ ! -f "$f" ] || git add "$f"; done \
    && git "${BOT[@]}" commit -q -m "5-minute monitor $(date -u +%FT%TZ)" && git push -q -f "$REMOTE" fast-feed ) || echo "could not save fast-feed"

  # the admin copy (/admin/ -> Ilaha wararka -> Ilaha degdegga ah): about once an hour, or at once when an alert starts or ends
  old=$(python3 -c "import json;print(json.load(open('data/world/fast-status.json')).get('updatedAt',''))" 2>/dev/null || true)
  age=$(python3 -c "import datetime;o='$old';print(9999 if not o else int((datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(o)).total_seconds()//60))")
  # the automation status (/admin/ -> Xaaladda otomaatigga) goes with it, and at once when its overall state changes
  was=$(python3 -c "import json;print(json.load(open('data/automation-status.json')).get('overall',''))" 2>/dev/null || true)
  now_state=$(python3 -c "import json;print(json.load(open('/tmp/fast/automation-status.json')).get('overall',''))" 2>/dev/null || true)
  if [ "$age" -ge 55 ] || ! cmp -s /tmp/alerts-before.txt /tmp/fast/alerts.txt || [ "$was" != "$now_state" ]; then
    cp /tmp/fast/fast-status.json data/world/fast-status.json
    [ ! -s /tmp/fast/automation-status.json ] || cp /tmp/fast/automation-status.json data/automation-status.json
    if git add data/world/fast-status.json data/automation-status.json 2>/dev/null; git "${BOT[@]}" commit -q -m "Ilaha degdegga ah: xaaladda"; then
      push_main || true
    fi
  fi

  # admin alert (GitHub issue) when a source is unavailable or delayed; closes itself when the sources are back
  if ! cmp -s /tmp/alerts-before.txt /tmp/fast/alerts.txt; then
    title="Ilaha wararka: digniin (source monitor alert)"
    num=$(gh issue list --state open --search "\"$title\" in:title" --json number -q '.[0].number' 2>/dev/null || true)
    if [ -s /tmp/fast/alerts.txt ]; then
      { echo "The 5-minute source monitor found a problem ($(TZ=Africa/Nairobi date '+%F %H:%M') Africa/Nairobi):"; echo; sed 's/^/- /' /tmp/fast/alerts.txt; echo
        echo "Details: /admin/ → Ilaha wararka → Ilaha degdegga ah, or branch fast-feed (README.txt). This issue closes by itself when the sources are back."; } > /tmp/body.md
      if [ -n "$num" ]; then gh issue comment "$num" -F /tmp/body.md; else gh issue create --title "$title" -F /tmp/body.md; fi
    elif [ -n "$num" ]; then
      gh issue close "$num" -c "All monitored sources are working again ($(TZ=Africa/Nairobi date '+%F %H:%M') Africa/Nairobi)."
    fi || echo "could not write the alert issue"
  fi
  return 0
}

restore_state
while :; do
  n=$((n + 1))
  echo "::group::check $n, $(TZ=Africa/Nairobi date '+%F %H:%M:%S') Africa/Nairobi"
  cycle; rc=$?
  echo "::endgroup::"
  line=$(head -3 /tmp/fast/README.txt 2>/dev/null | sed -n 2p)
  echo "- check $n $(TZ=Africa/Nairobi date '+%H:%M') Africa/Nairobi: $([ $rc = 0 ] && echo ok || echo FAILED) ${line}" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
  # next check at the next 5-minute mark of the clock (:00, :05, :10 ...), 5 seconds after it
  wait_s=$(( 300 - $(date +%s) % 300 + 5 ))
  [ $(( $(date +%s) + wait_s + 240 )) -lt "$end" ] || break
  sleep "$wait_s"
done
echo "loop finished after $n checks; the workflow starts the next loop"
