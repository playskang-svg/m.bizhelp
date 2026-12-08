(function(){
 var RM=window.matchMedia('(prefers-reduced-motion: reduce)').matches,SD=navigator.connection&&navigator.connection.saveData;
 // mobile menu
 var b=document.getElementById('burger'),n=document.getElementById('mnav');
 if(b&&n){function menu(o){b.setAttribute('aria-expanded',o);b.setAttribute('aria-label',o?'메뉴 닫기':'메뉴 열기');n.classList.toggle('open',o)}
  b.addEventListener('click',function(){menu(b.getAttribute('aria-expanded')!=='true')});n.addEventListener('click',function(e){if(e.target.closest('a'))menu(false)});document.addEventListener('keydown',function(e){if(e.key==='Escape')menu(false)})}
 // hero videos
 document.querySelectorAll('video[autoplay]').forEach(function(v){if(RM||SD){v.removeAttribute('autoplay');v.pause();v.querySelectorAll('source').forEach(function(s){s.remove()});v.load()}});
 // reveal
 if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12});document.querySelectorAll('.reveal').forEach(function(el){io.observe(el)})}else document.querySelectorAll('.reveal').forEach(function(el){el.classList.add('in')});
 // scroll scrub
 document.querySelectorAll('.scrub').forEach(function(sec){var v=sec.querySelector('video'),st=sec.querySelectorAll('[data-step]'),tm=sec.querySelector('.s-time'),cur=0,primed=false;
  if(RM||SD||!v){sec.classList.add('static');if(v)v.remove();return}
  (function tick(){var r=sec.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight){if(!primed){primed=true;var pp=v.play();if(pp&&pp.then)pp.then(function(){v.pause()}).catch(function(){})}
   var p=Math.min(1,Math.max(0,-r.top/(sec.offsetHeight-innerHeight)));if(v.duration){cur+=(p*(v.duration-.05)-cur)*.2;if(Math.abs(v.currentTime-cur)>.02){try{v.currentTime=cur}catch(e){}}}
   var i=Math.min(st.length-1,Math.floor(p*st.length));st.forEach(function(x,k){x.classList.toggle('on',k===i)});if(tm)tm.textContent=st[i].getAttribute('data-time')||''}
   requestAnimationFrame(tick)})()});
 // subnav highlight
 var sn=document.querySelectorAll('.subnav a');if(sn.length&&'IntersectionObserver' in window){var so=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){sn.forEach(function(a){a.classList.toggle('on',a.getAttribute('href')==='#'+e.target.id)})}})},{rootMargin:'-45% 0px -50% 0px'});sn.forEach(function(a){var t=document.querySelector(a.getAttribute('href'));if(t)so.observe(t)})}
 // booking dialog
 function iso(d){return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)}
 var dlg=document.getElementById('bk');
 if(dlg){var ci=dlg.querySelector('#bk-in'),co=dlg.querySelector('#bk-out'),rm=dlg.querySelector('#bk-room'),est=dlg.querySelector('#bk-est'),now=new Date();
  ci.min=iso(now);ci.value=iso(new Date(now.getTime()+14*864e5));co.value=iso(new Date(now.getTime()+15*864e5));
  function calc(){var nights=Math.round((new Date(co.value)-new Date(ci.value))/864e5),rate=+rm.value;est.textContent=nights>0?nights+'박 · 약 '+(nights*rate).toLocaleString('ko-KR')+'원':'날짜를 다시 골라 주세요'}
  [ci,co,rm].forEach(function(el){el.addEventListener('change',calc)});calc();
  function openBk(room){if(room){for(var i=0;i<rm.options.length;i++){if(rm.options[i].text.indexOf(room)===0)rm.selectedIndex=i}calc()}if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','')}
  document.querySelectorAll('[data-book]').forEach(function(x){x.addEventListener('click',function(e){e.preventDefault();openBk(x.getAttribute('data-book'))})});
  dlg.querySelector('[data-close]').addEventListener('click',function(){dlg.close()});
  dlg.addEventListener('click',function(e){if(e.target===dlg)dlg.close()})}
 // demo forms
 document.querySelectorAll('form[data-demo]').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();var m=f.querySelector('.form-msg');m.textContent='미리보기 화면이라 실제로 접수되지 않아요. 실제 사이트에서는 예약 엔진이나 담당자 메일로 연결됩니다.';m.hidden=false})});
 document.querySelectorAll('input[type=date]').forEach(function(d){if(!d.min)d.min=iso(new Date())});
})();
