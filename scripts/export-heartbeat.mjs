#!/usr/bin/env node
// 每小時匯出的心跳:hourly-export.sh 跑完匯出與全部守門後呼叫,寫 data/meta/heartbeat.json。
//   node scripts/export-heartbeat.mjs
// build 時 site/scripts/health-file.mjs 把它變成主站的 /health.json,給外部看板判斷
// 「每小時更新與上線」還活著沒有 —— 時間戳要先被主機寫出、推上來、通過 CI、部署,才會在線上變新,
// 所以這條鏈任何一段停掉,線上的時間就會變舊。
// 每 6 小時才改一次:每輪都寫會讓 data/ 每小時必有變更,等於每小時多一次七站部署。
// 只有時間,不放任何其他資訊(檔案是公開的)。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = process.env.AEIOU_HEARTBEAT_FILE || join(ROOT, "data", "meta", "heartbeat.json");
const EVERY_MS = 6 * 3600 * 1000;
const SLACK_MS = 10 * 60 * 1000; // 每輪開跑到這一步的耗時會飄,差幾分鐘不要拖到下一小時

const now = Date.now();
let last = NaN;
if (existsSync(FILE)) { try { last = Date.parse(JSON.parse(readFileSync(FILE, "utf8")).last_ok); } catch { /* 壞檔就重寫 */ } }
if (last <= now && now - last < EVERY_MS - SLACK_MS) {
  console.log(`[heartbeat] 上次 ${new Date(last).toISOString()},未滿 6 小時,不改`);
} else {
  mkdirSync(dirname(FILE), { recursive: true });
  const at = new Date(now).toISOString().replace(/\.\d+Z$/, "Z");
  writeFileSync(FILE, `${JSON.stringify({ last_ok: at })}\n`);
  console.log(`[heartbeat] 寫入 ${at}`);
}
