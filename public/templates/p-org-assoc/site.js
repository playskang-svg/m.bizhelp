(function(){
  document.documentElement.classList.add('js');
  var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  var mb=document.querySelector('.menu-btn'),nav=document.querySelector('.nav');
  if(mb&&nav)mb.addEventListener('click',function(){var o=nav.classList.toggle('open');mb.setAttribute('aria-expanded',o)});
  document.querySelectorAll('video[data-hero]').forEach(function(v){if(reduce){v.pause();v.style.display='none';return}var p=v.play();if(p&&p.catch)p.catch(function(){})});
  document.querySelectorAll('[data-scrub]').forEach(function(s){
    if(reduce||!('IntersectionObserver' in window))return;
    var v=s.querySelector('video'),steps=[].slice.call(s.querySelectorAll('[data-step]')),target=0,cur=0,ready=false,vis=false;
    s.classList.add('live');
    v.addEventListener('loadedmetadata',function(){ready=true;v.pause()});
    new IntersectionObserver(function(es){es.forEach(function(e){vis=e.isIntersecting;if(vis&&!v.src){v.src=v.dataset.src;v.preload='auto';v.load()}})},{rootMargin:'800px 0px'}).observe(s);
    function onScroll(){var r=s.getBoundingClientRect(),p=Math.min(1,Math.max(0,-r.top/(r.height-innerHeight)));s.style.setProperty('--p',p.toFixed(3));var i=Math.min(steps.length-1,Math.floor(p*steps.length));steps.forEach(function(st,k){st.classList.toggle('on',k===i)});target=p}
    function tick(){if(vis&&ready&&v.duration){cur+=(target-cur)*.15;var t=cur*(v.duration-.1);if(Math.abs(v.currentTime-t)>.04){try{v.currentTime=t}catch(e){}}}requestAnimationFrame(tick)}
    addEventListener('scroll',onScroll,{passive:true});addEventListener('resize',onScroll);onScroll();requestAnimationFrame(tick);
  });
  function count(el){var to=+el.dataset.count;if(reduce){el.textContent=to.toLocaleString();return}var t0;function f(ts){t0=t0||ts;var p=Math.min((ts-t0)/1400,1);el.textContent=Math.round(to*(1-Math.pow(1-p,3))).toLocaleString();if(p<1)requestAnimationFrame(f)}requestAnimationFrame(f)}
  if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;if(e.target.dataset.count)count(e.target);else e.target.classList.add('in');io.unobserve(e.target)})},{threshold:.15});document.querySelectorAll('.reveal,[data-count]').forEach(function(el){io.observe(el)})}else document.querySelectorAll('.reveal').forEach(function(el){el.classList.add('in')});
  document.querySelectorAll('form[data-demo]').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();var m=f.querySelector('.form-msg');m.textContent='미리보기 화면이라 실제로 접수되지 않아요.';m.hidden=false})});
  document.querySelectorAll('[data-filter]').forEach(function(b){b.addEventListener('click',function(){var k=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(function(x){x.setAttribute('aria-pressed',x===b)});document.querySelectorAll('[data-cat]').forEach(function(r){r.hidden=k!=='all'&&r.dataset.cat!==k})})});
})();
