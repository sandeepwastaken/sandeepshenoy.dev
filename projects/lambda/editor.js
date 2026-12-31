'use strict';

const $=id=>document.getElementById(id);
const symbols={
  down:'M6 9l6 6 6-6',
  undo:'M9 5L3 11l6 6M3 11h11c5 0 7 3 7 8',
  redo:'M15 5l6 6-6 6m6-6H10c-5 0-7 3-7 8',
  book:'M12 6c-2.6-2-6.3-2.5-10-1.5V20c3.7-1 7.4-.5 10 1.5C14.6 19.5 18.3 19 22 20V4.5c-3.7-1-7.4-.5-10 1.5Zm0 0v15',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 002 2h12a2 2 0 002-2v-4',
  help:'M22 12a10 10 0 11-20 0 10 10 0 0120 0M9 9a3 3 0 116 0c0 2.5-3 2.5-3 4.5M12 17h.01',
  panel:'M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2M9 3v18',
  search:'M17 10a7 7 0 11-14 0 7 7 0 0114 0m-2 5 6 6',
  grip:'M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01',
  plus:'M12 5v14M5 12h14', minus:'M5 12h14',close:'M5 5l14 14M19 5 5 19',
  cursor:'M4.4 3.2l15.8 9.2-7 1.7-3.7 6.7z',
  hand:'M6 14V6a1.8 1.8 0 013.6 0v5-7a1.8 1.8 0 013.6 0v7-6a1.8 1.8 0 013.6 0v7-4a1.8 1.8 0 013.6 0v6c0 5-2.4 8-7 8h-1.6c-3 0-4.6-1.1-6.1-3.2l-3.4-5.2c-1.2-2.3 1.6-3.8 3.7.4z',
  palette:'M12 2a10 10 0 000 20c3 0 3.2-1.8 2-3.6-1.4-2.3.4-4.1 2.3-4.1H19c2 0 3-1.6 3-3.6C22 5.8 17.2 2 12 2ZM6.5 12h.5m1.5-4H9m4-1.5h.5m3.3 3h.5',
  code:'M7 6l-5 6 5 6m10-12 5 6-5 6M14 3l-4 18',
  trash:'M3 6h18m-12 0V3h6v3M5 6l1 14a1 1 0 001 1h10a1 1 0 001-1l1-14m-9 4v7m4-7v7',
  expand:'M8 3H3v5M16 3h5v5m0 8v5h-5m-8 0H3v-5',
  fit:'M8 3H4v4M16 3h4v4m0 10v4h-4m-8 0H4v-4m4-9h8v8H8z',
  edit:'M4 16 16.5 3.5a2.8 2.8 0 014 4L8 20l-5 1zM14 6l4 4',
  reset:'M3 5v6h6M3 11a9 9 0 119 10c-3.5 0-6.3-1.6-8-4.4',
  back:'M6 5v14M18 5 8 12l10 7z',next:'M18 5v14M6 5l10 7-10 7z',
  play:'M7.5 5.8Q7.5 4 9.2 5l10.3 6q1.8 1 0 2L9.2 19q-1.7 1-1.7-.8Z',
  pause:'M6 5h4v14H6zm8 0h4v14h-4z',
  end:'M4.5 5.5 11 12l-6.5 6.5M11.5 5.5 18 12l-6.5 6.5M20.5 5v14',
  more:'M5.5 12h.01M12 12h.01M18.5 12h.01',
  learn:'M12 4 2.5 8.8 12 13.6l9.5-4.8zM6.5 11v5.200c3 2.700 8 2.700 11 0V11M21.5 9v6',
  moon:'M20.5 14.200A8.700 8.700 0 019.8 3.5a8.700 8.700 0 1010.700 10.700Z',
  blocks:'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  copy:'M9 9h12v12H9zM15 5V3H3v12h2',
  file:'M5 3h9l5 5v13H5zM14 3v6h5',
  check:'M4 13l5 5L20 6'
};
function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="${['play','pause','cursor'].includes(name)?'currentColor':'none'}" stroke="currentColor" stroke-width="${name==='grip'||name==='more'?3:1.7}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[name]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
function make(tag,text='',className='') {
  const el=document.createElement(tag);
  el.textContent=text;
  if(className) el.className=className;
  return el;
}
const engine=Lambda();
const finder=LambdaSearch(engine);
const diagram=Diagram($);
const swatches=['#2997ff','#30d158','#ff9f0a','#bf5af2','#ff5c74','#40c8e0','#ffd60a'];
const samples=[
  ['Addition','ADD 2 3'],['Multiplication','MUL 3 4'],['Power','POW 2 3'],['Division','DIV 7 2'],
  ['Logic gates','XOR TRUE FALSE'],['Choose a branch','IF (LT 2 3) 7 8'],
  ['Sort a list','SORT (CONS 3 (CONS 1 (WRAP 2)))'],['Sum a list','SUM (RANGE 4)'],['Double a list','MAP DOUBLE (RANGE 3)'],
  ['Below zero','ISUB (POS 2) (POS 5)'],['Add up a tree','TREESUM (NODE (NODE LEAF 1 LEAF) 2 LEAF)'],
  ['Factorial by recursion','FACTREC 3'],['Runs forever','OMEGA']
];
const storageKey='lambda.editor.v1';
// Timing taken from the video: a slow slide, then a short rest.
const slide=1700, rest=350;
const mobile=matchMedia('(max-width:780px)');
const popup=$('popup'), tip=$('tooltip'), dialog=document.querySelector('dialog');
const undo=[], redo=[];
let doc,frame,worker,playing=false,busy=false,timer,speed=1,adaptive=true,order='normal',custom=[];
let panMode=false,drag,tipTimer,toastTimer,anchor,activeGesture;
// Evaluation stops here once and asks. Playing on lifts the limit.
const patience=1000000;
let limit=patience,stopping=0,tutorial,open=['Arithmetic','Logic','Comparisons'];
let visited=false;
function notify(message) {
  clearTimeout(toastTimer);
  $('toast').hidden=false;
  $('toast').textContent=message;
  toastTimer=setTimeout(()=>$('toast').hidden=true,3500);
}
function hideTip() {
  clearTimeout(tipTimer);
  tip.hidden=true;
}
function place(el,x,y,above=false) {
  el.hidden=false;
  // Offset sizes ignore the opening animation, which starts slightly small.
  const r={width:el.offsetWidth,height:el.offsetHeight};
  const py=above||y+r.height>innerHeight-12?y-r.height-14:y;
  el.style.left=Math.max(8,Math.min(innerWidth-r.width-8,x))+'px';
  el.style.top=Math.max(8,Math.min(innerHeight-r.height-8,py))+'px';
}
function tooltip(x,y,title,description,code) {
  if(!popup.hidden||dialog.open||drag||activeGesture) return;
  tip.replaceChildren();
  if(description||code) tip.append(make('strong',title));
  else tip.textContent=title;
  if(description) tip.append(make('small',description));
  if(code) tip.append(make('code',code.slice(0,160)));
  place(tip,x+15,y+18);
}
function closePopup() {
  popup.hidden=true;refreshSpeed=null;
  popup.className='';
  anchor=null;
  diagram.highlightPart();
}
function menu(el,build) {
  if(anchor===el && !popup.hidden) return closePopup();
  hideTip();
  popup.replaceChildren();popup.className='';
  anchor=el;
  build();
  const r=el.getBoundingClientRect();
  place(popup,r.left,r.bottom+7);
  if(r.bottom+7+popup.offsetHeight>innerHeight-12) popup.style.top=Math.max(8,r.top-popup.offsetHeight-7)+'px';
}
function option(text,action,symbol='',detail='',chosen=false) {
  const b=make('button','','option'+(chosen?' chosen':''));
  if(symbol) {
    const i=make('i'); i.innerHTML=icon(symbol); b.append(i);
  }
  b.append(make('span',text));
  if(detail) b.append(make('code',detail));
  b.onclick=()=>{closePopup();action();};
  popup.append(b);
  return b;
}
const divider=()=>popup.append(make('hr'));
document.addEventListener('pointerdown',e=>{
  hideTip();
  if(!popup.contains(e.target)&&!anchor?.contains(e.target)) closePopup();
});
window.addEventListener('resize',()=>{closePopup();hideTip();});
function modal(title,...children) {
  closePopup(); hideTip(); pause();
  dialog.querySelector('h2').textContent=title;
  $('content').replaceChildren(...children);
  dialog.showModal();
}
$('close').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{
  if(e.target===dialog) {
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close();
  }
});
function promptText(title,initial,submit,apply,{hint='',single=false,extra=null}={}) {
  const form=make('form'),input=make(single?'input':'textarea'),err=make('p','','error');
  const actions=make('div','','actions'),cancel=make('button','Cancel'),save=make('button',submit,'primary');
  if(hint) form.append(make('p',hint));
  if(extra) form.append(extra);
  input.value=initial;
  input.autocomplete='off';
  input.spellcheck=false;
  input.maxLength=single?60:12000;
  input.setAttribute('aria-label',title);
  if(single) input.className='field';
  cancel.type='button';cancel.onclick=()=>dialog.close();
  actions.append(cancel,save);
  form.append(input,err,actions);
  form.onsubmit=e=>{
    e.preventDefault();
    try {apply(input.value.trim());dialog.close();}
    catch(error) {err.textContent=error.message;}
  };
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();form.requestSubmit();}};
  modal(title,form);
  input.focus();input.select();
}
function help() {
  modal('Help');
  $('content').innerHTML=`
    <h3>Build</h3>
    <p>Click a block to add it. Drop it on a section to replace that section, hold Shift while dropping to give it an input, or drop it between two sections. Drag a label to reorder. Click a section to edit, color or group it.</p>
    <h3>Search</h3>
    <p>Type a number, a word or a symbol. Whole expressions work too: <code>2+3*4</code>, <code>5!</code>, <code>max(2,5)</code>, <code>sum [1,2,3]</code>, <code>is 7 prime</code>. Press Return to add the first match, and Return again to run.</p>
    <h3>Read a diagram</h3>
    <p>These are <a href="https://tromp.github.io/cl/diagrams.html" target="_blank" rel="noopener">John Tromp’s lambda diagrams</a>. A horizontal bar introduces an input. Each vertical line hanging from it is a use of that input. A low link gives the piece on its right to the piece on its left.</p>
    <h3>Write your own</h3>
    <p>Use <code>λ</code> or <code>\\</code>, lowercase letters for inputs and uppercase names for blocks, as in <code>λx.ADD x 1</code>. Application goes left to right. Parentheses group.</p>
    <h3>Limits</h3>
    <p>Some terms never finish, so evaluation pauses once at 1,000,000 steps. Press Play to go on from there. Anything repeated more than 16 times is drawn as one block with its count, such as ×1000. That block is this editor’s own addition to Tromp’s notation. The arithmetic stays exact.</p>
    <h3>Keys</h3>
    <p><kbd>⌘K</kbd> Search &nbsp; <kbd>Space</kbd> Play &nbsp; <kbd>←</kbd> <kbd>→</kbd> Step &nbsp; <kbd>Return</kbd> Result &nbsp; <kbd>R</kbd> Rewind</p>
    <p><kbd>E</kbd> Expression &nbsp; <kbd>C</kbd> Colors &nbsp; <kbd>H</kbd> Pan &nbsp; <kbd>0</kbd> Fit &nbsp; <kbd>F</kbd> Focus</p>`;
}

const asAtom=term=>/^(?:[a-z]'*|[A-Z_]+|\d+)$/.test(term)?term:'('+term+')';
function source(parts=doc.parts) {
  return parts.map(({term})=>parts.length===1?term:asAtom(term)).join(' ');
}
function partsFrom(source,old=[]) {
  return engine.parse(source).pieces.map((term,i)=>({term,color:old[i]?.color||swatches[i%swatches.length]}));
}
function sample([title,source]) {return {title,parts:partsFrom(source)};}
function validate(next) {
  if(typeof next?.title!=='string'||!Array.isArray(next.parts)||next.parts.length>256) throw Error('Use up to 256 sections in a diagram.');
  if(next.parts.some(p=>typeof p?.term!=='string'||!/^#[\da-f]{6}$/i.test(p.color))) throw Error('Invalid diagram file.');
  const m=engine.machine(next.parts.map(p=>p.term),order),f=m.frame();
  if(f.size) f.meaning=m.meaning();
  return f;
}
function save() {
  try {localStorage.setItem(storageKey,JSON.stringify({doc:tutorial?.home||doc,custom,open,visited:true,speed,adaptive}));}
  catch {notify('Local saving is unavailable. Use Export to save a copy.');}
}
function start(next,remember=true) {
  const initial=validate(next);
  if(doc && remember) {
    undo.push(doc);
    if(undo.length>100) undo.shift();
    redo.length=0;
  }
  pause();closePopup();hideTip();limit=patience;
  worker?.terminate();worker=null;
  doc=next;
  $('title').textContent=doc.title;
  document.title=doc.title+' · Lambda';
  $('undo').disabled=!undo.length;
  $('redo').disabled=!redo.length;
  diagram.fit();
  showFrame(initial);
  lookAhead();controls();
  nextUp();
  save();
  tutorial?.tick();
}
function change(parts) {start({...doc,parts});}
function changeHistory(from,to) {
  if(!from.length) return;
  to.push(doc);
  start(from.pop(),false);
}
$('undo').onclick=()=>changeHistory(undo,redo);
$('redo').onclick=()=>changeHistory(redo,undo);
function clear() {start({title:'Untitled',parts:[]});}
function editExpression() {
  const extra=make('div');
  if(frame.index) {
    extra.append(make('h3','Current term · Step '+frame.index),make('pre',frame.formula.map(f=>f.str).join('')),make('h3','Starting expression'));
  }
  promptText('Edit expression',source(),'Apply',text=>{
    const parts=partsFrom(text,doc.parts);
    change(parts);
  },{extra,hint:'Use block names, numbers, parentheses and λ or \\. Try ADD 2 (MUL 3 4).'});
}
$('formula').onclick=editExpression;
$('document').onclick=()=>menu($('document'),()=>{
  option('New diagram',clear,'plus');
  option('Rename',()=>promptText('Diagram name',doc.title,'Rename',title=>start({...doc,title:title||'Untitled'}),{single:true}),'edit');
  option('Edit expression',editExpression,'code');
  if(frame.size) option('Section colors',()=>setTimeout(colors),'palette');
  divider();
  option('Open file',()=>$('open-file').click(),'file');
  if(frame.size) {
    option('Save file',()=>download(JSON.stringify(doc,null,2),'json','application/json'),'download');
    option('Save as SVG',()=>download(vector(frame,diagram.color,3,canvasColor()),'svg','image/svg+xml'),'download');
    option('Save as PNG',exportPng,'download');
    option('Copy expression',async()=>{
      try {await navigator.clipboard.writeText(source());notify('Expression copied');}
      catch {editExpression();}
    },'copy');
  }
});
const canvasColor=()=>getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim();
const systemDark=matchMedia('(prefers-color-scheme:dark)');
const isDark=()=>(document.documentElement.dataset.theme||(systemDark.matches?'dark':'light'))==='dark';
// Everything changes color at once. Buttons would otherwise fade on their
// own, and could be seen stuck halfway between the two themes.
function repaint() {
  const root=document.documentElement;
  root.classList.add('switching');
  diagram.theme(!isDark());
  void root.offsetWidth;
  getComputedStyle($('more')).backgroundColor;
  root.classList.remove('switching');
}
function setTheme(choice) {
  document.documentElement.classList.add('switching');
  if(choice) document.documentElement.dataset.theme=choice;
  else delete document.documentElement.dataset.theme;
  try {choice?localStorage.setItem('lambda.theme',choice):localStorage.removeItem('lambda.theme');} catch {}
  repaint();
}
systemDark.addEventListener('change',repaint);
$('more').onclick=()=>menu($('more'),()=>{
  const chosen=document.documentElement.dataset.theme||'';
  if(mobile.matches) {
    option('Undo',()=>$('undo').click(),'undo').disabled=!undo.length;
    option('Redo',()=>$('redo').click(),'redo').disabled=!redo.length;
    divider();
  }
  popup.append(make('h3','Appearance'));
  for(const [name,value] of [['Automatic',''],['Light','light'],['Dark','dark']]) option(name,()=>setTheme(value),chosen===value?'check':'moon','',chosen===value);
  divider();
  option('Focus mode',focusMode,'expand','F');
  option('Help',help,'help','?');
});
$('examples').onclick=()=>menu($('examples'),()=>{
  for(const example of samples) option(example[0],()=>start(sample(example)),'',example[1]);
});
$('open-file').onchange=async e=>{
  const file=e.target.files[0];
  if(!file) return;
  try {
    if(file.size>1000000) throw Error();
    start(JSON.parse(await file.text()));
  } catch {notify('Choose a valid Lambda diagram JSON file.');}
  e.target.value='';
};
function download(data,ext,type) {
  const link=make('a');
  link.download=(doc.title.replace(/[^\w-]+/g,'-')||'lambda')+'.'+ext;
  link.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),15000);
}
function exportPng() {
  const canvas=make('canvas'),ctx=canvas.getContext('2d');
  const u=3000/Math.max(frame.width+6,frame.height+6);
  canvas.width=Math.ceil((frame.width+6)*u);
  canvas.height=Math.ceil((frame.height+6)*u);
  ctx.fillStyle=canvasColor();ctx.fillRect(0,0,canvas.width,canvas.height);
  for(const {s,x,y,w,h,text} of frame.lines) {
    ctx.fillStyle=diagram.color(s);
    drawStroke(ctx,(x+3)*u,(y+3)*u,w*u,h*u,text,canvasColor());
  }
  canvas.toBlob(blob=>download(blob,'png','image/png'));
}
// Reduction happens off the UI thread. Sending one frame at a time also
// keeps instant evaluation from queuing thousands of intermediate layouts.
function reductionWorker() {
  const engine=Lambda();
  let machine;
  self.onmessage=({data})=>{
    try {
      if(data.plan) return self.postMessage(engine.plan(data.plan,data.order));
      if(data.terms) machine=engine.machine(data.terms,data.order);
      // Long evaluations report back often, so they can be stopped.
      const there=machine.seek(data.to,data.patient?300:2500);
      if(data.patient&&!there) return self.postMessage({progress:machine.at()});
      const frame=machine.frame();
      frame.meaning=machine.meaning();
      self.postMessage(frame);
    } catch(error) {self.postMessage({error:error.message});}
  };
}
const workerURL=URL.createObjectURL(new Blob([Lambda.toString(),'\n(',reductionWorker.toString(),')();'],{type:'text/javascript'}));
// ---- Looking ahead
// The shortest time between two pictures.
const tick=34;
let plan=null,planner,planTimer,due=0;
function lookAhead() {
  clearTimeout(planTimer);planner?.terminate();planner=plan=null;
  if(!doc.parts.length||frame.normal) return;
  const terms=doc.parts.map(p=>p.term);
  // A short wait keeps quick edits from starting work that is thrown away.
  planTimer=setTimeout(()=>{
    planner=new Worker(workerURL);
    planner.onmessage=({data})=>{
      planner.terminate();planner=null;
      if(data.error) return;
      plan=data;controls();
    };
    planner.postMessage({plan:terms,order});
  },120);
}
// Milliseconds of playback left after a step. "auto" follows the adaptive
// pace and "plain" is a fixed 1×.
function remainingTime(index,kind) {
  const {marks}=plan,total=marks.at(-1)[kind];
  let i=marks.findIndex(m=>m.index>=index);
  if(i<0) return 0;
  const b=marks[i],a=marks[i-1]||b,part=b.index===a.index?1:(index-a.index)/(b.index-a.index);
  const per=matchMedia('(prefers-reduced-motion: reduce)').matches?700:slide+rest;
  return Math.max(0,total-a[kind]-(b[kind]-a[kind])*part)*per;
}
// The slider sets the pace. Adaptive can only shorten a step from there. Both
// read off one clock: how far into the run a step is, in full-length steps.
function clock() {
  if(!plan||plan.end==='endless'||!plan.steps) return {at:i=>i,find:v=>v};
  const kind=adaptive?'auto':'plain',{marks}=plan,last=marks.at(-1),usual=last[kind]/last.index;
  const between=(from,to,v)=>{
    const n=marks.findIndex(m=>m[from]>=v);
    if(n<0) return last[to]+(v-last[from])*(from==='index'?usual:1/usual);
    if(!n) return 0;
    const a=marks[n-1],b=marks[n];
    return a[to]+(b[to]-a[to])*(v-a[from])/(b[from]-a[from]);
  };
  return {at:i=>between('index',kind,i),find:v=>between(kind,'index',v)};
}
const passed=(from,to)=>{const c=clock();return (c.at(to)-c.at(from))*(slide+rest)/speed;};
// When steps come faster than the screen can show them, playback jumps over
// some. Larger jumps make up for falling behind.
function strideFrom(index,late=0) {
  const c=clock(),jump=ms=>Math.max(1,Math.floor(c.find(c.at(index)+ms*speed/(slide+rest)))-index);
  const usual=jump(tick);
  if(usual===1&&late<tick) return 1;
  const stride=jump(tick+late);
  // Shorter jumps near a known end let the last steps be seen.
  return plan?.end==='done'?Math.min(stride,Math.max(late>150?usual:1,Math.floor((plan.steps-index)/8))):stride;
}
function duration(ms) {
  const s=Math.round(ms/1000);
  if(s<1) return 'under 1 s';
  if(s<60) return s+' s';
  if(s<3600) return Math.floor(s/60)+' min'+(s%60?' '+s%60+' s':'');
  const h=Math.floor(s/3600),m=Math.round(s%3600/60);
  if(h>=48) return Math.round(h/24).toLocaleString('en-US')+' days';
  return h+' h'+(m&&h<10?' '+m+' min':'');
}
function timeAt(rate,boosted=false) {
  if(!plan) return '';
  if(plan.end==='endless') return 'never ends';
  const ms=remainingTime(frame.index,boosted?'auto':'plain')/rate;
  return (plan.end==='done'?'':'over ')+duration(ms);
}
function describeRun(empty,done,index) {
  const count=n=>n.toLocaleString('en-US')+(n===1?' step':' steps');
  if(empty||done||!plan) return ['',index||done?count(index):'Counting steps'];
  if(plan.end==='endless') return ['',index?'Step '+index.toLocaleString('en-US')+', never ends':'Never finishes'];
  const n=x=>x.toLocaleString('en-US'),open=plan.end!=='done';
  if(open&&index>=plan.steps) return ['Step '+n(index),playing?'Still going':'No end in sight'];
  const title=!index?(open?'over ':'')+count(plan.steps):
    plan.steps<10000?'Step '+n(index)+' of '+n(plan.steps)+(open?'+':''):n(index)+' of '+n(plan.steps)+(open?'+':'');
  if(playing) {
    const left=remainingTime(index,adaptive?'auto':'plain')/speed;
    return [title,(plan.end==='done'?'':'over ')+duration(left)+' left'];
  }
  return [title,timeAt(1)+(index?' left':'')+' at 1×'];
}
function controls() {
  const empty=!frame?.size, done=frame?.normal, index=frame?.index||0;
  const active=playing||busy;
  $('back').disabled=!index||busy;
  $('reset').disabled=!index&&!busy;
  $('next').disabled=empty||done||busy;
  $('play').disabled=empty||(done&&!index);
  $('instant').disabled=done||empty||busy;
  const action=active?'Pause':done?'Replay':'Play';
  $('play').innerHTML=icon(active?'pause':'play');
  $('play').setAttribute('aria-label',action);
  $('play').dataset.tip=action+' · Space';
  const [heading,detail]=describeRun(empty,done,index);
  $('state').textContent=heading||(empty?'Empty':busy&&!playing?'Evaluating':playing?'Playing':done&&index?'Finished':index?'Paused':'Ready');
  $('steps').textContent=detail;
  refreshSpeed?.();
  $('transport').hidden=empty;
}
function showFrame(next,ms=0) {
  frame=next;
  diagram.display(frame,doc.parts,ms);
  showMeaning(diagram.moving()?ms*.8:0);
  controls();
  tutorial?.tick();
}
// Every finished term gets a value and a sentence, whatever it turned into.
function showMeaning(delay) {
  const el=$('meaning'),m=frame.meaning;
  el.hidden=!m;
  el.classList.remove('in');
  if(!m) return;
  const [value,,]=el.children,[title,text]=el.children[1].children;
  value.textContent=m.value;
  value.className=m.value.length>12?'long':'';
  title.textContent=m.title;
  text.textContent=m.why||m.text;
  el.setAttribute('aria-label','Result: '+m.value+'. '+m.title+'. Show details');
  void el.offsetWidth;
  el.style.animationDelay=delay+'ms';
  el.classList.add('in');
}
$('meaning').onclick=()=>menu($('meaning'),()=>{
  const m=frame.meaning;
  popup.className='detail';
  popup.append(make('h3',m.title),make('p',m.text));
  if(m.why) popup.append(make('h3','Why'),make('p',m.why));
  if(m.table) {
    popup.append(make('h3','What it does'));
    const table=make('table'),head=make('tr');
    head.append(...m.columns.map((c,i)=>make('th',m.columns.length>1?'Input '+(i+1):'Input')),make('th','Result'));
    table.append(head);
    for(const [inputs,out] of m.table) {
      const row=make('tr');
      row.append(...inputs.split(' ').map(x=>make('td',x)),make('td',out));
      table.append(row);
    }
    popup.append(table);
  }
  if(m.exact) popup.append(make('h3','Every digit'),make('pre',m.exact));
  popup.append(make('h3','Written out'),make('pre',m.readable));
});
function pause() {
  clearTimeout(timer);clearTimeout(stopping);
  playing=false;stopping=0;
  if(busy) {worker?.terminate();worker=null;busy=false;}
  if(frame) controls();
}
// Lets the step in progress arrive first. Ending the worker would mean
// working the whole way back from the start.
function settle() {
  if(!busy||stopping) return pause();
  clearTimeout(timer);
  playing=false;
  stopping=setTimeout(pause,3000);
  controls();
}
function seek(to,animate=true) {
  if(busy||!frame.size) return;
  hideTip();diagram.highlightPart();
  const fresh=!worker,from=frame.index;
  // Playback takes whatever is ready. Anything else waits for its step.
  const patient=!playing;
  if(playing) to=Math.min(to,Math.max(limit,from+1));
  if(fresh) worker=new Worker(workerURL);
  busy=true;controls();
  const failed=msg=>{
    pause();
    notify(msg||'Could not evaluate this expression.');
  };
  worker.onerror=()=>failed('The reduction worker could not start.');
  worker.onmessage=({data})=>{
    if(data.error) return failed(data.error);
    if(data.progress!==undefined) {
      if(stopping) return worker.postMessage({to:data.progress,order});
      if(data.progress>from) $('steps').textContent='Working, step '+data.progress.toLocaleString('en-US');
      return worker.postMessage({to,order,patient});
    }
    busy=false;
    clearTimeout(stopping);stopping=0;
    if(data.normal) playing=false;
    else if(data.index>=limit&&(playing||to>=limit)) {
      playing=false;
      notify('Paused after '+data.index.toLocaleString('en-US')+' steps. It may never finish. Press Play to keep going.');
    }
    let share=1;
    if(animate&&adaptive) {
      share=engine.pace(frame,data);
      // A step taken by hand is meant to be seen.
      if(!playing) share=Math.max(share,.4);
    }
    const jumped=data.index-frame.index,elapsed=passed(frame.index,data.index),rate=speed;
    const ms=animate?slide*share/rate:0;
    showFrame(data,ms<tick?0:ms);
    if(playing) {
      const wait=jumped>1?elapsed:(diagram.moving()||ms&&ms<tick?slide+rest:700)*share/rate;
      // Counting from when the last step was due keeps the time spent on
      // drawing from adding up.
      const now=performance.now();
      due=Math.max(due+wait,now-2000);
      const stride=strideFrom(frame.index,Math.max(0,now-due));
      timer=setTimeout(()=>seek(frame.index+stride,stride===1),Math.max(0,due-now));
    }
  };
  worker.postMessage({to,terms:fresh?doc.parts.map(p=>p.term):undefined,order,patient});
}
function play() {
  if(playing||busy) return settle();
  if(!frame.size || (frame.normal&&!frame.index)) return;
  if(!frame.normal&&frame.index>=limit) limit=Infinity;
  playing=true;due=performance.now();
  seek(frame.normal?0:frame.index+1,!frame.normal);
}
$('play').onclick=play;
$('next').onclick=()=>{pause();seek(frame.index+1);};
$('back').onclick=()=>{pause();seek(Math.max(0,frame.index-1));};
$('reset').onclick=()=>{pause();seek(0,false);};
function finish() {
  pause();
  if(frame.index>=limit||limit===Infinity) limit=frame.index+patience;
  seek(limit,false);
}
$('instant').onclick=finish;
const speeds=[.25,.5,1,2,4,8,16,32,64,128,256,512,1024,2048,4096,8192];
function setSpeed(value,boost=adaptive) {
  speed=value;
  adaptive=boost;
  $('speed').replaceChildren(make('span',value+'×'),...(boost?[make('small','Auto')]:[]));
  $('speed').setAttribute('aria-label','Speed '+value+'×'+(boost?', adaptive':''));
}
let refreshSpeed=null;
$('speed').onclick=()=>menu($('speed'),()=>{
  popup.className='pace';
  const head=make('div','','row'),value=make('b'),time=make('span'),slider=make('input'),ends=make('div','','row ends');
  head.append(make('h3','Speed'),value);
  Object.assign(slider,{type:'range',min:0,max:speeds.length-1,step:1,value:speeds.indexOf(speed)});
  slider.setAttribute('aria-label','Speed');
  ends.append(make('span',speeds[0]+'×'),time,make('span',speeds.at(-1)+'×'));
  const toggle=make('button','','switch-row'),text=make('span'),note=make('small'),knob=make('i');
  toggle.setAttribute('role','switch');
  text.append(make('strong','Adaptive'),note);
  toggle.append(text,knob);
  refreshSpeed=()=>{
    value.textContent=speed+'×';
    time.textContent=timeAt(speed,adaptive);
    slider.setAttribute('aria-valuetext',speed+' times');
    slider.style.setProperty('--fill',slider.value/(speeds.length-1)*100+'%');
    toggle.setAttribute('aria-checked',String(adaptive));
    note.textContent='Rushes through small changes in large diagrams. Never slower than '+speed+'×.';
  };
  const apply=(s,a)=>{setSpeed(s,a);save();controls();};
  slider.oninput=()=>apply(speeds[slider.value],adaptive);
  toggle.onclick=()=>apply(speed,!adaptive);
  popup.append(head,slider,ends,toggle);
  divider();
  for(const [key,name] of [['normal','Normal order'],['applicative','Applicative order']]) {
    option(name,()=>{
      if(order!==key) {order=key;start(doc,false);}
    },'','',order===key);
  }
  refreshSpeed();
});

function describe(term) {
  if(engine.library[term]) return engine.library[term];
  if(/^\d+$/.test(term)) return ['', 'Number. Applies a function '+(term==='1'?'once.':term+' times.')];
  return [term,'Your own expression'];
}
function needs(term) {
  if(!engine.library[term]) return '';
  const {inputs,output}=engine.signature(term),name=t=>engine.typeNames[t]||t;
  return inputs.length?inputs.map(name).join(', ')+' → '+name(output):'';
}
function setColor(i,color) {
  if(doc.parts[i].color===color) return;
  undo.push(doc); if(undo.length>100) undo.shift();
  redo.length=0;
  doc={...doc,parts:doc.parts.map((p,j)=>i===j?{...p,color}:p)};
  $('undo').disabled=false;$('redo').disabled=true;
  diagram.display(frame,doc.parts);
  save();
}
function sectionMenu(i,el,x,y) {
  if(!doc.parts[i]) return;
  pause();
  const {term,color}=doc.parts[i];
  const build=()=>{
    popup.append(make('h3',term),make('p',describe(term)[1]+(needs(term)?' '+needs(term):'')));
    const palette=make('div','','swatches');
    const apply=c=>{setColor(i,c);closePopup();};
    for(const c of swatches) {
      const b=make('button','','swatch'+(c===color?' selected':''));
      b.style.setProperty('--color',diagram.tone(c));
      b.setAttribute('aria-label','Set color '+c);
      b.onclick=()=>apply(c);
      palette.append(b);
    }
    const picker=make('label','','picker'),input=make('input');
    input.type='color';input.value=color;input.setAttribute('aria-label','Custom section color');
    input.onchange=()=>apply(input.value);
    picker.append(input);palette.append(picker);
    popup.append(palette);
    divider();
    option('Edit section',()=>promptText('Edit section',term,'Apply',value=>{
      const parts=doc.parts.slice();
      parts[i]={term:value,color};
      change(parts);
    },{hint:'A section can contain a number, a named block or a whole expression.'}),'edit');
    const split=engine.parse(term).pieces;
    if(i+1<doc.parts.length) option('Group with next',()=>{
      const parts=doc.parts.slice();
      const combined=(split.length>1?term:asAtom(term))+' '+asAtom(parts[i+1].term);
      parts.splice(i,2,{term:combined,color});
      try {change(parts);} catch(error) {notify(error.message);}
    },'blocks');
    if(split.length>1) option('Ungroup',()=>{
      const parts=doc.parts.slice();
      const expanded=split.map((text,j)=>({term:text,color:j?swatches[(i+j)%swatches.length]:color}));
      parts.splice(i,1,...expanded);
      try {change(parts);} catch(error) {notify(error.message);}
    },'blocks');
    option('Duplicate',()=>insert(term,{index:i+1}),'copy');
    option('Remove',()=>change(doc.parts.filter((_,j)=>i!==j)),'trash');
    diagram.highlightPart(i);
  };
  if(el) menu(el,build);
  else {hideTip();popup.replaceChildren();build();place(popup,x+5,y+5);}
}
const colors=()=>menu($('document'),()=>{
  popup.append(make('h3','Section colors'));
  doc.parts.forEach(({term,color},i)=>{
    const b=make('button','','color-row'),dot=make('b');
    dot.style.background=diagram.tone(color);
    b.append(make('span',term),dot);
    b.onpointerenter=()=>diagram.highlightPart(i);
    b.onpointerleave=()=>diagram.highlightPart();
    b.onclick=()=>{closePopup();setTimeout(()=>sectionMenu(i,$('document')));};
    popup.append(b);
  });
});
function insert(term,place={index:doc.parts.length},from=-1,nest=false) {
  const parts=doc.parts.slice();
  let {index,replace}=place;
  if(from>=0) {
    const [piece]=parts.splice(from,1);
    if(index>from) index--;
    if(index===from) return;
    parts.splice(index,0,piece);
  } else if(replace) {
    const name=nest?asAtom(parts[index].term)+' '+asAtom(term):term;
    parts[index]={...parts[index],term:name};
  } else {
    const color=swatches.find(c=>!parts.some(p=>p.color===c))||swatches[index%swatches.length];
    parts.splice(index,0,{term,color});
  }
  try {change(parts);document.body.classList.remove('open');}
  catch(error) {notify(error.message);}
}
function number() {
  const digits=$('number').value.trim();
  if(!/^\d+$/.test(digits)) {
    notify('Enter a natural number such as 0, 3 or 42.');
    $('number').focus();
    return null;
  }
  return String(BigInt(digits));
}
$('generate').onsubmit=e=>{e.preventDefault();const n=number();if(n) insert(n);};
$('number').onkeydown=e=>{
  if(['ArrowUp','ArrowDown'].includes(e.key)) {
    e.preventDefault();
    const n=BigInt(number()||0)+(e.key==='ArrowUp'?1n:-1n);
    $('number').value=String(n<0n?0n:n);
  }
};
function thumbnail(term) {
  try {
    const f=engine.machine([term]).frame();
    // Large blocks would shrink to a gray square, so show their outline only.
    if(f.lines.length>260) return vector({...f,lines:f.lines.filter(l=>l.w>f.width*.12||l.h>f.height*.16)},()=>'currentColor');
    return vector(f,()=>'currentColor');
  } catch {return icon('blocks');}
}
function tileFor(term,description,definition,isCustom) {
  const tile=make('button','','tile');
  tile.innerHTML=thumbnail(term);
  tile.append(make('span',term));
  tile.dataset.term=term;
  tile.setAttribute('aria-label',term+'. '+description);
  tile.onclick=()=>insert(term);
  tile.onpointerenter=e=>{
    if(e.pointerType!=='mouse') return;
    hideTip();
    tipTimer=setTimeout(()=>{
      const r=tile.getBoundingClientRect();
      tooltip(r.right-3,r.top-20,term,description,needs(term)||definition);
    },380);
  };
  tile.onpointerleave=hideTip;
  if(isCustom) tile.oncontextmenu=e=>{
    e.preventDefault();
    menu(tile,()=>option('Delete block',()=>{
      custom=custom.filter(c=>c!==term);save();buildLibrary();
    },'trash'));
  };
  return tile;
}
function buildLibrary() {
  const entries=Object.entries(engine.groups);
  if(custom.length) entries.unshift(['My blocks',null]);
  $('groups').replaceChildren(...entries.map(([category,blocks])=>{
    const section=make('section'),button=make('button','','group'),tiles=make('div','','tiles');
    const names=blocks?Object.keys(blocks):custom,caret=make('i');
    caret.innerHTML=icon('down');
    button.append(caret,make('span',category),make('small',names.length));
    // Thumbnails are drawn when a group first opens.
    const show=expanded=>{
      button.setAttribute('aria-expanded',String(expanded));
      if(expanded&&!tiles.childElementCount) for(const term of names) {
        const [definition,description]=describe(term);
        tiles.append(tileFor(term,description,definition,!blocks));
      }
    };
    button.onclick=()=>{
      const expanded=button.getAttribute('aria-expanded')!=='true';
      show(expanded);
      if(blocks) open=expanded?[...open,category]:open.filter(x=>x!==category);
      save();
    };
    show(!blocks||open.includes(category));
    section.append(button,tiles);
    return section;
  }));
}

// ---- Smart search
let found=[],chosen=0;
// A complete diagram plus a complete expression would not mean anything
// together, so a whole expression starts fresh unless it is still needed.
function addTerm(term,whole=false) {
  const terms=doc.parts.map(p=>p.term);
  if(whole&&terms.length&&!finder.expects(terms)) {
    start({title:term.slice(0,60),parts:partsFrom(term)});
    notify('Started a new diagram. Undo brings the last one back.');
  } else if(whole&&!terms.length) change(partsFrom(term));
  else insert(term);
}
function searchExtras() {
  return [
    {kind:'action',title:'Learn lambda calculus',words:'tutorial lesson help teach how guide start',detail:'Watch, try and solve puzzles',symbol:'learn',run:()=>tutorial.begin()},
    {kind:'action',title:'New diagram',words:'clear reset erase delete blank empty',detail:'Start with an empty canvas',symbol:'plus',run:clear},
    ...samples.map(([title,term])=>({kind:'example',title,words:'example demo',detail:term,symbol:'blocks',run:()=>start(sample([title,term]))}))
  ];
}
function runSearch() {
  const query=$('search').value.trim();
  $('results').hidden=!query;
  $('library').hidden=!!query;
  $('search').setAttribute('aria-expanded',String(!!query));
  $('search').removeAttribute('aria-activedescendant');
  found=[];chosen=0;
  if(query) {
    found=finder.suggest(query,{terms:doc.parts.map(p=>p.term),extras:searchExtras(),custom});
    const complete=doc.parts.length&&!finder.expects(doc.parts.map(p=>p.term));
    const rows=found.map((item,i)=>{
      const row=make('button','','result'),thumb=make('span','','thumb'),text=make('span');
      if(item.kind==='number') thumb.innerHTML=thumbnail(item.term);
      else if(item.symbol) thumb.innerHTML=icon(item.symbol);
      else if(item.kind==='expression') thumb.innerHTML=thumbnail(finder.atom(item.term));
      else thumb.innerHTML=thumbnail(item.term);
      const detail=item.kind==='expression'&&complete&&item.score>100?'Starts a new diagram':item.detail;
      text.append(make('strong',item.title));
      if(detail) text.append(make('small',detail));
      row.append(thumb,text,item.value?make('b','= '+item.value):make('kbd','⏎'));
      row.id='result-'+i;row.setAttribute('role','option');
      if(item.term) row.dataset.term=item.term;
      row.onclick=()=>choose(item);
      row.onpointermove=()=>{if(chosen!==i) {chosen=i;markChosen(false);}};
      return row;
    });
    if(!rows.length) rows.push(make('p','No match. Try a number, a word like “plus”, or an expression like 2+3.'));
    $('results').replaceChildren(...rows);
    $('results').scrollTop=0;
    markChosen(false);
  }
}
function markChosen(scroll=true) {
  [...$('results').querySelectorAll('.result')].forEach((row,i)=>{
    row.setAttribute('aria-selected',String(i===chosen));
    if(i===chosen) {
      $('search').setAttribute('aria-activedescendant',row.id);
      if(scroll) row.scrollIntoView({block:'nearest'});
    }
  });
}
function choose(item) {
  const keep=!mobile.matches;
  $('search').value='';
  if(item.run) item.run();
  else try {addTerm(item.term,item.kind==='expression'&&item.score>100);} catch(error) {notify(error.message);}
  runSearch();
  if(keep&&!item.run) $('search').focus();
}
$('search').oninput=runSearch;
$('search').onkeydown=e=>{
  if((e.key==='ArrowDown'||e.key==='ArrowUp')&&found.length) {
    e.preventDefault();
    chosen=(chosen+(e.key==='ArrowDown'?1:-1)+found.length)%found.length;
    markChosen();
  } else if(e.key==='Enter'&&!e.isComposing) {
    e.preventDefault();
    if(found[chosen]) choose(found[chosen]);
    else if(!$('search').value.trim()) {$('search').blur();play();}
  } else if(e.key==='Escape') {
    if($('search').value) {$('search').value='';runSearch();}
    else $('search').blur();
  }
};
function chips(el,options) {
  el.replaceChildren(...options.map(term=>{
    const chip=make('button',term);
    chip.onclick=()=>addTerm(term);
    return chip;
  }));
}
function nextUp() {
  const wants=finder.expects(doc.parts.map(p=>p.term));
  $('next-up').hidden=!wants;
  chips($('empty').querySelector('.chips'),finder.expects([]).options);
  if(!wants) return;
  const line=$('next-up').firstElementChild;
  line.replaceChildren();
  if(wants.type==='start') line.append('Start with');
  else {
    const name=engine.typeNames[wants.type];
    line.append(make('b',wants.head),wants.left===1?' needs one more ':' needs '+wants.left+' more inputs. Next, a ',name);
  }
  chips($('next-up').lastElementChild,wants.options);
}
$('custom').onclick=()=>promptText('New block','λx.x','Save block',term=>{
  engine.parse(term);
  if(term.length>512||custom.length>=40) throw Error('You can save up to 40 blocks of 512 characters each.');
  custom=[term,...custom.filter(c=>c!==term)];
  $('search').value='';runSearch();
  buildLibrary();save();
},{hint:'Save an expression to use again. Right-click a saved block to delete it.'});

function openSearch() {
  if(document.body.classList.contains('focus')) focusMode();
  closePopup();toggleLibrary(true);
  $('search').focus();$('search').select();
}
function toggleLibrary(show) {
  document.body.classList.toggle('open',show&&mobile.matches);
  document.body.classList.toggle('closed',!show&&!mobile.matches);
}
$('show').onclick=()=>toggleLibrary(true);
$('collapse').onclick=$('scrim').onclick=()=>toggleLibrary(false);
mobile.onchange=()=>toggleLibrary(!mobile.matches);
function focusMode() {
  document.body.classList.remove('open');
  document.body.classList.toggle('focus');
  diagram.fit();
}
function tool(pan) {
  panMode=pan;
  $('pan').setAttribute('aria-pressed',String(pan));
  $('canvas').style.cursor=pan?'grab':'default';
}
$('pan').onclick=()=>tool(!panMode);
$('in').onclick=()=>diagram.zoomBy(1.25);
$('out').onclick=()=>diagram.zoomBy(.8);
$('percent').onclick=()=>diagram.fit();
$('canvas').addEventListener('wheel',e=>{
  e.preventDefault();hideTip();closePopup();
  const p=diagram.point(e.clientX,e.clientY);
  diagram.zoomBy(Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*(e.ctrlKey?.009:.002)),p.px,p.py);
},{passive:false});

function startDrag(e,term,from=-1) {
  if(!term) return;
  drag={x:e.clientX,y:e.clientY,term,from,id:e.pointerId,started:false};
}
document.querySelector('aside').addEventListener('pointerdown',e=>{
  if(e.button) return;
  const tile=e.target.closest('.tile,.result[data-term]');
  if(tile) startDrag(e,tile.dataset.term);
  if(e.target.closest('#number-grip')) startDrag(e,number());
});
$('labels').addEventListener('pointerdown',e=>{
  if(e.button || !e.target.dataset.part) return;
  const i=Number(e.target.dataset.part);
  startDrag(e,doc.parts[i].term,i);
});
$('labels').onclick=e=>{
  if(e.target.dataset.part) sectionMenu(Number(e.target.dataset.part),e.target);
};
$('labels').onpointerover=e=>{
  if(!e.target.dataset.part||e.pointerType!=='mouse') return;
  const i=Number(e.target.dataset.part),term=doc.parts[i].term;
  diagram.highlightPart(i);
  const [code,desc]=describe(term);
  tooltip(e.clientX,e.clientY,term,desc,code);
};
$('labels').onpointerout=()=>{diagram.highlightPart();hideTip();};
const canvas=$('canvas'),pointers=new Map();
function pinch() {
  const [a,b]=pointers.values();
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};
}
canvas.onpointerdown=e=>{
  if(e.button===2||drag) return;
  const x=e.clientX,y=e.clientY;
  const hit=diagram.hit(x,y);
  if(hit && hit.s>=0 && !frame.index && !panMode && !e.button && e.pointerType==='mouse') {
    startDrag(e,doc.parts[hit.s].term,hit.s);
    return;
  }
  pointers.set(e.pointerId,{x,y});
  canvas.setPointerCapture(e.pointerId);
  activeGesture=pointers.size>1?{pinch:pinch(),moved:true}:{x,y,hit,pan:panMode||e.button===1};
  canvas.style.cursor='grabbing';
};
canvas.onpointermove=e=>{
  if(drag) return;
  const x=e.clientX,y=e.clientY;
  if(pointers.has(e.pointerId)&&activeGesture) {
    pointers.set(e.pointerId,{x,y});
    const g=activeGesture;
    if(pointers.size>=2) {
      const p=pinch(),a=g.pinch;
      const center=diagram.point(p.x,p.y);
      if(a?.d && p.d) {
        diagram.move(p.x-a.x,p.y-a.y);
        diagram.zoomBy(p.d/a.d,center.px,center.py);
      }
      g.pinch=p;
    } else if(g.moved||Math.hypot(x-g.x,y-g.y)>4) {
      diagram.move(x-g.x,y-g.y);g.x=x;g.y=y;g.moved=true;
    }
    return;
  }
  if(panMode||e.pointerType==='touch') return;
  const hit=diagram.hit(x,y);
  if(!hit || playing || !popup.hidden) {
    canvas.style.cursor='default';
    if(popup.hidden) diagram.highlightPart();
    hideTip();return;
  }
  const part=doc.parts[hit.s];
  canvas.style.cursor=part?'pointer':'default';
  diagram.highlightPart(hit.s,hit.binder);
  tooltip(x,y,part?.term||'Application',hit.label,part?describe(part.term)[0]:'Connect the left function to its argument.');
};
canvas.onpointerleave=()=>{hideTip();if(popup.hidden) diagram.highlightPart();};
canvas.oncontextmenu=e=>{
  e.preventDefault();
  const hit=diagram.hit(e.clientX,e.clientY);
  if(hit?.s>=0) sectionMenu(hit.s,null,e.clientX,e.clientY);
};
function endGesture(e) {
  if(!pointers.delete(e.pointerId)||!activeGesture) return;
  if(pointers.size) {
    activeGesture={...pointers.values().next().value,moved:true};
    return;
  }
  const g=activeGesture;activeGesture=null;
  canvas.style.cursor=panMode?'grab':'default';
  if(!g.moved && !g.pan && g.hit?.s>=0 && e.type==='pointerup') sectionMenu(g.hit.s,null,e.clientX,e.clientY);
}
canvas.onpointerup=canvas.onpointercancel=endGesture;
let suppressClick=false;
window.addEventListener('click',e=>{
  if(suppressClick) {e.preventDefault();e.stopImmediatePropagation();suppressClick=false;}
},true);
window.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id) return;
  const x=e.clientX,y=e.clientY;
  if(!drag.started) {
    if(Math.hypot(drag.x-x,drag.y-y)<6) return;
    drag.started=true;hideTip();pause();closePopup();
    document.body.classList.add('dragging');
    $('ghost').textContent=drag.term.slice(0,60);
  }
  place($('ghost'),x+13,y+12);
  const target=diagram.target(x,y,drag.from>=0);
  diagram.previewDrop(target);
  const hint=$('drop-hint');
  hint.hidden=!target;
  if(target) hint.textContent=target.replace?
    (e.shiftKey?'Apply to ':'Replace ')+doc.parts[target.index].term.slice(0,25):
    drag.from>=0?'Move section':target.index===doc.parts.length?'Append block':'Insert block';
});
function endDrag(e) {
  if(!drag || (e && drag.id!==e.pointerId)) return;
  const {started,term,from}=drag;drag=null;
  if(started) {
    suppressClick=true;setTimeout(()=>suppressClick=false,0);
    const target=e && diagram.target(e.clientX,e.clientY,from>=0);
    document.body.classList.remove('dragging');
    $('ghost').hidden=$('drop-hint').hidden=true;
    diagram.previewDrop(null);
    if(e?.type==='pointerup'&&target) insert(term,target,from,e.shiftKey);
  } else if(e?.target===canvas && from>=0 && e.type==='pointerup') sectionMenu(from,null,e.clientX,e.clientY);
}
window.addEventListener('pointerup',endDrag);
window.addEventListener('pointercancel',endDrag);
window.addEventListener('blur',()=>{endDrag();pointers.clear();activeGesture=null;hideTip();});
document.addEventListener('pointerover',e=>{
  const el=e.target.closest('[data-tip]');
  if(!el||el.disabled||e.pointerType!=='mouse') return;
  hideTip();
  if(el.id==='next'&&frame.substitution&&!playing) {
    const {name,argument}=frame.substitution;
    diagram.highlightPart('next');
    tooltip(e.clientX-12,e.clientY+6,'Next step · →','Substitute for '+name+' in the highlighted function.',name+' ← '+argument);
  } else tipTimer=setTimeout(()=>tooltip(e.clientX-12,e.clientY+6,el.dataset.tip),440);
});
document.addEventListener('pointerout',e=>{
  if(e.target.closest('[data-tip]')) hideTip();
  if(e.target.id==='next') diagram.highlightPart();
});
document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!dialog.open) {
    e.preventDefault();openSearch();return;
  }
  if(dialog.open||e.target.matches('input,textarea')||e.altKey) return;
  if(e.metaKey||e.ctrlKey) {
    if(e.key.toLowerCase()==='z') {e.preventDefault();$(e.shiftKey?'redo':'undo').click();}
    return;
  }
  if(e.key==='Escape') {
    if(drag) endDrag();
    else if(!popup.hidden) closePopup();
    else if(document.body.classList.contains('focus')) focusMode();
    else if(mobile.matches) toggleLibrary(false);
    return;
  }
  if(!popup.hidden) return;
  if(e.key==='/'&&!document.body.classList.contains('focus')) {
    e.preventDefault();openSearch();return;
  }
  if(e.key==='Enter'&&e.target.matches('button:focus-visible')) return;
  const click=id=>()=>$(id).click();
  const act={' ':click('play'),arrowleft:click('back'),arrowright:click('next'),enter:click('instant'),r:click('reset'),
    v:()=>tool(false),h:()=>tool(!panMode),f:focusMode,e:editExpression,c:()=>frame.size&&colors(),'?':help,
    '+':click('in'),'=':click('in'),'-':click('out'),0:diagram.fit}[e.key.toLowerCase()];
  if(act) {e.preventDefault();if(!e.repeat||['ArrowLeft','ArrowRight','+','=','-'].includes(e.key)) act();}
});

let saved;
try {
  saved=JSON.parse(localStorage.getItem(storageKey));
  if(saved) {
    validate(saved.doc);
    custom=saved.custom.filter(v=>typeof v==='string'&&v.length<=512&&engine.parse(v).root).slice(0,40);
    if(Array.isArray(saved.open)) open=saved.open.filter(x=>typeof x==='string');
    if(speeds.includes(saved.speed)) setSpeed(saved.speed,saved.adaptive===true);
    visited=true;
  }
} catch {saved=null;}
setSpeed(speed);
buildLibrary();
diagram.theme(!isDark());
start(saved?.doc||sample(samples[0]),false);
tutorial=Tutorial({$,make,icon,diagram,start,partsFrom,insert,clear,seek,play,pause,openSearch,toggleLibrary,mobile,
  undo,redo,finish,setOrder:o=>{order=o;},state:()=>({doc,frame,playing,busy,order})});
$('learn').onclick=()=>tutorial.begin();
if(!visited) tutorial.invite();
