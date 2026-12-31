export async function cinema(){
  document.title='演出工厂 · Pixel Studio';
  const style=document.createElement('link');
  style.rel='stylesheet';style.href='/cinema.css';document.head.append(style);
  const main=document.querySelector('main');
  main.classList.add('cinema');
  main.innerHTML=`
    <div class="line"><h1>演出工厂</h1><small id="total"></small><span class="push">MZ Animate　·　25 fps</span></div>
    <section id="space">
      <aside><b>演出列表</b><div id="library" aria-label="演出与分镜"></div></aside>
      <article>
        <div class="line" id="bar"><b id="name"></b><em id="shot" role="status">正在载入实机场景…</em><a class="push" href="/">工厂首页</a></div>
        <div id="screen"><iframe title="实机预演" tabindex="-1"></iframe></div>
        <fieldset disabled>
          <div class="line">
            <button id="play">播放</button><input id="scrub" aria-label="演出帧" type="range" min="0" value="0" step="1"/>
            <output></output>
          </div>
          <div class="line">
            <button id="prev">上一帧</button><button id="next">下一帧</button>
            <select id="rate" aria-label="播放速度"><option>0.25×</option><option>0.5×</option><option selected>1×</option><option>2×</option></select>
            <button id="repeat" aria-pressed="false">循环本段</button><button class="push" id="zoom" aria-pressed="false">放大动作</button>
          </div>
        </fieldset>
        <p>空格 播放或暂停　·　← → 逐帧</p>
      </article>
    </section>`;
  const $=id=>document.getElementById(id),screen=main.querySelector('iframe'),slider=$('scrub');
  const fit=new ResizeObserver(([entry])=>{
    screen.style.transform='scale('+entry.contentRect.width/1440+')';
  });
  fit.observe($('screen'));
  const res=await fetch('/screen-host');
  if(!res.ok)throw Error('无法启动实机预演');
  const {origin}=await res.json();
  window.addEventListener('message',e=>{
    if(e.source!==screen.contentWindow||e.origin!==origin||!Array.isArray(e.data?.films))return;
    const films=e.data.films;
    let current,frame=0,playing=false,loop=false,zoom=false,then=0,cursor=0,segment=-1,request;
    $('total').textContent=films.length+' 部演出';
    main.querySelector('fieldset').disabled=false;
    $('library').replaceChildren();
    for(const film of films){
      const branch=document.createElement('details'),heading=document.createElement('summary');
      const count=document.createElement('small'),shots=document.createElement('div');
      count.textContent=film.chapters.length+' 镜';
      heading.append(film.title,count);
      branch.append(heading,shots);
      $('library').append(branch);
      film.branch=branch;
      film.shots=shots;
      heading.onclick=event=>{
        if(current===film)return;
        event.preventDefault();
        history.pushState(null,'',location.pathname+(film.id?'#'+film.id:''));
        select(film);
      };
      film.buttons=film.chapters.map(([i,title])=>{
        const b=document.createElement('button'),time=document.createElement('small');
        time.textContent=Math.floor(i/1500)+':'+String(Math.floor(i/25)%60).padStart(2,'0');
        b.append(title,time);
        b.onclick=()=>{pause();show(i)};
        shots.append(b);
        return b;
      });
    }
    function select(film){
      pause();
      current=film;
      for(const item of films){
        item.branch.open=item===film;
        item.shots.removeAttribute('id');
        item.branch.querySelector('summary').setAttribute('aria-current',String(item===film));
        item.buttons.forEach(b=>b.removeAttribute('aria-current'));
      }
      film.shots.id='shots';
      $('name').textContent=film.title;
      slider.max=film.end-1;
      segment=-1;
      show(film.start);
    }
    function show(n){
      const {chapters,buttons,shots,end,id}=current;
      frame=Math.max(0,Math.min(n,end-1));
      const next=chapters.findLastIndex(([i])=>i<=frame);
      if(next!==segment){
        buttons[segment]?.removeAttribute('aria-current');
        segment=next;
        const active=buttons[next];
        active.setAttribute('aria-current','true');
        $('shot').textContent=chapters[next][1];
        const top=active.offsetTop,bottom=top+active.offsetHeight;
        if(top<shots.scrollTop)shots.scrollTop=top;
        else if(bottom>shots.scrollTop+shots.clientHeight)shots.scrollTop=bottom-shots.clientHeight;
      }
      slider.value=frame;
      main.querySelector('output').value=(frame/25).toFixed(2)+' s　/　第 '+frame+' 帧';
      screen.contentWindow.postMessage({film:id,frame,zoom},origin);
    }
    function pause(){cancelAnimationFrame(request);playing=false;$('play').textContent='播放'}
    function step(now){
      if(!playing)return;
      const {chapters,end}=current;
      cursor+=(now-then)*parseFloat($('rate').value)/40;
      then=now;
      if(loop&&cursor>=(chapters[segment+1]?.[0]??end))cursor=chapters[segment][0];
      if(Math.floor(cursor)!==frame)show(Math.floor(cursor));
      if(cursor>=end)pause();
      else request=requestAnimationFrame(step);
    }
    $('play').onclick=()=>{
      if(playing)return pause();
      playing=true;cursor=frame===current.end-1?0:frame;then=performance.now();
      $('play').textContent='暂停';request=requestAnimationFrame(step);
    };
    $('prev').onclick=()=>{pause();show(frame-1)};
    $('next').onclick=()=>{pause();show(frame+1)};
    $('repeat').onclick=()=>$('repeat').setAttribute('aria-pressed',String(loop=!loop));
    $('zoom').onclick=()=>{
      zoom=!zoom;
      $('zoom').textContent=zoom?'返回实景':'放大动作';
      $('zoom').setAttribute('aria-pressed',String(zoom));show(frame);
    };
    slider.oninput=()=>{pause();show(+slider.value)};
    document.onkeydown=e=>{
      if(e.target.tagName==='SELECT'||(e.target.tagName==='SUMMARY'&&e.code==='Space'))return;
      const id={Space:'play',ArrowLeft:'prev',ArrowRight:'next'}[e.code];
      if(id){e.preventDefault();$(id).click()}
    };
    window.onhashchange=()=>select(films.find(f=>f.id===location.hash.slice(1))??films[0]);
    window.onhashchange();
  });
  screen.src=origin+'/?studio='+encodeURIComponent(location.origin)+'&library=1';
}
