// Shows the course in lessons.js on the real editor. A task finishes when the
// diagram shows that it was done, however the learner got there.
function Tutorial({$,make,icon,diagram,start,partsFrom,insert,clear,seek,play,pause,openSearch,toggleLibrary,mobile,undo,redo,finish,setOrder,state}) {
  const panel=$('coach'),ring=$('ring'),key='lambda.lessons.v2';
  const bars=r=>r.label.startsWith('Abstraction'),uses=r=>r.label.startsWith('Bound'),links=r=>r.label.startsWith('Application');
  const finished=()=>state().frame.normal&&state().frame.index>0;
  const terms=()=>state().doc.parts.map(p=>p.term);
  const text=()=>terms().join(' ');
  const value=()=>state().frame.meaning?.value;
  const run=()=>{pause();play();};
  const spots={bars,uses,links,next:r=>r.next};
  const chapters=LambdaLessons(),lessons=chapters.flatMap(c=>c.lessons.map(l=>({...l,chapter:c.name})));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // Every kind of exercise says when it is done and how to show it.
  for(const l of lessons) for(const p of l.pages) {
    if(p.run) Object.assign(p,{task:p.run,done:finished,show:run});
    if(p.skip) Object.assign(p,{task:p.skip,done:finished,show:finish});
    if(p.step) Object.assign(p,{task:p.step[1],done:()=>state().frame.index>=p.step[0],show:()=>seek(state().frame.index+1)});
    if(p.expect) Object.assign(p,{task:p.expect[1],done:()=>text()===p.expect[0],show:()=>insert(p.expect[2])});
    if(p.card) Object.assign(p,{task:p.card,done:()=>$('popup').classList.contains('detail'),show:()=>$('meaning').click()});
    if(p.build) {
      const b=p.build;
      const allowed=()=>(!b.first||terms()[0]===b.first)&&(!b.uses||RegExp('\\b'+b.uses+'\\b').test(text()))&&
        (!b.avoid||!RegExp(b.avoid).test(text()))&&(!b.lambda||/λ/.test(text()));
      Object.assign(p,{task:b.task,done:()=>finished()&&value()===b.value&&allowed(),
        show:()=>{start({title:l.title,parts:partsFrom(b.answer)},false);run();}});
    }
  }
  let home=null,stacks,order,lesson=0,page=0,complete=false,finishedLessons=new Set();
  let auto=false,due=0,shown=-1,restIndex=-1;
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    finishedLessons=new Set(saved.done.filter(x=>lessons.some(l=>l.title===x)));
    const at=lessons.findIndex(l=>l.title===saved.lesson);
    if(at>=0&&lessons[at].pages[saved.page]) {lesson=at;page=saved.page;}
  } catch {}
  function remember() {
    try {localStorage.setItem(key,JSON.stringify({done:[...finishedLessons],lesson:lessons[lesson].title,page}));} catch {}
  }

  // Only `code` marks are allowed in lesson text.
  function rich(copy) {
    const p=make('p');
    copy.split('`').forEach((part,i)=>p.append(i%2?make('code',part):part));
    return p;
  }
  function begin(at) {
    if(!home) {
      home=state().doc;
      order=state().order;
      stacks=[undo.slice(),redo.slice()];
    }
    $('invite')?.remove();
    document.body.classList.remove('focus');
    panel.hidden=false;
    if(at===undefined) open(lesson,page);
    else open(at,0);
  }
  function end() {
    if(!home) return;
    remember();
    const back=home;home=null;auto=false;
    panel.hidden=true;ring.hidden=true;
    diagram.setSpotlight(null);
    setOrder(order);
    undo.splice(0,undo.length,...stacks[0]);redo.splice(0,redo.length,...stacks[1]);
    start(back,false);
  }
  function open(l,p) {
    lesson=l;page=p;complete=false;auto=false;shown=restIndex=-1;
    const now=lessons[l].pages[p],wanted=now.order||'normal',switched=state().order!==wanted;
    setOrder(wanted);
    if(now.load!==undefined && (switched||!(now.keep&&text()===now.load&&!state().frame.index))) {
      start({title:lessons[l].title,parts:now.load?partsFrom(now.load):[]},false);
    }
    diagram.setSpotlight(spots[now.spot]);
    remember();
    draw();
    // Solves begin by themselves, unless the system asks for less motion.
    if(now.solve&&!reduced.matches) auto=true;
    tick();
  }
  function draw() {
    const now=lessons[lesson].pages[page],pages=lessons[lesson].pages,last=lesson===lessons.length-1&&page===pages.length-1;
    const head=make('div','','row'),where=make('button',lessons[lesson].chapter+' · '+lessons[lesson].title,'where'),close=make('button','','icon');
    close.innerHTML=icon('close');close.setAttribute('aria-label','Close lessons');close.onclick=end;
    where.setAttribute('aria-label','Choose a lesson. Now on '+lessons[lesson].title);
    const down=make('i');down.innerHTML=icon('down');where.append(down);
    where.onclick=()=>chooser();
    head.append(where,close);
    const bar=make('div','','progress');
    bar.setAttribute('role','img');bar.setAttribute('aria-label','Page '+(page+1)+' of '+pages.length);
    pages.forEach((_,i)=>bar.append(make('i','',i<=page?'on':'')));
    const waiting=now.task||now.ask;
    const foot=make('footer'),back=make('button','Back'),next=make('button',last?'Done':page+1===pages.length?'Next lesson':'Continue',waiting?'tinted':'primary');
    back.disabled=!lesson&&!page;
    back.onclick=()=>page?open(lesson,page-1):open(lesson-1,lessons[lesson-1].pages.length-1);
    next.id='coach-next';
    next.onclick=()=>{
      if(page+1<pages.length) return open(lesson,page+1);
      finishedLessons.add(lessons[lesson].title);
      if(!last) return open(lesson+1,0);
      lesson=page=0;
      end();
    };
    foot.append(back,make('span','Lesson '+(lesson+1)+' of '+lessons.length),next);
    panel.replaceChildren(head,bar,make('h2',now.title),rich(now.text));
    if(now.solve) panel.append(player(now));
    if(now.ask) panel.append(question(now));
    if(now.task) {
      const task=make('div','','task'),circle=make('i');
      circle.innerHTML=icon('check');
      task.append(circle,make('span',now.task));
      const show=make('button','Show me','show');
      show.onclick=()=>now.show();
      panel.append(task,show);
    }
    panel.append(foot);
    panel.scrollTop=0;
  }
  // ---- Narrated solves. The caption always follows the diagram, so the
  // buttons here and the ones under the diagram can be mixed freely.
  function player(now) {
    const box=make('div','','solve'),caption=make('p'),row=make('div','','row'),dots=make('div','','dots');
    caption.setAttribute('aria-live','polite');
    const button=(name,symbol,act)=>{
      const b=make('button','','icon');
      b.innerHTML=icon(symbol);b.setAttribute('aria-label',name);b.onclick=act;b.dataset.act=symbol;
      return b;
    };
    const at=()=>state().frame.index,stops=now.solve.map(s=>s[0]);
    const go=to=>{auto=false;pause();seek(to,to===at()+1);tick();};
    row.append(
      button('Previous step','back',()=>go(Math.max(0,at()-1))),
      button('Play','play',()=>{
        if(auto) auto=false;
        else {
          pause();
          if(state().frame.normal) seek(0,false);
          auto=true;due=0;restIndex=-1;
        }
        tick();
      }),
      button('Next step','next',()=>go(at()+1)));
    for(const s of stops) {
      const dot=make('button');
      dot.setAttribute('aria-label','Go to step '+s);
      dot.onclick=()=>go(s);
      dots.append(dot);
    }
    row.append(dots);
    box.append(caption,row);
    return box;
  }
  function narrate(now) {
    const {frame,busy,playing}=state(),box=panel.querySelector('.solve');
    if(!box) return;
    let i=now.solve.findLastIndex(s=>s[0]<=frame.index);
    if(i<0) i=0;
    if(shown!==i) {
      shown=i;
      const caption=box.firstElementChild;
      caption.textContent=now.solve[i][1];
      caption.classList.remove('in');void caption.offsetWidth;caption.classList.add('in');
    }
    box.querySelectorAll('.dots button').forEach((d,n)=>d.className=n===i?'now':n<i?'past':'');
    // Playing from the main controls takes over from the narration.
    if(playing) auto=false;
    const toggle=box.querySelector('[data-act=play]'),name=auto||playing?'Pause':frame.normal?'Replay':'Play';
    if(toggle.getAttribute('aria-label')!==name) {
      toggle.setAttribute('aria-label',name);
      toggle.innerHTML=icon(name==='Pause'?'pause':name==='Replay'?'reset':'play');
    }
    if(!auto||busy||diagram.moving()) return;
    if(restIndex!==frame.index) {
      // Leave time to read a new caption. Steps without one follow quickly.
      restIndex=frame.index;
      const said=now.solve.find(s=>s[0]===frame.index);
      due=performance.now()+(said?1100+said[1].split(' ').length*230:200);
    }
    if(performance.now()<due) return;
    if(frame.normal) auto=false;
    else seek(frame.index+1);
  }
  // ---- Questions
  function question(now) {
    const {q,options,answer,why}=now.ask,box=make('div','','ask'),note=make('p','','why');
    note.setAttribute('role','status');
    box.append(make('strong',q));
    options.forEach((label,i)=>{
      const b=make('button'),mark=make('i');
      b.append(make('span',label),mark);
      b.onclick=()=>{
        if(complete) return;
        if(i!==answer) {
          b.classList.add('wrong');b.disabled=true;mark.innerHTML=icon('close');
          note.textContent='Not that one. Have another look at the diagram.';
          return;
        }
        complete=true;
        b.classList.add('right');mark.innerHTML=icon('check');
        box.querySelectorAll('button').forEach(x=>x.disabled=true);
        note.textContent=why;
        $('coach-next').className='primary';
        // Now watch it happen.
        if(!state().frame.normal) run();
      };
      box.append(b);
    });
    box.append(note);
    return box;
  }
  function chooser() {
    auto=false;
    const list=make('div','','lessons');
    let n=0;
    for(const c of chapters) {
      list.append(make('h3',c.name));
      for(const l of c.lessons) {
        const i=n++,b=make('button','','option'+(i===lesson?' chosen':'')),mark=make('i');
        if(finishedLessons.has(l.title)) mark.innerHTML=icon('check');
        else mark.textContent=i+1;
        b.append(mark,make('span',l.title));
        b.onclick=()=>open(i,0);
        list.append(b);
      }
    }
    const back=panel.firstElementChild;
    back.firstElementChild.onclick=()=>open(lesson,page);
    panel.replaceChildren(back,make('h2','Lessons'),list);
    ring.hidden=true;
    list.querySelector('.chosen')?.scrollIntoView({block:'center'});
  }
  function tick() {
    if(!home) return;
    const now=lessons[lesson].pages[page];
    if(now.solve) narrate(now);
    if(!complete&&now.task&&panel.querySelector('.task')&&now.done()) {
      complete=true;
      panel.querySelector('.task').classList.add('done');
      panel.querySelector('.show')?.remove();
      const next=$('coach-next');
      if(next) next.className='primary';
    }
    follow();
  }
  // Keep the outline on its control while panels open, close and resize.
  function follow() {
    const now=home&&lessons[lesson].pages[page];
    const el=now&&!complete&&now.target&&panel.querySelector('.task')&&document.querySelector(now.target==='#search'?(mobile.matches&&!document.body.classList.contains('open')?'#show':'.search'):now.target);
    const r=el&&!el.hidden&&el.getBoundingClientRect();
    ring.hidden=!r||!r.width;
    if(ring.hidden) return;
    const style=getComputedStyle(el);
    Object.assign(ring.style,{left:r.left-4+'px',top:r.top-4+'px',width:r.width+8+'px',height:r.height+8+'px',borderRadius:parseFloat(style.borderRadius)+4+'px'});
  }
  setInterval(()=>home&&tick(),100);
  window.addEventListener('resize',follow);
  function invite() {
    const card=make('div','','glass'),actions=make('div','','actions'),yes=make('button','Start learning','primary'),no=make('button','Not now');
    card.id='invite';
    yes.onclick=()=>begin(0);
    no.onclick=()=>card.remove();
    actions.append(yes,no);
    card.append(make('h3','New to lambda calculus?'),make('p','Lessons that solve themselves in front of you, with things to try and puzzles along the way. Stop and come back whenever you like.'),actions);
    $('stage').append(card);
  }
  return {begin,end,tick,invite,get home() {return home;}};
}
