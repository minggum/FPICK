#!/usr/bin/env node
/* sitemap.xml 생성 — 정적 페이지 + 부품 상세(196개) + 추천 조합 상세.
   부품을 추가/삭제할 때마다 실행: node tools/gen-sitemap.js */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const BASE = 'https://fpvpick.kr';

const parts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'parts.json'), 'utf8')).parts;
const builds = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'builds.json'), 'utf8')).builds
  || JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'builds.json'), 'utf8'));

const today = new Date().toISOString().slice(0, 10);
const urls = [];
const add = (loc, priority, changefreq) => urls.push({ loc, priority, changefreq });

add(`${BASE}/`, '1.0', 'daily');
add(`${BASE}/builder.html`, '0.9', 'weekly');
add(`${BASE}/builds.html`, '0.8', 'weekly');
add(`${BASE}/ranking.html`, '0.9', 'daily');
add(`${BASE}/guide.html`, '0.8', 'monthly');
add(`${BASE}/glossary.html`, '0.6', 'monthly');
for (const c of ['motor', 'fc', 'esc', 'rx', 'radio', 'frame', 'vtx', 'goggles', 'battery', 'prop']) {
  add(`${BASE}/ranking.html?cat=${c}`, '0.7', 'daily');
}
for (const b of (Array.isArray(builds) ? builds : [])) add(`${BASE}/build.html?id=${encodeURIComponent(b.id)}`, '0.7', 'weekly');
for (const p of parts) add(`${BASE}/part.html?id=${encodeURIComponent(p.id)}`, '0.6', 'weekly');

const esc = (s) => String(s).replace(/&/g, '&amp;');
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc><lastmod>${today}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml, 'utf8');
console.log(`sitemap.xml 생성: URL ${urls.length}개 (부품 ${parts.length} · 조합 ${Array.isArray(builds) ? builds.length : 0} · 정적/카테고리 16)`);
