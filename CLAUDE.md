# aeiou.now — 專案手冊(每次 session 自動載入)

> 本檔是**索引與紅線**,不是現況報告。SEO／GSC／GA4 任務的可持續交接快照在
> [`docs/seo-current-state.md`](docs/seo-current-state.md)，開始相關任務先讀它。
> 詳細內容:`docs/01-architecture.md`(架構)、`docs/02-data-model.md`(**資料結構權威文件**)、
> `docs/briefs/api-contract.md`(API 契約)、`docs/briefs/daily-question.md`(**每日世界一問規格**)、
> `docs/05-job-pipeline.md`(**19 job 對照表**:哪一支實作哪一個、為什麼節奏不是全部 15 分鐘)、
> `docs/TODO.md`(**待辦**)。

## § 現況一律用指令查(本手冊第一鐵則)

**本檔與 `docs/` 底下的規格文件禁止寫死「現況數字與狀態描述」**——表數、頁數、Topic 數、
貼文數、站台是不是最新、翻譯完成幾語、哪些 job 跑過……文件只寫**查法**,答案以指令輸出為準。
歷史事實(含當時數字)只進「事故」條目並標日期。**唯一例外是
`docs/seo-current-state.md`**：它是有日期、有來源、有有效期的工作交接快照，供延續同一個 SEO 任務，
不是 live truth；每次正式量測後更新，超過 7 天或狀況變動就回到指令查。發現其他檔寫死現況,當場改成查法。

| 要知道什麼 | 查法(皆已實測) |
|---|---|
| 主機庫有哪些表、各表幾筆 | `sqlite3 db/aeiou.sqlite ".tables"`;筆數 `sqlite3 db/aeiou.sqlite "SELECT 'topics',COUNT(*) FROM topics UNION ALL SELECT 'posts',COUNT(*) FROM posts"`(依需要換表名) |
| D1 有哪些表 | `cd api && npx wrangler d1 execute aeiou-ugc --remote --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"` |
| Worker 網址與版本 | `cd api && npx wrangler deployments list \| head -20` |
| Worker 現在活著嗎 | `curl -s -o /dev/null -w '%{http_code}\n' "$(cat docs/.api-url 2>/dev/null || echo https://aeiou-api.lightman-chang.workers.dev)/v1/me"` |
| **線上資料有多新**(與「是不是最新版」不同,見下) | `git log -1 --format=%cr -- data/`(最後一次 data 匯出距今多久);異常判準:超過約 2 小時就該查 `jobs` 表 |
| 某站線上是不是最新版 | `curl -s https://<站網域>/.build-id`(網域見下方映射表)與 `git rev-parse HEAD` 比對(**不是比 HTTP 200**,舊版也回 200) |
| 七站分別是哪一版 | `SHA=$(git rev-parse HEAD); for d in aeiou.now en.aeiou.now jp.aeiou.now cn.aeiou.now hi.aeiou.now id.aeiou.now br.aeiou.now; do printf '%-14s %s\n' "$d" "$(curl -s https://$d/.build-id \| tr -d '[:space:]' \| cut -c1-7)"; done; echo "期望 ${SHA:0:7}"` |
| 某站網域綁定/HTTPS 狀態 | `gh api repos/weiqi-kids/aeiou-pages-<x>/pages --jq '{cname,https_enforced,status}'` |
| 某站的 Pages 是否還在建 | `gh api repos/weiqi-kids/aeiou-pages-<x>/pages/builds/latest --jq .status` |
| CI 最近跑得如何 | `gh run list -R weiqi-kids/aeiou.now --limit 5` |
| cron 排程現況 | `cat /etc/cron.d/aeiou*` —— ⚠ **要加星號**:核心管線在 `aeiou`,但同前綴還可能有一次性任務的獨立檔(只查 `aeiou` 會漏掉)。`ls /etc/cron.d/aeiou*` 先看有幾個 |
| **看門狗最近說了什麼／現在有沒有異常** | `node scripts/watchdog.mjs --report`(唯讀,不發訊息);它送過的訊息在 `logs/watchdog.log`。它守 dlq／各 job 節奏／hourly-export 連敗或超過 3 小時沒有一輪走到底／分支不在 main／CI 連紅／CI 沒綠且七站 .build-id 落後,只在**狀態改變**時發 Slack(2026-09-17 起) |
| **hourly-export 連續失敗了嗎** | `sqlite3 db/aeiou.sqlite "SELECT status,datetime(scheduled_at,'unixepoch') FROM jobs WHERE job_name='hourly-export' ORDER BY scheduled_at DESC LIMIT 5"` |
| **每小時更新整條鏈還活著嗎**(匯出→推送→CI→部署) | `curl -s https://aeiou.now/health.json`(只有主站有;時間來自主機匯出成功時寫的 `data/meta/heartbeat.json`,每 6 小時最多改一次,超過 12 小時沒變就是停了) |
| **在地來源哪幾個在隔離中**(它們掛的地點／活動正在下架) | `cat db/.local-source-quarantine.json`;或 `sqlite3 db/aeiou.sqlite "SELECT status,error_message FROM jobs WHERE job_name='local-source-quarantine' ORDER BY scheduled_at DESC LIMIT 1"` —— `partial_success` 就有東西在隔離,訊息逐筆點名(2026-09-17 起來源核對失敗**逐筆隔離**,不再擋整條 hourly-export;來源恢復自動解除) |
| **逐頁索引狀態的時間序列**(逐國頁退場判準的輸入:連續 ≥3 輪 Discovered-not-indexed 且首見 ≥21 天) | `node scripts/url-inspection-sweep.mjs --report`;某一頁的歷史 `sqlite3 db/aeiou.sqlite "SELECT sweep_id,coverage_state,last_crawl_time,referring_count FROM url_inspections WHERE url='https://<站>/topic/<slug>/<cc>/' ORDER BY sweep_id"`。⚠ 報表第一行是判讀前提:2026-09-02 之後的未索引可能是站級狀態不是頁薄 |
| **站級每日曝光/點擊曲線**(判 2026-09-02 站級降權有沒有回來) | `node scripts/gsc-topic-metrics.mjs --report`(最近 14 天 all 與七 host);更長區間 `sqlite3 db/aeiou.sqlite "SELECT metric_date,impressions,clicks FROM site_search_daily WHERE host='all' ORDER BY 1"` |
| **各國官方假日公告出了沒**(母表 estimated 格子該不該去抄) | `node scripts/announcement-watch.mjs --report`;或 `sqlite3 db/aeiou.sqlite "SELECT status,error_message FROM jobs WHERE job_name='announcement-watch' ORDER BY scheduled_at DESC LIMIT 1"` —— `partial_success` 就是有公告出現/對上/變了/逾期,逐筆點名並附「母表仍有 N 筆 estimated」。腳本**絕不改日期**,抄完把 `content/announcement-watch.json` 那一筆的 `resolved` 填上日期。⚠ 「回 200」不等於「出了」:dfe.gov.in 的 2027 PDF 回 200 但內容是首頁(軟 404),腳本會判 missing |
| **假日 .ics 有沒有把估算日期寫進去／有沒有漏掛頁面網址** | build 後 `grep -l 'Date status: estimated' site/dist/holidays/*.ics site/dist/holidays/*/*.ics`(應為空);`for f in site/dist/holidays/*/*.ics; do [ "$(grep -c '^URL:' $f)" = "$(grep -c '^BEGIN:VEVENT' $f)" ] || echo "$f 不相等"; done`;滾動訂閱檔 `ls site/dist/holidays/*.ics`(2026-09-17 起,估算與地方變體不進 ICS,CSV 照舊) |
| **審核工作檯有東西等人看嗎** | `node scripts/moderation-queue.mjs --report`(pending 那一行) |
| **活動還夠不夠**(活動只會過期,不會自己長出來) | `sqlite3 db/aeiou.sqlite "SELECT status,error_message FROM jobs WHERE job_name='local-event-runway' ORDER BY scheduled_at DESC LIMIT 1"` —— `partial_success` 就是有市場見底,訊息裡**逐市場點名**。要現算明細:`node scripts/update-local-data.mjs --offline --check-only \| grep -A9 活動存量`(不帶 `--offline` 會逐頁核對外站、跑約兩分鐘)。⚠ **判準是逐市場,不是全站加總**(2026-08-30 改):某一市場未來 < 3 場、或最近一場 > 14 天就 WARN;門檻 `AEIOU_EVENT_RUNWAY_MIN` / `AEIOU_EVENT_RUNWAY_DAYS`。舊版架在全站加總上,實測「未來 42 場」全過關的同時 jakarta 兩個月內零場 |
| **哪些 Topic 掛得到地點/活動** | `sqlite3 db/aeiou.sqlite "SELECT COUNT(DISTINCT topic_id) FROM place_topics"`(events 換成 `event_topics`)。⚠ **每個站只看得到自己市場那一城**,所以驗收要在該語系的 build 裡查 |
| 內容品質標籤現在長怎樣 | `node scripts/quality-check.mjs --report` |
| 來源清冊抓到哪了 | `node scripts/source-refresh.mjs --report` |
| 排名快照存了多久 | `node scripts/ranking-snapshot.mjs --report` |
| 冷資料搬走多少 | `node scripts/archive-to-r2.mjs --report` |
| **語意搜尋現在找不找得到某個詞** | `curl -s -G "$API/v1/search" --data-urlencode "q=<詞>" \| python3 -m json.tool`;要校準門檻加 `--data-urlencode "min_score=0.3"` 看分佈 |
| 最近的 job 成敗 | `sqlite3 db/aeiou.sqlite "SELECT job_name,status,datetime(scheduled_at,'unixepoch'),error_message FROM jobs ORDER BY scheduled_at DESC LIMIT 20"` |
| 哪些 job 進了 DLQ | `sqlite3 db/aeiou.sqlite "SELECT * FROM jobs WHERE status='dlq'"` |
| 有沒有待翻譯的貼文 | `curl -s -H "Authorization: Bearer $(cat ~/.config/aeiou/sync-secret)" "$API/internal/ugc/pending-translation?limit=50" \| head -c 300` |
| i18n 有沒有未翻的佔位 | `grep -l '\[TODO\]' site/src/i18n/*.json` |
| 七檔 i18n key 是否一致 | `python3 -c "import json,glob; s={f:set(json.load(open(f))) for f in glob.glob('site/src/i18n/*.json')}; b=s['site/src/i18n/zh-TW.json']; print(all(v==b for v in s.values()), len(b))"` |
| 靜態 JSON 產出了什麼 | `find data -type f -name '*.json' \| sort` |
| **假日總表產得出幾格**(七站門檻各自算,別引用寫死數字) | `curl -s https://<站網域>/sitemap.xml \| grep -c '/holidays/'`;本機逐格看 `(cd site && LOCALE=zh-TW pnpm build) && ls site/dist/holidays/*/` |
| **某個新頁型 Google 到底來過沒有**(判「上線了但沒效果」的第一步) | `inspectUrl` 看 `coverageState` 與 `lastCrawlTime`;`referringUrls` 是 0 就是**沒有站內入口**,那是自己的問題不是 Google 的 |
| **sitemap 的 lastmod 有沒有漏頁** | `curl -s https://aeiou.now/sitemap.xml \| grep -c '<lastmod>'` 與 `\| grep -c '<loc>'` —— 兩個數字**必須相等** |
| **lastmod 有沒有再變成「每頁都是今天」** | `curl -s https://aeiou.now/sitemap.xml \| grep -o '<lastmod>[^<]*' \| cut -c10-19 \| sort \| uniq -c \| sort -rn \| head` —— 出現「一個日期佔掉全部」就是 2026-08-27 修掉的那個坑又回來了 |
| **Google 看過新版標題／摘要了沒**(調文案之前的必查) | `node scripts/crawl-freshness.mjs`(配額吃緊加 `--sample 20`)—— 重爬比例沒到 70% 就**不要調文案**,GSC 的曝光/點擊還混著舊摘要 |
| **Google 上次來爬是什麼時候**(判「改版看不到效果」是不是因為它還沒來) | 用 `inspectUrl` 看 `lastCrawlTime`;GSC 資料本身固定落後 2–3 天,改版當天查一定看不到 |
| repo 有哪些站 | `gh repo list weiqi-kids --limit 100 \| grep aeiou` |
| 有沒有殘留的背景 server | `pgrep -af '[a]stro (dev\|preview)'; pgrep -af '[h]ttp\.server'` |
| **Bot 防護現在是開是關** | `curl -s "$API/v1/me" \| grep -o '"turnstile":{[^}]*}'`(兩個環境值都設才 required=true;七站不必為了開關重建) |
| reaction 計數回流了什麼 | `sqlite3 db/aeiou.sqlite "SELECT target_type,COUNT(*),SUM(total) FROM reaction_totals GROUP BY 1"` |
| **Topic 頁第一句該講哪一國**(需求主題國;沒結論=退回本市場那一國) | `node scripts/gsc-demand-country.mjs --report` —— 印出過門檻與未過門檻的格子 |
| **跨國/制度型查詢排在哪**(改版效果的唯一判準) | `node scripts/seo-health.mjs` 的 ③ 層「意圖分類」兩行(曝光加權平均名次)。⚠ 要先確認 Google 重爬過:`inspectUrl(...)` 的 `lastCrawlTime`(回傳**就是** indexStatusResult,沒有 `.inspectionResult` 那層) |
| 題庫有幾題、涵蓋到哪天 | `sqlite3 db/aeiou.sqlite "SELECT kind,COUNT(*),MIN(qdate),MAX(qdate) FROM questions GROUP BY kind"` |
| 線上投票數(D1) | `cd api && npx wrangler d1 execute aeiou-ugc --remote --command "SELECT COUNT(*) n, COUNT(DISTINCT question_id) q FROM question_votes"` |
| **搜尋曝光累積了幾天**(判「診斷有沒有判別力」的前提) | `sqlite3 db/aeiou.sqlite "SELECT COUNT(DISTINCT metric_date) days, MIN(metric_date), MAX(metric_date), SUM(impressions) FROM topic_search_metrics WHERE scope='global'"`——天數太少時 `seo-health.mjs` ③ 的佔比不進瓶頸清單(判準寫在該檔) |
| 某個 Topic 的搜尋表現 | `sqlite3 -header -column db/aeiou.sqlite "SELECT t.slug,m.locale,SUM(m.impressions) imp,SUM(m.clicks) clk,ROUND(SUM(m.position_sum)/SUM(m.impressions),1) pos FROM topic_search_metrics m JOIN topics t ON t.topic_id=m.topic_id WHERE m.scope='global' GROUP BY t.slug,m.locale ORDER BY imp DESC LIMIT 15"` |
| **D1 用量(讀寫列數、查詢次數)** | `cd api && npx wrangler d1 info aeiou-ugc`——看 `rows_written_24h` 與 `rows_read_24h`。判準:**寫入量應該與真人流量同一個量級**;寫遠大於讀就是自己的同步在灌(2026-08-20 事故) |

---

## ⚠ 版面與資訊架構的權威來源 = 產品草案

`/root/.claude/uploads/83eae670-5a5c-4c2f-a5cf-010b9c859fc1/e4a71c35-global_topic_platform_full_spec.md`

**要改任何頁面版面之前必須打開它讀,不准只憑本檔或計劃裡引的「草案 §44」這種編號辦事。**
關鍵節次:§1 產品定位、§22 Feed 三種排序、§44 Topic Page 完整 UI(含框線雛形)、§45 Ask the World、
§46 全球排行榜、§47 國家熱度、§54 前台首頁、§55 首頁必須有「現在」、§56 即時性原則。

> **事故(2026-08-11)**:整站重做時,交辦書照抄了計劃裡的「草案 §44 版面」編號往下發,
> 沒有任何一方打開過草案本體,結果做出雜誌文章網站而非**主題頁論壇**。
> **教訓:引用章節編號不等於讀過那份文件。**
>
> **事故(2026-08-11)**:主對話自行編了產品標語與統計數字寫進交辦書當「核心命題」,agent 照抄上首頁。
> **教訓:產品文案、品牌口吻、定位語句一律是用戶的東西**,不得代寫後當成既定前提交辦。
> 用戶核准「視覺重做」時,**範圍不是我能加的**(反面同樣成立)。

---

## 這是什麼:主題頁論壇

每個 Topic 自己就是一個看板。主題頁 = 議題介紹 + 討論串本身;討論不是附掛在文章底下的留言區,
而是那一頁存在的理由。首頁是看板列表,不是產品介紹頁。

### 階層(搞混這個是多輪返工的共同原因)

```
World
└── Topic(看板)
    ├── 議題介紹          全世界怎麼過、國旗、店家、活動 ← Topic 頁的靜態內容
    └── Post(討論串)      ← 動態,來自 Worker
        └── Comment(留言)
```

| 頁面 | 是什麼 | **絕對不該有** |
|---|---|---|
| **首頁**(`/`) | 近期話題:當令的 Topic 清單,每列右邊掛該 Topic 最熱三篇 | ❌ 時窗切換 ❌ 熱門話題區 ❌ 大家正在聊區 ❌ 店家/活動獨立清單 ❌ 同一個 Topic 出現在兩個區塊 |
| **熱門話題**(`/topics/today/`) | 依熱度排的 Topic 清單 | — |
| **附近訊息**(`/topics/nearby/`) | **有在地資訊的 Topic** | ❌ 一份店家清單 |
| **活動資訊**(`/topics/events/`) | **有活動的 Topic** | ❌ 一份活動清單 |
| **排行榜**(`/rankings/<窗>/`) | 純 Topic 排名 | 24H/72H/7D/1M/3M/1Y 切換**只在這裡** |
| **Topic 頁**(`/topic/<slug>/`) | 單一看板 | ❌ 熱度時窗切換 ❌ 徽章 `<ul>` ❌ 七語堆疊 |
| **逐國頁**(`/topic/<slug>/<cc>/`) | 一個 Topic 在**一個國家**的答案(2026-08-26 用戶核准) | ❌ 討論室 ❌ 在地/活動區塊 ❌ 熱度 |
| **假日總表**(`/holidays/<cc>/<年>/`) | 一個**國家**在一年裡的**全部**法定假日,依日期排(2026-08-27 用戶核准) | ❌ 熱度 ❌ 討論室 ❌ 從 Topic 反推的清單 |
| **找不到頁面**(`404.html`,任何不存在的網址) | 一句話 + 回首頁 + 熱門主題 + 活動入口(2026-12-25 用戶核准) | ❌ canonical／hreflang／JSON-LD(它沒有自己的網址) ❌ 相對路徑 ❌ 討論串 |

> **判準:同一批資料在同一頁出現兩次,就是階層沒分清楚。**

**首頁的「今天的世界」與底下的 Topic 清單互斥**(2026-08-27 用戶拍板):
上面出現過的 Topic,下面不再列。方向不能反過來 —— 底下那份是**全站 Topic 清單**,
拿它去排除「今天的世界」會把那一區清空,而草案 §55 明訂首頁必須有「現在」。
實作在 `site/src/pages/index.astro` 的 `todayWorldTopicIds`。
查:`(cd site && LOCALE=zh-TW pnpm build)` 後比對 `site/dist/index.html` 裡
`<section class="tw">` 與 `id="trending"` 兩段的 `/topic/<slug>/` 連結,交集必須是空的。

### 逐國頁(2026-08-26 用戶核准;草案沒有這一層,是刻意加的)

`/topic/<slug>/<國碼小寫>/`。**Topic 頁一個字都沒少**——這是額外入口,不是把 Topic 頁拆開
(草案 §5「Local Research → Topic Engine → Global Topic」那條沒有被推翻)。

- **為什麼加**:站上排得上去的只有「專有名詞 + 年份」這一種查詢,而排進前 15 的帶國名查詢
  **全部**是「本市場的人問外國的事」。排名單位是 (Topic × 國家 × 年份) 這一格,不是 Topic。
- **title 的形狀就是那個查詢**:本市場那一國用當地叫法(`農民節 2026｜台灣:收成與感恩`),
  其餘國家用「國名:Topic 名」(`印尼:齋戒月與開齋節 2027`,對上 `2027印尼齋戒月`)。
  ⚠ 外國的 `local_name` **不准進 title** —— 第一版寫成一律用,D5 當場擋下
  「行憲紀念日（同日為聖誕節）」出現在 pt-BR 站的標題。
- **薄頁不產出**:判準只有一份 `site/src/lib/country-cells.mjs`(`countryCellsFor`),
  getStaticPaths、sitemap、Topic 頁的 h3 連結三處都吃它,所以不會連到 404。
  門檻 260 字元的實測依據寫在該檔註解。
- **產出≠收錄**(2026-10-14 用戶拍板縮小可收錄範圍):判準只有一份 `site/src/lib/indexability.mjs`
  (該國獨有字數以 zh-TW 段量、低於門檻或與兄弟國頁太像=薄)。薄的格子在七站都
  標 `noindex, follow` 並移出 sitemap(2026-11-22 用戶拍板 zh-TW、cn 比照收窄,原本這兩站一律可收錄)
  （2026-11-03 用戶拍板取消 GSC 白名單；id、jp 另外只留首頁和 Topic 頁，見 `site/src/lib/indexability.mjs`）。
  **這類 noindex 只對 Google**(2026-12-19 用戶當面決定):只輸出 `<meta name="googlebot" content="noindex, …">`,
  通用 `robots` 維持 index,Bing 等其他引擎照收 —— 當天 Bing 診斷這類頁在 Bing 排前幾名、約占 Bing 點擊四分之一。
  主 sitemap 照舊不列;另產 `sitemap-bing.xml`(`site/scripts/sitemap-bing.mjs`,主 sitemap+這些頁),
  **不寫進 robots.txt**,逐站在 Bing Webmaster 提交
  (`node /mnt/customers/seo-ops/bin/bing-webmaster.mjs --submit-sitemap https://<站>/ https://<站>/sitemap-bing.xml`),IndexNow 也讀它。
  維持全引擎 noindex 的只有 merged Topic alias 轉址殼頁、筆數不足的排行榜時窗與 404 頁。「可收錄」在本檔與程式裡一律指 Google。
  查線上:`curl -s https://<站>/topic/<slug>/<cc>/ | grep -o '<meta name="\(robots\|googlebot\)" content="[a-z]*'`
  頁面模板、sitemap、`check-seo.mjs` 三處吃同一支。hreflang 只列「存在且可收錄」的語系
  (逐國頁與假日總表由頁面傳 `pageLocales`／`hreflangLocales` 給 BaseLayout;noindex 頁不輸出 hreflang),
  x-default 指 zh-TW 主站(`X_DEFAULT_LOCALE`,seo.mjs);`check-seo.mjs` 逐頁對帳。
  hreflang 的 `<link>` 不進 lastmod 指紋(page-fingerprint.mjs),改群組不會推全站 lastmod。
  查前後數字:`cd site && node scripts/indexability-report.mjs`(加 `--list en` 列出名單)
- 查法:`(cd site && LOCALE=zh-TW pnpm build) && ls site/dist/topic/ramadan-and-eid/`

### 假日總表(2026-08-27 用戶核准;草案沒有這一層,提案見 `docs/briefs/holidays-index.md`)

`/holidays/<國碼小寫>/<年>/`,七站 × 七國各自算門檻。**軸與逐國頁不同**:逐國頁是
「一個 Topic 在一個國家」,這一頁是「一個國家在一年裡的全部假日」。

- 🔴 **資料是獨立權威,不從 Topic 反推**:`content/national-holiday-calendars.json`
  (逐國年度公告抄錄)+ `content/holiday-system-notes.json`(制度說明與**逐年說明**,七語)。
  Topic 覆蓋不等於一國的法定假日清單 —— 一份漏掉國慶日的假日表比沒有這一頁更糟。
- **薄頁不產出**:判準只有一份 `site/src/lib/holidays.mjs`(`holidayCellsFor`),
  getStaticPaths、sitemap、逐國頁的入口三處都吃它,所以不會連到 404。
- **`date_status` 說不出「欄位語意逐年不同」**:中國 2026 的起迄是含調休的實際放假,
  2027/2028 是法定天數區間。這種差異走 `year_notes`(七語),印在表格上方,不能只靠標籤。
- **它沒有站內入口就等於不存在**:上線當天 URL Inspection 抽驗四頁全是
  `URL is unknown to Google`、`referringUrls` 0(同 `/rankings/3m/` 那次)。
  入口現在掛在逐國頁底部;`scripts/indexnow.mjs` 也吃 `holidays` 這份資料指紋。
- 查法:`curl -s https://aeiou.now/sitemap.xml | grep -c '/holidays/'`;
  逐格看:`(cd site && LOCALE=zh-TW pnpm build) && ls site/dist/holidays/*/`

### 導覽 = Topic 的排序

導覽列在右上角:**首頁、熱門話題、附近訊息、活動資訊、+ 具體 Topic**。
前四項**不是四種內容,是同一份 Topic 清單的四種排序/篩選**;點任何一項看到的都是 Topic 清單。

### Topic 頁版面(2026-08-11 定版)

```
┌─────────────────────────────────────────────┐
│ header > .head-main(整幅寬)                  │
│   cover 圖 | 標題 + 「🌎 全世界怎麼過 ↓」同一行 │
│            | 本站語系的說明(只有一段)         │
├──────────────────────┬──────────────────────┤
│ 左 50%                │ 右 50%               │
│  📍 #nearby           │  💬 #talking         │
│  🎉 #events           │                      │
└──────────────────────┴──────────────────────┘
        ↓ 整頁最下面
   國名列 + 全世界怎麼過 #world(電腦版 ≥1024px 預設打開;手機、平板收合,點頁首連結才展開。
   2026-12-24 用戶決定;畫面上一律不用國旗與圖釘 emoji)
```

硬性:頁首高度由文字決定(cover 跟著對齊,不自己撐高);三區塊**不限高、不內捲**,內容全部顯示;
**沒有 `#ask`、沒有 `#highlights`、header 內沒有 `<ul>`**。

### 討論串的四態(不可混用;2026-08-20 用戶指正後改定)

| 狀態 | 何時 | 呈現 |
|---|---|---|
| `loading`(**靜態預設值**) | 靜態 HTML 出廠值,也是 JS 發 fetch 之前 | 討論室載入中 |
| `open` + 空 | fetch 成功但 `posts` 為 0 筆 | 還沒有人發言 + 參與入口 |
| `open` + 有內容 | fetch 成功且有貼文 | 列出 |
| `unavailable` | fetch 失敗/非 2xx/JSON 壞/未設 API 位址 | 討論室暫時無法載入 |
| (沒有 JS) | `<noscript>` 蓋掉 loading | 討論需要 JavaScript |

> 「動態掛掉」與「還沒人發言」是兩件事;「還沒載入」也不是「掛掉」。
> **而且「還沒載入」更不是「已關閉」——討論室從來沒有被關閉過。**
>
> **事故(2026-08-20)**:靜態預設值原本是 `closed`,畫面直接印「討論室暫時關閉」。
> 於是首頁與三個清單頁上,每一張 Topic 卡都對讀者宣告一個不存在的故障(一頁 30 次),
> 不執行 JS 的爬蟲看到的是一整頁關著的論壇;`/questions/` 每張卡則印「投票暫時關閉」。
> **教訓:狀態名稱要說事實。「還沒拿到資料」的事實是 loading,不是 closed。**
> 同一組修正套用在 `DiscussionRoom` / `TopicPosts` / `QuestionCard` / `Participation` 四個元件。

### 七語系是七個獨立的站

各自 repo、各自子網域,每次 build 只吃一個 `LOCALE`。讀者只看得到一種語言——
**「本站有七種語言」不是給讀者看的資訊,不得出現在版面上**;Topic 說明也只顯示本站語系那一段。

---

## 守門七條(團隊紅線,逐字遵守)

1. 禁 px 字級——一律 `var(--text-*)` 階梯,最小 18px,內文 ≥ `--text-base`
2. 顏色只准出現在 `site/src/styles/variables.css`;**元件內連 `oklch()` 字面值也禁**,一律 `var(--color-*)`
3. 禁 `!important`
4. 禁外部 CDN(fonts.googleapis / gstatic / cdnjs / unpkg / jsdelivr)。**兩個例外**:
   `googletagmanager.com` 的 GA4;`challenges.cloudflare.com` 的 Turnstile(2026-08-21 用戶核准)。
   Turnstile 沒有自託管的做法 —— 挑戰必須由那支 script 執行。所以刻意收窄:
   **只在 Worker 的 `/v1/me` 回報 `turnstile.required=true` 時才插入**(關著時頁面上完全沒有它)、
   只在討論室元件用到、不進 BaseLayout。查:`curl -s "$API/v1/me" | grep -o '"turnstile":{[^}]*}'`
5. CSS 檔白名單:只准 `site/src/styles/{variables,global}.css`,元件樣式寫 scoped `<style>`
6. `--text-*` token 值一律 ≥18px(`clamp()` 以最小值計)
7. `build` 必須串 `check-design.mjs` 與 `check-content.mjs`,CI 與本地皆然

守門腳本原樣複製自 `/root/.claude/skills/new-astro-site/templates/`,**不得修改**。
`check-design.mjs` 寫死掃 `src/`,故 **`pnpm build` 一律以 `site/` 為 cwd**。

---

## 介面常數(契約,不是現況;一律照抄)

| 常數 | 值 |
|---|---|
| D1 資料庫 / binding | `aeiou-ugc` / `DB` |
| Worker 名 | `aeiou-api` |
| Cloudflare account_id | `9d9e58b5e0d1657b8f74bd2cbfc91ee3`(**必須 pin**;另一個 Gcmgcm 帳號不要用) |
| 同步 secret | Worker 側 `SYNC_SECRET`;主機側 `~/.config/aeiou/sync-secret`(chmod 600,**絕不進 git**) |
| deploy key 私鑰 | `~/.config/aeiou/deploy-keys/aeiou-pages-<locale小寫>`(**絕不進 git**) |
| 靜態站 API 位址 | 環境變數 `PUBLIC_API_URL` |
| GA4 量測 ID(`PUBLIC_GA4_ID`) | `G-ZMTFG68ZJ5` —— **2026-09-19 起 CI 刻意留空,七站不輸出 gtag**。理由:`/privacy/`、`/contact/`、`/terms/` 都是 404,而 GA 服務條款要求公告隱私權政策;加上七到九成是機器流量、紅線本來就規定 HotScore 不接 GA4。查:`curl -s https://aeiou.now/ \| grep -c googletagmanager`(應為 0)。要恢復先有 `/privacy/`,且**恢復會再推一次整站 lastmod**(實測 552/552 頁) |
| `REACTION_SET` | `["❤️","😂","😮","😢","🤔","🎉","👏"]`(**不含 👍**,用戶明示排除) |
| Turnstile(2026-08-21) | Worker 側 `TURNSTILE_SECRET`(secret)+ `TURNSTILE_SITEKEY`(var);**兩個都設才生效**。開關由 Worker 說了算,七個站不必為了開關重建 —— 前端問 `/v1/me` 的 `turnstile`。未設 = 不驗(碼先上線、鑰匙後到);設了之後 `POST /v1/posts` 與 `/v1/comments` 要帶 `turnstile_token` |
| reaction 可掛的對象 | `post` / `comment` / `place` / `event` |
| 主機 SQLite | `/mnt/customers/aeiou.now/db/aeiou.sqlite` |
| API 路徑參數 | `/v1/topics/:id/...` 的 `:id` = **topic_id(ULID)**,不是 slug |
| wrangler | 主機無全域指令,一律 `npx wrangler` |

### Locale ↔ Repo ↔ 子網域(唯一映射表;2026-08-15 起自訂網域上線)

| locale | publish repo | 正式網域 |
|---|---|---|
| `zh-TW` | `weiqi-kids/aeiou-pages-zh-tw` | `aeiou.now`(主站) |
| `en` | `weiqi-kids/aeiou-pages-en` | `en.aeiou.now` |
| `ja` | `weiqi-kids/aeiou-pages-ja` | `jp.aeiou.now` |
| `zh-CN` | `weiqi-kids/aeiou-pages-zh-cn` | `cn.aeiou.now` |
| `hi` | `weiqi-kids/aeiou-pages-hi` | `hi.aeiou.now` |
| `id` | `weiqi-kids/aeiou-pages-id` | `id.aeiou.now` |
| `pt-BR` | `weiqi-kids/aeiou-pages-pt-br` | `br.aeiou.now` |

`ja→jp`、`zh-CN→cn`、`pt-BR→br` 子網域與 locale **不同名**。語系用目錄分,不用 branch,全在 main。

---

## Topic 內容維護:content/topics/*.md(要寫節日就是改這裡)

**一個 Topic 一個檔:`content/topics/<slug>.md`。格式規格與完整模板見 `docs/03-topic-content.md`。**
**每日一問題庫:`content/questions.json`(唯一入口,格式與紅線見 `docs/briefs/daily-question.md`);
補題=往檔尾加題(七語齊、掛既有 topic),存檔後走同一條 hourly 管線上線。題庫用完不開天窗(前端退最近一題)。**

```
content/topics/<slug>.md   ←── 人工編輯(唯一入口)
  → node scripts/import-topics.mjs     匯入 SQLite(冪等;缺語系/缺 source 會報錯擋下)
  → node scripts/export-data.mjs       產 data/*.json(hash 沒變不寫檔)
  → build(本地)或等 cron+CI(自動)
```

- 每小時 cron 會自動跑匯入+匯出,**存檔後最慢一小時上線**;要立即看就手動跑再 build。
- **只想驗、不想寫正式庫**:`node scripts/topic-gate.mjs`(暫存庫跑匯入＋cover/日曆＋occurrence＋匯出,正式庫不動;seo-ops 大腦的 gate)。
- 七語都要在檔案裡(可先寫 zh-TW 再請 Claude 補其餘六語);每個國家至少一個**活的** source。
  來源 404 但內文要保留:那一行加 `retired=YYYY-MM-DD`(不印、不驗、仍記為出處;2026-09-17 起,見 `docs/03-topic-content.md` 規則 2)。
- `data/` 與 `db/aeiou.sqlite` 的這三張表(topic_i18n/topic_observances/topic_observance_i18n)
  都是**產物**,直接改會被下次匯入/匯出蓋掉。
- import **不碰 `topic_scores`**(分數屬排程,不是內容)。

**假日總表是另一份權威資料,不走 Topic 那條管線**:`content/national-holiday-calendars.json`
(逐國年度公告抄錄;逐國片段用 `node scripts/merge-holiday-calendars.mjs <stageDir>` 併入)
與 `content/holiday-system-notes.json`(制度說明 `text` + 逐年說明 `year_notes`,皆七語)。
兩者由 `export-data.mjs` 直接輸出到 `data/holidays/`,**不進 SQLite** ——
所以改完不必 import,跑 export 再 build 就看得到。

---

## Cron 的運行方式(全部自動化都在這裡)

| 排程 | 入口 | 做什麼 |
|---|---|---|
| 主機 `*/15 * * * *` | `scripts/cron-15min.sh` | ⑤ `moderation-queue.mjs`(草案 §33 Job 17;排最後 —— 這一輪裡唯一會改變讀者看得到什麼的一支) ① `translate-posts.mjs`:D1 撈 pending 貼文 → `claude -p` 翻六語 → 寫回 D1 + **回流主機**(UGC 進主機的唯一通道) ② `sync-topics-to-d1.mjs`:主機 Topic 副本 → D1 ③ `sync-questions-to-d1.mjs`:題庫精簡副本 → D1(2026-08-15 起) |
| 主機 `0 * * * *` | `scripts/hourly-export.sh` | 二十步。**fail-closed 的**是 import 與內容閘門那幾支(錯了會讓讀者看到假資料);**不 fail-closed 的**是分數/快照/標籤/索引/歸檔/爬搜那幾支(錯了只是不新鮮)。兩種性質不要混。 ⚠ 在地來源核對(`update-local-data.mjs`)2026-09-17 起**逐筆隔離**:某個來源 marker 對不上或連續傳輸失敗,只扣下它掛的那幾筆地點／活動,其餘照常輸出(名單 `db/.local-source-quarantine.json`,jobs 表 `local-source-quarantine`);整支只在 content/ 的資料本身壞掉時才 fail-closed。逐步說明看檔內註解,job 對照見 `docs/05-job-pipeline.md` |
| 主機 `40 4 * * *` | `gsc-topic-metrics.mjs` | GSC「date × page × country」→ 主機 `topic_search_metrics`。HotScore 瀏覽面的**唯一**來源(不接 GA4,理由見紅線)。只累積不算分數;GSC 沒有當時快照,停掉就永久失去那段曲線 |
| 主機 `10 3 * * *`(獨立檔 `aeiou-url-inspection`) | `scripts/url-inspection-sweep.mjs` | 逐頁 URL Inspection 存時間序列(每日最多 1500 筆,全站跨三天一輪;配額 2000/日與 crawl-freshness 共用)。不 fail-closed;`jobs` 表 `url-inspection-sweep` |
| 主機 `35 3 * * *`(獨立檔 `aeiou-announcement-watch`) | `scripts/announcement-watch.mjs` | 七國官方假日公告監看:出現/對上/指紋變/逾期才 `partial_success` 逐筆點名;**絕不改日期**,抄完填 `resolved` |
| 主機 `7,22,37,52 * * * *`(獨立檔 `aeiou-watchdog`) | `scripts/watchdog.mjs` | 看門狗(2026-09-17 用戶核准):唯讀讀 jobs 表／git／gh／七站 `.build-id`,異常**進入與恢復**時發 Slack,持續中每 6 小時提醒一次;狀態存 `logs/watchdog-state.json`。它是旁觀者不是關卡,壞了只會少一個提醒 |
| GitHub Actions `17 * * * *` + push | `.github/workflows/build.yml` | 七語系 matrix build → SSH 推七個 publish repo(帶 `.nojekyll` 與 `.build-id`)→ 輪詢驗證**內容真的上線**(比 build-id,不是比 200)→ `notify` job 在 run 層發 Slack(2026-09-17 起:test 紅也會說;只在第 1、3 次與之後每 6 次連敗、以及恢復時說話 —— 舊的 per-locale step 掛在被 skip 的 job 裡,09-03~17 連紅 14 天零訊息) |

- 排程本體:`cat /etc/cron.d/aeiou*`(檔內註解有逐行說明與排錯指引)。核心管線一律放 `aeiou` 那一檔;**一次性/季節性任務放同前綴的獨立檔**,生命週期不同的東西不混在一起(改核心檔屬 C 級,加獨立檔不是)。**Actions 排 17 分是刻意錯開主機整點 push。**
- log:`/mnt/customers/aeiou.now/logs/*.log`;成敗記在 `jobs` 表(查法見上表)。
- 失敗語意:+5 分、+10 分重試,第三次進 `dlq`(不再自動重試,要人工看)。`job_locks` 防重入。
- cron 環境 PATH 必須含 `/root/.local/bin`(`claude` CLI 在那);改 cron 檔屬 C 級,先問用戶。

---

## 多國語系的運行方式

**一份碼庫、七次 build、七個站。** 沒有語言切換器,讀者只看得到一種語言。

| 層 | 機制 |
|---|---|
| **UI 字串** | `site/src/i18n/<locale>.json` 七檔,key 集合必須一致(查法見上表)。zh-TW 為準源;新增 key 時其餘六語先填 `[TODO] ` 佔位,定版後一次補譯(`grep -l '\[TODO\]' site/src/i18n/*.json` 找得到) |
| **Topic 內容** | `content/topics/*.md` 內含七個 `## locale` 段(見上節);build 時每站只取自己語系那段 |
| **UGC 貼文** | 使用者用任何語言發文 → 15 分 cron 用 `claude -p` 翻**六語**(不翻原文那語)→ 前端優先顯示本站語系譯文,缺譯顯示原文+「翻譯中」。**留言不翻譯** |
| **build** | `LOCALE=<code> pnpm build`(cwd=`site/`);預設 `BASE_PATH=/`+`SITE_URL=`該站正式網域(裸執行即正確,環境變數是逃生口);CI matrix 七語各跑一次 |
| **部署** | 每語系一個 publish repo(映射表見下),deploy key 各自獨立;只推單站的手法見 `docs/TODO.md` |

**改版節奏**:版面調整期只做 zh-TW 並手動推 zh-TW 一站(用戶看線上網址確認);定版後補譯 + CI 推七站。

---

## 常用指令

```bash
# ── 資料 ──
node scripts/init-db.mjs --host-only            # 建/補主機庫
node scripts/init-db.mjs --host-only --seed     # 順便灌 db/seed/*.sql
node scripts/export-data.mjs                    # 匯出靜態 JSON(hash 沒變不寫檔)

# ── 題庫(每日世界一問;規格 docs/briefs/daily-question.md) ──
node scripts/generate-questions.mjs --until 2027-01-14   # 補到某一天(含);裸執行=往後補 90 天
node scripts/generate-questions.mjs --concurrency 8      # 同時開幾個 claude(預設 4)
node scripts/import-questions.mjs               # 權威閘門:題庫 → 主機 SQLite(冪等)
#   generate 是**冪等**的:已經有題目的日期自動跳過,只補缺的 → 中斷了原指令再跑一次就好。
#   每完成一天就寫回 content/questions.json(tmp+rename),所以被殺不會整批消失。
#   並行度**先量再調**:結束時會印「實測吞吐」。2026-08-26 實測 4→56.4s/天、8→27.6s/天
#   (per-call latency 沒被拉長,沒觸發限流);再往上沒實測過。
#   產出後一定要跑 import-questions.mjs —— 腳本自驗只是先擋一層,那支才是閘門。

# ── 管線(cron 自動跑,手動可重現) ──
node scripts/sync-topics-to-d1.mjs              # 主機 → D1 Topic 副本
node scripts/sync-reactions-from-d1.mjs         # D1 reaction 計數 → 主機(整批覆蓋;掛在 hourly)
node scripts/translate-posts.mjs                # D1 撈 pending → claude -p 六語 → 寫回 + 回流主機
bash scripts/hourly-export.sh                   # export + 只 commit data/ + push

# ── 靜態站(cwd 一律 site/) ──
cd site && LOCALE=zh-TW pnpm build
cd site && for L in zh-TW en ja zh-CN hi id pt-BR; do LOCALE=$L pnpm build || break; done

# ── 在地資料(地點/活動)──
#   一市場一個 subagent 收集 → 各寫自己的片段 local-<city_code>.json → 這支收件
#   六種常見交件錯誤與紅線清單見該檔檔頭與 docs/TODO.md「交接」段
node scripts/local-data-intake.mjs --dir <片段目錄> --check   # 只驗不寫
node scripts/local-data-intake.mjs --dir <片段目錄>           # 驗+合併+產來源目錄項
node scripts/update-local-data.mjs               # 逐頁核對 markers(這關過了才算數)

# ── 搜尋數據 ──
node scripts/crawl-freshness.mjs                # 改文案之前先問:Google 看過新版了沒
                                                #   重爬比例 <70% 就不要調文案(配額緊加 --sample 20)
node scripts/seo-health.mjs                     # 量測/索引/排名/內容四層診斷(含樣本量)
node scripts/gsc-topic-metrics.mjs              # GSC 每日 Topic 曝光累積(冪等,重跑安全)
node scripts/gsc-topic-metrics.mjs --days 480   # 回補 GSC 全部保留期
node scripts/gsc-demand-country.mjs --report    # 每個 (Topic × 站) 的需求主題國(查詢問誰,不是搜尋者住哪)

# ── Worker ──
cd api && npx wrangler deploy
cd api && npx wrangler d1 execute aeiou-ugc --remote --command "SELECT ..."

# ── 部署單一語系(定版前的節奏,不動其他六站) ──
#   見 docs/TODO.md 的「只推一站」段落;CI 會推七站,手動只推一站。
```

---

## 絕不可破壞的紅線

- **兩個權威來源**:主機 SQLite(爬搜/Topic 生產)、D1(UGC)。靜態 JSON 全是衍生品。
  R2(`aeiou-archive`)與 Vectorize(`aeiou-topics`)都是**衍生層**:前者是搬走的全文
  (列與指標都還在原處),後者是可以整個重建的索引。兩者掉了都不會弄丟事實。
- **爬蟲守則不是選項**(2026-08-22,草案 §12):遵守 robots.txt 與 Crawl-delay、
  UA 表明身分、同網域串行、**401/403 一律當「不准抓」** —— 不換 UA、不重試、不繞路,
  直接標 `ignored`。違反任何一條就不是「抓得比較多」,是這個管線不能用。
  查:`node scripts/source-refresh.mjs --report`
  ⚠ **每一支會抓外站的腳本都要各自守 robots**(2026-08-27):`source-refresh.mjs` 與
  `check-source-urls.mjs` 早就照做,但每小時跑的 `update-local-data.mjs` **沒有** ——
  它照樣每小時抓一個 robots 明文 Disallow 的網址。已補上:被 robots 擋下的來源
  標成 SKIP(永不擋輸出,也不計入任何容忍計數),並在輸出裡吵出來 ——
  那個來源這一輪等於**沒被核對過**,不能假裝驗過了。
  🔴 robots 管的是**我們的抓取**,不是那一頁能不能被引用:被 Disallow 的官方頁照樣
  可以放進 `source_urls` 給讀者點,只是我們自己不去敲它(想知道那頁寫什麼,用搜尋結果)。
  實例:`event.ttl.com.tw/tp/`(台北啤酒工場)就是這樣掛上去的,同一個地點另掛一個
  可抓的 `gov.taipei` 新聞稿供守門核對。
- **歸檔一定是「先寫遠端、確認成功、才清本地」**(2026-08-22)。唯一一種會真的弄丟資料的
  失敗是「以為存進去了於是把原文清掉」。Worker 沒綁 R2 時明確回 503,不靜靜當成功。
  ⚠ `wrangler r2 object get` **預設讀本地模擬儲存**,少了 `--remote` 會回
  「The specified key does not exist.」—— 那句話在剛清掉本地全文之後讀起來像資料沒了。
- **降級不做 fallback 快照**:動態異常時顯示 `unavailable`,**不顯示過期資料**。靜態 HTML 預設
  `data-room-state="loading"`(2026-08-20 起;**舊值 `closed` 已廢**,見上方四態表的事故)。
  curl 驗降級改查 `curl -s https://aeiou.now/topic/<slug>/ | grep -o 'data-room-state="[a-z]*"'`
  → 應為 `loading`;沒有 JS 的讀者由 `<noscript>` 收尾,不會停在永遠不結束的載入中。
- **`topics.status='archived'` 仍可發文**(只是不熱);**`posts.status='archived'` 才是永久鎖定**。同名不同義。
- **Post 翻譯前先過價值閘門**(2026-08-15,用戶拍板):同一次 claude 呼叫先判有沒有價值,
  沒價值(廣告/亂碼/灌水/詐騙)→ `status='moderation'`+`translation_status='skipped'`,
  不翻譯、feed 自動下架;判定**從寬**,不確定就留。有價值才翻**六語譯文(不翻原文那語)**、
  **Comment 不翻譯**。翻譯用 `claude -p` 訂閱 CLI,**不是 API**。
- **寫入端點有入口限流**(Worker `RATE_LIMITS`,anon_id+IP 雙鍵,超限 429):上限值是介面常數,
  改動屬契約變更要問用戶。IP 只存 sha256(SYNC_SECRET+ip),**絕不存明文 IP**。
- **`claude -p` 一律在 `/tmp` 空目錄跑,絕不在 repo 目錄跑**——claude 會把 cwd 與各層父目錄的
  `CLAUDE.md` 讀進 context,在 repo 跑等於每次呼叫白花約 12,200 tokens,且譯文行為會被手冊內容綁住。
  改 `scripts/translate-posts.mjs` 的 `cwd` 前先讀該檔檔頭(2026-08-13 實測數據在那)。
- **`claude -p` 一律明寫 `--model`,絕不吃 CLI 預設**(2026-08-20)——不帶 `--model` 時落點是
  *當下的*預設模型,實測是 `claude-opus-5[1m]`,連「只回兩個字」都要 $0.106(系統基線約 26k
  tokens,1M 檔次還加成)。翻譯與趨勢寫稿是機械任務,吃不到 Opus 的推理力,且預設值會隨 CLI
  版本漂移=管線成本不受碼庫控制。本專案 pin `claude-sonnet-5`,與 seo-ops 全機隊一致
  (查:`grep -n CLAUDE_MODEL scripts/*.mjs`;seo-ops 側查 `/root/seo-ops/sites/*.json` 的 brain.model)。
- **sitemap 的 lastmod 必須逐頁誠實**(2026-08-27)——`site/scripts/sitemap-lastmod.mjs` 在
  build 之後逐頁比對**算出來的 HTML** 指紋(正規化掉 `_astro/<hash>`、`data-astro-cid`、
  行內 `<style>`),真的變了才蓋新時間戳;上一版指紋存在 publish repo 的 `.page-stamps.json`。
  緣由:原本每頁都取 `max(內容指紋, RENDER_AT)`,而 RENDER_AT 是整包 `site/src` 的指紋、
  一天變好幾次 → **469 個 URL 的 lastmod 全部都是今天,而且天天如此**。
  後果實測:19 個 Topic 主頁最後抓取日中位數停在 08-19,而標題/摘要在 08-21/25/26 改過三次
  —— Google 一次都沒看過,「523 曝光 1 點擊」量到的是舊摘要。
  🔴 **不要為了「讓 Google 知道我改版了」把整站時間戳一起推新** —— 那正是這個坑。
  改標題會推(實測 46 頁)、純換 CSS 不會(實測 0 頁),這才是 2026-08-21 規則②的原意。
  ⚠ **同一個坑 2026-09-17 從另一個入口回來過**:右上導覽尾端的兩個 Topic 捷徑吃 24h 排行,
  每小時換,而它長在每一頁的 header 上 → 08-26~09-01 連續七天整站 lastmod=當天。指紋現在把
  `.nav-link--topic` 洗掉(`site/scripts/page-fingerprint.mjs`,有測試)。判準只有一句:
  **這一頁自己的內容變了才算變,整站共用的東西輪替不算。** 新增任何「每頁都有、每小時會變」
  的區塊之前,先問它會不會讓**整站**一起宣告改版;每輪推新了幾頁看 CI 的 Summary 頁。
  ⚠ **第三個入口 2026-09-18 才修掉**:`site/src/lib/occurrence.mjs` 的 `occurrenceDistance()`
  原本用**每個 occurrence 自己的時區**算「今天」,於是同一天、不同國家的 observance
  (12-25 的 IN/BR/JP/US)順序會隨 UTC 時鐘一天翻好幾次,而 `[slug].astro` 的 `starts_on`
  tie-break 只在距離**相等**時生效、正好擋不到。實測 15 個 Topic 會翻,當天 sitemap 上
  也正好 15 個 Topic 主頁標成當天。現在「今天」鎖 UTC(同「活動時間鎖 timeZone:'UTC'」那條),
  守門是 `node --test tests/site/occurrence-order.test.mjs`。
  🔴 判準補一句:**任何進到頁面的「相對於現在」的計算(距今幾天、進行中、排序、倒數)都要
  用同一個時鐘**;每個資料列各自看自己的時區,就會製造這種一天翻好幾次的假改版。
- **改文案之前先確認 Google 重爬過**(2026-08-27)——`node scripts/crawl-freshness.mjs`,
  重爬比例 <70% 就不要動文案。2026-08-19/21/25/26 已經據著沒被看過的摘要改了三次方向。
- **`description` 不得等於 `title`**(2026-08-20)——`/questions/` 原本把 description 寫成
  `t('q.archive_title')`,七站皆然;GSC 抽驗 36 頁,唯一沒進索引的就是它
  (Discovered - currently not indexed)。新增頁面時 description 要說出這頁有什麼,
  沒有專屬文案就沿用 `${label} · ${siteDescription()}`。
  查法:`for p in / /topics/today/ /questions/ /about/; do curl -s "https://aeiou.now$p" \
  | grep -o '<meta name="description" content="[^"]*"'; done` — 出現「只有幾個字」的就是漏網。
- **Topic 頁對外宣告的主題 = 站上唯一有優勢的內容,不是通用查詢**(2026-08-21 用戶拍板)——
  title 後綴依**資料**三選一(2026-08-26 起,見下方 ⚠),description **第一句是本市場
  那一國的制度答案**(不是日期),🌎 底下每一國的 h3 是問句(`topic.q_how_country` /
  `topic.q_country_has`)。緣由:同一份 GSC 資料按意圖分兩類後,日期/名稱型排 32.7 名、
  跨國/制度型排 67.6 名,兩類點擊都是 0;日期型在名次 4–9 累積 41 次曝光仍 0 點擊
  (真實 CTR 若有 8%,出現 0 點擊的機率約 3%)——那是 Google 答案框的標準品,排第一也沒人點。
  **前一版(2026-08-19)把日期擺第一是同一份資料的錯誤結論,已推翻,不要改回去。**
  查法:`curl -s https://aeiou.now/topic/<slug>/ | grep -o '<title>[^<]*'` 與
  `| grep -o '<meta name="description" content="[^"]*"'` — description 開頭應是本市場國名或其敘述。
  ⚠ **上面那組 32.7 / 67.6 已作廢,不要拿它當比較基準**(2026-08-25):它出自一個
  只抓顯式多國詞、**抓不到「節日＋國名」**的二分類器,而「本市場的人問外國的事」才是
  站上真正排得上去的查詢。改成四分類重算後,「國家×節日」是全站名次最好的一類。
  分類器已修進 `scripts/seo-health.mjs` ③ 層,現況一律跑它,**不要改回二分類**。
  ⚠ **description 第一句要在句子裡帶到日期**(2026-08-26 用戶核准)——制度答案**仍然排最前面**
  (2026-08-21 那半沒有被推翻),日期以括號附在同一句的句末標點之前。
  緣由:對 152 個「查詢×頁面」組合套位置 CTR 曲線,**期望點擊 8.9、實際 1、
  P(點擊<=1 | 期望 8.9) ≈ 0.14%** —— 不是樣本小。favicon 三種齊全、名次也夠前,
  差在摘要:每一個進得來的查詢都在問日期,而第一句多半既沒日期也沒答案
  (`2027印尼齋戒月時間` 名次 5.2 → 「印尼的齋戒月起始日不是查表得來的…」)。
  改完七語系第一句含年份的比例:zh-TW/ja/zh-CN/id 53%、hi 43%、en 41%、pt-BR 39%
  ——其餘是沒有 observance 的 Topic,本來就沒有日期可帶,**行為與改版前完全一樣**。
  實作在 `site/src/pages/topic/[slug].astro` 的 `withLeadDate`;句末標點要自己判斷
  (拉丁語系的 `U.S.`、`Lei nº 6.791` 裡都有句點,印地文的句號是 `।`),判準寫在該函式註解。
  **首句比讀者看得到的長度還長時要退到分句邊界**——只按句末標點插入時,CJK 有 25 頁的日期
  落在可見範圍外(含站上最大的 0 點擊叢集),等於沒改。可見長度 = `SEO_COPY.descVisible`
  (CJK 45 全形字、拉丁 155 字元)。改完:CJK 三站 100% 可見,拉丁四站只有 en 兩頁落在 156。
  括號是標點不是文案,七語各自定義在 `SEO_COPY.parenOpen/parenClose`。
  🔴 **這不是回到 2026-08-19 的「日期擺第一」,不要據此改回去。**
  ⚠ **title 的兩項改動**(2026-08-26 用戶核准,起因見 `docs/TODO.md` §「26 個 Topic 零曝光」):
  ① **後綴不再一律是「N 國怎麼過、哪裡放假」**——有 observance 才用 `compareSuffix`;
  沒有 observance 且 `category='civic'` 用 `ruleSuffix`(「N 國怎麼規定、差在哪」),
  其餘沒有 observance 的用 `practiceSuffix`(「N 國怎麼做、差在哪」)。沒有節日的 Topic
  (兵役、義務教育、官方語言、婚俗、喪葬、寵物…)掛「哪裡放假」是對 Google 宣告一個
  這頁答不出來的主題。判準取自資料(`countries.length` 與 `facts.category`),不是人工清單。
  ② **title 開頭前置本市場那一國的 `local_name`**,Topic 名退到第二段(h1/麵包屑不動)。
  只取本市場那一國 —— 它按定義是本站語系的說法;外國叫法對本站讀者沒有搜尋價值,而且
  會重演「Japão: como vivenciam バレンタインデー?」。Topic 名已經提到任一個當地叫法就完全不前置。
  同一組資料也進了 🌎 的 h3(本市場那一國一律帶當地叫法)。
  查法:`for L in zh-TW en ja zh-CN hi id pt-BR; do (cd site && LOCALE=$L pnpm build >/dev/null) \
  && grep -o '<title>[^<]*' site/dist/topic/harvest-and-gratitude/index.html; done` —— 七語各自的
  當地叫法應排在最前面(zh-TW 農民節、ja 勤労感謝の日、pt-BR Festas Juninas)。
  ⚠ **「description 第一句 = 本市場那一國」已改成「= 需求主題國」**(2026-08-25 用戶核准)——
  `seo-health.mjs` 的「摘要答對國家了嗎」那一層顯示,排進前 15 名的帶國名查詢**全部**是
  「本市場的人問外國的事」且 0 點擊,問本國的一個都沒進前 15;那條規則正好答錯了每一個
  排得上去的查詢。現在第一句講 `facts.demand_countries[LOCALE]`(產生者
  `scripts/gsc-demand-country.mjs`,掛在 hourly 的 `export-data` 之前)。
  🔴 那個「哪一國」是**查詢問誰**,不是**搜尋者住哪** —— 後者在
  `topic_search_metrics.scope`(`country:XX`),**兩者不可混用**:
  `2027印尼齋戒月時間` 的搜尋者在 TWN/HKG/IDN,問的卻是印尼。
  沒有結論的格子退回本市場那一國(舊行為),所以**沒資料時的行為必須是舊行為**。
  門檻在 `scripts/lib/demand-country.mjs`(指名曝光 >=5 且佔該格多數),
  刻意保守 —— 這是會改變每個讀者看到什麼的判斷。
  查法:`node scripts/gsc-demand-country.mjs --report`;守門是
  `site/scripts/check-local-scope.mjs` 的 `assertHomeCountryFirst`(檢查 lead 排最前面;
  lead 不是本市場時**不**強制本市場出現在摘要裡,理由寫在該函式註解)。
- **Ask the World 的提問對象選單長在發文框裡,不另開 `#ask` 區塊**(2026-08-21)——
  Topic 頁版面的硬性規定沒有 `#ask`(見上方版面段),所以 `DiscussionRoom` 的 composer 多一個
  `<select>`,名單 = 該 Topic 實際涵蓋的國家(`askCountries` prop)。欄位 `posts.target_country`
  從 M1 就存在,但 2026-08-21 之前 feed 不回它 —— **寫得進去、讀不出來**。
  查法:`curl -s "$API/v1/topics/<topic_id>/feed?sort=new&limit=1" | grep -o 'target_country'`;
  合法值只有 ISO 3166-1 alpha-2 大寫兩碼或 null,格式不符回 400(契約 §2)。
- **只有一種語言看得懂的欄位不准上畫面**(2026-08-21)——七語系是七個獨立的站,讀者只看得到
  一種語言,所以**沒有 per-locale 版本的資料就不要渲染**。踩過兩次:
  ① `date_rule` 原本直接渲染 `topic_observances.date_rule`(單一字串、100% 中文),
     五個非漢字站長期漏中文;**已七語化** —— 上畫面的那一份是
     `topic_observance_i18n.date_rule_text`,前端一律走 `dateRuleText(i18n, observance)`,
     md 側寫在 `### date_rule <CC> <key>`(zh-TW 不寫,退回 `- date_rule:`)。
     補譯:`node scripts/translate-date-rules.mjs`(冪等);匯入會擋缺譯。
  ② `local_name` 的中文註解(13 筆已清,內容在逐國散文裡都有)。查法:
  `python3 -c "import json,glob,re;print([ (json.load(open(f))['slug'],o['country_code'],o['local_name']) for f in glob.glob('data/topics/top_*/facts.json') for o in (json.load(open(f)).get('observances') or []) if o.get('local_name') and o['country_code'] not in ('TW','CN','JP') and re.search(r'[\u4e00-\u9fff]',o['local_name'])])"`
  —— 非漢字圈國家的 `local_name` 不得含漢字。新增可見欄位前先問:這個字串有七語嗎?
- **腳本裸執行(不帶任何參數)就必須是正確且完整的行為**;旗標只能是逃生口或縮減行為,
  不得是「不帶就會壞掉」。cron 呼叫一律不帶參數,不能依賴有人記得讀本手冊。
- **推 D1 只推真的變了的列**——Worker 的 `/internal/sync/*` 是純 upsert、不做 delete,
  所以主機端可以只送差異;`sync-topics-to-d1.mjs` 以 state 檔的逐列 hash 判斷。
  全量推只在 `--force` 與保底重推時發生(D1 掉資料時靠它補回來)。
  改這裡之前先看 `npx wrangler d1 info aeiou-ugc` 的 `rows_written_24h`。
- **UGC 回流主機的唯一通道是 `translate-posts.mjs`**——沒有它,主機端拿不到貼文。
- **跨站 cookie 三件套缺一不可**:`SameSite=None; Secure` + `Access-Control-Allow-Credentials: true`
  + 前端 `credentials:'include'`(此時 CORS origin **不得用 `*`**)。
- **CI 推 publish repo 一律 SSH**(deploy key 是 SSH 機制);主機端 cron 才是 gh HTTPS helper,**別混**。
- **推 dist 必寫 `.nojekyll` 與 `CNAME`**:少了 `.nojekyll`,Jekyll 丟棄 `_astro/`;
  少了 `CNAME`(內容=該站網域),GitHub 直接**解除自訂網域綁定**,整站從網域上消失。
- **驗「上線了沒」要比 `.build-id`,不是比 HTTP 200**——舊版同樣回 200(2026-08-11 實測假綠兩次)。
- **絕不動 `git config --global`**;要定身分用 repo 層或單次 `-c`。
- **查各國資料一律先用當地語言、查該國官方網域**(對照表見 `docs/03-topic-content.md`
  §「來源怎麼找」)。只用英文搜尋會把來源系統性地拉向觀光站與英文百科;`japan.travel` 是
  `.travel` 頂級網域,不是日本政府網域。閘門:`node scripts/check-content-depth.mjs`(R6)。
- **驗來源連結不能只看狀態碼**——要看跟完 redirect 之後落在哪裡,而且**判死前要複驗**。
  (2026-08-20 兩個坑:`www.tad.gov.tw` 整批 302 到 `ErrorPage.html` 卻回 200;
  `bndigital.bn.gov.br` 從主機回 403、從 GitHub Actions 回 404。緣由見 `docs/TODO.md`
  §「事故:兩種『狀態碼騙人』的來源」。)
  現況查法:`node scripts/check-source-urls.mjs`(讀 `data/`,不吃 SQLite,所以 CI 也跑得動)。
  判準**不是狀態碼**:只有 404/410、以及**跟完 redirect 落在錯誤頁或登入牆**才 ERROR(exit 1);
  403/412/429/5xx/連線失敗一律 WARN —— 那是對方擋機器人或暫時故障,不該因此擋自己的部署。
  **hourly 的在地資料驗證已照這條紅線改判準**(2026-08-21):`update-local-data.mjs`
  遇到 4xx 會**先打該網域根目錄**——根目錄通才判「內容真的沒了」並擋下輸出;
  根目錄也連不上就只 WARN 放行(是主機被擋,不是來源失效),且不計入傳輸層容忍計數。
  判準是根目錄通不通,不是狀態碼幾號。被擋的來源該從別的網路複驗。
- **絕不呼叫 Google Places API**、不儲存其回傳資料。導航一律純字串組裝。
- **自己起的背景 server 一定要收**。`pkill -f` 的 pattern 會比對到**自己那條指令**,
  用 `[h]ttp.server` 這種寫法迴避(2026-08-11 踩過,把自己的 shell 殺掉)。
- secret 只從 `~/.config/aeiou/` 讀,**不寫進碼、不寫進 log、不進 git**。

---

## 顯示層規則

- **HotScore 的瀏覽面不接 GA4**(2026-08-20 拍板)——GA4 近 28 天 146 sessions 裡 140 個(96%)
  是機器(direct + 停留 0–4 秒 + 落在七站根目錄,來源集中在資料中心)。七站在 GitHub Pages 上、
  前面沒有 CDN,擋不掉;`engagedSessions` 只是換門檻不是換來源。改用 GSC:
  `scripts/gsc-topic-metrics.mjs` 每日累積到 `topic_search_metrics`。
  **但現在還不准拿它算分數**——可以驅動的兩條判準寫在該腳本檔頭,每次執行都會印「就緒度」。
  查 GA4 汙染比例:`node scripts/seo-health.mjs`(① 量測層)。
- **熱度一律級距呈現,原始分數不得上畫面**(排行榜的名次可以)。級距定義在 `site/src/lib/heat.mjs`,
  **門檻是暫定值**,真實 HotScore(含 GA4 瀏覽面)上線後必須重新校準。
- **級距不得只靠顏色區分**,需同時有文字與長度/形狀差異。
- 品牌配色定義在 `site/src/styles/variables.css`,**已非模板佔位色**,不要改回 `#1a4f8a`。
- 活動時間鎖 `timeZone: 'UTC'`(否則主機與 CI 的 TZ 差異會 build 出不同字串);整日活動只印日期。
- **貼文內容一律純文字轉義顯示**,絕不 `innerHTML`。2026-08-21 起前端支援 **Markdown 安全子集**
  (契約 §1 一直這樣寫,只是沒實作),但**這條紅線沒有放寬**:`site/src/lib/markdown.mjs`
  回傳的是 **DOM 節點**,一個字元都不經過 innerHTML/insertAdjacentHTML/outerHTML。
  安全性是結構上的,不是黑名單:使用者寫的 `<script>` 會變成一個文字節點。唯一能產生行為的
  `<a href>` 走白名單(只有 http/https,且掛 `ugc nofollow noopener noreferrer`)。
  守這條的是 `node --test tests/site/markdown.test.mjs` —— 它用一個**沒有 innerHTML setter 的**
  假 DOM 跑,實作一偷用就直接爆炸。不支援標題與圖片(圖片屬 R2 那一項,不從這裡開洞)。
- **語系切換器在頁尾**(2026-08-21 用戶核准;我當時不建議做,理由是與「七語系是七個獨立的站、
  讀者只看得到一種語言」有張力)。做的方式是收窄過的:不進右上角導覽、連到**同一頁**的其他
  語系網址(不是丟回別站首頁)、不做 JS 自動轉向。要撤掉就刪 `BaseLayout.astro` 的
  `<nav class="footer-langs">` 那一段,其餘版面不受影響。

---

## 明確延後(M2+;不得自行提前)

來源清冊、Moderation 啟用範圍、OAuth、**Bot 防護(Turnstile / rate limit —— 有意識的裸奔,
M2 上線自訂網域前必須補)**、GA4 property 與專屬 GCP 專案+SA
(紅線:**不共用其他站金鑰**)、Markdown 渲染、圖片上傳(R2+審核)、「回報錯誤/補充」按鈕、
「加入行事曆」按鈕、19 job 完整管線、Vectorize/Topic Detection、R2 歸檔。

> **已提前實作(用戶指示,不再屬延後範圍)**:sitemap(隨 build 產出,已在 GSC 提交)、
> IndexNow(2026-08-19,`scripts/indexnow.mjs` + CI 的 indexnow job,七站各送一次)。
> 查:`curl -s https://aeiou.now/<key>.txt`(key 見腳本)、`node scripts/indexnow.mjs --dry-run`。

**未完成事項見 `docs/TODO.md`。**

---

## Agent skills

> 本段供 mattpocock-skills 系列 skill 讀取設定,不是給人看的現況報告。
> 要換 issue tracker 或重來,重跑 `/mattpocock-skills:setup-matt-pocock-skills`;
> 只是微調則直接改 `docs/agents/*.md`。

### Issue tracker

Issue 與 spec 走 GitHub Issues(`weiqi-kids/aeiou.now`),一律用 `gh` CLI。見 `docs/agents/issue-tracker.md`。

### Triage labels

沿用五個標準角色,標籤字串與角色同名。見 `docs/agents/triage-labels.md`。

### Domain docs

單一 context:根層 `CONTEXT.md` + `docs/adr/`(skill 會在真正需要時才建,不存在是預期狀態)。
見 `docs/agents/domain.md`。
