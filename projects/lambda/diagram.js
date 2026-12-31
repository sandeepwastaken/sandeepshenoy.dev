// The same rectangles drive the live canvas, block thumbnails and SVG exports.
function vector(frame, color, padding=0, background='') {
  const {width:w,height:h,lines}=frame;
  const paths=lines.map(r=>`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"${r.text?' rx=".6"':''} fill="${color(r.s)}"/>`+
    (r.text?`<text x="${r.x+r.w/2}" y="${r.y+r.h/2}" dy=".36em" fill="${background||'var(--raised)'}" text-anchor="middle" font-family="ui-rounded,-apple-system,sans-serif" font-weight="700" font-size="${countSize(r)}">${r.text}</text>`:'')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="${-padding} ${-padding} ${w+padding*2} ${h+padding*2}"${background?` style="background:${background}"`:''}>${paths}</svg>`;
}

// The count on a repeat block always fits inside it.
const countSize=({w,h,text})=>Math.min(h*.8,w*.94/(text.length*.62));
function drawStroke(ctx,x,y,w,h,text,ink) {
  if(!text) return ctx.fillRect(x,y,w,h);
  ctx.beginPath();
  ctx.roundRect(x,y,w,h,Math.min(w,h)*.12);
  ctx.fill();
  const size=countSize({w,h,text});
  if(size<1) return;
  ctx.fillStyle=ink;
  ctx.font='700 '+size+'px ui-rounded,-apple-system,sans-serif';
  ctx.textAlign='center';ctx.textBaseline='alphabetic';
  ctx.fillText(text,x+w/2,y+h/2+size*.36);
}
const channels=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
// Faded strokes are painted as solid mixtures with the background. Real
// transparency would show every place where two strokes of one shape overlap.
function mix(hex,base,amount) {
  if(amount>=1) return hex;
  const a=channels(hex),b=channels(base);
  return '#'+a.map((v,i)=>Math.round(b[i]+(v-b[i])*Math.max(0,amount)).toString(16).padStart(2,'0')).join('');
}

function Diagram($) {
  const stage=$('stage'), canvas=$('canvas'), ctx=canvas.getContext('2d');
  const labels=$('labels'), formula=$('formula'), math=formula.firstElementChild;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let width=0,height=0,dpr=1, frame, pieces=[], view, tween, request=0;
  let zoom=1, dx=0,dy=0, highlight=-1, binding=null, drop=null, spotlight=null;
  let light=false,base='#000000',ink='#f5f5f7';
  // Section colors are saved for a dark canvas. On white they need more depth.
  const tone=c=>light?mix(c,'#000000',.8):c;
  const color=i=>pieces[i]?tone(pieces[i].color):ink;
  function theme(isLight) {
    light=isLight;
    const css=getComputedStyle(document.documentElement);
    base=css.getPropertyValue('--canvas').trim();
    ink=css.getPropertyValue('--stroke').trim();
    if(frame) {captions();redraw();}
  }

  function layout(f) {
    const compact=height<520;
    const card=f.meaning?(compact?70:width<660?120:104):0;
    const top=(compact?57:86)+card-(card&&f.index?22:0), bottom=height-(compact?64:width<860?150:126);
    const cy=(top+bottom)/2;
    const unit=Math.max(.001,Math.min(
      (width<660?.84:.72)*width/f.width,
      Math.max(55,bottom-top-(compact?45:105))/f.height,
      24+Math.max(0,20-f.width)*1.3, width/21
    ));
    return {unit,x:(width-f.width*unit)/2,y:cy-f.height*unit/2,w:f.width*unit,h:f.height*unit};
  }
  function position(el,x,y) {
    el.style.left=x+'px';
    el.style.top=y+'px';
  }
  function overlays() {
    if(!frame?.size) return;
    const {x,y,w,h,unit}=view;
    const top=(y-height/2)*zoom+height/2+dy;
    for(const el of labels.children) {
      const span=frame.spans[el.dataset.part];
      const cx=span?(x+(span.x+span.w/2)*unit-width/2)*zoom:0;
      position(el,width/2+dx+cx,top-(height<500?18:32));
      if(span) {
        el.style.maxWidth=Math.max(22,(span.w+1)*unit*zoom)+'px';
        el.style.visibility=(span.w+1)*unit*zoom<19?'hidden':'';
      }
    }
    position(formula,width/2+dx,top+h*zoom+(height<550?33:52));
    $('percent').textContent=Math.round(zoom*100)+'%';
    $('in').disabled=zoom>=24;
    $('out').disabled=zoom<=.15;
  }
  function captions() {
    labels.replaceChildren();
    math.replaceChildren();
    math.style.overflow='';
    $('empty').hidden=!!frame.size;
    formula.hidden=!frame.size;
    if(!frame.size) return;
    const label=(text,index)=>{
      const el=document.createElement(index===undefined?'div':'button');
      const name=document.createElement('span');
      name.textContent=text;
      el.append(name);
      el.className='label';
      if(index!==undefined) {
        el.dataset.part=index;
        el.style.color=color(index);
        el.setAttribute('aria-label','Edit '+text);
      } else el.classList.add('result');
      labels.append(el);
      return el;
    };
    if(!frame.index) pieces.forEach((p,i)=>label(p.term,i));
    if(frame.tokens.length) for(const {str,s,key,from} of frame.tokens) {
      const span=document.createElement('span');
      span.textContent=str;
      span.style.color=color(s);
      span.dataset.key=key;
      if(from) span.dataset.from=from;
      math.append(span);
    } else for(const segment of frame.formula) {
      const span=document.createElement('span');
      span.textContent=segment.str;
      span.style.color=color(segment.s);
      math.append(span);
    }
    overlays();
  }
  // The written expression follows the same rule as the strokes.
  function measure() {
    formula.getAnimations({subtree:true}).forEach(a=>a.cancel());
    math.style.overflow='';
    math.querySelectorAll('.gone').forEach(el=>el.remove());
    const home=math.getBoundingClientRect(),places=new Map();
    places.top=home.top;places.cut=math.scrollWidth>math.clientWidth+1;
    for(const el of math.children) {
      const r=el.getBoundingClientRect();
      if(r.left<home.right) places.set(el.dataset.key,{x:r.left,y:r.top,el});
    }
    return places;
  }
  function rewrite(places,duration) {
    const home=math.getBoundingClientRect(),used=new Set(),size=getComputedStyle(math).fontSize;
    const current=[...math.children].map(el=>[el,el.getBoundingClientRect()]);
    const timing={duration,easing:'cubic-bezier(.42,0,.58,1)',fill:'backwards'};
    // The line rides up or down with the diagram. Its symbols slide sideways.
    formula.animate([{translate:`0 ${places.top-home.top}px`},{translate:'0 0'}],timing);
    math.style.overflow=places.cut||math.scrollWidth>math.clientWidth+1?'':'visible';
    for(const [el,r] of current) {
      if(r.left>home.right) break;
      const from=places.get(el.dataset.key)||places.get(el.dataset.from);
      if(from) {
        used.add(from);
        el.animate([{transform:`translateX(${from.x-r.left}px)`},{transform:'none'}],timing);
      } else el.animate([{opacity:0},{opacity:0,offset:.4},{opacity:1}],timing);
    }
    for(const place of places.values()) {
      if(used.has(place)) continue;
      const el=place.el.cloneNode(true);
      el.className='gone';
      el.style.fontSize=size;
      el.style.left=place.x-home.left+math.scrollLeft+'px';
      el.style.top='0';
      math.append(el);
      el.animate([{opacity:1},{opacity:0}],{duration:duration*.6,fill:'forwards'}).onfinish=()=>el.remove();
    }
  }
  function box(line,layout) {
    const {unit,x,y}=layout;
    return {x:x+line.x*unit,y:y+line.y*unit,w:line.w*unit,h:line.h*unit};
  }
  // One beta step, moved the way the video does it:
  // - Strokes that survive stay solid and slide to their new place.
  // - Every copy of the argument leaves from the argument's old position,
  //   as one rigid piece, and splits off on the way to its variable.
  // - The binder, its variables and the used application fade out in place,
  //   behind everything that still exists.
  // Stepping backward plays the same motion in reverse.
  function transition(old,prev,duration,reverse) {
    const [early,late,from,to]=reverse?[frame,old,view,prev]:[old,frame,prev,view];
    const origin=new Map(early.lines.map(r=>[r.key,r])), gone=new Map(origin);
    const moves=[],arrivals=[];
    for(const r of late.lines) {
      const source=origin.get(r.key)||origin.get(r.from);
      const move={a:box(source||r,from),b:box(r,to),s:r.s,text:r.text};
      if(source) {gone.delete(source.key);moves.push(move);}
      else arrivals.push(move);
    }
    const exits=Array.from(gone.values(),r=>({a:box(r,from),b:box(r,to),s:r.s,text:r.text}));
    return {moves,exits,arrivals,start:performance.now(),duration,reverse};
  }
  function redraw() {
    if(!request) request=requestAnimationFrame(render);
  }
  function render(now) {
    request=0;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.globalAlpha=1;
    ctx.clearRect(0,0,width,height);
    if(!frame?.size) return;
    ctx.translate(width/2+dx,height/2+dy);
    ctx.scale(zoom,zoom);
    ctx.translate(-width/2,-height/2);
    if(tween) {
      const t=Math.max(0,Math.min(1,(now-tween.start)/tween.duration));
      const p=tween.reverse?1-t:t, k=p*p*(3-2*p);
      const paint=(list,amount)=>{
        for(const {a,b,s,text} of list) {
          ctx.fillStyle=mix(color(s),base,amount);
          drawStroke(ctx,a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k,a.w+(b.w-a.w)*k,a.h+(b.h-a.h)*k,text,base);
        }
      };
      if(p<1) paint(tween.exits,1-p);
      paint(tween.arrivals,p);
      paint(tween.moves,1);
      labels.style.opacity=Math.max(0,t*3-2);
      if(t>=1) {
        tween=null;
        labels.style.opacity=1;
      }
      redraw();
      return;
    }
    const {x,y,unit:u}=view;
    if(drop) {
      const span=frame.spans[drop.index];
      ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--accent');
      if(drop.replace && span) {
        ctx.globalAlpha=.13;
        ctx.fillRect(x+span.x*u-5,y-7,span.w*u+10,view.h+14);
        ctx.globalAlpha=1;
      } else {
        const at=span?span.x-.5:frame.width+.5;
        ctx.fillRect(x+at*u-1.5/zoom,y-6,3/zoom,view.h+12);
      }
    }
    const strength=r=>highlight==='next'?(r.next?1:.21):
      binding!=null?(binding===r.binder?1:r.s===highlight?.52:.24):
      highlight>=0?(r.s===highlight?1:.3):
      !spotlight||spotlight(r)?1:.2;
    const strokes=frame.lines.map(r=>[strength(r),r]).sort((a,b)=>a[0]-b[0]);
    for(const [amount,r] of strokes) {
      ctx.fillStyle=mix(color(r.s),base,amount);
      drawStroke(ctx,x+r.x*u,y+r.y*u,r.w*u,r.h*u,r.text,base);
    }
  }
  function resize() {
    width=canvas.clientWidth;
    height=canvas.clientHeight;
    dpr=Math.min(3,devicePixelRatio||1);
    canvas.width=Math.round(width*dpr);
    canvas.height=Math.round(height*dpr);
    tween=null;
    labels.style.opacity=1;
    if(frame?.size) {view=layout(frame);overlays();}
    redraw();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  function display(f,blocks,duration=0) {
    const old=frame, prev=view;
    frame=f; pieces=blocks; highlight=-1; binding=null;
    view=f.size?layout(f):null;
    const moving=duration && old?.size && f.size && !reduced.matches && old.lines.length+f.lines.length<9000;
    tween=moving?transition(old,prev,duration,f.index<old.index):null;
    const written=moving&&duration>=250&&old.tokens.length&&f.tokens.length?measure():null;
    captions();
    if(written) rewrite(written,duration);
    labels.style.opacity=tween?0:1;
    redraw();
  }
  function point(clientX,clientY) {
    const rect=canvas.getBoundingClientRect();
    const px=clientX-rect.left,py=clientY-rect.top;
    return {px,py,x:width/2+(px-width/2-dx)/zoom,y:height/2+(py-height/2-dy)/zoom,
      inside:px>=0 && px<width && py>=0 && py<height};
  }
  function hit(clientX,clientY) {
    if(tween||!view) return;
    const p=point(clientX,clientY);
    const x=(p.x-view.x)/view.unit, y=(p.y-view.y)/view.unit;
    const slop=Math.min(.4,4/(view.unit*zoom));
    for(let i=frame.lines.length-1;i>=0;i--) {
      const r=frame.lines[i];
      if(x>=r.x-slop && x<=r.x+r.w+slop && y>=r.y-slop && y<=r.y+r.h+slop) return r;
    }
  }
  function target(clientX,clientY,moving) {
    const p=point(clientX,clientY);
    if(!p.inside) return null;
    if(!view || !frame.spans.length) return {index:pieces.length};
    const pos=(p.x-view.x)/view.unit;
    for(const [i,span] of frame.spans.entries()) {
      const rel=(pos-span.x)/span.w;
      const within=p.y>=view.y-50/zoom && p.y<=view.y+view.h+10/zoom;
      if(!moving && within && rel>.12 && rel<.88) return {index:i,replace:true};
      if(rel<.5) return {index:i};
    }
    return {index:pieces.length};
  }
  function zoomBy(factor,px=width/2,py=height/2) {
    const z=Math.min(24,Math.max(.15,zoom*factor));
    dx=(dx-px+width/2)*z/zoom+px-width/2;
    dy=(dy-py+height/2)*z/zoom+py-height/2;
    zoom=z; overlays();redraw();
  }
  function fit() {
    dx=dy=0;zoom=1;
    $('percent').textContent='100%';
    overlays();redraw();
  }
  function move(x,y) { dx+=x; dy+=y; overlays(); redraw(); }
  function highlightPart(index=-1,ref=null) {
    if(highlight!==index||binding!==ref) {highlight=index;binding=ref;redraw();}
  }
  // Lessons point at one kind of stroke until the next page.
  function setSpotlight(test) {spotlight=test||null;redraw();}
  function previewDrop(place) {drop=place;redraw();}
  return {display,point,hit,target,zoomBy,fit,move,highlightPart,setSpotlight,previewDrop,color,tone,theme,moving:()=>!!tween};
}
