// ego-browser로 찍은 PNG(PC 1280×800, 휴대폰 390×844)를 사이트용 webp·OG jpg로 줄인다
//   node scripts/shots.mjs <png 폴더>
// sharp는 이 저장소에 없어서 bizhelp 저장소의 것을 빌려 쓴다.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const sharp = createRequire('C:/Window_DEV/github/bizhelp/package.json')('sharp');
const SRC = process.argv[2];
if (!SRC) throw new Error('PNG 폴더를 넘겨 주세요');
const OUT = path.resolve(import.meta.dirname, '..', 'public', 'img', 'shots');
await fs.mkdir(OUT, { recursive: true });

let n = 0;
for (const f of (await fs.readdir(SRC)).filter((f) => f.endsWith('.png'))) {
  const src = path.join(SRC, f);
  const base = f.replace(/\.png$/, '');
  if (base.endsWith('-d')) {
    await sharp(src).resize(640, 400).webp({ quality: 78 }).toFile(path.join(OUT, `${base}.webp`));
    await sharp(src).extract({ left: 0, top: 0, width: 1280, height: 672 }).resize(1200, 630).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(OUT, `${base.slice(0, -2)}-og.jpg`));
  } else {
    await sharp(src).resize(300, 650, { fit: 'cover', position: 'top' }).webp({ quality: 78 }).toFile(path.join(OUT, `${base}.webp`));
  }
  n++;
}
console.log(`${n}장 변환 → public/img/shots/`);
