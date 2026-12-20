// 進行中 seo-ops 實驗占用的頁(2026-12-05)。
//
// 2026-12-05 的「放不放假」改動(holidayStatusOn → title/description)是共用模板,
// 會一併改到 aeiou.now(zh-TW)上正在當實驗處理頁或對照頁的頁,汙染那邊的判讀。
// 這份清單裡的頁維持改動前的 title/description。
// 來源:/mnt/customers/seo-ops 跑 `node bin/impact.mjs --site aeiou.now --check`(2026-12-05),
// 涉及三個實驗,最晚 2026-12-11 到期。到期後重跑同一條指令,清單清空就刪掉這個檔與兩處引用。
// 只有 zh-TW 站有占用;其他六站不受影響。
import { LOCALE } from './config.mjs';

const OCCUPIED = {
  'zh-TW': new Set([
    'topic/affection-and-reciprocity',
    'topic/affection-and-reciprocity/cn',
    'topic/affection-and-reciprocity/id',
    'topic/back-to-school/br',
    'topic/beer-festivals/cn',
    'topic/childrens-day/tw',
    'topic/childrens-day/us',
    'topic/christmas/tw',
    'topic/coming-of-age',
    'topic/diwali',
    'topic/diwali/br',
    'topic/diwali/in',
    'topic/diwali/tw',
    'topic/easter',
    'topic/easter/in',
    'topic/easter/us',
    'topic/eid-al-adha',
    'topic/eid-al-adha/cn',
    'topic/eid-al-adha/in',
    'topic/elders-day',
    'topic/emancipation-and-abolition/br',
    'topic/environment-days',
    'topic/equinox-and-seasonal-turns',
    'topic/exam-season',
    'topic/farewells-and-funerals/id',
    'topic/farewells-and-funerals/in',
    'topic/farewells-and-funerals/jp',
    'topic/fathers-day',
    'topic/fathers-day/tw',
    'topic/founders-and-national-leaders/jp',
    'topic/founders-and-national-leaders/tw',
    'topic/graduation-season/jp',
    'topic/halloween/us',
    'topic/harvest-and-gratitude/jp',
    'topic/health-coverage',
    'topic/health-coverage/id',
    'topic/health-coverage/jp',
    'topic/health-coverage/tw',
    'topic/indigenous-and-colonial-memory',
    'topic/indigenous-and-colonial-memory/id',
    'topic/labour-day/jp',
    'topic/labour-day/tw',
    'topic/lantern-festival',
    'topic/lantern-festival/cn',
    'topic/lantern-festival/）的對照頁（exp-opp-49048df18a-2026-11-30，到 2026-12-11）',
    'topic/mid-autumn-and-moon-viewing/jp',
    'topic/military-service/br',
    'topic/military-service/cn',
    'topic/military-service/in',
    'topic/minimum-wage',
    'topic/minimum-wage/jp',
    'topic/minimum-wage/us',
    'topic/mothers-day/br',
    'topic/national-days/jp',
    'topic/national-days/tw',
    'topic/official-languages/cn',
    'topic/ramadan-and-eid/id',
    'topic/renting-a-home',
    'topic/renting-a-home/jp',
    'topic/renting-a-home/jp/）的對照頁（exp-opp-handoff-scenario-jp-law-internal-links-2026-11-24，到 2026-12-05）',
    'topic/renting-a-home/）的對照頁（exp-opp-duty-trend-2026-11-24-2026-11-24，到 2026-12-05）',
    'topic/residency-and-visas/tw',
    'topic/tanabata-and-qixi',
    'topic/teachers-day',
    'topic/teachers-day/cn',
    'topic/teachers-day/us',
  ]),
};

/** 假日總表內鏈只在這幾站輸出(2026-12-07 崩盤救援只投主站;其他語言站另案)。 */
export const HOLIDAY_LINK_LOCALES = ['zh-TW'];

/**
 * 這一頁要不要加假日總表內鏈:只看本站有沒有開。
 * 2026-12-07 上線時避開 exp-opp-49048df18a 占用的四個 Topic 主頁(LINK_OCCUPIED);
 * 實驗 2026-12-11 判完(inconclusive),2026-12-20 `impact --check` 無占用,清單已移除。
 * path 參數保留,呼叫端不必改。
 */
export function holidayLinksEnabled(path = '') {
  return HOLIDAY_LINK_LOCALES.includes(LOCALE);
}

/** `topic/<slug>` 或 `topic/<slug>/<cc>`(不含前後斜線)在本站是不是被實驗占用。 */
export function isSeoHoldout(path) {
  return OCCUPIED[LOCALE]?.has(String(path).replace(/^\/+|\/+$/g, '')) || false;
}
