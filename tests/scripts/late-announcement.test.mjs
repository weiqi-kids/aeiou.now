// 跨年事故(2027-01-01):明年的日期還沒公告時,三支年度守門必須用同一套豁免。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lateMatcher, occurrenceYearGaps } from "../../scripts/lib/late-announcement.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const isLate = lateMatcher({ calendars: ["islamic"], keys: { "exam-season/TW/gsat": "x" } });
const gaps = (label, calendar, years, currentYear = 2027) => occurrenceYearGaps({
  label, currentYear, isLate, occurrences: years.map((occurrence_year) => ({ occurrence_year, calendar_system: calendar })),
});

test("後公告類缺明年只提醒,缺今年照樣擋", () => {
  assert.deepEqual(gaps("ramadan-and-eid/ID/ramadan", "islamic", [2026, 2027]), { missing: [], late: [2028] });
  assert.deepEqual(gaps("exam-season/TW/gsat", "gregorian", [2027]), { missing: [], late: [2028] });
  assert.deepEqual(gaps("ramadan-and-eid/ID/ramadan", "islamic", [2026]), { missing: [2027], late: [2028] });
});

test("不在清冊的缺明年照樣擋;完全沒有日期不算後公告", () => {
  assert.deepEqual(gaps("christmas/US/christmas", "gregorian", [2027]), { missing: [2028], late: [] });
  assert.deepEqual(gaps("ramadan-and-eid/ID/ramadan", "islamic", []), { missing: [2027, 2028], late: [] });
});

test("三支年度守門都走共用判準", () => {
  for (const name of ["import-topic-occurrences", "check-data-completeness", "review-topic-content"]) {
    assert.match(readFileSync(join(ROOT, "scripts", `${name}.mjs`), "utf8"), /occurrenceYearGaps\(/, name);
  }
});
