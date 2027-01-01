#!/usr/bin/env bash
# aeiou.now — 每小時匯出靜態 JSON 並推 source repo(Track D / W4.3)
#   /mnt/customers/aeiou.now/scripts/hourly-export.sh
#
# 1. node scripts/export-data.mjs  → 主機 SQLite 匯出到根層 data/(內容 hash 沒變就不寫檔)
#    (在它之前還有幾個 import/算分/回流步驟,見下方 0.x 與各步的註解)
# 2. **只 commit 受管理的 data/ 與過期活動快照**(git add 明確路徑 —— 刻意不用 git add -A;
#    site/ api/ db/ docs/ 的變動不歸這支管,由人工/其他流程處理)
# 3. push 到 source repo(weiqi-kids/aeiou.now)
#    - HTTPS credential 走 gh 的 credential helper(主機已 gh auth login 為 LightChang)
#    - author/committer 用 **repo local git config**(/mnt/customers/aeiou.now 已設 weiqi-kids <lightman.chang@gmail.com>)
#    - **絕不動 git config --global**(主機紅線:曾有 session 用 --global 設假身分,污染全機 cron 的 commit 作者)
# 4. data/ 與活動快照無變更 → skip,不產生空 commit
# 5. 無 remote / push 失敗 → 不整支噴掉,記進 jobs 表(status=failed,error_message 寫清楚)
#
# jobs 紀錄:job_name='hourly-export'(記錄寫檔數與 commit/push 結果)
# 同時只跑一份:flock 自我互斥(前一輪還在跑就直接 skip)

set -uo pipefail

REPO="${AEIOU_REPO:-/mnt/customers/aeiou.now}"   # 可覆寫僅為了在複本上做端到端演練;cron 用預設值
NODE_BIN="${AEIOU_NODE_BIN:-/usr/bin/node}"
LOCK_FILE="/run/lock/aeiou-hourly-export.lock"

# --- flock 自我互斥(-E 99 讓「搶不到鎖」與「子行程失敗」的 exit code 可區分)---
if [ "${AEIOU_HOURLY_LOCKED:-}" != "1" ]; then
  export AEIOU_HOURLY_LOCKED=1
  mkdir -p "$(dirname "$LOCK_FILE")"
  flock -n -E 99 "$LOCK_FILE" "$0" "$@"
  rc=$?
  if [ $rc -eq 99 ]; then
    echo "$(date -Is) [hourly-export] skip: another run holds $LOCK_FILE"
    exit 0
  fi
  exit $rc
fi

cd "$REPO" || { echo "$(date -Is) [hourly-export] FATAL: cannot cd $REPO"; exit 1; }
mkdir -p "$REPO/logs"
# 推目前所在分支(語系用目錄分不用 branch,正常一直是 main;不寫死才不會在別的分支上推錯 ref)
BRANCH="${AEIOU_PUSH_BRANCH:-$(git rev-parse --abbrev-ref HEAD)}"

log() { echo "$(date -Is) [hourly-export] $*"; }

record_job() {
  # $1=status $2=read $3=created $4=updated $5=failed $6=error(可省略)
  local args=(--job-name hourly-export --status "$1"
              --read "$2" --created "$3" --updated "$4" --failed "$5")
  [ -n "${6:-}" ] && args+=(--error "$6")
  "$NODE_BIN" "$REPO/scripts/record-job.mjs" "${args[@]}" 2>&1 | tail -1
}

# --- 1. 匯出 ---------------------------------------------------------------
# 0.(2026-08-11 加)先把 content/topics/*.md 匯入 SQLite——Topic 內容的人工維護入口。
#    冪等;md 解析失敗只擋該檔並回非零,此時**不中斷** export(舊資料照出,錯誤記 jobs)。
log "generate-regional-notes.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/generate-regional-notes.mjs"; then
  log "FAILED: generate-regional-notes.mjs"
  record_job failed 0 0 0 1 "generate-regional-notes.mjs failed"
  exit 1
fi
log "import-topics.mjs ..."
IMPORT_OUT="$("$NODE_BIN" "$REPO/scripts/import-topics.mjs" 2>&1)" || \
  log "WARN: import-topics 有檔案失敗(不中斷 export):$(echo "$IMPORT_OUT" | grep '✗' | head -2 | tr '\n' ' ')"

# 0.5(2026-08-15 加)每日世界一問題庫:content/questions.json 匯入 SQLite——**失敗即中止**
#    (比照下面 import-topic-occurrences:壞題庫不准上線,不像 import-topics 那樣容忍單檔失敗)。
log "import-questions.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/import-questions.mjs"; then
  log "FAILED: import-questions.mjs(題庫驗證未過)"
  record_job failed 0 0 0 1 "import-questions.mjs failed"
  exit 1
fi

log "check-topic-calendar.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/check-topic-calendar.mjs"; then
  log "FAILED: 52 週覆蓋或 Topic cover 驗收未通過"
  record_job failed 0 0 0 1 "check-topic-calendar.mjs failed"
  exit 1
fi
log "import-topic-occurrences.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/import-topic-occurrences.mjs"; then
  log "FAILED: 年度 occurrence 匯入未通過；停止輸出，避免線上日期排序使用不完整資料"
  record_job failed 0 0 0 1 "import-topic-occurrences.mjs failed"
  exit 1
fi
# 分數要在 export 之前算,否則匯出的是上一輪的名次。
# 刻意放在 import-topic-occurrences 之後:Proximity 那一項吃的就是 occurrence 日期。
# **不 fail-closed**:算不出分數只會讓熱度停在上一輪(舊分數仍可讀),
# 比整條管線停擺、線上資料全部停更要好。與上面那些「資料不完整就不准輸出」的
# 步驟性質不同,那些錯了會讓讀者看到假資料,這支錯了只是熱度不新鮮。
log "compute-topic-scores.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/compute-topic-scores.mjs"; then
  log "WARN: compute-topic-scores 失敗,沿用上一輪分數(不中斷 export)"
fi

# reaction 計數從 D1 回流(2026-08-21)。要在 export 之前跑,否則匯出的是上一輪的數字。
# **不 fail-closed**,理由同上一步:Worker 打不通只會讓 place/event 的 emoji 排序不新鮮
# (前端仍會用 /v1/reactions/summary 微調),不會讓任何資料失真。
log "sync-reactions-from-d1.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/sync-reactions-from-d1.mjs"; then
  log "WARN: sync-reactions-from-d1 失敗,沿用上一輪 reaction 計數(不中斷 export)"
fi

# 草案 §23/§25 的 Job 9(Feed Expiration)與 Job 10(Comment Activity),2026-08-22 上線。
# 兩個 job 在 Worker 端合成一次掃描(D1 免費額度按 rows_read 計)。
# **不 fail-closed**:它改的是 D1 的貼文活性,與本支要輸出的靜態資料無關;
# 打不通只是熱度不新鮮,不該讓線上資料整批停更。
log "feed-maintenance.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/feed-maintenance.mjs"; then
  log "WARN: feed-maintenance 失敗,貼文活性這一輪不更新(不中斷 export)"
fi

# 草案 §34 Job 18(Ranking Snapshot)。要在 compute-topic-scores **之後** ——
# 它存的就是那一輪算出來的名次。granularity 用 hourly 而不是草案的 15m,
# 理由寫在腳本檔頭(分數每小時才變一次,存四份一樣的不是歷史是雜訊)。
log "ranking-snapshot.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/ranking-snapshot.mjs"; then
  log "WARN: ranking-snapshot 失敗,這一小時沒有快照(不中斷 export)"
fi

# 草案 §35 Job 19(Analytics Aggregation)。刻意沒有 page_views —— 見腳本檔頭。
log "analytics-aggregate.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/analytics-aggregate.mjs"; then
  log "WARN: analytics-aggregate 失敗(不中斷 export)"
fi

log "update-local-data.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/update-local-data.mjs"; then
  log "FAILED: 在地資料來源驗證／更新未通過；停止輸出，避免線上顯示未核對資料"
  record_job failed 0 0 0 1 "update-local-data.mjs failed"
  exit 1
fi

log "review-topic-content.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/review-topic-content.mjs"; then
  log "FAILED: Topic 內容與結構自動守門未通過"
  record_job failed 0 0 0 1 "review-topic-content.mjs failed"
  exit 1
fi

# 需求主題國(Topic 頁 description 第一句要講哪一國)。必須排在 export-data 之前 ——
# 它的結論要進 facts.json。**不 fail-closed**:算不出來只是這一輪沿用上一輪的結論,
# 前端本來就會在沒有結論時退回本市場那一國(＝2026-08-21 的行為),不會顯示假資料。
log "gsc-demand-country.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/gsc-demand-country.mjs"; then
  log "WARN: gsc-demand-country 失敗,這一輪沿用既有的需求主題國(不中斷 export)"
fi

log "export-data.mjs ..."
EXPORT_OUT="$("$NODE_BIN" "$REPO/scripts/export-data.mjs" 2>&1)"
EXPORT_RC=$?
echo "$EXPORT_OUT"
if [ $EXPORT_RC -ne 0 ]; then
  log "FAILED: export-data.mjs exited $EXPORT_RC"
  record_job failed 0 0 0 1 "export-data.mjs exited $EXPORT_RC: $(echo "$EXPORT_OUT" | tail -3 | tr '\n' ' ')"
  exit 1
fi
log "check-data-completeness.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/check-data-completeness.mjs"; then
  log "FAILED: 資料完整性守門未通過"
  record_job failed 0 0 0 1 "check-data-completeness.mjs failed"
  exit 1
fi
# 內容厚度守門(2026-08-19 加)。既有的 completeness 只驗「欄位齊不齊」,驗不到
# 「厚不厚、國別夠不夠、逐國來源掛不掛得住、排行榜是不是空頁」——那次 GA/GSC 診斷
# 查出的六項缺陷,前面每一支 gate 都是綠燈放行的。存量以 baseline 凍住只能升不能降。
log "check-content-depth.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/check-content-depth.mjs"; then
  log "FAILED: 內容厚度守門未通過(看缺口:node scripts/check-content-depth.mjs --report)"
  record_job failed 0 0 0 1 "check-content-depth.mjs failed"
  exit 1
fi

# 心跳(2027-01-01):匯出與守門都過了才寫,每 6 小時最多改一次;主站 /health.json 靠它。
# **不 fail-closed**:寫不出來只會讓看板顯示「太久沒成功」。
log "export-heartbeat.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/export-heartbeat.mjs"; then
  log "WARN: export-heartbeat 失敗(不中斷 export)"
fi

# 草案 §31/§32 的 Job 15(Content Quality Check)與 Job 16(Duplicate Check)。
# **不是閘門** —— 擋發布的是上面那幾支 check-*;這一支負責把判定**留下來**,
# 讓「哪些 Topic 一直在 needs-review」變成查得到的問題,而不是每次重跑全部閘門才知道。
# 位置刻意在 export 與所有閘門**之後**:它讀的是 data/ 的產出,而且是這一輪剛寫出來的那一份。
# 草案 §12/§13 的 Job 1/2(來源清冊與爬搜),2026-08-22 上線。
# 清冊是 content/source-registry.json(人工入口);這一支匯入它,再抓 next_crawl_at
# 到期的來源。**每輪上限 25 個**:同網域串行 + Crawl-delay,抓太多會讓 hourly 變慢,
# 而低頻來源一天只需要碰一次,不必急。
# ⚠ 爬蟲守則見腳本檔頭 —— robots.txt、Crawl-delay、表明身分、不繞過存取控制。
# **不 fail-closed**:抓不到來源不影響本站要輸出的任何資料。
# R2 冷資料歸檔(docs/02-data-model.md §4 §6)。每小時跑但一輪只搬 50 筆 ——
# R2 沒有批次寫入,一筆一次往返。判準是「超過 30 天」,所以平常這一支什麼都不做。
# ⚠ 唯一一種會真的弄丟資料的失敗是「以為存進去了於是把原文清掉」,
#   所以兩邊都是先寫 R2、確認成功、才清原文;Worker 沒綁 R2 時明確回 503。
# **不 fail-closed**。
# Topic 語意索引(草案 §57;docs/02-data-model.md §2.7)。只推指紋變了的 ——
# 每一次 upsert 都要跑一次 embedding,而 Workers AI 是按用量計的。
# 要在 import-topics 之後(名字與 keywords 才是最新的)。**不 fail-closed**:
# 索引不新鮮只是搜尋結果少一個 Topic,不該讓線上資料停更。
# GA4 每日拉取(docs/02-data-model.md §8)。掛在每小時但**自我節流成每日**
# (job_locks 對齊 UTC 當日)—— 新增 cron 排程行屬 C 級改動,先問用戶;
# 用鎖節流的效果一樣,而且少一個要維護的排程行。
# 🔴 拉進來的數字**不准算 HotScore 的瀏覽面**(2026-08-20 拍板);用途是報表。
# **不 fail-closed**。
log "ga4-daily.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/ga4-daily.mjs"; then
  log "WARN: ga4-daily 失敗,今天沒有 GA4 報表資料(不中斷 export)"
fi

# GA4 與 GSC 的搜尋工作要留成每日可比較的快照；腳本自己用 job_locks 對齊 UTC 日,
# 所以掛在 hourly 不會每小時重寫,也不需要新增一條 cron。這是報表／工作清單,
# 不接 HotScore,且 query/page 仍只留在主機 SQLite。
log "seo-growth.mjs --record ..."
if ! "$NODE_BIN" "$REPO/scripts/seo-growth.mjs" --record --days 28; then
  log "WARN: seo-growth record 失敗,今天沒有成長快照(不中斷 export)"
fi

log "sync-search-index.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/sync-search-index.mjs"; then
  log "WARN: sync-search-index 失敗,語意索引這一輪不更新(不中斷 export)"
fi

log "archive-to-r2.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/archive-to-r2.mjs"; then
  log "WARN: archive-to-r2 失敗,冷資料這一輪不搬(不中斷 export)"
fi

log "source-refresh.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/source-refresh.mjs"; then
  log "WARN: source-refresh 失敗,這一輪沒有更新來源(不中斷 export)"
fi

log "quality-check.mjs ..."
if ! "$NODE_BIN" "$REPO/scripts/quality-check.mjs"; then
  log "WARN: quality-check 失敗,這一輪沒有品質標籤(不中斷 export)"
fi
WROTE="$(echo "$EXPORT_OUT" | grep -c '^write ')"

# --- 2. 只看受管理輸出有沒有變 -----------------------------------------------
CHANGED="$(git status --porcelain -- data/ content/local-sample-data.json content/topic-regional-notes.json | wc -l)"
if [ "$CHANGED" -eq 0 ]; then
  log "managed output unchanged — skip commit & push (files written this run: $WROTE)"
  record_job skipped "$WROTE" 0 0 0
  exit 0
fi
log "managed output has $CHANGED changed path(s) — committing"

# --- 3. commit(只加受管理輸出,不用 git add -A) -------------------------------
git add -- data/ content/local-sample-data.json content/topic-regional-notes.json || { log "FAILED: git add"; record_job failed "$WROTE" 0 0 1 "git add managed output failed"; exit 1; }

# 保險:即使 index 裡混進別的東西也只 commit 受管理輸出(限定路徑)
if ! git commit -q -m "chore(data): hourly export $(date -u +%Y-%m-%dT%H:%MZ)" -- data/ content/local-sample-data.json content/topic-regional-notes.json; then
  log "FAILED: git commit"
  record_job failed "$WROTE" 0 0 1 "git commit failed"
  exit 1
fi
COMMIT="$(git rev-parse --short HEAD)"
FILES="$(git show --stat --oneline HEAD | tail -1)"
log "committed $COMMIT ($FILES)"

# --- 4. push(容忍無 remote) -----------------------------------------------
if ! git remote get-url origin >/dev/null 2>&1; then
  log "no 'origin' remote — commit kept locally, push skipped"
  record_job failed "$WROTE" "$CHANGED" 0 0 "commit $COMMIT ok but no origin remote; push skipped"
  exit 0
fi

PUSH_OUT="$(git push origin "$BRANCH" 2>&1)"
PUSH_RC=$?
if [ $PUSH_RC -ne 0 ]; then
  log "push FAILED (rc=$PUSH_RC): $PUSH_OUT"
  record_job failed "$WROTE" "$CHANGED" 0 0 "commit $COMMIT ok but push failed: $(echo "$PUSH_OUT" | tail -2 | tr '\n' ' ')"
  exit 1
fi

log "pushed $COMMIT to origin/$BRANCH"
record_job success "$WROTE" "$CHANGED" 0 0
exit 0
