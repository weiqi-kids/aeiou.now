// 少數頁把日期直接寫進 <title> 與 description(2026-12-23 用戶同意)。
//
// 起因:Bing 上 `印尼 齋戒月 2027`、`2027年宁夏古尔邦节放假安排`、`2027印度假期` 這類查詢
// 排 3~10 名卻沒人點 —— 搜尋結果上只有年份,看不到幾月幾日。
// 只收有曝光證據的頁,不改共用模板:模板一改,七站每個逐國頁的 lastmod 都會推新。
//
// expect = 這段文案所依據的日期。資料(data/)裡的日期跟它對不上(改期、換年度、資料還沒匯出)
// 就整筆不用,頁面退回模板產生的 title/description。所以換年度不必記得來刪,但要續寫新年度。
//   Topic 與逐國頁的鍵是 '<國碼>:<observance_key>',值是「開始日」或「開始日/結束日」;
//   假日總表的鍵是 holidays[].key,值是開始日。
// 伊斯蘭節日依觀月可能差一天:沒有放假公告的日期在 title 或 description 寫明「預計」。
import { LOCALE } from './config.mjs';

const RAMADAN_ID = { 'ID:ramadan': '2027-02-08/2027-03-09', 'ID:eid-al-fitr': '2027-03-10/2027-03-11' };
const EID_CN = { 'CN:eid-al-fitr': '2027-03-10' }; // 節日當天;放假兩天(到 3/11)寫在內文
const EID_IN_US = { 'IN:eid-al-fitr': '2027-03-10', 'US:eid-al-fitr-school-holiday': '2027-03-09' };
const ADHA_CN = { 'CN:eid-al-adha': '2027-05-17/2027-05-18' };
const ADHA_ID_IN = { 'ID:iduladha': '2027-05-17', 'IN:bakrid': '2027-05-17' };

export const TITLE_DATES = {
  'zh-TW': {
    'topic/ramadan-and-eid': {
      expect: { ...RAMADAN_ID, 'IN:eid-al-fitr': '2027-03-10' },
      title: '齋戒月與開齋節 2027：印尼預計 2月8日開始、3月10日開齋｜7 國怎麼過、哪裡放假｜aeiou.now',
      description: '印尼的齋戒月由宗教部開會公告，2027 年預計 2月8日開始、3月9日結束，3月10日開齋節，可能差一天。印尼開齋節國定假日是 3月10日至11日，印度 3月10日放假，台灣不放假。',
    },
    'topic/ramadan-and-eid/id': {
      expect: RAMADAN_ID,
      title: '印尼齋戒月 2027：預計 2月8日開始，3月10日開齋節放假｜aeiou.now',
      description: '2027 年印尼齋戒月預計從 2月8日到 3月9日，確切日期等宗教部公告，可能差一天。開齋節國定假日 3月10日至11日，共同休假 3月9日、12日、15日，全放可從 3月6日連休到 15日。',
    },
    'topic/eid-al-adha': {
      expect: { ...ADHA_ID_IN, ...ADHA_CN },
      title: '宰牲節（古爾邦節）2027：預計 5月17日｜7 國怎麼過、哪裡放假｜aeiou.now',
      description: '台灣不把宰牲節（古爾邦節）列為假日，2027 年預計在 5月17日（星期一）。印尼、印度當天放假，印尼 5月18日另有共同休假，中國寧夏放 5月17日至18日兩天；日期依觀月可能差一天。',
    },
    'holidays/in/2027': {
      expect: { 'id-ul-fitr': '2027-03-10', holi: '2027-03-23', 'id-ul-zuha': '2027-05-17', diwali: '2027-10-29' },
      title: '2027 年印度假日：3月10日開齋節、3月23日胡里節、10月29日排燈節',
      description: '2027 年印度中央政府假日：1月26日共和國日、3月10日開齋節、3月23日胡里節、5月17日宰牲節、8月15日獨立日、10月2日甘地誕辰、10月29日排燈節、12月25日聖誕節等。伊斯蘭節日依觀月可能調整。',
    },
  },
  'zh-CN': {
    'topic/ramadan-and-eid': {
      expect: { ...RAMADAN_ID, ...EID_CN, ...EID_IN_US },
      title: '斋月与开斋节 2027：宁夏 3月10日开斋节放假，印尼预计 2月8日入斋｜7 国怎么过、哪里放假｜aeiou.now',
      description: '中国大陆的开斋节不是全国法定假日，宁夏 2027年3月10日至11日放假两天。印尼斋月预计 2月8日开始、3月10日开斋，可能差一天；印度 3月10日放假，纽约市公立学校 3月9日停课。',
    },
    'topic/ramadan-and-eid/id': {
      expect: RAMADAN_ID,
      title: '印尼斋月 2027：预计 2月8日开始，3月10日开斋节放假｜aeiou.now',
      description: '2027年印尼斋月预计从 2月8日到 3月9日，确切日期等宗教部公告，可能差一天。开斋节国定假日 3月10日至11日，共同休假 3月9日、12日、15日，全放可从 3月6日连休到 15日。',
    },
    'topic/ramadan-and-eid/cn': {
      expect: EID_CN,
      title: '2027年宁夏开斋节放假安排：3月10日至11日，共2天｜aeiou.now',
      description: '宁夏 2027年开斋节 3月10日（周三）至11日（周四）放假，共2天，依据宁政办发〔2026〕34号。开斋节不是全国法定假日，其他省区以当地通知为准。同年古尔邦节放 5月17日至18日。',
    },
    'topic/eid-al-adha': {
      expect: { ...ADHA_CN, ...ADHA_ID_IN },
      title: '古尔邦节 2027：宁夏 5月17日至18日放假2天｜宰牲节 7 国怎么过、哪里放假｜aeiou.now',
      description: '中国大陆的古尔邦节（宰牲节）不是全国法定假日，宁夏 2027年5月17日（周一）至18日（周二）放假两天。印尼、印度的国定假日也在 5月17日，两国都可能依观月调整一天。',
    },
    'topic/eid-al-adha/cn': {
      expect: ADHA_CN,
      title: '2027年宁夏古尔邦节放假安排：5月17日至18日，共2天｜aeiou.now',
      description: '宁夏 2027年古尔邦节 5月17日（周一）至18日（周二）放假，共2天，依据宁政办发〔2026〕34号。古尔邦节不是全国法定假日，其他省区以当地通知为准。同年开斋节放 3月10日至11日。',
    },
    'topic/new-year/in': {
      expect: { 'IN:ugadi': '2027-04-07' },
      title: '印度新年 2027：4月7日（Ugadi／Gudi Padwa），各邦日期不同｜aeiou.now',
      description: '印度新年 2027 年没有全国统一的一天。Ugadi 与 Gudi Padwa 是 4月7日，泰米尔纳德、喀拉拉、旁遮普、西孟加拉和阿萨姆另有各自的新年，多半也在四月。1月1日不在印度的全国假日清单里。',
    },
  },
  'pt-BR': {
    'holidays/in/2027': {
      expect: { 'id-ul-fitr': '2027-03-10', holi: '2027-03-23', diwali: '2027-10-29' },
      title: 'Feriados na Índia em 2027: Eid 10/3, Holi 23/3, Diwali 29/10',
      description: 'Feriados na Índia em 2027: República 26/1, Eid al-Fitr 10/3, Holi 23/3, Independência 15/8, Gandhi 2/10, Diwali 29/10. Datas islâmicas podem mudar com a lua.',
    },
  },
};

/** 這一頁有沒有手寫文案;dates 是資料裡的日期(鍵同 expect),有一筆對不上就回 null。 */
export function titleDatesFor(path, dates, locale = LOCALE) {
  const entry = TITLE_DATES[locale]?.[String(path).replace(/^\/+|\/+$/g, '')];
  if (!entry) return null;
  const ok = Object.entries(entry.expect).every(([key, want]) => dates[key] === want);
  return ok ? entry : null;
}

/** facts.observances → { 'ID:ramadan': '2027-02-08/2027-03-09', … } */
export function observanceDates(observances) {
  return Object.fromEntries(observances
    .filter((o) => o.next_occurrence?.starts_on)
    .map((o) => {
      const { starts_on: start, ends_on: end } = o.next_occurrence;
      return [`${o.country_code}:${o.observance_key}`, end && end !== start ? `${start}/${end}` : start];
    }));
}
