// 홈 공유 미리보기(OG 1200×630): 템플릿 화면 8장을 깐 위에 핵심 한 줄. 렌더러는 snsogg 스킬(로컬 전용).
//   node scripts/og-home.mjs      (scripts/shots.mjs 다음에 실행)
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const sharp = createRequire('C:/Window_DEV/github/bizhelp/package.json')('sharp');
const { renderCard } = await import(pathToFileURL('C:/Window_DEV/.claude/skills/snsogg/render.mjs').href);
const ROOT = path.resolve(import.meta.dirname, '..');
const SHOTS = path.join(ROOT, 'public', 'img', 'shots');
const pick = ['shop-farm', 'clinic-dental', 'corp-tech', 'food-cafe', 'pro-interior', 'edu-academy', 'life-stay', 'shop-fashion'];

const tiles = await Promise.all(pick.map(async (slug, i) => ({
  input: await sharp(path.join(SHOTS, `${slug}-d.webp`)).resize(296, 311, { fit: 'cover', position: 'top' }).toBuffer(),
  left: 4 + (i % 4) * 299,
  top: 4 + Math.floor(i / 4) * 314,
})));
const bg = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#18191b' } }).composite(tiles).jpeg({ quality: 85 }).toBuffer();
const list = JSON.parse(await fs.readFile(path.join(ROOT, 'templates.json'), 'utf8'));

const png = await renderCard({
  layout: 'article',
  badge: '홈페이지 제작',
  title: '홈페이지 제작 19만원부터',
  hook: `템플릿 ${list.length}종 중 고르면 2주 안에 홈페이지가 열려요`,
  footerText: '제작비 19만원부터 · 서버비 0원',
  cta: '템플릿 보기 →',
  bgImage: `data:image/jpeg;base64,${bg.toString('base64')}`,
  theme: { accent: '#ff4a1f', cta: '#ff4a1f', sub: '#eff0f1', bubbleText: '#18191b' },
  fontFiles: { 400: 'C:/Windows/Fonts/malgun.ttf', 700: 'C:/Windows/Fonts/malgunbd.ttf' },
});
await fs.writeFile(path.join(ROOT, 'public', 'img', 'og-home.png'), png);
console.log('public/img/og-home.png');
