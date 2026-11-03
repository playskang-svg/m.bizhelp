// MonoGPT에서 받은 원본(PNG·MP4)을 사이트용으로 줄인다 → public/img/brand/
//   node scripts/brand-media.mjs <원본 폴더>
// sharp는 bizhelp 저장소 것을 빌려 쓰고, 영상은 ffmpeg(PATH)로 줄인다.
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const sharp = createRequire('C:/Window_DEV/github/bizhelp/package.json')('sharp');
const SRC = process.argv[2];
if (!SRC) throw new Error('원본 폴더를 넘겨 주세요');
const OUT = path.resolve(import.meta.dirname, '..', 'public', 'img', 'brand');
await fs.mkdir(OUT, { recursive: true });

const IMAGES = { hero: [1920, 1080, 68], consult: [1200, 900, 74], craft: [1200, 900, 74], light: [1920, 1080, 64] };
for (const [name, [w, h, q]] of Object.entries(IMAGES)) {
  const src = path.join(SRC, `${name}.png`);
  if (!existsSync(src)) { console.log('없음:', name); continue; }
  const info = await sharp(src).resize(w, h, { fit: 'cover' }).webp({ quality: q }).toFile(path.join(OUT, `${name}.webp`));
  console.log(name, `${w}×${h}`, Math.round(info.size / 1024) + 'KB');
}
// 휴대폰 첫 화면용: 인물이 있는 오른쪽을 세로로 잘라 쓴다
if (existsSync(path.join(SRC, 'hero.png'))) {
  const m = await sharp(path.join(SRC, 'hero.png')).metadata();
  const cw = Math.round(m.height * 0.8);
  const info = await sharp(path.join(SRC, 'hero.png')).extract({ left: m.width - cw - Math.round(m.width * 0.04), top: 0, width: cw, height: m.height }).resize(900, 1125).webp({ quality: 70 }).toFile(path.join(OUT, 'hero-m.webp'));
  console.log('hero-m 900×1125', Math.round(info.size / 1024) + 'KB');
}
const mp4 = path.join(SRC, 'hero.mp4');
if (existsSync(mp4)) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, '-an', '-vf', 'scale=1280:-2', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT, 'hero.mp4')]);
  console.log('hero.mp4', Math.round((await fs.stat(path.join(OUT, 'hero.mp4'))).size / 1024) + 'KB');
}
