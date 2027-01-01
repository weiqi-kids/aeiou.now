// 「後公告」豁免的唯一判準(2026-08-26 用戶拍板;2027-01-01 從 import-topic-occurrences 抽出來共用)。
//
// 開齋節、宰牲節、Diwali、考試簡章這幾類,日期要接近該年度才公告,所以年度閘門
// 對「當年度」照樣強制,只豁免「下一年度」。清冊在 content/observance-occurrences.json
// 的 late_announcement(calendars 整類、keys 逐筆)。緣由寫在 import-topic-occurrences.mjs。
//
// 事故(2027-01-01):當初只有 import-topic-occurrences 認得豁免,check-data-completeness 與
// review-topic-content 各自寫死「今年＋明年都要有」。跨年後「明年」變 2028,主機匯出與 CI
// 一起停。任何檢查「某年有沒有 occurrence」的守門都要走這一支,不要再各寫一份。
import { readFileSync } from "node:fs";

/** spec = late_announcement 物件;回傳 (label, calendarSystem) => boolean。label = slug/CC/observance_key。 */
export function lateMatcher(spec) {
  const calendars = new Set(Array.isArray(spec?.calendars) ? spec.calendars : []);
  const keys = new Set(Object.keys(spec?.keys || {}));
  return (label, calendarSystem) => keys.has(label) || calendars.has(calendarSystem);
}

export const readLateMatcher = (path) => lateMatcher(JSON.parse(readFileSync(path, "utf8")).late_announcement);

/**
 * 一個 observance 缺哪幾年。missing = 該擋的;late = 下一年度、等公告,只提醒。
 * occurrences 每列要有 occurrence_year 與 calendar_system。
 */
export function occurrenceYearGaps({ label, occurrences, currentYear, isLate }) {
  const rows = occurrences || [];
  const years = new Set(rows.map((row) => row.occurrence_year));
  const exempt = rows.length > 0 && isLate(label, rows[0].calendar_system);
  const gaps = { missing: [], late: [] };
  for (const year of [currentYear, currentYear + 1]) {
    if (years.has(year)) continue;
    (year > currentYear && exempt ? gaps.late : gaps.missing).push(year);
  }
  return gaps;
}
