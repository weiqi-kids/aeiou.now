// 單一市場沒有活動,不可拖垮全部市場的匯出(2026-12-04)。
// 2026-11-30 起雅加達活動全部過期,check-data-completeness 把「id: 沒有 event」當錯誤,
// hourly-export 每輪 fail-closed,七個語言站一起停更。現在的契約:
//   · 該市場降級(活動區塊不出)＋逐市場指名警示,守門照樣通過;
//   · 結構錯誤(缺欄位、來源沒登錄)仍然擋。
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describeEventGap, marketsWithoutActiveEvents } from "../../scripts/lib/local-event-coverage.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

const markets = [
  { locale: "zh-TW", country_code: "TW", city_code: "taipei" },
  { locale: "id", country_code: "ID", city_code: "jakarta" },
  { locale: "ja", country_code: "JP", city_code: "tokyo" },
];

test("只有沒有尚未結束活動的市場被點名", () => {
  const sample = {
    markets,
    events: [
      { city_code: "taipei", start_at: "2027-02-01T00:00:00+08:00", end_at: "2027-02-10T00:00:00+08:00" },
      { city_code: "jakarta", start_at: "2026-11-01T00:00:00Z", end_at: "2026-11-02T00:00:00Z" }, // 已過期
      { city_code: "tokyo", start_at: "2026-12-04T00:00:00Z" }, // 今天,仍算
    ],
  };
  const gaps = marketsWithoutActiveEvents(sample, "2026-12-04");
  assert.deepEqual(gaps.map((g) => g.city_code), ["jakarta"]);
  assert.match(describeEventGap(gaps[0]), /^id 站\(jakarta\)/);
});

test("完全沒有活動列的市場也被點名,日期壞掉的不算數", () => {
  const sample = { markets, events: [{ city_code: "taipei", start_at: "not-a-date" }, { city_code: "tokyo", start_at: "2027-01-01T00:00:00Z" }] };
  assert.deepEqual(marketsWithoutActiveEvents(sample, "2026-12-04").map((g) => g.city_code), ["taipei", "jakarta"]);
});

// ---- 端到端:用正式資料的複本跑真的守門 ------------------------------------------
function runGate(mutate) {
  const dir = mkdtempSync(join(tmpdir(), "aeiou-event-gap-"));
  try {
    symlinkSync(join(ROOT, "data"), join(dir, "data"));
    symlinkSync(join(ROOT, "site"), join(dir, "site"));
    mkdirSync(join(dir, "content"));
    for (const name of readdirSync(join(ROOT, "content"))) {
      if (name !== "local-sample-data.json") symlinkSync(join(ROOT, "content", name), join(dir, "content", name));
    }
    const sample = JSON.parse(readFileSync(join(ROOT, "content", "local-sample-data.json"), "utf8"));
    mutate(sample);
    writeFileSync(join(dir, "content", "local-sample-data.json"), JSON.stringify(sample));
    const r = spawnSync(process.execPath, [join(ROOT, "scripts", "check-data-completeness.mjs")], { cwd: dir, encoding: "utf8" });
    return { code: r.status, out: `${r.stdout}\n${r.stderr}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("某市場沒有活動 → 該市場警示、守門照樣通過,其他市場不被點名", () => {
  const original = JSON.parse(readFileSync(join(ROOT, "content", "local-sample-data.json"), "utf8"));
  const withEvents = original.markets.filter((m) => !marketsWithoutActiveEvents(original).some((g) => g.city_code === m.city_code));
  assert.ok(withEvents.length >= 2, "正式資料至少要有兩個市場有活動,這個測試才有意義");
  const [target, untouched] = withEvents;
  const { code, out } = runGate((sample) => {
    sample.events = sample.events.filter((event) => event.city_code !== target.city_code);
  });
  assert.equal(code, 0, `守門應通過,實際:\n${out}`);
  assert.match(out, new RegExp(`⚠ 活動降級:${target.locale} 站\\(${target.city_code}\\)`));
  assert.doesNotMatch(out, new RegExp(`活動降級:${untouched.locale} 站\\(${untouched.city_code}\\)`));
  assert.match(out, /資料完整性守門通過/);
});

test("結構錯誤仍然擋:活動缺 topic_slugs", () => {
  const { code, out } = runGate((sample) => {
    sample.events[0].topic_slugs = [];
  });
  assert.equal(code, 1);
  assert.match(out, /缺 topic_slugs/);
});
