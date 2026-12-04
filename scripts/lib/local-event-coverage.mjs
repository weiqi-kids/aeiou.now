// 七市場的活動覆蓋判準(2026-12-04)。
//
// 一個市場沒有活動,是「這個站的活動區塊這陣子沒東西可出」,不是資料壞了。
// 2026-12-03 雅加達的活動全部過期,check-data-completeness 把它當錯誤,
// hourly-export 因此整條擋下、七個語言站一起停更了一天 —— 一個市場缺內容,
// 不該拖著其他六個市場的資料一起停。
//
// 所以這件事拆成兩半:
//   · check-data-completeness:缺活動的市場逐一指名、印警示,但不擋輸出
//     (前端本來就會在沒有 events/<city>.json 時不出活動區塊、排序頁顯示空狀態)。
//   · watchdog:同一個判準逐市場發 Slack(進入／每 6 小時提醒／恢復),
//     讓「要有人去補活動」送到維運看得到的地方。
// 兩邊共用這支,判準只有一份。
//
// 結構錯誤(欄位缺、來源沒登錄、日期無效)仍然是錯誤、照樣擋 —— 那是會讓讀者看到假資料的情況。

/** 活動最後一天(YYYY-MM-DD,UTC)。沒有 end_at 就用 start_at。 */
function lastDay(event) {
  const raw = event?.end_at || event?.start_at;
  const ms = Date.parse(raw || "");
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
}

/**
 * 回傳「沒有任何尚未結束的活動」的市場清單,每筆 { locale, city_code, country_code }。
 * @param {object} sample content/local-sample-data.json 的內容
 * @param {string} today  YYYY-MM-DD;預設今天(UTC)
 */
export function marketsWithoutActiveEvents(sample, today = new Date().toISOString().slice(0, 10)) {
  const events = Array.isArray(sample?.events) ? sample.events : [];
  return (sample?.markets || [])
    .filter((market) => !events.some((event) => {
      if (event?.city_code !== market.city_code) return false;
      const day = lastDay(event);
      return day != null && day >= today;
    }))
    .map((market) => ({ locale: market.locale, city_code: market.city_code, country_code: market.country_code }));
}

/** 給人看的一行:哪個站、哪個城市、會怎樣。 */
export function describeEventGap(gap) {
  return `${gap.locale} 站(${gap.city_code})沒有任何尚未結束的活動,活動區塊降級不出;要補官方公告的活動到 content/local-sample-data.json`;
}
