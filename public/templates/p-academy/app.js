(function(){
var rm=matchMedia('(prefers-reduced-motion: reduce)').matches,sd=navigator.connection&&navigator.connection.saveData;
/* mobile menu */
var mb=document.querySelector('.mbtn'),dr=document.getElementById('drawer');
if(mb&&dr){mb.addEventListener('click',function(){var o=dr.hidden;dr.hidden=!o;mb.setAttribute('aria-expanded',o)});document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!dr.hidden){dr.hidden=true;mb.setAttribute('aria-expanded',false);mb.focus()}})}
/* hero video */
var hv=document.querySelector('[data-hero-video]');
if(hv&&!rm&&!sd){hv.src=innerWidth>1100?hv.dataset.hd:hv.dataset.sd;hv.play().catch(function(){})}
/* today column in timetable */
var day=new Date().getDay();document.querySelectorAll('[data-d="'+day+'"]').forEach(function(c){c.classList.add('on')});
/* reveal */
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('on');io.unobserve(e.target)}})},{threshold:.15});
document.querySelectorAll('.up').forEach(function(el){io.observe(el)});
/* count up */
var cio=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;cio.unobserve(e.target);var el=e.target,to=+el.dataset.count,t0=null;if(rm){el.textContent=to;return}function f(t){if(!t0)t0=t;var k=Math.min(1,(t-t0)/1200);el.textContent=Math.round(to*(1-Math.pow(1-k,3)));if(k<1)requestAnimationFrame(f)}requestAnimationFrame(f)})},{threshold:.6});
document.querySelectorAll('[data-count]').forEach(function(el){cio.observe(el)});
/* tabs */
document.querySelectorAll('[data-tabs]').forEach(function(g){var tabs=g.querySelectorAll('[role=tab]');function sel(n){tabs.forEach(function(t,i){var on=i===n;t.setAttribute('aria-selected',on);t.tabIndex=on?0:-1;document.getElementById(t.getAttribute('aria-controls')).hidden=!on})}
tabs.forEach(function(t,i){t.addEventListener('click',function(){sel(i)});t.addEventListener('keydown',function(e){if(e.key==='ArrowRight'||e.key==='ArrowLeft'){var n=(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;sel(n);tabs[n].focus()}})})});
/* scroll scrub */
document.querySelectorAll('[data-scrub]').forEach(function(s){
  var v=s.querySelector('video'),steps=s.querySelectorAll('[data-step]'),nums=s.querySelectorAll('[data-num]');
  if(rm||sd){s.classList.add('static');steps.forEach(function(x){x.classList.add('on')});return}
  var dur=0,goal=0,cur=0,vis=false;v.src=v.dataset.src;v.load();
  v.addEventListener('loadedmetadata',function(){dur=v.duration});
  v.addEventListener('loadeddata',function(){var p=v.play();if(p)p.then(function(){v.pause()}).catch(function(){})});
  new IntersectionObserver(function(e){vis=e[0].isIntersecting}).observe(s);
  function upd(){var r=s.getBoundingClientRect(),h=s.offsetHeight-innerHeight,p=Math.min(1,Math.max(0,-r.top/h));goal=p*(dur?dur-.1:0);s.style.setProperty('--p',p);var k=Math.min(steps.length-1,Math.floor(p*steps.length));steps.forEach(function(el,i){el.classList.toggle('on',i===k)});nums.forEach(function(el,i){el.classList.toggle('on',i===k)})}
  function loop(){if(vis&&dur){cur+=(goal-cur)*.18;if(Math.abs(v.currentTime-cur)>.04&&!v.seeking)v.currentTime=cur}requestAnimationFrame(loop)}
  addEventListener('scroll',upd,{passive:true});upd();loop();
});
/* demo forms */
document.querySelectorAll('form[data-demo]').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();var m=f.querySelector('.form-msg');m.textContent=f.checkValidity()?'미리보기 화면이라 실제로 접수되지 않아요.':'필수 항목을 확인해 주세요.'})});
})();
