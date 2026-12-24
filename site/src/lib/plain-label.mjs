// 標題字串開頭的表情符號不上畫面(2026-12 改版:國旗、地球、對話泡泡不當裝飾)。
// i18n 檔不動 —— 那些 key 同時被 /questions/ 等頁使用,改檔會讓整批頁面的內容指紋一起變。
const LEADING_EMOJI = /^(?:[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F191}-\u{1F19A}️‍]+\s*)+/u;

export function plainLabel(text) {
  return String(text ?? '').replace(LEADING_EMOJI, '').trim();
}

/** 句尾的箭頭由版面畫,字串裡的「→」拿掉,免得一個連結出現兩個箭頭。 */
export function withoutArrow(text) {
  return plainLabel(text).replace(/\s*[→>]\s*$/u, '');
}
