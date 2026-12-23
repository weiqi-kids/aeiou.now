import test from "node:test";
import assert from "node:assert/strict";
import { TITLE_DATES, observanceDates, titleDatesFor } from "../../site/src/lib/title-dates.mjs";

const obs = (country_code, observance_key, starts_on, ends_on = null) => ({
  country_code, observance_key, next_occurrence: { starts_on, ends_on },
});
const indonesia = (eidStart) => observanceDates([
  obs("ID", "ramadan", "2027-02-08", "2027-03-09"),
  obs("ID", "eid-al-fitr", eidStart, "2027-03-11"),
]);

test("標題帶日期:資料對得上才用手寫文案,改期或換年度就退回模板", () => {
  const path = "topic/ramadan-and-eid/id";
  assert.match(titleDatesFor(path, indonesia("2027-03-10"), "zh-TW").title, /3月10日/);
  assert.equal(titleDatesFor(path, indonesia("2027-03-09"), "zh-TW"), null);
  assert.equal(titleDatesFor(path, {}, "zh-TW"), null);
  assert.equal(titleDatesFor(path, indonesia("2027-03-10"), "en"), null);
});

test("標題帶日期:每一筆都要有 expect、title、description", () => {
  for (const pages of Object.values(TITLE_DATES)) {
    for (const [path, entry] of Object.entries(pages)) {
      assert.ok(Object.keys(entry.expect).length > 0, path);
      assert.ok(entry.title && entry.description, path);
      assert.ok(entry.description.length <= 170, `${path} description 超過 170 字`);
    }
  }
});
