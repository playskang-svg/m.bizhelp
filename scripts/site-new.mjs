// PRD 제작지시(관리자 'PRD 복사' 텍스트 또는 ZIP의 PRD.md) → public/h/<slug>/ 작업 폴더를 만든다.
//   node scripts/site-new.mjs <PRD.md 경로>
//   - orders/<slug>/PRD.md 로 보관(개인정보라 git 제외)
//   - 고른 템플릿 폴더를 public/h/<slug>/ 로 복사(img-prompts.json 은 orders/<slug>/ 로)
//   - 고객이 올린 사진·첨부를 PRD 안 주소에서 받아 public/h/<slug>/img/u-<id>.<ext> (첨부는 orders/<slug>/files/)
//   - 미리보기 막대·noindex 제거, canonical/og:url 을 새 주소로
//   - orders/<slug>/job.json: 다음 단계(문구 채우기·이미지 생성·배포)에 쓸 요약
// 다음: 에이전트가 index.html 문구·사진을 PRD대로 바꾸고 → node scripts/site-publish.mjs <slug>
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const src = process.argv[2];
if (!src) { console.error('사용법: node scripts/site-new.mjs <PRD.md>'); process.exit(1); }
const md = fs.readFileSync(src, 'utf8').replace(/\r\n/g, '\n');
const pick = (re) => md.match(re)?.[1]?.trim() || '';

const job = {
  id: Number(pick(/접수번호:\s*(\d+)/)) || null,
  token: pick(/토큰:\s*([a-z0-9]{24})/),
  name: pick(/^\[비즈헬프 PRD 제작지시\] #\d+ (.+)$/m),
  slug: pick(/만들 주소\(slug\):\s*([a-z0-9-]+)/),
  template: pick(/템플릿:\s*([a-z0-9-]+) ·/) || (() => { const c = pick(/템플릿 번호:\s*([FP]\d{2})/); return c ? (JSON.parse(fs.readFileSync(path.join(ROOT, 'templates.json'), 'utf8')).find((t) => t.code === c)?.slug || '') : ''; })(),
  pageType: pick(/페이지 구조:.*\((one|multi|shop|landing)\)/) || 'one',
  mode: pick(/진행 방식:.*\((free|pro|sian)\)/),
  domain: pick(/고객 도메인:\s*([^\s(]+) \(나중에 연결\)/),
  cat: pick(/^- 업종:\s*(.+)$/m),
};
if (!/^[a-z0-9][a-z0-9-]{2,28}[a-z0-9]$/.test(job.slug)) { console.error('PRD에서 주소(slug)를 읽지 못했어요:', job.slug); process.exit(1); }

const templates = JSON.parse(fs.readFileSync(path.join(ROOT, 'templates.json'), 'utf8'));
const tpl = templates.find((t) => t.slug === job.template);
job.templateInfo = tpl || null;
const site = path.join(ROOT, 'public', 'h', job.slug);
const ord = path.join(ROOT, 'orders', job.slug);
fs.mkdirSync(ord, { recursive: true });
fs.writeFileSync(path.join(ord, 'PRD.md'), md);

// 템플릿 복사(이미 있으면 덮지 않음: 작업 중인 사이트 보호)
if (fs.existsSync(path.join(site, 'index.html'))) {
  console.log('이미 있는 사이트 폴더라 템플릿 복사는 건너뜀:', site);
} else if (tpl && fs.existsSync(path.join(ROOT, 'public', 'templates', tpl.slug))) {
  fs.cpSync(path.join(ROOT, 'public', 'templates', tpl.slug), site, { recursive: true });
} else {
  fs.mkdirSync(site, { recursive: true });
  console.log('템플릿이 없어 빈 폴더만 만듦. 업종에 맞는 템플릿을 골라 public/templates/<slug>/ 에서 복사하세요.');
}
const ip = path.join(site, 'img-prompts.json');
if (fs.existsSync(ip)) { fs.renameSync(ip, path.join(ord, 'img-prompts.json')); }

// 미리보기 흔적 정리
const url = `https://m.bizhelp.kr/h/${job.slug}/`;
for (const f of walk(site).filter((f) => f.endsWith('.html'))) {
  let h = fs.readFileSync(f, 'utf8');
  const rel = path.relative(site, f).replace(/\\/g, '/').replace(/index\.html$/, '');
  h = h.replace(/\s*<script[^>]*preview-bar\.js[^>]*><\/script>/g, '')
    .replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="index,follow">')
    .replace(/https:\/\/m\.bizhelp\.kr\/templates\/[a-z0-9-]+\//g, url + rel)
    .replace(/(["'(])\/templates\/[a-z0-9-]+\//g, `$1/h/${job.slug}/`);
  if (!/rel="canonical"/.test(h)) h = h.replace('</head>', `<link rel="canonical" href="${url}${rel}">\n</head>`);
  fs.writeFileSync(f, h);
}

// 고객 파일 받기
const files = [...md.matchAll(/^- (photos|files)\/([a-z0-9]{20})\.([a-z0-9]+) \(([^)]*)\) ← (https:\/\/\S+)$/gm)];
job.uploads = [];
for (const [, kind, id, ext, name, u] of files) {
  const dir = kind === 'photos' ? path.join(site, 'img') : path.join(ord, 'files');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, kind === 'photos' ? `u-${id}.${ext}` : `${id}.${ext}`);
  try {
    const r = await fetch(u);
    if (!r.ok) throw new Error(r.status);
    fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
    job.uploads.push({ kind, id, name, file: path.relative(ROOT, out).replace(/\\/g, '/'), web: kind === 'photos' ? `/h/${job.slug}/img/u-${id}.${ext}` : '' });
  } catch (e) { console.log('파일 받기 실패', id, e.message); }
}
// 메뉴별 사진 방식(AI·무료 이미지·나중에)
job.photoSlots = [...md.matchAll(/^- (.+?) · 사진: (.+)$/gm)].map(([, menu, v]) => ({ menu, how: /AI로 만들기/.test(v) ? 'ai' : /무료 이미지/.test(v) ? 'stock' : /나중에/.test(v) ? 'later' : /사진 없음/.test(v) ? 'none' : 'upload', prompt: v.split(' · ').slice(1).join(' · ') }));
job.links = [...(md.match(/- 이미 쓰는 주소:([\s\S]*?)\n- /)?.[1] || '').matchAll(/- (https?:\/\/\S+)/g)].map((m) => m[1]);
job.site = path.relative(ROOT, site).replace(/\\/g, '/');
job.url = url;
fs.writeFileSync(path.join(ord, 'job.json'), JSON.stringify(job, null, 2));
console.log(JSON.stringify({ slug: job.slug, url, template: job.template || '(없음)', pageType: job.pageType, uploads: job.uploads.length, photoSlots: job.photoSlots, site: job.site, orders: path.relative(ROOT, ord) }, null, 2));

function walk(d) { return fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : []; }
