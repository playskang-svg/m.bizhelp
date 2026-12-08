// 만든 사이트를 등록·배포하고 확인한다.
//   node scripts/site-publish.mjs <slug> [--no-deploy]
//   1) 점검: index.html 있음, 템플릿 흔적(미리보기 막대·noindex·/templates/ 링크) 없음, 남은 [ ] 자리 개수 알림
//   2) sites.json 에 { id, token, name, builtAt, template, kind, domain } 등록(관리자 /admin/prd 에 '사이트 열기' 링크가 생김)
//   3) git add public/h/<slug> sites.json → commit (다른 사람 변경은 건드리지 않음)
//   4) wrangler deploy → https://m.bizhelp.kr/h/<slug>/ 200 확인
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const slug = process.argv[2];
const noDeploy = process.argv.includes('--no-deploy');
if (!slug) { console.error('사용법: node scripts/site-publish.mjs <slug>'); process.exit(1); }
const site = path.join(ROOT, 'public', 'h', slug);
const jobPath = path.join(ROOT, 'orders', slug, 'job.json');
const job = fs.existsSync(jobPath) ? JSON.parse(fs.readFileSync(jobPath, 'utf8')) : {};
if (!fs.existsSync(path.join(site, 'index.html'))) { console.error('없음:', site); process.exit(1); }

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const htmls = walk(site).filter((f) => f.endsWith('.html'));
const problems = [], notes = [];
for (const f of htmls) {
  const h = fs.readFileSync(f, 'utf8'), rel = path.relative(site, f);
  if (/preview-bar\.js/.test(h)) problems.push(`${rel}: 미리보기 막대 스크립트가 남아 있음`);
  if (/content="noindex/.test(h)) problems.push(`${rel}: noindex 가 남아 있음`);
  if (/["'(]\/templates\//.test(h)) problems.push(`${rel}: /templates/ 링크가 남아 있음`);
  if (job.name && rel === 'index.html' && !h.includes(job.name)) problems.push(`index.html: 상호 "${job.name}" 가 본문에 없음(템플릿 상호 그대로?)`);
  if (job.templateInfo?.name && h.includes(job.templateInfo.name)) problems.push(`${rel}: 템플릿 가상 상호 "${job.templateInfo.name}" 가 남아 있음`);
  const ph = (h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').match(/\[[^\]<>\n]{1,30}\]/g) || []);
  if (ph.length) notes.push(`${rel}: 채울 자리 [ ] ${ph.length}곳 (${[...new Set(ph)].slice(0, 6).join(' ')})`);
  const ext = (h.match(/https:\/\/(images\.unsplash\.com|videos\.pexels\.com|assets\.mixkit\.co)[^"' )]*/g) || []).length;
  if (ext) notes.push(`${rel}: 외부 스톡 이미지·영상 ${ext}개(가능하면 생성 이미지로 교체)`);
}
notes.forEach((n) => console.log('알림 ·', n));
if (problems.length) { problems.forEach((p) => console.error('고칠 것 ·', p)); process.exit(2); }

const sitesPath = path.join(ROOT, 'sites.json');
const sites = JSON.parse(fs.readFileSync(sitesPath, 'utf8'));
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
sites[slug] = { id: job.id ?? sites[slug]?.id ?? null, token: job.token || sites[slug]?.token || '', name: job.name || sites[slug]?.name || slug, builtAt: today, template: job.template || '', kind: job.pageType || 'one', domain: job.domain || '' };
fs.writeFileSync(sitesPath, JSON.stringify(sites, null, 2) + '\n');
console.log('sites.json 등록:', slug, sites[slug]);

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
git('add', '--', `public/h/${slug}`, 'sites.json');
try { git('commit', '-m', `사이트 배포: ${sites[slug].name} (/h/${slug}/, PRD #${sites[slug].id ?? '-'})`, '--', `public/h/${slug}`, 'sites.json'); console.log('커밋:', git('log', '--oneline', '-1')); }
catch (e) { console.log('커밋할 변경 없음 또는 실패:', String(e.stdout || e.message).slice(0, 200)); }
if (noDeploy) process.exit(0);

// wrangler: npx 가 안 되는 환경이 있어 캐시된 wrangler.js 를 찾아 node 로 직접 실행
const cands = [process.env.WRANGLER_JS,
  ...['C:/Users/sgk76/.aside/runtime/tmp/npm-cache/_npx', path.join(process.env.LOCALAPPDATA || '', 'npm-cache/_npx')]
    .flatMap((d) => fs.existsSync(d) ? fs.readdirSync(d).map((x) => path.join(d, x, 'node_modules/wrangler/bin/wrangler.js')) : [])].filter((f) => f && fs.existsSync(f));
if (!cands.length) { console.error('wrangler 를 찾지 못했어요. npx wrangler deploy 를 직접 실행하세요.'); process.exit(3); }
const out = execFileSync(process.execPath, [cands[0], 'deploy'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
console.log(out.split('\n').filter((l) => /Version ID|Deployed|rror/.test(l)).join('\n'));

const url = `https://m.bizhelp.kr/h/${slug}/`;
for (let i = 0; i < 6; i++) {
  const r = await fetch(url + `?v=${Date.now()}`).catch(() => null);
  if (r?.ok && (await r.text()).includes('<html')) { console.log('라이브 확인:', url); console.log('관리자: https://m.bizhelp.kr/admin/prd (사이트 열기·완성 메일 보내기)'); process.exit(0); }
  await new Promise((s) => setTimeout(s, 4000));
}
console.error('배포 후 주소 확인 실패:', url); process.exit(4);
