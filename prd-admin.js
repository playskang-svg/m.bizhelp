// 관리자 PRD 목록(/admin/prd). 신청 한 줄마다 PRD 복사 · 사진/첨부 ZIP · 상태 · 만든 사이트 링크.
//   GET  /admin/prd               목록
//   GET  /admin/prd/<id>.md       PRD 제작지시 텍스트(복사 버튼이 가져감, 그대로 에이전트에 붙여넣기)
//   GET  /admin/prd/<id>.zip      PRD.md + prd.json + photos/ + files/ 압축(무압축 ZIP)
//   POST /admin/prd/status        상태 바꾸기
//   POST /admin/prd/live          완성 안내 메일(고객) + 상태 open
// 만든 사이트는 public/h/<slug>/ 정적 파일, 목록은 sites.json(scripts/site-publish.mjs 가 채움).
import { proTotal } from './pricing.js';
import sites from './sites.json' with { type: 'json' };
import templates from './templates.json' with { type: 'json' };
import { esc, html, adminToken } from './orders.js';
import { toSlug } from './free.js';

const STATUS = { new: '접수', contacted: '연락함', building: '제작 중', open: '라이브', canceled: '취소' };
const MODE = { free: '무료형', pro: '유료형', sian: '시안 먼저', landing: '랜딩 기본형', landing_pro: '랜딩 고급형' };
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };
const extOf = (f) => EXT[f.mime] || (f.name || '').match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase() || 'bin';
const fileName = (f) => `${f.kind === 'img' ? 'photos' : 'files'}/${f.id}.${extOf(f)}`;
const kst = (s) => (s ? new Date(Date.parse(s.replace(' ', 'T') + 'Z') + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : '');

export const siteSlug = (r) => r.slug || toSlug(r.biz_name || '') || `site${r.id}`;
export function liveSite(r) {
  const s = sites[siteSlug(r)];
  return s && (s.id === r.id || s.token === r.token) ? { slug: siteSlug(r), ...s } : Object.values(sites).find((x) => x.id === r.id) || null;
}

export async function prdAdmin(request, env, url, mailFn) {
  const p = url.pathname;
  if (!(p === '/admin/prd' || p.startsWith('/admin/prd/'))) return null;
  if (!env.ADMIN_PASSWORD || !(request.headers.get('cookie') || '').split(/;\s*/).includes(`mba=${await adminToken(env)}`))
    return new Response(null, { status: 302, headers: { location: `/admin?next=${encodeURIComponent(p)}` } });
  const one = async (id) => env.LEADS.prepare('SELECT * FROM prd_requests WHERE id = ?').bind(Number(id)).first();
  let m = p.match(/^\/admin\/prd\/(\d+)\.md$/);
  if (m) {
    const r = await one(m[1]);
    if (!r) return new Response('not found', { status: 404 });
    return new Response(await prdText(env, r, url.origin), { headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'no-store' } });
  }
  m = p.match(/^\/admin\/prd\/(\d+)\.zip$/);
  if (m) {
    const r = await one(m[1]);
    if (!r) return new Response('not found', { status: 404 });
    return prdZip(env, r, url.origin);
  }
  if (request.method === 'POST') {
    if (request.headers.get('origin') !== url.origin) return html('forbidden', 403);
    const f = await request.formData();
    const r = await one(f.get('id'));
    if (r && p === '/admin/prd/status' && STATUS[f.get('status')]) {
      await env.LEADS.prepare('UPDATE prd_requests SET status = ? WHERE id = ?').bind(f.get('status'), r.id).run();
    }
    if (r && p === '/admin/prd/live') {
      const s = liveSite(r);
      if (!s) return html('<p>아직 배포된 사이트가 없어요. <a href="/admin/prd">돌아가기</a></p>', 409);
      const link = `${url.origin}/h/${s.slug}/`;
      await mailFn(env, r.email, `[비즈헬프] ${r.biz_name} 홈페이지가 열렸어요`,
        [`${r.biz_name} 대표님, 신청하신 홈페이지가 완성돼 열렸어요.`, '', link, '', '고칠 내용은 이 메일에 답장으로 알려 주세요.', '', '비즈헬프 홈페이지 · m.bizhelp.kr'].join('\n'),
        `<div style="font:16px/1.7 -apple-system,'Malgun Gothic',sans-serif;color:#18191b;max-width:560px;margin:0 auto;padding:24px 16px"><p><b>${esc(r.biz_name)}</b> 대표님, 신청하신 홈페이지가 완성돼 열렸어요.</p><p><a href="${esc(link)}" style="display:inline-block;background:#d23f0a;color:#fff;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:10px">내 홈페이지 열기</a></p><p style="color:#5f646d;font-size:14px">${esc(link)}<br>고칠 내용은 이 메일에 답장으로 알려 주세요.</p></div>`);
      await env.LEADS.prepare("UPDATE prd_requests SET status = 'open', mailed_at = datetime('now') WHERE id = ?").bind(r.id).run();
    }
    return new Response(null, { status: 303, headers: { location: '/admin/prd' } });
  }
  return list(env, url);
}

async function list(env, url) {
  const st = url.searchParams.get('s') || '';
  const tier = ['pro', 'free'].includes(url.searchParams.get('t')) ? url.searchParams.get('t') : ''; // 유료(mode=pro)는 기능이 다양해 따로 본다
  const where = [STATUS[st] ? 'status = ?' : '', tier === 'pro' ? "mode = 'pro'" : tier === 'free' ? "mode != 'pro'" : ''].filter(Boolean);
  const { results } = await env.LEADS.prepare(`SELECT id, created_at, token, name, phone, email, biz_name, cat, mode, domain_type, slug, domain, status, note, json_extract(data, '$.answers.design.template') tpl, json_extract(data, '$.answers.pageType') pt, json_extract(data, '$.answers.add') addj,
    (SELECT COUNT(*) FROM prd_files f WHERE f.request_id = prd_requests.id) nfiles FROM prd_requests ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 300`).bind(...(STATUS[st] ? [st] : [])).all();
  const tname = Object.fromEntries(templates.map((t) => [t.slug, t]));
  const rows = results.map((r) => {
    const s = liveSite(r), t = tname[r.tpl];
    const addr = r.domain_type === 'free' ? `/h/${r.slug}` : r.domain || '도메인 구매 상담';
    return `<tr><td>${r.id}</td><td>${esc(kst(r.created_at))}</td>
<td><b>${esc(r.biz_name)}</b><br><small>${esc(r.cat || '')}</small></td>
<td>${esc(r.name || '-')}<br><small>${esc(r.phone)} · ${esc(r.email)}</small></td>
<td>${r.mode === 'pro' ? '<b class="pro">유료</b>' : esc(MODE[r.mode] || r.mode)}${r.mode === 'pro' ? (() => { const t = proTotal((() => { try { return JSON.parse(r.addj || '{}'); } catch { return {}; } })()); return `<br><small>${esc(t.label)} · 총 ${t.total.toLocaleString('ko-KR')}원</small>`; })() : ''}<br><small>${t ? `<b>${esc(t.code)}</b> ${esc(t.name)}${t.tier === 'pro' ? ' · 유료' : ''}` : esc(r.tpl || '템플릿 추천')} · ${r.pt === 'multi' ? '여러 페이지' : r.pt === 'shop' ? '쇼핑몰' : r.pt === 'landing' ? '랜딩' : '한 페이지'}</small></td>
<td><small>${esc(addr)}</small>${s ? `<br><a class="live" href="/h/${esc(s.slug)}/" target="_blank" rel="noopener">사이트 열기 ↗</a><br><small>배포 ${esc(s.builtAt || '')}</small>` : ''}</td>
<td><form method="post" action="/admin/prd/status" class="st"><input type="hidden" name="id" value="${r.id}"><select name="status" onchange="this.form.submit()">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}"${k === r.status ? ' selected' : ''}>${l}</option>`).join('')}</select></form>
${s && r.status !== 'open' ? `<form method="post" action="/admin/prd/live" onsubmit="return confirm('고객에게 완성 안내 메일을 보낼까요?')"><input type="hidden" name="id" value="${r.id}"><button class="sm">완성 메일 보내기</button></form>` : ''}</td>
<td class="act"><button type="button" data-copy="${r.id}">PRD 복사</button> <a class="btn" href="/admin/prd/${r.id}.zip">ZIP 받기${r.nfiles ? ` (${r.nfiles})` : ''}</a> <a href="/prd/${esc(r.token)}" target="_blank" rel="noopener">보기</a></td></tr>`;
  }).join('');
  return html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>PRD 신청 관리</title>
<style>body{font:14px/1.5 system-ui,'Malgun Gothic',sans-serif;margin:0;padding:20px;background:#f7f7f8;color:#18191b}table{width:100%;border-collapse:collapse;background:#fff}th,td{padding:8px 10px;border-bottom:1px solid #eee;text-align:left;vertical-align:top}th{background:#18191b;color:#fff;white-space:nowrap}small{color:#666}.wrap{overflow-x:auto}button,.btn{background:#18191b;color:#fff;border:0;border-radius:8px;cursor:pointer;padding:7px 12px;font:inherit;text-decoration:none;display:inline-block;white-space:nowrap}.sm{margin-top:6px;padding:5px 10px;font-size:13px;background:#d23f0a}.act{white-space:nowrap}.act a:not(.btn){margin-left:4px}.live{font-weight:700;color:#0a7d34}nav a{margin-right:10px}nav a.on{font-weight:700;text-decoration:none;color:#18191b}#toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#18191b;color:#fff;padding:10px 18px;border-radius:10px;display:none}</style></head>
<body><p style="float:right"><a href="/admin">주문 관리</a> · <a href="/admin/chat" style="font-weight:700">상담 답하기</a></p><h1 style="font-size:20px">홈페이지 신청(PRD) · ${results.length}건</h1>
<p>PRD 복사 → 에이전트 대화창에 그대로 붙여넣으면 사이트를 만들어 <b>m.bizhelp.kr/h/주소</b>로 배포하고, 여기 "사이트 열기" 링크가 생겨요. 사진은 PRD 안 주소에서 바로 받아 가요(ZIP은 직접 작업용).</p>
<nav style="margin-bottom:8px"><a href="/admin/prd${st ? '?s=' + st : ''}" class="${tier ? '' : 'on'}">유료·무료 전체</a><a href="/admin/prd?t=pro${st ? '&s=' + st : ''}" class="${tier === 'pro' ? 'on' : ''}">유료만</a><a href="/admin/prd?t=free${st ? '&s=' + st : ''}" class="${tier === 'free' ? 'on' : ''}">무료·시안만</a></nav>
<nav><a href="/admin/prd${tier ? '?t=' + tier : ''}" class="${st ? '' : 'on'}">전체</a>${Object.entries(STATUS).map(([k, l]) => `<a href="/admin/prd?s=${k}${tier ? '&t=' + tier : ''}" class="${st === k ? 'on' : ''}">${l}</a>`).join('')}</nav><br>
<div class="wrap"><table><thead><tr><th>번호</th><th>접수(한국시간)</th><th>상호·업종</th><th>신청자</th><th>방식·템플릿</th><th>주소·사이트</th><th>상태</th><th>PRD</th></tr></thead><tbody>${rows || '<tr><td colspan="8">신청이 없어요.</td></tr>'}</tbody></table></div>
<div id="toast"></div>
<script>
const toast=(t)=>{const e=document.getElementById('toast');e.textContent=t;e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',2500)};
document.addEventListener('click',async(e)=>{const b=e.target.closest('[data-copy]');if(!b)return;b.disabled=true;
try{const t=await(await fetch('/admin/prd/'+b.dataset.copy+'.md',{cache:'no-store'})).text();
try{await navigator.clipboard.writeText(t)}catch{const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();document.execCommand('copy');a.remove()}
toast('PRD를 복사했어요. 에이전트 대화창에 붙여넣으세요.')}catch{toast('복사하지 못했어요. 다시 눌러 주세요.')}b.disabled=false});
</script></body></html>`, 200, { 'x-frame-options': 'DENY' });
}

/* ---------- PRD 제작지시 텍스트 ---------- */
async function filesOf(env, id, withData = false) {
  const { results } = await env.LEADS.prepare(`SELECT id, kind, name, mime${withData ? ', data' : ''} FROM prd_files WHERE request_id = ? ORDER BY created_at`).bind(id).all();
  return results;
}
const val = (v, fmap, origin) => {
  if (typeof v === 'string') return v.trim() ? v.replace(/\n/g, '\n  ') : '(비어 있음)';
  if (Array.isArray(v)) return v.length ? v.map((x) => `\n  - ${x}`).join('') : '(비어 있음)';
  if (v && Array.isArray(v.files)) {
    const fs = v.files.map((id) => fmap[id] ? `\n  - ${fmap[id]}  ← ${origin}/api/prd/file/${id}` : `\n  - (파일 ${id} 없음)`).join('');
    return `${v.note || ''}${fs}` || '(없음)';
  }
  return '(비어 있음)';
};

export async function prdText(env, r, origin) {
  const data = JSON.parse(r.data || '{}');
  const a = data.answers || {};
  const files = await filesOf(env, r.id);
  const fmap = Object.fromEntries(files.map((f) => [f.id, fileName(f)]));
  const t = templates.find((x) => x.slug === a.design?.template);
  const slug = siteSlug(r);
  const pt = { one: '한 페이지 스크롤형', multi: '메뉴별 여러 페이지', shop: '쇼핑몰형', landing: '랜딩(신청 한 화면)' }[a.pageType] || '한 페이지 스크롤형';
  const head = [
    `[비즈헬프 PRD 제작지시] #${r.id} ${r.biz_name} · 템플릿 ${t ? `${t.code} (${t.slug})` : "미선택"}`,
    '',
    '이 PRD대로 홈페이지를 만들어 바로 배포하고 관리자 목록에 주소를 등록해 주세요. 따로 묻지 말고 끝까지 진행합니다. (스킬: bizhelp-prd-site, 저장소 C:\\Window_DEV\\github\\m.bizhelp)',
    '',
    '## 제작 정보',
    `- 접수번호: ${r.id}`,
    `- 토큰: ${r.token}`,
    `- 만들 주소(slug): ${slug}  → https://m.bizhelp.kr/h/${slug}/`,
    `- 고객 도메인: ${r.domain_type === 'free' ? '없음(무료 주소)' : r.domain_type === 'connect' ? `${r.domain} (나중에 연결)` : '새로 구매 상담'}`,
    `- 진행 방식: ${MODE[r.mode] || r.mode} (${r.mode})`,
    `- 템플릿: ${t ? `${t.slug} · ${t.name}${t.tier === 'pro' ? ' · 유료(영상 포함)' : ''}` : '미선택 → 업종에 맞는 템플릿을 골라 쓴다'}`,
    `- 템플릿 번호: ${t ? `${t.code} (${t.tier === 'pro' ? '유료' : '무료'}) · 미리보기 https://m.bizhelp.kr/templates/${t.slug}/` : '없음'}`,
    `- 페이지 구조: ${pt} (${a.pageType || 'one'})`,
    `- 업종: ${r.cat || ''}`,
    `- 대표색: ${a.design?.color || '템플릿 기본'} / 분위기: ${a.design?.mood || '-'}`,
    '',
    '## 사진·이미지 처리',
    '- "사진 올리기": 아래 파일 주소에서 받아 쓴다(ZIP에도 같은 이름).',
    '- "AI로 만들기"·"무료 이미지로": 모노지피티 GPT Image로 만든다. 적힌 프롬프트가 있으면 그대로 반영한다. AI 이미지는 "예시 이미지" 표시.',
    '- "나중에 보내기": 템플릿 이미지를 두고 교체 대기로 기록한다.',
    '- "이미 쓰는 주소"(블로그·인스타·스마트플레이스·예전 홈페이지)가 있으면 대표님 채널이므로 거기서 문구·사진을 참고한다.',
    '',
  ];
  const body = (data.prd || []).map((s) => [`## ${s.h}`, ...(s.rows || []).map(([k, v]) => `- ${k}: ${val(v, fmap, origin)}`), ''].join('\n'));
  const fl = files.length ? ['## 파일 목록', ...files.map((f) => `- ${fileName(f)} (${f.name || '-'}) ← ${origin}/api/prd/file/${f.id}`), ''] : ['## 파일 목록', '- 올린 파일 없음', ''];
  return [...head, ...body, ...fl, `신청서 원본: ${origin}/prd/${r.token}`, ''].join('\n');
}

/* ---------- ZIP(무압축) ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(entries) {
  const enc = new TextEncoder(), parts = [], cen = [];
  let off = 0;
  const d = new Date(Date.now() + 9 * 3600e3);
  const dt = ((d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1)) & 0xffff;
  const dd = (((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate()) & 0xffff;
  for (const { name, data } of entries) {
    const nb = enc.encode(name), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
    h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nb, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, dt, true); c.setUint16(14, dd, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    cen.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const csize = cen.reduce((s, x) => s + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(e.buffer)]);
}

async function prdZip(env, r, origin) {
  const enc = new TextEncoder();
  const files = await filesOf(env, r.id, true);
  const slug = siteSlug(r);
  const entries = [
    { name: 'PRD.md', data: enc.encode(await prdText(env, r, origin)) },
    { name: 'prd.json', data: enc.encode(JSON.stringify({ id: r.id, token: r.token, slug, biz_name: r.biz_name, mode: r.mode, domain_type: r.domain_type, domain: r.domain, ...JSON.parse(r.data || '{}') }, null, 2)) },
    ...files.map((f) => ({ name: fileName(f), data: Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0)) })),
  ];
  return new Response(zip(entries), {
    headers: { 'content-type': 'application/zip', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="prd-${r.id}-${slug}.zip"` },
  });
}
