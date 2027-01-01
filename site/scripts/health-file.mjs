// 產生 dist/health.json(只有主站 zh-TW):外部看板讀它判斷每小時更新與上線有沒有停。
// 時間來自主機匯出成功時寫的 data/meta/heartbeat.json(見 scripts/export-heartbeat.mjs),
// 不可改用建置或部署時間 —— 主機停了 CI 仍會每小時重建,那樣永遠看起來是新的。
// 用法:LOCALE=<語系> node scripts/health-file.mjs [dist]   (cwd=site/)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const DIST = resolve(process.argv[2] || 'dist');
const SRC = resolve('..', 'data', 'meta', 'heartbeat.json');
if ((process.env.LOCALE || 'zh-TW') !== 'zh-TW') process.exit(0);
if (!existsSync(SRC)) {
  console.warn('[health] 還沒有 data/meta/heartbeat.json(主機尚未跑過新版匯出),不產生 health.json');
  process.exit(0);
}
const { last_ok: at } = JSON.parse(readFileSync(SRC, 'utf8'));
if (!Number.isFinite(Date.parse(at))) { console.error(`[health] heartbeat 時間無效:${at}`); process.exit(1); }
writeFileSync(join(DIST, 'health.json'), `${JSON.stringify({
  ok: true, updated: at, max_age_hours: 12, jobs: [{ name: '每小時更新與上線', ok: true, last_ok: at }],
})}\n`);
console.log(`[health] health.json:${at}`);
