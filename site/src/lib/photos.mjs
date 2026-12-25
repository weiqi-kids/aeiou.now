// 實拍照片清單(2026-12 改版)。資料在 photos.data.json:檔名、尺寸、作者、授權、原始網址、
// 七語圖說,以及它屬於哪個 Topic、哪一國、用在哪個位置。
//
// 規則:
//   · 照片必須就是那一國、那個節日或那件事。找不到就回 null,版面自己退回沒有照片的排法,
//     不拿別國或別的節日頂替。
//   · 圖說七語都要有;缺本站語系的那一筆直接不用(只有一種語言看得懂的字不上畫面)。
//   · CC BY／BY-SA 必須標示作者與授權 → 由 PhotoCredit.astro 印出,不得省略。
import DATA from './photos.data.json' with { type: 'json' };
import { LOCALE } from './config.mjs';
import { coverPath } from './topics-data.mjs';

const usable = DATA.filter((photo) => photo.caption?.[LOCALE]);

/** key = Topic slug 或 event_id;role = 'home' | 'head' | 'place' | 'question' | 'event'。
 *  給了 codes(這一組涵蓋的國碼)時,照片拍的那一國必須在裡面。 */
export function photoFor(key, role, codes = null) {
  if (!key) return null;
  return usable.find((photo) => photo.key === key && photo.role === role
    && (!codes || !photo.country || codes.includes(photo.country))) || null;
}

/** 某個 Topic 在這幾國之中的一張:首頁那一張優先,沒有就用逐國的。 */
export const photoIn = (slug, codes) => photoFor(slug, 'home', codes) || photoFor(slug, 'place', codes);

/** 某個 Topic 逐國的照片:{ TW: photo, JP: photo, … } */
export function countryPhotos(slug) {
  return Object.fromEntries(usable
    .filter((photo) => photo.key === slug && photo.role === 'place')
    .map((photo) => [photo.country, photo]));
}

/** 代表某個 Topic 的那一張(頁首、清單列):頁首專用的優先,沒有就用首頁那一張。 */
export const topicPhoto = (slug) => photoFor(slug, 'head') || photoFor(slug, 'home');

/** 逐國頁用:一定要拍的就是那一國,沒有就回 null(呼叫端改用沒有圖的版面)。 */
export function countryPhoto(slug, code) {
  const own = usable.filter((photo) => photo.key === slug && photo.country === code && photo.role !== 'event');
  return own.find((photo) => photo.role === 'head') || own.find((photo) => photo.role === 'home') || own[0] || null;
}

/** 清單列的小圖(480×270,site/scripts/photo-thumbs.py 產)。 */
export const photoThumb = (photo) => `photos/thumbs/${photo.id}.webp`;

/** 分享圖、結構化資料與 sitemap 的圖(1200×675 JPEG,site/scripts/photo-og.py 產;作者與授權寫在檔案的 EXIF)。
 *  給了 code 就只認那一國的照片,沒有回 null(呼叫端用 SITE_OVERVIEW_IMAGE_PATH),不拿別國的頂替。
 *  新 Topic 還沒有照片時退回 covers/ 的封面,不讓發布停住。 */
export function shareImagePath(slug, code = null) {
  const photo = code ? countryPhoto(slug, code) : topicPhoto(slug);
  if (photo) return `photos/og/${photo.id}.jpg`;
  return code ? null : coverPath(slug);
}

export const photoAlt = (photo) => photo.caption[LOCALE];
export const photoSrc = (photo) => `photos/${photo.id}-${photo.widths[0]}.webp`;
export const photoSrcset = (photo, withBase) => photo.widths
  .map((w) => `${withBase(`photos/${photo.id}-${w}.webp`)} ${w}w`)
  .join(', ');
/** 圖說去掉開頭的國名(「台灣:」):國名就在旁邊時用這一個。 */
export const photoPlace = (photo) => {
  const text = photoAlt(photo).replace(/^[^:：]{1,24}[:：]\s*/u, '');
  return text.charAt(0).toLocaleUpperCase(LOCALE) + text.slice(1);
};
