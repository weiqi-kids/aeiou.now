// 產生 dist/sitemap-bing.xml：主 sitemap（給 Google）＋只對 Google noindex 的頁（meta googlebot）。
//
// 2026-12-19 用戶當面決定：收斂類的 noindex（判薄的逐國頁、id/jp 只留首頁與 Topic 頁那條）改成只對 Google，
// Bing／Yahoo／ChatGPT 照常收錄（見 src/lib/indexability.mjs）。主 sitemap 仍不放這些頁（Google 會報
// 「已提交的網址標示為 noindex」），另外給 Bing 一份完整的。這份不寫進 robots.txt（Google 也讀 robots.txt），
// 只在 Bing Webmaster 提交（seo-ops/bin/bing-webmaster.mjs --submit-sitemap <站> <站>/sitemap-bing.xml），
// scripts/indexnow.mjs 也讀它。做法比照 kho.tw、bansik.tw。
//
// 做法：直接掃 dist，meta googlebot 帶 noindex、meta robots 沒帶的頁就加進去——跟模板實際輸出對齊，不另算一次規則。
// lastmod 取 .page-stamps.json（sitemap-lastmod.mjs 剛寫好的逐頁指紋時間戳），所以要排在那支之後。
// 用法：node scripts/sitemap-bing.mjs [dist]
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const DIST = process.argv[2] || 'dist';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const mainXml = readFileSync(join(DIST, 'sitemap.xml'), 'utf8');
const urls = new Map();
for (const m of mainXml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
  const loc = /<loc>\s*([^<\s]+)\s*<\/loc>/.exec(m[1])?.[1];
  if (loc) urls.set(loc, /<lastmod>\s*([^<\s]+)\s*<\/lastmod>/.exec(m[1])?.[1] ?? '');
}
const mainCount = urls.size;
if (!mainCount) { console.error('[sitemap-bing] 主 sitemap 是空的'); process.exit(1); }
const origin = new URL([...urls.keys()][0]).origin;

const stampsPath = join(DIST, '.page-stamps.json');
const stamps = existsSync(stampsPath) ? JSON.parse(readFileSync(stampsPath, 'utf8')) : {};

function* pages(dir) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === '_astro') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* pages(p);
    else if (name === 'index.html') yield p;
  }
}
const metaNoindex = (html, name) => (html.match(new RegExp(`<meta[^>]+name=["']?${name}["']?[^>]*>`, 'gi')) || [])
  .some((m) => /content=["'][^"']*\b(noindex|none)\b/i.test(m));

let extra = 0;
for (const file of pages(DIST)) {
  const html = readFileSync(file, 'utf8');
  if (!metaNoindex(html, 'googlebot') || metaNoindex(html, 'robots')) continue;
  const route = `/${relative(DIST, file).split(sep).join('/').replace(/index\.html$/, '')}`;
  const loc = origin + encodeURI(route);
  if (urls.has(loc)) continue;
  urls.set(loc, stamps[route]?.updated_at || '');
  extra += 1;
}

const body = [...urls].map(([u, d]) => `  <url><loc>${esc(u)}</loc>${d ? `<lastmod>${esc(d)}</lastmod>` : ''}</url>`).join('\n');
writeFileSync(join(DIST, 'sitemap-bing.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
console.log(`[sitemap-bing] ${urls.size} 個網址（主 sitemap ${mainCount}＋只對 Google noindex 的頁 ${extra}）`);
