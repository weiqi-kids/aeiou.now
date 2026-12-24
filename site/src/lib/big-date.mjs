// 當版面主角的日期:漢字圈印「12.25」,其餘語系印該語言的短月份(「Dec 25」「25 dez」)。
// 只收 ISO 日曆日;解析失敗回空字串,呼叫端就不畫那一塊。
import { LOCALE } from './config.mjs';

const NUMERIC = new Set(['zh-TW', 'zh-CN', 'ja']);

export function bigDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
  if (!m) return '';
  if (NUMERIC.has(LOCALE)) return `${Number(m[2])}.${Number(m[3])}`;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const parts = new Intl.DateTimeFormat(LOCALE, { month: 'short', day: 'numeric', timeZone: 'UTC' })
    .formatToParts(date)
    .filter((part) => part.type === 'month' || part.type === 'day')
    .map((part) => part.value.replace(/\.$/, ''));
  return parts.join(' ');
}

/** 各地原名的語言標記:讓瀏覽器用對的字形(圣诞节、クリスマス…),螢幕閱讀器也唸得對。 */
const COUNTRY_LANG = { TW: 'zh-TW', CN: 'zh-CN', JP: 'ja', BR: 'pt-BR', ID: 'id', IN: 'en-IN', US: 'en' };
export const countryLang = (code) => COUNTRY_LANG[String(code || '').toUpperCase()] || undefined;
