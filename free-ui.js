// 무료 원페이지의 화면: 신청 폼(/free)과 만들어진 페이지(/p/<슬러그>).
import { shell, esc } from './orders.js';
import { CATS, HUE, LINK_RULES, MAX_LINKS, normUrl, linkInfo, isMobile } from './free-data.js';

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
  const hue = HUE[row.cat] || HUE.etc;
  const about = row.about || (c ? `${row.name}입니다. ${c.about}` : ''); // 소개를 비운 고객에게는 업종 기본 문구
  const desc = about || row.tagline;
  const digits = String(row.phone).replace(/[^0-9+]/g, '');
  const links = (() => { try { return JSON.parse(row.links || '[]').map(normUrl).filter(Boolean).slice(0, MAX_LINKS); } catch { return []; } })()
    .map((href) => ({ href, ...linkInfo(href) }));
  const mapHref = row.addr ? `https://map.naver.com/p/search/${encodeURIComponent(row.addr)}` : '';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="${hue}">
<title>${esc(row.name)}</title><meta name="description" content="${esc(desc.slice(0, 120))}">
<meta property="og:title" content="${esc(row.name)}"><meta property="og:description" content="${esc(row.tagline)}"><meta property="og:url" content="${esc(base)}">${row.img1 ? `<meta property="og:image" content="${esc(base)}/img/1">` : ''}
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<style>
:root{--ink:#17181a;--sub:#5b616b;--line:#e3e5e9;--bg:#fff;--soft:#f5f6f8;--accent:${hue}}
@media (prefers-color-scheme:dark){:root{--ink:#f1f2f4;--sub:#a6abb4;--line:#2a2d33;--bg:#121317;--soft:#1a1c21}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.7 Pretendard,system-ui,'Malgun Gothic',sans-serif;-webkit-font-smoothing:antialiased;padding-bottom:calc(88px + env(safe-area-inset-bottom))}
::selection{background:var(--accent);color:#fff}
a:focus-visible,button:focus-visible{outline:3px solid color-mix(in srgb,var(--accent) 55%,#fff);outline-offset:2px}
main{max-width:640px;margin:0 auto}
.hero{position:relative;min-height:62svh;display:flex;flex-direction:column;justify-content:flex-end;padding:28px 22px 30px;color:#fff;background:linear-gradient(150deg,var(--accent),color-mix(in srgb,var(--accent) 50%,#000));overflow:hidden}
.hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.hero.has-img::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.08) 35%,rgba(0,0,0,.72))}
.hero>*{position:relative;z-index:1}
h1{margin:0 0 10px;font-size:clamp(32px,9vw,46px);line-height:1.18;font-weight:800;letter-spacing:-.03em;word-break:keep-all;text-wrap:balance}
.tag{margin:0;font-size:18px;line-height:1.5;word-break:keep-all;text-wrap:balance}
section{padding:36px 22px 0}
h2{margin:0 0 14px;font-size:20px;line-height:1.35;letter-spacing:-.02em}
.about{margin:0;white-space:pre-wrap;word-break:keep-all;max-width:65ch}
.pic{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:16px;background:var(--soft)}
.pts{margin:0;padding:0;list-style:none}
.pts li{padding:14px 0;border-top:1px solid var(--line)}.pts li:last-child{border-bottom:1px solid var(--line)}
.pts b{display:block;font-size:16px}.pts span{color:var(--sub);font-size:15px;line-height:1.55;word-break:keep-all}
.lk{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:58px;padding:12px 16px;margin-bottom:10px;border:1px solid var(--line);border-radius:14px;background:var(--soft);color:inherit;text-decoration:none}
.lk b{display:block;font-size:16px;line-height:1.4}.lk small{display:block;max-width:30ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--sub);font-size:13px}.lk svg{flex:none;color:var(--sub)}
.row{display:grid;grid-template-columns:64px 1fr;gap:4px 12px;padding:14px 0;border-top:1px solid var(--line);align-items:baseline}.row:last-of-type{border-bottom:1px solid var(--line)}
.row dt{color:var(--sub);font-size:15px}.row dd{margin:0;word-break:keep-all}.row a{color:inherit;font-weight:700}
.mini{margin-top:10px;display:flex;gap:10px;flex-wrap:wrap}.mini a,.mini button{font:inherit;font-size:15px;font-weight:600;min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:12px;background:transparent;color:var(--ink);text-decoration:none;display:inline-flex;align-items:center;cursor:pointer}
.bar{position:fixed;left:0;right:0;bottom:0;z-index:5;background:var(--bg);border-top:1px solid var(--line);padding:10px 16px calc(10px + env(safe-area-inset-bottom))}
.bar div{max-width:640px;margin:0 auto;display:flex;gap:10px}
.btn{flex:1;display:flex;align-items:center;justify-content:center;gap:8px;min-height:54px;border-radius:14px;font-weight:700;font-size:17px;text-decoration:none;background:var(--accent);color:#fff}.btn.alt{background:transparent;color:var(--ink);border:1px solid var(--line)}.btn.call{flex:2}
footer{padding:34px 22px 12px;font-size:13px;color:var(--sub);line-height:1.8}footer a{color:inherit}
</style></head><body><main>
<header class="hero${row.img1 ? ' has-img' : ''}">${row.img1 ? `<img src="/p/${esc(row.slug)}/img/1" alt="" fetchpriority="high">` : ''}<h1>${esc(row.name)}</h1><p class="tag">${esc(row.tagline)}</p></header>
${about ? `<section><h2>소개</h2><p class="about">${esc(about)}</p></section>` : ''}
${row.img2 ? `<section><img class="pic" src="/p/${esc(row.slug)}/img/2" alt="${esc(row.name)}" loading="lazy"></section>` : ''}
${c ? `<section><h2>이용 안내</h2><ul class="pts">${c.pts.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ul></section>` : ''}
${links.length ? `<section><h2>바로가기</h2>${links.map((l) => `<a class="lk" href="${esc(l.href)}" target="_blank" rel="noopener noreferrer nofollow ugc"><span><b>${esc(l.label)}</b><small>${esc(l.host)}</small></span>${ICON.out}</a>`).join('')}</section>` : ''}
<section><h2>연락처</h2><dl style="margin:0"><div class="row"><dt>전화</dt><dd><a href="tel:${esc(digits)}">${esc(row.phone)}</a></dd></div>${row.addr ? `<div class="row"><dt>주소</dt><dd>${esc(row.addr)}</dd></div>` : ''}</dl>${row.addr ? `<div class="mini"><a href="${esc(mapHref)}" target="_blank" rel="noopener noreferrer">지도 보기</a><button type="button" data-copy="${esc(row.addr)}">주소 복사</button></div>` : ''}</section>
<footer>이 페이지는 <a href="https://m.bizhelp.kr">비즈헬프</a>로 만들었어요. 나도 <a href="/free">무료로 만들어 보기</a><br><a href="mailto:adblesbiz@gmail.com?subject=${encodeURIComponent('페이지 신고 ' + row.slug)}">신고·삭제 요청</a></footer>
</main>
<nav class="bar" aria-label="연락하기"><div><a class="btn call" href="tel:${esc(digits)}">${ICON.phone}전화하기</a>${isMobile(row.phone) ? `<a class="btn alt" href="sms:${esc(digits)}">${ICON.sms}문자</a>` : ''}</div></nav>
<script>document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){var t=b.dataset.copy,o=b.textContent,d=function(){b.textContent='복사했어요';setTimeout(function(){b.textContent=o},1600)};navigator.clipboard?navigator.clipboard.writeText(t).then(d,d):d()})})</script>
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
.phs{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.ph{position:relative}.ph-in{position:absolute;inset:0;opacity:0;pointer-events:none}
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
</style>`;

const FORM_SCRIPT = (rules) => String.raw`
var R=${JSON.stringify(rules)}.map(function(x){return[new RegExp(x[0]),x[1]]}),MAXL=${MAX_LINKS};
var f=document.getElementById('f'),go=document.getElementById('go'),err=document.getElementById('err'),imgs=[null,null],L=go.textContent;
function $(i){return document.getElementById(i)}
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
function shrink(file,cb){var r=new FileReader();r.onload=function(){var im=new Image();im.onload=function(){var s=Math.min(1,1280/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);var q=.85,d;do{d=c.toDataURL('image/jpeg',q);q-=.1}while(d.length>400000&&q>.3);cb(d.length>420000?null:d)};im.onerror=function(){cb(null)};im.src=r.result};r.onerror=function(){cb(null)};r.readAsDataURL(file)}
[0,1].forEach(function(i){var box=$('ph'+i),inp=$('img'+i),pv=box.querySelector('.ph-img'),st=box.querySelector('.ph-st'),zone=box.querySelector('.ph-box');
function clear(){imgs[i]=null;inp.value='';pv.removeAttribute('src');pv.hidden=true;box.classList.remove('has')}
function pick(file){st.className='ph-st';if(!file)return;if(!/^image\//.test(file.type)){clear();st.className='ph-st bad';st.textContent='사진 파일(JPG·PNG)만 올릴 수 있어요.';return}st.textContent='사진을 줄이는 중이에요…';shrink(file,function(d){if(!d){clear();st.className='ph-st bad';st.textContent='사진을 읽지 못했어요. 다른 사진으로 올려 주세요.';return}imgs[i]=d;pv.src=d;pv.hidden=false;box.classList.add('has');st.textContent='올라갔어요'})}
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
if(!v('name'))return fail('name','업체명을 적어 주세요.');
if(!v('cat'))return fail('cat','업종을 골라 주세요.');
if(!v('tagline'))return fail('tagline','한 줄 소개를 적어 주세요.');
if(v('phone').replace(/\D/g,'').length<8)return fail('phone','연락처를 정확히 적어 주세요.');
var ls=[],bad=null;rows().forEach(function(r){var i=r.querySelector('input');if(!i.value.trim())return;if(!detect(i)){bad=bad||i}else ls.push(i.value.trim())});
if(bad){bad.focus();bad.scrollIntoView({block:'center',behavior:'smooth'});return false}
if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email')))return fail('email','주소를 받을 이메일을 정확히 적어 주세요.');
if(!f.elements.agree.checked)return fail('agree','동의해 주세요.',f.elements.agree);
var body={name:v('name'),cat:v('cat'),tagline:v('tagline'),about:v('about'),phone:v('phone'),email:v('email'),addr:v('addr'),links:ls,website:v('website'),agree:true,images:imgs.filter(Boolean)};
go.disabled=true;go.textContent='만드는 중이에요…';
fetch('/api/free',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})}).then(function(o){
if(!o.ok){err.textContent=o.j.error||'다시 시도해 주세요.';go.disabled=false;go.textContent=L;return}
$('mins').textContent=o.j.delayMin;$('to').textContent=body.email;f.hidden=true;$('notice').hidden=true;$('done').hidden=false;$('done').focus();window.scrollTo(0,0)
}).catch(function(){err.textContent='연결이 불안정해요. 잠시 뒤 다시 시도해 주세요.';go.disabled=false;go.textContent=L})});
`;

const tile = (i, title, sub) => `<div class="ph" id="ph${i}"><input class="ph-in" id="img${i}" type="file" accept="image/jpeg,image/png,image/webp"><label class="ph-box" for="img${i}"><span class="ph-empty" style="display:flex;flex-direction:column;align-items:center;gap:4px">${ICON.plus}<b>${title}</b><small>${sub}</small></span><img class="ph-img" alt="" hidden></label><div class="ph-bar"><label class="ph-b" for="img${i}">바꾸기</label><button class="ph-b ph-x" type="button">${ICON.x}삭제</button></div><p class="ph-st" aria-live="polite"></p></div>`;

export function formPage(mins) {
  return shell('무료 페이지 생성', `
<h1>무료 페이지 생성</h1>
<p class="lead">업체 정보와 사진 1~2장만 적으면 원페이지가 만들어져요.</p>
<div class="card" id="notice" style="background:#fff4ee;border-color:#ffd2bd"><b>생성하기를 누르면 약 ${mins}분 뒤, 입력하신 이메일로 페이지 주소를 보내 드려요.</b><div class="note">메일을 받으신 뒤에 바로 쓰실 수 있어요.</div></div>
<form id="f" novalidate class="card">
<div class="sec"><h2>기본 정보</h2>
<div class="f"><label for="name">업체명 *</label><input id="name" name="name" type="text" maxlength="50" placeholder="예) 온담 한식당" autocomplete="organization"><p class="fe" id="e-name" role="alert"></p></div>
<div class="f"><label for="cat">업종 *</label><select id="cat" name="cat"><option value="">업종을 골라 주세요</option>${Object.entries(CATS).map(([k, c]) => `<option value="${k}">${esc(c.label)}</option>`).join('')}</select><p class="note">고른 업종에 맞는 색과 기본 안내 문구가 함께 들어가요.</p><p class="fe" id="e-cat" role="alert"></p></div>
<div class="f"><label for="tagline">한 줄 소개 *</label><input id="tagline" name="tagline" type="text" maxlength="60" placeholder="예) 천안 두정동 집밥 맛집"><p class="fe" id="e-tagline" role="alert"></p></div>
<div class="f" style="margin:0"><label for="about">소개 글 <small>(선택)</small></label><textarea id="about" name="about" rows="4" maxlength="400" placeholder="하는 일, 강점, 영업시간 등 (400자 이내). 비워 두면 업종에 맞는 기본 문구가 들어가요."></textarea></div></div>
<div class="sec"><h2>사진 <small style="font-weight:400;color:var(--sub)">(선택)</small></h2>
<div class="phs">${tile(0, '대표 사진', '맨 위에 크게 나와요')}${tile(1, '추가 사진', '소개 아래에 나와요')}</div>
<p class="note">눌러서 고르거나 끌어다 놓으세요. 사진은 알아서 줄여서 올라가요.</p></div>
<div class="sec"><h2>연락처와 링크</h2>
<div class="f"><label for="phone">연락처 *</label><input id="phone" name="phone" type="tel" inputmode="tel" maxlength="13" placeholder="010-0000-0000" autocomplete="tel"><p class="note">페이지 아래에 전화하기 버튼으로 붙어요. 휴대폰 번호면 문자 버튼도 생겨요.</p><p class="fe" id="e-phone" role="alert"></p></div>
<div class="f"><label for="addr">주소 <small>(선택)</small></label><input id="addr" name="addr" type="text" maxlength="100" placeholder="예) 충남 천안시 서북구 두정로 00" autocomplete="street-address"><p class="note">적으면 지도 보기와 주소 복사 버튼이 생겨요.</p></div>
<div class="f" style="margin:0"><label>바로가기 링크 <small>(선택, 최대 ${MAX_LINKS}개)</small></label><div id="links"></div><button class="add" type="button" id="addlink">+ 링크 추가</button><p class="note">인스타그램, 블로그, 카카오 채널, 네이버 예약 주소 등을 그대로 붙여 넣으세요.</p></div></div>
<div class="sec"><h2>주소를 받을 이메일</h2>
<div class="f" style="margin:0"><label for="email">이메일 *</label><input id="email" name="email" type="email" inputmode="email" maxlength="100" placeholder="name@example.com" autocomplete="email" autocapitalize="off" spellcheck="false"><p class="fe" id="e-email" role="alert"></p></div></div>
<div class="hp" aria-hidden="true"><label for="website">웹사이트</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
<label class="agree"><input type="checkbox" name="agree" id="agree"><span>페이지 제작과 주소 안내를 위해 입력한 정보를 쓰는 데 동의해요. 입력한 내용은 페이지에 그대로 공개돼요. <a href="/privacy">개인정보 처리 안내</a></span></label><p class="fe" id="e-agree" role="alert"></p>
<div class="submit"><p class="err" id="err" role="alert" aria-live="polite"></p>
<button type="submit" id="go">생성하기 · 약 ${mins}분 뒤 메일로 주소 안내</button></div>
</form>
<template id="ltpl"><div class="lrow"><div class="in"><input type="url" inputmode="url" autocapitalize="off" spellcheck="false" maxlength="200" placeholder="예) instagram.com/내계정" aria-label="링크 주소"><button class="lx" type="button" aria-label="이 링크 지우기">${ICON.x}</button></div><p class="ldet" aria-live="polite"></p></div></template>
<div class="card" id="done" hidden tabindex="-1">
<h1 style="font-size:22px">접수됐어요</h1>
<p class="lead" style="margin:0 0 12px">페이지를 만들고 있어요. 약 <b id="mins"></b>분 뒤 <b id="to"></b>(으)로 주소를 보내 드려요.</p>
<p class="note">메일이 보이지 않으면 스팸함도 확인해 주세요. 이 창은 닫으셔도 돼요.</p>
<a class="btn" href="/" style="margin-top:16px">비즈헬프 홈으로</a>
</div>`, FORM_SCRIPT(LINK_RULES.map(([r, l]) => [r.source, l])), { head: FORM_CSS });
}
