// Nine short lessons, taught on the real editor. A task finishes when the
// diagram shows that it was done, however the learner got there.
function Tutorial({$,make,icon,diagram,start,partsFrom,insert,clear,seek,play,pause,openSearch,toggleLibrary,mobile,undo,redo,runSearch,samples,state}) {
  const panel=$('coach'),ring=$('ring'),key='lambda.lessons.v1';
  const bars=r=>r.label.startsWith('Abstraction'),uses=r=>r.label.startsWith('Bound'),links=r=>r.label.startsWith('Application');
  const finished=()=>state().frame.normal&&state().frame.index>0;
  const terms=()=>state().doc.parts.map(p=>p.term);
  const text=()=>terms().join(' ');
  const value=()=>state().frame.meaning?.value;
  const run=()=>{pause();play();};
  const type=words=>{openSearch();$('search').value=words;runSearch();};
  const lessons=[
    {title:'Functions',pages:[
      {title:'One idea',load:'λx.x',text:'Lambda calculus has no numbers, no true or false, and no loops. It only has functions. This one is called the identity: it takes an input and gives it straight back.'},
      {title:'A bar is an input',spot:bars,text:'You are looking at a John Tromp diagram. The horizontal bar introduces an input. In writing, that is the `λx` at the start.'},
      {title:'A line is a use',spot:uses,text:'A vertical line hanging from the bar is a place where that input is used. In writing, it is the second `x`.'}
    ]},
    {title:'Give it an input',pages:[
      {title:'Add a number',load:'I',target:'#search',text:'`I` is the library’s name for the identity. Give it something to work on.',task:'Type 3 in the search field and press Return.',
        done:()=>terms()[0]==='I'&&terms()[1]==='3',show:()=>insert('3')},
      {title:'A link applies',load:'I 3',keep:true,spot:links,text:'The low link joins two pieces. It gives the piece on the right to the function on the left.'},
      {title:'Watch it move',load:'I 3',keep:true,target:'#next',text:'The input slides into every place where the function used it. The bar has done its job and disappears. This is beta reduction, and it is the only rule.',task:'Press Next step.',
        done:()=>state().frame.index>0,show:()=>seek(1)}
    ]},
    {title:'More than one input',pages:[
      {title:'One at a time',load:'K 1 2',target:'#play',text:'Every function takes exactly one input. For two, `K` takes the first and returns a new function that takes the second. This is called currying.',task:'Press Play and count the steps.',done:finished,show:run},
      {title:'Dropped inputs',text:'`K` never used its second input, so the 2 had nowhere to go and faded away. The answer is 1.'}
    ]},
    {title:'True and false',pages:[
      {title:'Truth is a choice',load:'TRUE 1 2',target:'#play',text:'`TRUE` takes two values and picks the first. `FALSE` picks the second. That is all they are.',task:'Press Play to see which one it picks.',done:finished,show:run},
      {title:'Build a gate',load:'',target:'#search',text:'Since booleans choose, logic is just choosing well. `AND p q` means: if p, then q, otherwise p.',task:'Type “true and false”, press Return, then play it.',
        done:()=>finished()&&terms()[0]==='AND'&&value()==='FALSE',show:()=>{if(terms()[0]!=='AND') start({title:'Gate',parts:partsFrom('AND TRUE FALSE')},false);run();}}
    ]},
    {title:'Numbers',pages:[
      {title:'A number is a repeat',load:'3',spot:uses,text:'The number 3 is the function that does something three times. Count the lines that hang from the top bar: three, one for each repeat. The last line, from the second bar, is the starting point.'},
      {title:'Another number',load:'',target:'#search',text:'Any number works the same way. Zero does nothing at all, which makes it the same diagram as `FALSE`.',task:'Add the number 5.',
        done:()=>text()==='5',show:()=>insert('5')}
    ]},
    {title:'Arithmetic',pages:[
      {title:'Add one',load:'SUCC 3',target:'#play',text:'To add one, repeat one more time. `SUCC` wraps an extra repeat around any number.',task:'Press Play.',done:finished,show:run},
      {title:'Write it your way',load:'',target:'#search',text:'Adding is repeating m times, then n more. Search understands ordinary math, so you do not need to remember the names.',task:'Type 2+3, press Return, then play it.',
        done:()=>finished()&&terms()[0]==='ADD'&&value()==='5',show:()=>{if(terms()[0]!=='ADD') start({title:'2 + 3',parts:partsFrom('ADD 2 3')},false);run();}}
    ]},
    {title:'Nonsense is allowed',pages:[
      {title:'One block too many',load:'ADD 2 5 XNOR',target:'#instant',text:'Nothing stops you from giving a logic gate to a sum. There are no types and no errors, only functions.',task:'Skip to the result.',done:finished,show:()=>seek(20000,false)},
      {title:'Ask what it means',target:'#meaning',text:'The card says what you got and why. ADD 2 5 is already 7, and 7 means repeat, so this is XNOR repeated seven times.',task:'Click the card to see the details.',
        done:()=>$('popup').classList.contains('detail'),show:()=>$('meaning').click()}
    ]},
    {title:'Recursion',pages:[
      {title:'A function without a name',load:'FACTREC 3',target:'#instant',text:'A function cannot mention itself, because it has no name. The `Y` combinator gets around that by handing a function a copy of itself. Here it computes 3 × 2 × 1.',task:'Skip to the result.',done:finished,show:()=>seek(20000,false)},
      {title:'Forever',load:'OMEGA',target:'#next',text:'The price is that some terms never finish. `OMEGA` turns into itself. No program can always tell in advance which terms will stop.',task:'Step forward twice.',done:()=>state().frame.index>=2,show:()=>seek(state().frame.index+1)}
    ]},
    {title:'Your turn',pages:[
      {title:'Make a twelve',load:'',target:'#search',text:'Use any blocks you like. There are many ways to do it.',task:'Build something that results in 12, without using the number 12.',
        done:()=>finished()&&value()==='12'&&!/\b12\b/.test(text()),show:()=>{if(!terms().length) start({title:'Twelve',parts:partsFrom('MUL 3 4')},false);run();}},
      {title:'That is all of it',text:'Functions, inputs and one rule. Everything a computer can work out can be written this way. Explore the examples, or open a library group you have not seen yet.'}
    ]}
  ];
  let home=null,stacks,lesson=0,page=0,complete=false,progress=0;
  try {progress=Math.min(lessons.length,Number(localStorage.getItem(key))||0);} catch {}

  // Only `code` marks are allowed in lesson text.
  function rich(copy) {
    const p=make('p');
    copy.split('`').forEach((part,i)=>p.append(i%2?make('code',part):part));
    return p;
  }
  function begin(at) {
    if(!home) {
      home=state().doc;
      stacks=[undo.slice(),redo.slice()];
    }
    $('invite')?.remove();
    document.body.classList.remove('focus');
    panel.hidden=false;
    open(at??(progress<lessons.length?progress:0),0);
  }
  function end() {
    if(!home) return;
    const back=home;home=null;
    panel.hidden=true;ring.hidden=true;
    diagram.setSpotlight(null);
    undo.splice(0,undo.length,...stacks[0]);redo.splice(0,redo.length,...stacks[1]);
    start(back,false);
  }
  function open(l,p) {
    lesson=l;page=p;complete=false;
    const now=lessons[l].pages[p];
    if(now.load!==undefined && !(now.keep&&text()===now.load&&!state().frame.index)) {
      start({title:lessons[l].title,parts:now.load?partsFrom(now.load):[]},false);
    }
    diagram.setSpotlight(now.spot);
    draw();tick();
  }
  function draw() {
    const now=lessons[lesson].pages[page],last=lesson===lessons.length-1&&page===lessons[lesson].pages.length-1;
    const head=make('div','','row'),where=make('button','Lesson '+(lesson+1)+' of '+lessons.length+', '+lessons[lesson].title,'where'),close=make('button','','icon');
    close.innerHTML=icon('close');close.setAttribute('aria-label','Close lessons');close.onclick=end;
    where.setAttribute('aria-label','Choose a lesson');
    where.onclick=()=>chooser();
    head.append(where,close);
    const bar=make('div','','progress');
    for(let i=0;i<lessons.length;i++) bar.append(make('i','',i<=lesson?'on':''));
    const foot=make('footer'),back=make('button','Back'),next=make('button',last?'Done':'Continue',now.task?'tinted':'primary');
    back.disabled=!lesson&&!page;
    back.onclick=()=>page?open(lesson,page-1):open(lesson-1,lessons[lesson-1].pages.length-1);
    next.id='coach-next';
    next.onclick=()=>{
      if(page+1<lessons[lesson].pages.length) return open(lesson,page+1);
      progress=Math.max(progress,lesson+1);
      try {localStorage.setItem(key,progress);} catch {}
      if(last) end();
      else open(lesson+1,0);
    };
    foot.append(back,next);
    panel.replaceChildren(head,bar,make('h2',now.title),rich(now.text));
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
  function chooser() {
    const list=lessons.map((l,i)=>{
      const b=make('button','','option'+(i===lesson?' chosen':'')),mark=make('i');
      mark.innerHTML=icon(i<progress?'check':'learn');
      b.append(mark,make('span',l.title));
      b.onclick=()=>open(i,0);
      return b;
    });
    panel.replaceChildren(panel.firstElementChild,panel.children[1],make('h2','Lessons'),...list);
    ring.hidden=true;
  }
  function tick() {
    if(!home||complete) return;
    const now=lessons[lesson].pages[page];
    if(now.task&&now.done()) {
      complete=true;
      panel.querySelector('.task')?.classList.add('done');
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
  setInterval(()=>home&&tick(),250);
  window.addEventListener('resize',follow);
  function invite() {
    const card=make('div','','glass'),actions=make('div','','actions'),yes=make('button','Start learning','primary'),no=make('button','Not now');
    card.id='invite';
    yes.onclick=()=>begin(0);
    no.onclick=()=>card.remove();
    actions.append(yes,no);
    card.append(make('h3','New to lambda calculus?'),make('p','Nine short lessons, from a single function to recursion. You do every step yourself.'),actions);
    $('stage').append(card);
  }
  return {begin,end,tick,invite,get home() {return home;}};
}
