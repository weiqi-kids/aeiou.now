// sitemap-bing.xml(site/scripts/sitemap-bing.mjs,2026-12-19):主 sitemap + 只對 Google noindex 的頁。
// 要防的退化:①全引擎 noindex 的頁(alias 殼頁、thin 排行榜)被列進去;②只擋 Google 的頁沒被列進去,Bing 少了發現路徑。
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = join(import.meta.dirname, "..", "..", "site", "scripts", "sitemap-bing.mjs");
const page = (robots, googlebot) => `<html><head><meta name="robots" content="${robots}, follow" /><meta name="googlebot" content="${googlebot}, follow" /></head></html>`;

test("只擋 Google 的頁進 Bing 版並帶 lastmod;全引擎 noindex 的頁不進", () => {
  const dist = mkdtempSync(join(tmpdir(), "sitemap-bing-"));
  try {
    const put = (route, html) => { mkdirSync(join(dist, route), { recursive: true }); writeFileSync(join(dist, route, "index.html"), html); };
    put("", page("index", "index"));
    put("topic/a/tw", page("index", "noindex"));
    put("rankings/24h", page("noindex", "noindex"));
    writeFileSync(join(dist, "sitemap.xml"), `<urlset><url><loc>https://aeiou.now/</loc><lastmod>2026-12-01T00:00:00.000Z</lastmod></url></urlset>`);
    writeFileSync(join(dist, ".page-stamps.json"), JSON.stringify({ "/topic/a/tw/": { hash: "x", updated_at: "2026-12-19T00:00:00.000Z" } }));
    execFileSync(process.execPath, [SCRIPT, dist]);
    const xml = readFileSync(join(dist, "sitemap-bing.xml"), "utf8");
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    assert.deepEqual(locs, ["https://aeiou.now/", "https://aeiou.now/topic/a/tw/"]);
    assert.match(xml, /<loc>https:\/\/aeiou\.now\/topic\/a\/tw\/<\/loc><lastmod>2026-12-19T00:00:00\.000Z<\/lastmod>/);
  } finally { rmSync(dist, { recursive: true, force: true }); }
});
