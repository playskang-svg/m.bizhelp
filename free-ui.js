// 무료 원페이지의 화면: 신청 폼(/free)과 만들어진 페이지(/p/<슬러그>).
import { shell, esc } from './orders.js';
import { CATS, FREE_CATS, HUE, LINK_RULES, MAX_LINKS, normUrl, linkInfo, isMobile } from './free-data.js';

const ICON = {
  phone: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
  sms: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  out: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};

/* ---------- 만들어진 페이지 ---------- */
export function renderPage(row, origin) {
  const base = `${origin}/p/${row.slug}`;
  const c = CATS[row.cat];
  const hue = row.color || HUE[row.cat] || HUE.etc;
  const on = (() => { const n = parseInt(hue.slice(1), 16), f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255) > 0.42 ? '#15161a' : '#fff'; })(); // 버튼 글자색: 밝은 버튼이면 어두운 글자
  const ptsItems = (() => { if (!c || row.pts === 'none') return []; let u = []; try { u = JSON.parse(row.pts || '[]'); } catch {} return c.pts.map((d, i) => (u[i] && (u[i][0] || u[i][1]) ? [u[i][0] || d[0], u[i][1] || d[1]] : d)); })();
  const callL = row.call_label || '전화하기', smsL = row.sms_label || '문자 보내기';
  const about = row.about || (c ? `${row.name}입니다. ${c.about}` : ''); // 소개를 비운 고객에게는 업종 기본 문구
  const desc = about || row.tagline;
  const digits = String(row.phone).replace(/[^0-9+]/g, '');
  const links = (() => { try { return JSON.parse(row.links || '[]').map(normUrl).filter(Boolean).slice(0, MAX_LINKS); } catch { return []; } })()
    .map((href) => ({ href, ...linkInfo(href) }));
  const mapHref = row.addr ? `https://map.naver.com/p/search/${encodeURIComponent(row.addr)}` : '';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#fbf9f5">
<title>${esc(row.name)}</title><meta name="description" content="${esc(desc.slice(0, 120))}">
<meta property="og:title" content="${esc(row.name)}"><meta property="og:description" content="${esc(row.tagline)}"><meta property="og:url" content="${esc(base)}">${row.img1 ? `<meta property="og:image" content="${esc(base)}/img/1">` : ''}
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<style>
:root{color-scheme:light;--on:${on};--ink:#15161a;--sub:#5f6470;--line:#ebe7e0;--bg:#fbf9f5;--card:#fff;--accent:${hue};--r:26px}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.7 Pretendard,system-ui,'Malgun Gothic',sans-serif;-webkit-font-smoothing:antialiased;padding-bottom:calc(96px + env(safe-area-inset-bottom));overflow-x:hidden}
body::before,body::after{content:"";position:fixed;z-index:-1;border-radius:50%;filter:blur(70px);pointer-events:none}
body::before{width:420px;height:420px;top:-140px;right:-120px;background:color-mix(in srgb,var(--accent) 26%,transparent)}
body::after{width:360px;height:360px;top:380px;left:-160px;background:color-mix(in srgb,var(--accent) 12%,#ffd9a8)}
::selection{background:var(--accent);color:#fff}
a:focus-visible,button:focus-visible{outline:3px solid color-mix(in srgb,var(--accent) 55%,#fff);outline-offset:2px}
main{max-width:1040px;margin:0 auto;padding:0 20px}
.top{position:fixed;top:12px;left:12px;right:12px;z-index:8;max-width:760px;margin:0 auto;display:flex;align-items:center;gap:10px;padding:7px 8px;border-radius:99px;background:rgba(255,255,255,.72);-webkit-backdrop-filter:saturate(1.6) blur(16px);backdrop-filter:saturate(1.6) blur(16px);border:1px solid rgba(255,255,255,.8);box-shadow:0 8px 30px rgba(40,30,15,.08)}
.top .logo{flex:none;height:38px;max-width:110px;object-fit:contain;border-radius:8px}.top .ini{flex:none;width:38px;height:38px;border-radius:50%;background:var(--accent);color:var(--on);display:grid;place-items:center;font-weight:800;font-size:16px}
.top .nm{flex:1;min-width:0;display:flex;align-items:center;gap:9px}.lamp{flex:none;width:9px;height:9px;border-radius:50%;background:#ffd23f;box-shadow:0 0 10px 3px rgba(255,200,40,.85);animation:lamp 1.5s ease-in-out infinite}
@keyframes lamp{0%,100%{opacity:1;transform:scale(1);box-shadow:0 0 10px 3px rgba(255,200,40,.85)}50%{opacity:.28;transform:scale(.8);box-shadow:0 0 2px 0 rgba(255,200,40,.3)}}
.top strong{flex:0 1 auto;min-width:0;font-size:16px;font-weight:800;letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.top a{flex:none;display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 16px;border-radius:99px;background:var(--ink);color:#fff;font-weight:700;font-size:14px;text-decoration:none;transition:transform .15s,background .15s}
.top a:hover{background:var(--accent);transform:translateY(-1px)}
.top svg{width:16px;height:16px}
.hero{position:relative;min-height:86svh;display:flex;align-items:center;justify-content:center;text-align:center;padding:120px 22px 72px;overflow:hidden;border-radius:0 0 36px 36px;background:linear-gradient(180deg,color-mix(in srgb,var(--accent) 14%,#fbf9f5),#fbf9f5)}
.hero .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;animation:zoom 14s ease-out both}
@keyframes zoom{from{transform:scale(1.08)}to{transform:scale(1)}}
.hero.has-img{color:#fff;background:#222}.hero.has-img::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,10,12,.5),rgba(10,10,12,.4) 45%,rgba(10,10,12,.72))}
.hero-in{position:relative;z-index:1;max-width:760px;width:100%}
.hero.has-img h1{background:none;-webkit-text-fill-color:#fff;color:#fff;text-shadow:0 2px 26px rgba(0,0,0,.4)}.hero.has-img .tag{color:rgba(255,255,255,.94);text-shadow:0 1px 14px rgba(0,0,0,.4)}
.hero.has-img .btn.alt{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.6);color:#fff;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
h1{margin:0 0 16px;font-size:clamp(42px,12vw,84px);line-height:1.06;font-weight:800;letter-spacing:-.045em;word-break:keep-all;text-wrap:balance;background:linear-gradient(180deg,var(--ink) 55%,color-mix(in srgb,var(--accent) 70%,var(--ink)));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.tag{margin:0;font-size:clamp(18px,4.6vw,24px);line-height:1.5;color:var(--sub);word-break:keep-all;text-wrap:balance;max-width:28em;margin-left:auto;margin-right:auto}
.cta{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin:30px 0 0}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:56px;padding:0 26px;border-radius:99px;font-weight:700;font-size:17px;text-decoration:none;background:var(--accent);color:var(--on);box-shadow:0 10px 26px color-mix(in srgb,var(--accent) 32%,transparent);transition:transform .18s,box-shadow .18s}
.btn.alt{background:#fff;color:var(--ink);border:1px solid var(--line);box-shadow:none}
.btn:hover{transform:translateY(-2px)}.btn:active{transform:scale(.97)}
section{padding:56px 0 0}
.gd{position:relative;width:100vw;margin:64px calc(50% - 50vw) 0;padding:72px 0 80px;overflow:hidden;color:#fff;background:radial-gradient(60% 90% at 12% 18%,color-mix(in srgb,var(--accent) 92%,#fff) 0,transparent 62%),radial-gradient(55% 80% at 88% 85%,rgba(255,196,94,.42) 0,transparent 62%),linear-gradient(135deg,#0d0f14,color-mix(in srgb,var(--accent) 38%,#0d0f14));background-size:170% 170%,170% 170%,100% 100%;animation:aur 16s ease-in-out infinite alternate}
@keyframes aur{from{background-position:0% 0%,100% 100%,0 0}to{background-position:100% 100%,0% 0%,0 0}}
.gd::before,.gd::after{content:"";position:absolute;border-radius:50%;border:1px solid rgba(255,255,255,.16);pointer-events:none}
.gd::before{width:420px;height:420px;top:-160px;right:-90px;box-shadow:0 0 0 46px rgba(255,255,255,.04),0 0 0 110px rgba(255,255,255,.025);animation:drift 20s ease-in-out infinite alternate}
.gd::after{width:300px;height:300px;bottom:-130px;left:-70px;box-shadow:0 0 0 38px rgba(255,255,255,.04);animation:drift 24s ease-in-out infinite alternate-reverse}
@keyframes drift{from{transform:translate3d(0,0,0) rotate(0)}to{transform:translate3d(-30px,26px,0) rotate(14deg)}}
.gd-in{position:relative;z-index:1;max-width:1040px;margin:0 auto;padding:0 20px}
.gd h2{color:#fff;opacity:.78}
.gd .pts li,.gd .pts li:first-child{background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.22);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
.gd .pts li:first-child{background:rgba(255,255,255,.18)}
.gd .pts span,.gd .pts li:first-child span{color:rgba(255,255,255,.82);opacity:1}
.gd .pts li:hover{box-shadow:0 18px 40px rgba(0,0,0,.3)}
h2{margin:0 0 18px;font-size:14px;line-height:1;font-weight:800;letter-spacing:.06em;color:var(--accent)}
.about{margin:0;font-size:clamp(21px,5vw,30px);line-height:1.55;font-weight:600;letter-spacing:-.02em;white-space:pre-wrap;word-break:keep-all;max-width:30em}
.fig{margin:0}.fig figcaption{padding:14px 4px 0;color:var(--sub);font-size:15.5px;line-height:1.65;white-space:pre-wrap;word-break:keep-all}
.pic{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r);box-shadow:0 18px 44px rgba(40,30,15,.1)}
.pts{margin:0;padding:0;list-style:none;display:grid;gap:12px;grid-template-columns:1fr}
.pts li{position:relative;padding:22px 22px 24px;border-radius:var(--r);background:var(--card);border:1px solid var(--line);transition:transform .2s,box-shadow .2s}
.pts li:first-child{background:var(--accent);color:var(--on);border-color:transparent}
.pts li:first-child span{color:var(--on);opacity:.9}
.pts em{display:block;margin:0 0 22px;font-style:normal;font-size:13px;font-weight:800;letter-spacing:.1em;opacity:.55}
.pts b{display:block;font-size:20px;line-height:1.35;letter-spacing:-.02em;margin-bottom:6px}.pts span{color:var(--sub);font-size:15.5px;line-height:1.6;word-break:keep-all}
.pts li:hover,.lk:hover{transform:translateY(-3px);box-shadow:0 16px 36px rgba(40,30,15,.1)}
.lk{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:64px;padding:12px 20px;margin-bottom:10px;border:1px solid var(--line);border-radius:99px;background:var(--card);color:inherit;text-decoration:none;transition:transform .2s,box-shadow .2s}
.lk b{display:block;font-size:16px;line-height:1.4}.lk small{display:block;max-width:30ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--sub);font-size:13px}.lk svg{flex:none;color:var(--accent)}
.contact{padding:30px 26px;border-radius:32px;background:var(--ink);color:#fff;position:relative;overflow:hidden}
.contact::after{content:"";position:absolute;right:-70px;top:-70px;width:220px;height:220px;border-radius:50%;background:var(--accent);opacity:.9;filter:blur(2px)}
.contact>*{position:relative;z-index:1}
.contact small{display:block;font-size:13px;font-weight:700;letter-spacing:.12em;opacity:.6;margin-bottom:6px}
.contact .num{display:block;font-size:clamp(22px,6vw,28px);font-weight:700;letter-spacing:-.02em;line-height:1.2;color:#fff;text-decoration:none}
.contact p{margin:16px 0 0;opacity:.85;font-size:16px;word-break:keep-all}
.mini{margin-top:20px;display:flex;gap:10px;flex-wrap:wrap}.mini a,.mini button{font:inherit;font-size:15px;font-weight:700;min-height:44px;padding:0 18px;border:1px solid rgba(255,255,255,.28);border-radius:99px;background:rgba(255,255,255,.1);color:#fff;text-decoration:none;display:inline-flex;align-items:center;cursor:pointer;transition:background .15s}.mini a:hover,.mini button:hover{background:rgba(255,255,255,.22)}
.bar{position:fixed;left:14px;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:7;max-width:520px;margin:0 auto;padding:8px;border-radius:99px;background:rgba(255,255,255,.78);-webkit-backdrop-filter:saturate(1.6) blur(16px);backdrop-filter:saturate(1.6) blur(16px);border:1px solid rgba(255,255,255,.85);box-shadow:0 12px 36px rgba(40,30,15,.16)}
.bar div{display:flex;gap:8px}.bar .btn{flex:1;min-height:50px;padding:0 12px;box-shadow:none;white-space:nowrap;font-size:16px}.bar .btn.call{flex:1.4}
.biz{display:block;margin:0 0 6px}
footer{padding:48px 0 12px;font-size:13px;color:var(--sub);line-height:1.8}footer a{color:inherit}
.hero-in>*{animation:up .8s cubic-bezier(.2,.7,.2,1) both}.hero-in>*:nth-child(2){animation-delay:.08s}.hero-in>*:nth-child(3){animation-delay:.16s}
@keyframes up{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}
.js-rv section{opacity:0;transform:translateY(26px);transition:opacity .7s ease,transform .7s cubic-bezier(.2,.7,.2,1)}.js-rv section.in{opacity:1;transform:none}
@media (min-width:860px){.gd-in{padding:0 40px}main{padding:0 40px}.hero{padding:150px 40px 90px;min-height:78svh}section{padding:84px 0 0}.pts{grid-template-columns:repeat(3,1fr)}.contact{padding:36px 40px}.bar{display:none}body{padding-bottom:40px}.top{top:18px}}
@media (prefers-reduced-motion:reduce){.gd,.gd::before,.gd::after,.lamp{animation:none}.hero-in>*,.hero .bg{animation:none}.js-rv section{opacity:1;transform:none;transition:none}html{scroll-behavior:auto}}
</style></head><body><nav class="top" aria-label="${esc(row.name)}">${row.img4 ? `<img class="logo" src="/p/${esc(row.slug)}/img/4" alt="${esc(row.name)} 로고">` : `<span class="ini" aria-hidden="true">${esc([...String(row.name)][0] || '·')}</span>`}<span class="nm"><strong>${esc(row.name)}</strong><i class="lamp" aria-hidden="true"></i></span><a href="tel:${esc(digits)}">${ICON.phone}전화</a></nav>
<header class="hero${row.img1 ? ' has-img' : ''}">${row.img1 ? `<img class="bg" src="/p/${esc(row.slug)}/img/1" alt="" fetchpriority="high">` : ''}<div class="hero-in"><h1>${esc(row.name)}</h1><p class="tag">${esc(row.tagline)}</p><div class="cta"><a class="btn" href="tel:${esc(digits)}">${ICON.phone}${esc(callL)}</a>${isMobile(row.phone) ? `<a class="btn alt" href="sms:${esc(digits)}">${ICON.sms}${esc(smsL)}</a>` : ''}</div></div></header>
<main>
${about ? `<section><h2>${esc(row.about_title || '소개')}</h2><p class="about">${esc(about)}</p></section>` : ''}
${row.img2 ? `<section>${row.title2 ? `<h2>${esc(row.title2)}</h2>` : ''}<figure class="fig"><img class="pic" src="/p/${esc(row.slug)}/img/2" alt="${esc(row.cap2 || row.name)}" loading="lazy">${row.cap2 ? `<figcaption>${esc(row.cap2)}</figcaption>` : ''}</figure></section>` : ''}
${ptsItems.length ? `<section class="gd"><div class="gd-in"><h2>이용 안내</h2><ul class="pts">${ptsItems.map(([t, d], i) => `<li><em>0${i + 1}</em><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ul></div></section>` : ''}
${links.length ? `<section><h2>바로가기</h2>${links.map((l) => `<a class="lk" href="${esc(l.href)}" target="_blank" rel="noopener noreferrer nofollow ugc"><span><b>${esc(l.label)}</b><small>${esc(l.host)}</small></span>${ICON.out}</a>`).join('')}</section>` : ''}
${row.img3 ? `<section><h2>${esc(row.title3 || '약도·안내')}</h2><figure class="fig"><img class="pic" src="/p/${esc(row.slug)}/img/3" alt="${esc(row.cap3 || '약도·안내')}" loading="lazy">${row.cap3 ? `<figcaption>${esc(row.cap3)}</figcaption>` : ''}</figure></section>` : ''}
<section><h2>${esc(row.contact_title || '연락처')}</h2><div class="contact"><a class="num" href="tel:${esc(digits)}">${esc(row.phone)}</a>${row.addr ? `<p>${esc(row.addr)}</p><div class="mini"><a href="${esc(mapHref)}" target="_blank" rel="noopener noreferrer">지도 보기</a><button type="button" data-copy="${esc(row.addr)}">주소 복사</button></div>` : ''}</div></section>
<footer>${row.biz ? `<span class="biz">${esc(row.biz)}</span>` : ''}이 페이지는 <a href="https://m.bizhelp.kr">비즈헬프</a> 무료형으로 만들었어요. <a href="/free">나도 만들어 보기</a> · <a href="/free?up=${esc(row.slug)}#upgrade">광고 없는 유료형으로 바꾸기</a><br><a href="mailto:adblesbiz@gmail.com?subject=${encodeURIComponent('페이지 신고 ' + row.slug)}">신고·삭제 요청</a></footer>
</main>
<nav class="bar" aria-label="연락하기"><div><a class="btn call" href="tel:${esc(digits)}">${ICON.phone}${esc(callL)}</a>${isMobile(row.phone) ? `<a class="btn alt" href="sms:${esc(digits)}">${ICON.sms}${esc(row.sms_label || '문자')}</a>` : ''}</div></nav>
<script>(function(){if(!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion:reduce)').matches)return;var s=document.querySelectorAll('main section');document.documentElement.classList.add('js-rv');var o=new IntersectionObserver(function(e){e.forEach(function(x){if(x.isIntersecting){x.target.classList.add('in');o.unobserve(x.target)}})},{rootMargin:'0px 0px -8% 0px'});s.forEach(function(n){o.observe(n)});setTimeout(function(){s.forEach(function(n){n.classList.add('in')})},2500)})();document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){var t=b.dataset.copy,o=b.textContent,d=function(){b.textContent='복사했어요';setTimeout(function(){b.textContent=o},1600)};navigator.clipboard?navigator.clipboard.writeText(t).then(d,d):d()})})</script>
</body></html>`;
}

/* ---------- 신청 화면 ---------- */
const FORM_CSS = `<style>
input[type=text],input[type=tel],input[type=email],input[type=url],select{min-height:48px}
.submit{position:sticky;bottom:0;margin:16px -18px -18px;padding:12px 18px calc(12px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid var(--line);border-radius:0 0 14px 14px}
.submit .err{margin:0 0 8px}.submit button{min-height:54px}
.sec{padding:0 0 22px;margin:0 0 22px;border-bottom:1px solid var(--line)}.sec:last-of-type{border:0;margin:0;padding:0 0 4px}
.sec h2{font-size:17px;margin:0 0 14px;letter-spacing:-.01em}
.fe{color:#c02a12;font-size:14px;min-height:0;margin:6px 0 0}.fe:empty{display:none}
select,textarea{width:100%;font:inherit;padding:12px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink)}
select:focus,textarea:focus{outline:2px solid var(--ink);outline-offset:-1px}
.phs{display:grid;gap:16px}
.intro{display:grid;gap:20px;justify-items:center;padding:22px 18px}.demo{width:min(210px,58vw);aspect-ratio:300/650;padding:7px;border-radius:32px;background:linear-gradient(150deg,#34373d,#0b0c0e 55%);box-shadow:0 22px 40px -18px rgba(0,0,0,.5)}.demo-s{position:relative;width:100%;height:100%;border-radius:25px;overflow:hidden;background:#fff}.demo-s iframe{position:absolute;left:0;top:0;width:375px;height:812px;border:0;transform-origin:0 0;pointer-events:none}
.intro-t{width:100%}.intro-t>b{display:block;font-size:18px;margin-bottom:4px}.intro-t p{margin:0 0 14px;color:var(--sub);font-size:15px}.steps{margin:0;padding:0;list-style:none;display:grid;gap:10px}.steps li{display:flex;gap:12px;align-items:flex-start;font-size:15px;line-height:1.5}.steps i{flex:none;width:26px;height:26px;border-radius:50%;background:var(--ink);color:#fff;font-style:normal;font-weight:700;font-size:13px;display:grid;place-items:center}
@media (min-width:640px){.intro{grid-template-columns:auto 1fr;gap:34px;padding:26px 30px}}
.ptrow{display:grid;grid-template-columns:1fr 2fr;gap:8px;margin-bottom:8px}.ptrow input{min-width:0}.hidepts{display:flex;align-items:center;gap:8px;font-size:15px;margin-top:6px;min-height:44px}.hidepts input{width:20px;height:20px}
.sw{display:flex;flex-wrap:wrap;gap:12px}.swl{position:relative;width:46px;height:46px}.swl input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;margin:0}.swl span{display:block;width:100%;height:100%;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.14);pointer-events:none}.swl input:checked+span{box-shadow:0 0 0 3px #fff,0 0 0 5px var(--ink)}.swl input:focus-visible+span{outline:3px solid var(--ink);outline-offset:3px}
details.opt summary{font-size:17px;font-weight:700;cursor:pointer;min-height:44px;display:flex;align-items:center}details.opt[open] summary{margin-bottom:10px}
::placeholder{color:#b6bac2;opacity:1}
.ph{position:relative;display:grid;grid-template-columns:116px 1fr;gap:6px 14px;align-items:start}.ph-r{min-width:0}.ph-t{display:block;font-size:16px;line-height:1.4}.ph-s{display:block;font-size:13px;color:var(--sub);margin:0 0 8px}textarea.ph-cap{resize:vertical;line-height:1.5}.ph-cap{width:100%;font:inherit;font-size:15px;padding:11px 12px;border:1px solid var(--line);border-radius:10px;background:#fff;min-height:46px}.ph-cap:focus{outline:2px solid var(--ink);outline-offset:-1px}.ph-in{position:absolute;inset:0;opacity:0;pointer-events:none}
.ph-box{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;aspect-ratio:1/1;border:2px dashed #c4c8cf;border-radius:14px;background:#fafafb;color:var(--sub);text-align:center;padding:10px;cursor:pointer;overflow:hidden;position:relative;font-weight:400}
.ph-box:hover,.ph-box.drag{border-color:var(--accent);background:#fff4ee}.ph-in:focus-visible+.ph-box{outline:3px solid var(--ink);outline-offset:2px}
.ph-box b{color:var(--ink);font-size:15px}.ph-box small{font-size:13px;line-height:1.4}
.ph-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ph.has .ph-box{border-style:solid;border-color:var(--line)}.ph.has .ph-empty{display:none}
.ph-bar{display:none;gap:8px;margin-top:8px}.ph.has .ph-bar{display:flex}
.ph-b{flex:1;display:flex;align-items:center;justify-content:center;gap:4px;min-height:44px;font:inherit;font-size:14px;font-weight:600;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);cursor:pointer;padding:0 10px}
.ph-st{font-size:13px;color:var(--sub);margin:6px 0 0;min-height:1.2em}.ph-st.bad{color:#c02a12}
.lrow{margin-bottom:10px}.lrow .in{display:flex;gap:8px}.lrow input{flex:1;min-width:0}
.lx{flex:none;width:48px;font:inherit;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--sub);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.ldet{font-size:13px;color:var(--sub);margin:4px 0 0;min-height:0}.ldet:empty{display:none}.ldet.bad{color:#c02a12}
.add{display:inline-flex;align-items:center;gap:6px;width:auto;font:inherit;font-size:15px;font-weight:600;min-height:44px;padding:0 14px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);cursor:pointer}
input[type=url]{width:100%;font:inherit;padding:12px;border:1px solid var(--line);border-radius:10px;background:#fff}input[type=url]:focus{outline:2px solid var(--ink);outline-offset:-1px}
.plans h2,#su h2{font-size:19px;margin:0 0 14px;letter-spacing:-.01em}
.pl-g{display:grid;gap:12px}@media (min-width:520px){.pl-g{grid-template-columns:1fr 1fr}}
.pl{display:flex;flex-direction:column;gap:10px;border:1px solid var(--line);border-radius:12px;padding:16px}.pl.pro{border:2px solid var(--accent);background:#fff8f5}
.pl-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap}.pl-h b{font-size:18px}.pl-h em{font-style:normal;font-weight:800;font-size:17px;text-align:right}.pl-h em small{display:block;font-size:12px;font-weight:500;color:var(--sub)}
.pl ul{margin:0;padding-left:18px;font-size:15px;line-height:1.6;flex:1}.pl ul li{margin-bottom:2px}
.pl .btn,.pl button{font-size:16px;padding:13px}.pl.pro button{background:var(--accent)}
.btn.ghost{background:#fff;color:var(--ink);border:1px solid var(--ink)}
.st-h{display:flex;align-items:center;gap:10px}.st-h i{font-style:normal;flex:none;width:28px;height:28px;border-radius:50%;background:var(--ink);color:#fff;font-size:15px;display:grid;place-items:center}.st-h small{font-size:13px;font-weight:500;color:var(--sub)}
#f>.st-h{font-size:19px;margin:0 0 18px}
.agree b{color:var(--ink)}.su-ok{margin:0;font-size:15px;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}
.lnk{display:inline;width:auto;padding:0;background:none;color:var(--sub);font-size:14px;font-weight:600;text-decoration:underline;border-radius:0}
dialog#upg{width:min(520px,calc(100vw - 24px));max-height:calc(100svh - 24px);border:0;border-radius:16px;padding:20px 18px;box-shadow:0 30px 60px -20px rgba(0,0,0,.45)}dialog#upg::backdrop{background:rgba(15,16,20,.55)}
.up-h{display:flex;justify-content:space-between;align-items:center;margin:0 0 8px}.up-h h2,#up-done h2{font-size:20px;margin:0}
.up-x{width:44px;height:44px;padding:0;display:grid;place-items:center;background:#f1f2f4;color:var(--ink);border-radius:50%}
.needs{border:0;padding:0;margin:0 0 14px;display:flex;flex-wrap:wrap;gap:8px}.needs legend{font-weight:600;font-size:15px;margin:0 0 8px;padding:0}.needs label{display:flex;align-items:center;gap:6px;margin:0;font-weight:500;font-size:14px;border:1px solid var(--line);border-radius:999px;padding:8px 12px;min-height:40px;cursor:pointer}.needs label:has(input:checked){border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
#uf button[type=submit]{background:var(--accent)}
</style>`;

const FORM_SCRIPT = (rules) => String.raw`
var R=${JSON.stringify(rules)}.map(function(x){return[new RegExp(x[0]),x[1]]}),MAXL=${MAX_LINKS};
var f=document.getElementById('f'),go=document.getElementById('go'),err=document.getElementById('err'),imgs=[null,null,null,null],L=go.textContent;
function $(i){return document.getElementById(i)}
(function(){var s=$('demo-s');if(!s)return;var fr=s.querySelector('iframe');function fit(){var k=s.clientWidth/375;fr.style.transform='scale('+k+')';fr.style.height=(s.clientHeight/k)+'px'}fit();if(window.ResizeObserver)new ResizeObserver(fit).observe(s)})();
function fe(id,msg){var e=$('e-'+id);if(e)e.textContent=msg||''}
function fail(id,msg,el){fe(id,msg);(el||$(id)).focus();(el||$(id)).scrollIntoView({block:'center',behavior:'smooth'});return false}
f.addEventListener('input',function(e){var i=e.target.id||e.target.name;if(i)fe(i,'');err.textContent=''});
/* 연락처: 입력하는 대로 하이픈을 넣는다 */
function fmt(v){var d=v.replace(/\D/g,'').slice(0,11),n=d.length;
if(/^1[0-9]{3}/.test(d)&&n<=8)return n>4?d.slice(0,4)+'-'+d.slice(4):d;
if(d.slice(0,2)==='02'){if(n<=2)return d;if(n<=5)return d.slice(0,2)+'-'+d.slice(2);if(n<=9)return d.slice(0,2)+'-'+d.slice(2,n-4)+'-'+d.slice(n-4);return d.slice(0,2)+'-'+d.slice(2,6)+'-'+d.slice(6,10)}
if(n<=3)return d;
if(d.slice(0,2)==='01')return n<=7?d.slice(0,3)+'-'+d.slice(3):d.slice(0,3)+'-'+d.slice(3,7)+'-'+d.slice(7);
if(n<=6)return d.slice(0,3)+'-'+d.slice(3);if(n<=9)return d.slice(0,3)+'-'+d.slice(3,6)+'-'+d.slice(6);return n===10?d.slice(0,3)+'-'+d.slice(3,6)+'-'+d.slice(6):d.slice(0,3)+'-'+d.slice(3,7)+'-'+d.slice(7)}
$('phone').addEventListener('input',function(){this.value=fmt(this.value)});
/* 사진: 고르거나 끌어다 놓으면 1280px JPEG로 줄여서 바로 미리보기 */
function shrink(file,mx,cb){var r=new FileReader();r.onload=function(){var im=new Image();im.onload=function(){var s=Math.min(1,mx/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);var q=.85,d;do{d=c.toDataURL('image/jpeg',q);q-=.1}while(d.length>400000&&q>.3);cb(d.length>420000?null:d)};im.onerror=function(){cb(null)};im.src=r.result};r.onerror=function(){cb(null)};r.readAsDataURL(file)}
[0,1,2,3].forEach(function(i){var box=$('ph'+i),inp=$('img'+i),pv=box.querySelector('.ph-img'),st=box.querySelector('.ph-st'),zone=box.querySelector('.ph-box');
function clear(){imgs[i]=null;inp.value='';pv.removeAttribute('src');pv.hidden=true;box.classList.remove('has')}
function pick(file){st.className='ph-st';if(!file)return;if(!/^image\//.test(file.type)){clear();st.className='ph-st bad';st.textContent='사진 파일(JPG·PNG)만 올릴 수 있어요.';return}st.textContent='사진을 줄이는 중이에요…';shrink(file,i===3?512:1280,function(d){if(!d){clear();st.className='ph-st bad';st.textContent='사진을 읽지 못했어요. 다른 사진으로 올려 주세요.';return}imgs[i]=d;pv.src=d;pv.hidden=false;box.classList.add('has');st.textContent='올라갔어요'})}
inp.addEventListener('change',function(){pick(inp.files[0])});
box.querySelector('.ph-x').addEventListener('click',function(){clear();st.textContent=''});
['dragenter','dragover'].forEach(function(t){zone.addEventListener(t,function(e){e.preventDefault();zone.classList.add('drag')})});
['dragleave','drop'].forEach(function(t){zone.addEventListener(t,function(e){e.preventDefault();zone.classList.remove('drag')})});
zone.addEventListener('drop',function(e){var fl=e.dataTransfer&&e.dataTransfer.files[0];if(fl)pick(fl)})});
/* 링크: 주소만 붙여 넣으면 어떤 링크인지 이름을 알려 준다 */
function nu(s){s=s.trim();if(!s||s.length>200||/\s/.test(s))return null;if(!/^[a-z][a-z0-9+.-]*:/i.test(s))s='https://'+s.replace(/^\/\//,'');var u;try{u=new URL(s)}catch(e){return null}if(!/^https?:$/.test(u.protocol)||u.hostname.indexOf('.')<0||u.username||u.password)return null;return u}
function detect(inp){var d=inp.closest('.lrow').querySelector('.ldet'),v=inp.value.trim();d.className='ldet';if(!v){d.textContent='';return true}var u=nu(v);if(!u){d.className='ldet bad';d.textContent='주소를 확인해 주세요. 예) instagram.com/내계정';return false}var h=u.hostname.replace(/^www\./,''),l='홈페이지';for(var k=0;k<R.length;k++)if(R[k][0].test(h)){l=R[k][1];break}d.textContent='「'+l+'」 버튼으로 나와요';return true}
function rows(){return f.querySelectorAll('.lrow')}
function sync(){$('addlink').hidden=rows().length>=MAXL;rows().forEach(function(r){r.querySelector('.lx').hidden=rows().length===1&&!r.querySelector('input').value})}
function addRow(){var r=$('ltpl').content.firstElementChild.cloneNode(true),inp=r.querySelector('input');inp.addEventListener('input',function(){detect(inp);sync()});r.querySelector('.lx').addEventListener('click',function(){if(rows().length>1)r.remove();else{inp.value='';detect(inp)}sync()});$('links').appendChild(r);sync();return inp}
addRow();$('addlink').addEventListener('click',function(){addRow().focus()});
/* 보내기 */
f.addEventListener('submit',function(e){e.preventDefault();err.textContent='';f.querySelectorAll('.fe').forEach(function(x){x.textContent=''});
var v=function(n){return f.elements[n].value.trim()};
var cc=$('ccustom'),custom=false;cc.addEventListener('input',function(){custom=true;f.querySelectorAll('input[name=color]').forEach(function(r){r.checked=false})});f.querySelectorAll('input[name=color]').forEach(function(r){r.addEventListener('change',function(){custom=false})});
function colorVal(){if(custom)return cc.value;var r=f.querySelector('input[name=color]:checked');return r?r.value:''}
if(!v('name'))return fail('name','업체명을 적어 주세요.');
if(!v('cat'))return fail('cat','업종을 골라 주세요.');
if(!v('tagline'))return fail('tagline','한 줄 소개를 적어 주세요.');
if(v('phone').replace(/\D/g,'').length<8)return fail('phone','연락처를 정확히 적어 주세요.');
var ls=[],bad=null;rows().forEach(function(r){var i=r.querySelector('input');if(!i.value.trim())return;if(!detect(i)){bad=bad||i}else ls.push(i.value.trim())});
if(bad){bad.focus();bad.scrollIntoView({block:'center',behavior:'smooth'});return false}
if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email')))return fail('email','주소를 받을 이메일을 정확히 적어 주세요.');
if(!f.elements.agree.checked)return fail('agree','동의해 주세요.',f.elements.agree);
var body={name:v('name'),cat:v('cat'),tagline:v('tagline'),about:v('about'),phone:v('phone'),email:v('email'),addr:v('addr'),links:ls,website:v('website'),agree:true,images:imgs,captions:[imgs[1]?v('cap1'):'',imgs[2]?v('cap2'):''],titles:[imgs[1]?v('ttl1'):'',imgs[2]?v('ttl2'):''],aboutTitle:v('aboutTitle'),color:colorVal(),callLabel:v('callLabel'),smsLabel:v('smsLabel'),contactTitle:v('contactTitle'),biz:v('biz'),hidePts:$('hidePts').checked,pts:[0,1,2].map(function(i){return[v('pt'+i+'t'),v('pt'+i+'d')]})};
go.disabled=true;go.textContent='만드는 중이에요…';
fetch('/api/free',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})}).then(function(o){
if(!o.ok){err.textContent=o.j.error||'다시 시도해 주세요.';go.disabled=false;go.textContent=L;if(o.j.signup)suShow(null);return}
$('to').textContent=body.email;f.hidden=true;$('done').hidden=false;$('done').focus();window.scrollTo(0,0)
}).catch(function(){err.textContent='연결이 불안정해요. 잠시 뒤 다시 시도해 주세요.';go.disabled=false;go.textContent=L})});
// 간편가입: 가입돼 있으면(쿠키) 바로 2단계, 아니면 1단계 폼
var su=$('su'),suGo=$('su-go'),SUL=suGo.textContent;
function post(u,b){return fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})})}
function suShow(m){$('su-in').hidden=!!m;$('su-ok').hidden=!m;f.hidden=!m;if(m){$('su-who').textContent=m.name+' ('+m.email+')';if(!f.elements.email.value)f.elements.email.value=m.email;if(!f.elements.phone.value)f.elements.phone.value=m.phone;if(!$('uname').value)$('uname').value=m.name;if(!$('uphone').value)$('uphone').value=m.phone}else{su.scrollIntoView({block:'start',behavior:'smooth'})}}
fetch('/api/free/me').then(function(r){return r.json()}).then(function(j){if(j.ok)suShow(j.member)}).catch(function(){});
['sphone','uphone'].forEach(function(id){$(id).addEventListener('input',function(){this.value=fmt(this.value)})});
$('su-re').addEventListener('click',function(){suShow(null)});
su.addEventListener('submit',function(e){e.preventDefault();['sname','sphone','semail','sterms'].forEach(function(k){fe(k)});$('su-err').textContent='';
var b={name:$('sname').value.trim(),phone:$('sphone').value.trim(),email:$('semail').value.trim(),terms:$('sterms').checked,marketing:$('smkt').checked,website:$('swebsite').value};
if(!b.name)return fail('sname','이름 또는 업체명을 적어 주세요.');
if(!/^01[016789]\d{7,8}$/.test(b.phone.replace(/\D/g,'')))return fail('sphone','휴대폰 번호를 정확히 적어 주세요.');
if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email))return fail('semail','이메일을 정확히 적어 주세요.');
if(!b.terms)return fail('sterms','필수 항목에 동의해 주세요.',$('sterms'));
suGo.disabled=true;suGo.textContent='가입하는 중이에요…';
post('/api/free/signup',b).then(function(o){suGo.disabled=false;suGo.textContent=SUL;if(!o.ok){$('su-err').textContent=o.j.error||'다시 시도해 주세요.';return}suShow(o.j.member||b);f.scrollIntoView({block:'start',behavior:'smooth'})}).catch(function(){suGo.disabled=false;suGo.textContent=SUL;$('su-err').textContent='연결이 불안정해요. 잠시 뒤 다시 시도해 주세요.'})});
// 유료 전환 창
var dlg=$('upg'),uf=$('uf'),upGo=$('up-go'),UPL=upGo.textContent;
function upOpen(){uf.hidden=false;$('up-done').hidden=true;if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','')}
function upClose(){if(dlg.close)dlg.close();else dlg.removeAttribute('open')}
document.querySelectorAll('[data-upg]').forEach(function(b){b.addEventListener('click',upOpen)});
$('up-x').addEventListener('click',upClose);$('up-close').addEventListener('click',upClose);
dlg.addEventListener('click',function(e){if(e.target===dlg)upClose()});
var qs=new URLSearchParams(location.search),up=qs.get('up');if(up&&/^[a-z0-9-]{4,30}$/.test(up))$('upage').value='m.bizhelp.kr/p/'+up;
if(up||location.hash==='#upgrade')upOpen();
uf.addEventListener('submit',function(e){e.preventDefault();['uname','uphone','uagree'].forEach(function(k){fe(k)});$('up-err').textContent='';
var n=$('uname').value.trim(),p=$('uphone').value.trim();
if(!n)return fail('uname','이름 또는 업체명을 적어 주세요.');
if(p.replace(/\D/g,'').length<9)return fail('uphone','연락처를 정확히 적어 주세요.');
if(!$('uagree').checked)return fail('uagree','동의해 주세요.',$('uagree'));
var needs=[].map.call(uf.querySelectorAll('input[name=need]:checked'),function(x){return x.value});
var msg='유료형 전환 신청'+($('upage').value.trim()?' · 무료 페이지 '+$('upage').value.trim():'')+(needs.length?' · 필요: '+needs.join(', '):'')+($('umsg').value.trim()?' · '+$('umsg').value.trim():'');
upGo.disabled=true;upGo.textContent='보내는 중이에요…';
post('/api/lead',{name:n,phone:p,email:f.elements.email.value.trim(),message:msg,page:location.origin+'/free#upgrade'}).then(function(o){upGo.disabled=false;upGo.textContent=UPL;if(!o.ok){$('up-err').textContent=o.j.error||'다시 시도해 주세요.';return}uf.hidden=true;$('up-done').hidden=false}).catch(function(){upGo.disabled=false;upGo.textContent=UPL;$('up-err').textContent='연결이 불안정해요. 잠시 뒤 다시 시도해 주세요.'})});
`;

const COLORS = ['#c93d12', '#2a4fa8', '#0b6b5d', '#1f6e3a', '#7a3bb0', '#a02d5d', '#15161a', '#b7791f'];
const tile = (i, title, sub, cap) => `<div class="ph" id="ph${i}"><div class="ph-l"><input class="ph-in" id="img${i}" type="file" accept="image/jpeg,image/png,image/webp"><label class="ph-box" for="img${i}"><span class="ph-empty" style="display:flex;flex-direction:column;align-items:center;gap:4px">${ICON.plus}<small>사진 고르기</small></span><img class="ph-img" alt="" hidden></label></div><div class="ph-r"><b class="ph-t">${title}</b><span class="ph-s">${sub}</span>${cap ? `<input class="ph-cap" id="ttl${i}" name="ttl${i}" type="text" maxlength="40" placeholder="제목 (선택) 예) ${cap}" aria-label="${title} 제목" style="margin-bottom:8px"><textarea class="ph-cap" id="cap${i}" name="cap${i}" rows="2" maxlength="200" placeholder="사진 설명 (선택)" aria-label="${title} 설명"></textarea>` : ''}<div class="ph-bar"><label class="ph-b" for="img${i}">바꾸기</label><button class="ph-b ph-x" type="button">${ICON.x}삭제</button></div><p class="ph-st" aria-live="polite"></p></div></div>`;

export function formPage(mins) {
  return shell('무료 페이지 생성', `
<h1>무료 소개 페이지 만들기</h1>
<div class="card intro">
<div class="demo"><div class="demo-s" id="demo-s"><iframe src="/p/p7m3r" title="소개 페이지 샘플" loading="lazy" tabindex="-1" aria-hidden="true"></iframe></div></div>
<div class="intro-t"><b>이런 페이지가 만들어져요</b><p>위 샘플처럼 업체 소개, 사진, 링크, 전화 버튼이 담긴 내 소개 페이지예요.</p>
<ol class="steps"><li><i>1</i><span>간편가입 후 업체 정보와 사진(최대 4장)을 적어요</span></li><li><i>2</i><span>생성하기를 누르면 페이지가 만들어져요</span></li><li><i>3</i><span>완료되면 입력한 이메일로 페이지 주소를 보내 드려요</span></li></ol></div>
</div>
<div class="card plans" id="plans"><h2>무료형과 유료형</h2>
<div class="pl-g">
<div class="pl"><div class="pl-h"><b>무료형</b><em>0원</em></div><ul><li>소개 페이지 1장(기본 디자인)</li><li>기본 검색 설정(제목·설명)</li><li>비즈헬프 안내·광고가 함께 보일 수 있어요</li><li>이용 기간은 보장하지 않아요</li></ul><a class="btn ghost" href="#su">무료로 시작하기</a></div>
<div class="pl pro"><div class="pl-h"><b>유료형</b><em>월 10만원부터<small>부가세 별도 · 상담 후 확정</small></em></div><ul><li>여러 페이지(서비스·지역·사례)</li><li>고급 디자인, 문의·성과 관리</li><li>페이지별 검색 최적화(SEO) 강화</li><li>광고 없음 · 계약 기간 보장</li></ul><button type="button" data-upg>유료로 시작·전환 상담</button></div>
</div>
<p class="note">SEO 강화는 검색 노출을 돕는 작업이며 상위 노출을 보장하지 않아요. 무료로 쓰다가 유료로 바꿀지는 직접 고르시면 돼요.</p></div>
<form id="su" novalidate class="card"><h2 class="st-h"><i>1</i>간편가입 <small>30초</small></h2>
<div id="su-in">
<div class="f"><label for="sname">이름 또는 업체명 *</label><input id="sname" type="text" maxlength="50" autocomplete="name" placeholder="예) 홍길동 / 온담 한식당"><p class="fe" id="e-sname" role="alert"></p></div>
<div class="f"><label for="sphone">휴대폰 *</label><input id="sphone" type="tel" inputmode="tel" maxlength="13" autocomplete="tel" placeholder="010-0000-0000"><p class="fe" id="e-sphone" role="alert"></p></div>
<div class="f"><label for="semail">이메일 *</label><input id="semail" type="email" inputmode="email" maxlength="100" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="name@example.com"><p class="note">페이지 주소와 안내를 이 메일로 보내 드려요.</p><p class="fe" id="e-semail" role="alert"></p></div>
<div class="hp" aria-hidden="true"><label for="swebsite">웹사이트</label><input id="swebsite" type="text" tabindex="-1" autocomplete="off"></div>
<label class="agree"><input type="checkbox" id="sterms"><span><b>[필수]</b> 이용 안내와 개인정보 수집·이용에 동의해요. 무료형은 이용 기간이 보장되지 않고, 운영 정책에 따라 미리 알린 뒤 종료될 수 있어요. <a href="/privacy">개인정보 처리 안내</a></span></label><p class="fe" id="e-sterms" role="alert"></p>
<label class="agree" style="margin-top:8px"><input type="checkbox" id="smkt"><span><b>[선택]</b> 새 기능·혜택 안내(광고성 정보)를 받을게요. 동의하지 않아도 가입할 수 있어요.</span></label>
<p class="err" id="su-err" role="alert" aria-live="polite"></p>
<button type="submit" id="su-go">가입하고 페이지 만들기</button></div>
<p class="su-ok" id="su-ok" hidden><span id="su-who"></span> 님으로 가입돼 있어요. <button type="button" class="lnk" id="su-re">다른 정보로 가입</button></p>
</form>
<form id="f" novalidate class="card" hidden>
<h2 class="st-h"><i>2</i>페이지 내용</h2>
<div class="sec"><h2>기본 정보</h2>
<div class="f"><label for="name">업체명 *</label><input id="name" name="name" type="text" maxlength="50" placeholder="예) 온담 한식당" autocomplete="organization"><p class="fe" id="e-name" role="alert"></p></div>
<div class="f"><label for="cat">업종 *</label><select id="cat" name="cat">${Object.entries(CATS).sort((a, b) => FREE_CATS.includes(b[0]) - FREE_CATS.includes(a[0])).map(([k, c]) => FREE_CATS.includes(k) ? `<option value="${k}" selected>${esc(c.label)}</option>` : `<option value="${k}" disabled>🔒 ${esc(c.label)} (유료)</option>`).join('')}</select><p class="note">🔒 표시는 유료 상품이에요.</p><p class="fe" id="e-cat" role="alert"></p></div>
<div class="f"><label for="tagline">한 줄 소개 *</label><input id="tagline" name="tagline" type="text" maxlength="60" placeholder="예) 천안 두정동 집밥 맛집"><p class="fe" id="e-tagline" role="alert"></p></div>
<div class="f"><label for="aboutTitle">소개 글 제목 <small>(선택)</small></label><input id="aboutTitle" name="aboutTitle" type="text" maxlength="40" placeholder="소개  (예: 우리 가게 소개, 제품 설명)"></div>
<div class="f" style="margin:0"><label for="about">소개 글 <small>(선택)</small></label><textarea id="about" name="about" rows="4" maxlength="400" placeholder="하는 일, 강점, 영업시간 등 (400자 이내). 비워 두면 업종에 맞는 기본 문구가 들어가요."></textarea></div></div>
<div class="sec"><h2>사진 <small style="font-weight:400;color:var(--sub)">(선택)</small></h2>
<div class="phs">${tile(0, '헤더 사진', '맨 위 첫 화면에 크게 나와요')}${tile(1, '대표 사진', '소개 글 아래에 나와요', '제품 설명')}${tile(2, '약도·보충 사진', '약도나 안내 이미지를 넣어요', '찾아오시는 길')}${tile(3, '로고', '맨 위 이름 옆에 작게 나와요')}</div>
<p class="note">눌러서 고르거나 끌어다 놓으세요. 용량이 큰 사진은 알아서 줄여서 올라가요.</p></div>
<div class="sec"><h2>버튼 색</h2><div class="sw" role="radiogroup" aria-label="버튼 색">${COLORS.map((c, i) => `<label class="swl"><input type="radio" name="color" value="${c}"${i === 0 ? ' checked' : ''} aria-label="${c}"><span style="background:${c}"></span></label>`).join('')}<label class="swl" title="직접 고르기"><input type="color" id="ccustom" value="#c93d12" aria-label="직접 고르기"><span style="background:conic-gradient(#e33,#fb3,#3c6,#3bd,#53e,#d3b,#e33)"></span></label></div><p class="note">전화하기 버튼과 포인트 색에 쓰여요.</p></div>
<div class="sec"><h2>연락처와 링크</h2>
<div class="f"><label for="phone">연락처 *</label><input id="phone" name="phone" type="tel" inputmode="tel" maxlength="13" placeholder="010-0000-0000" autocomplete="tel"><p class="note">페이지 아래에 전화하기 버튼으로 붙어요. 휴대폰 번호면 문자 버튼도 생겨요.</p><p class="fe" id="e-phone" role="alert"></p></div>
<div class="f"><label for="addr">주소 <small>(선택)</small></label><input id="addr" name="addr" type="text" maxlength="100" placeholder="예) 충남 천안시 서북구 두정로 00" autocomplete="street-address"><p class="note">적으면 지도 보기와 주소 복사 버튼이 생겨요.</p></div>
<div class="f" style="margin:0"><label>바로가기 링크 <small>(선택, 최대 ${MAX_LINKS}개)</small></label><div id="links"></div><button class="add" type="button" id="addlink">+ 링크 추가</button><p class="note">인스타그램, 블로그, 카카오 채널, 네이버 예약 주소 등을 그대로 붙여 넣으세요.</p></div></div>
<details class="sec opt"><summary>문구 바꾸기 <small>(선택)</small></summary>
<div class="f"><label for="callLabel">전화 버튼 글자</label><input id="callLabel" name="callLabel" type="text" maxlength="12" placeholder="전화하기  (예: 전화 상담, 문의하기)"></div>
<div class="f"><label for="smsLabel">문자 버튼 글자</label><input id="smsLabel" name="smsLabel" type="text" maxlength="12" placeholder="문자 보내기  (예: 문자 상담)"></div>
<div class="f"><label for="contactTitle">연락처 영역 제목</label><input id="contactTitle" name="contactTitle" type="text" maxlength="20" placeholder="연락처  (예: 문의·상담)"></div>
<div class="f" style="margin:0"><label>이용 안내 카드 3칸</label><p class="note" style="margin:0 0 8px">예) 영업시간 / 평일 10시~20시. 비워 두면 기본 문구가 나와요.</p>
${[['문의', '궁금한 점은 전화로 편하게 물어보세요.'], ['상담', '필요한 내용을 알려 주시면 맞춰 안내해 드려요.'], ['문의 방법', '아래 전화하기 버튼으로 바로 연락하실 수 있어요.']].map(([t, d], i) => `<div class="ptrow"><input name="pt${i}t" type="text" maxlength="20" placeholder="${t}" aria-label="카드 ${i + 1} 제목"><input name="pt${i}d" type="text" maxlength="80" placeholder="${d}" aria-label="카드 ${i + 1} 내용"></div>`).join('')}
<label class="hidepts"><input type="checkbox" name="hidePts" id="hidePts"> 이용 안내 영역 숨기기</label></div></details>
<div class="sec"><h2>하단 사업자 정보 <small style="font-weight:400;color:var(--sub)">(선택)</small></h2>
<div class="f" style="margin:0"><input id="biz" name="biz" type="text" maxlength="120" placeholder="예) 온담 · 대표 홍길동 · 사업자등록번호 000-00-00000" aria-label="하단 사업자 정보"><p class="note">페이지 맨 아래에 한 줄로 나와요.</p></div></div>
<div class="sec"><h2>주소를 받을 이메일</h2>
<div class="f" style="margin:0"><label for="email">이메일 *</label><input id="email" name="email" type="email" inputmode="email" maxlength="100" placeholder="name@example.com" autocomplete="email" autocapitalize="off" spellcheck="false"><p class="fe" id="e-email" role="alert"></p></div></div>
<div class="hp" aria-hidden="true"><label for="website">웹사이트</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
<label class="agree"><input type="checkbox" name="agree" id="agree"><span>페이지 제작과 주소 안내를 위해 입력한 정보를 쓰는 데 동의해요. 입력한 내용은 페이지에 그대로 공개돼요. <a href="/privacy">개인정보 처리 안내</a></span></label><p class="fe" id="e-agree" role="alert"></p>
<div class="submit"><p class="err" id="err" role="alert" aria-live="polite"></p>
<button type="submit" id="go">생성하기 · 완료되면 메일로 주소 안내</button></div>
</form>
<template id="ltpl"><div class="lrow"><div class="in"><input type="url" inputmode="url" autocapitalize="off" spellcheck="false" maxlength="200" placeholder="예) instagram.com/내계정" aria-label="링크 주소"><button class="lx" type="button" aria-label="이 링크 지우기">${ICON.x}</button></div><p class="ldet" aria-live="polite"></p></div></template>
<div class="card" id="done" hidden tabindex="-1">
<h1 style="font-size:22px">접수됐어요</h1>
<p class="lead" style="margin:0 0 12px">페이지를 만들고 있어요. 작업이 완료되면 <b id="to"></b>(으)로 주소를 보내 드려요.</p>
<p class="note">메일이 보이지 않으면 스팸함도 확인해 주세요. 이 창은 닫으셔도 돼요.</p>
<a class="btn" href="/" style="margin-top:16px">비즈헬프 홈으로</a>
<button type="button" class="btn ghost" data-upg style="margin-top:10px">유료형으로 바로 전환 상담</button>
</div>
<dialog id="upg" aria-labelledby="upg-t"><form id="uf" novalidate>
<div class="up-h"><h2 id="upg-t">유료형 전환 신청</h2><button type="button" class="up-x" id="up-x" aria-label="닫기">${ICON.x}</button></div>
<p class="note" style="margin:0 0 14px">남겨 주시면 하루 안에 연락드려요. 상담 후 범위와 금액을 정하고, 결제 전에는 비용이 생기지 않아요.</p>
<div class="f"><label for="uname">이름 또는 업체명 *</label><input id="uname" type="text" maxlength="50" autocomplete="name"><p class="fe" id="e-uname" role="alert"></p></div>
<div class="f"><label for="uphone">연락처 *</label><input id="uphone" type="tel" inputmode="tel" maxlength="13" autocomplete="tel" placeholder="010-0000-0000"><p class="fe" id="e-uphone" role="alert"></p></div>
<div class="f"><label for="upage">지금 쓰는 무료 페이지 주소 <small>(있으면)</small></label><input id="upage" type="text" maxlength="100" placeholder="m.bizhelp.kr/p/..." autocapitalize="off" spellcheck="false"></div>
<fieldset class="needs"><legend>필요한 것 <small>(여러 개 고르기)</small></legend>${['여러 페이지', '고급 디자인', 'SEO 강화', '광고 없애기', '내 도메인 연결', '문의·성과 관리'].map((t) => `<label><input type="checkbox" name="need" value="${t}">${t}</label>`).join('')}</fieldset>
<div class="f"><label for="umsg">더 알려 주실 내용 <small>(선택)</small></label><textarea id="umsg" rows="3" maxlength="500"></textarea></div>
<label class="agree"><input type="checkbox" id="uagree"><span><b>[필수]</b> 상담 연락을 위해 이름·연락처를 쓰는 데 동의해요.</span></label><p class="fe" id="e-uagree" role="alert"></p>
<p class="err" id="up-err" role="alert" aria-live="polite"></p>
<button type="submit" id="up-go">전환 상담 신청하기</button>
</form><div id="up-done" hidden><h2>신청됐어요</h2><p class="note">하루 안에 남겨 주신 번호로 연락드릴게요.</p><button type="button" id="up-close" style="margin-top:14px">닫기</button></div></dialog>`, FORM_SCRIPT(LINK_RULES.map(([r, l]) => [r.source, l])), { head: FORM_CSS });
}
