// Turns whatever someone types into blocks. No DOM dependencies.
function LambdaSearch(engine) {
  const small='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const tens={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,hundred:100,thousand:1000};
  const symbol=/^[^\p{L}\p{N}\s]+$/u;
  const blocks=Object.entries(engine.groups).flatMap(([group,entries])=>
    Object.entries(entries).map(([name,[definition,description,sig,words='']])=>
      ({name,group,definition,description,sig,words:words.toLowerCase().split(' ').filter(Boolean)})));
  const byName=new Map(blocks.map(b=>[b.name,b]));
  const atom=t=>/^(?:[a-z]'*|[A-Z_]+|\d+)$/.test(t)?t:'('+t+')';

  function wordNumber(text) {
    const words=text.split(/[\s-]+/);
    if(words.length>2) return null;
    let n=0;
    for(const w of words) {
      if(small.includes(w)) n+=small.indexOf(w);
      else if(tens[w]) n=n?n*tens[w]:tens[w];
      else return null;
    }
    return String(n);
  }

  // ---- Everyday notation: 2+3*4, 5!, max(2,3), 7 mod 2, [1,2,3], not true
  const infix={
    '||':['OR',1],'∨':['OR',1],or:['OR',1],xor:['XOR',1],'⊕':['XOR',1],nor:['NOR',1],'=>':['IMPLIES',1],implies:['IMPLIES',1],
    '&&':['AND',2],'&':['AND',2],'∧':['AND',2],and:['AND',2],nand:['NAND',2],
    '=':['EQ',3],'==':['EQ',3],equals:['EQ',3],'!=':['NEQ',3],'≠':['NEQ',3],'<':['LT',3],'>':['GT',3],'<=':['LEQ',3],'≤':['LEQ',3],'>=':['GEQ',3],'≥':['GEQ',3],
    '++':['APPEND',4],'+':['ADD',5],plus:['ADD',5],'-':['SUB',5],'−':['SUB',5],minus:['SUB',5],
    '*':['MUL',6],'×':['MUL',6],'·':['MUL',6],times:['MUL',6],'/':['DIV',6],'÷':['DIV',6],over:['DIV',6],'%':['MOD',6],mod:['MOD',6],
    '^':['POW',8],'**':['POW',8]
  };
  const phrases={'square root':'sqrt','divided by':'/','multiplied by':'*','to the power of':'^','greater than or equal to':'>=','less than or equal to':'<=',
    'greater than':'>','less than':'<','equal to':'=','is equal':'='};
  function blockNamed(word) {
    const key=word.toUpperCase().replaceAll('_','');
    const name=engine.aliases[key]||key;
    return byName.has(name)?name:null;
  }
  function translate(text) {
    let source=text.trim().toLowerCase().replace(/\?$/,'').replace(/^is (.+?) (even|odd|prime|zero|positive)$/,'$2 ($1)')
      .replace(/(\d)\s*x\s*(?=\d)/g,'$1*');
    for(const [phrase,word] of Object.entries(phrases)) source=source.replaceAll(phrase,word);
    source=source.replace(/\b(of|the|what)\b/g,' ').trim();
    const tokens=source.match(/\d+|[a-z_]+|\|\||&&|==|!=|<=|>=|=>|\*\*|\+\+|[^\s]/gu)||[];
    if(!tokens.length||tokens.length>80) return null;
    let pos=0,operations=0;
    const peek=()=>tokens[pos];
    const fail=()=>{throw Error('not an expression');};
    const need=t=>{if(tokens[pos++]!==t) fail();};
    function list() {
      const items=[];
      if(peek()!==']') do items.push(level(0)); while(peek()===','&&++pos);
      need(']');operations++;
      return items.reduceRight((rest,x)=>'CONS '+atom(x)+' '+atom(rest),'NIL');
    }
    function primary() {
      const t=tokens[pos++];
      if(t===undefined) fail();
      if(/^\d/.test(t)) return String(BigInt(t));
      if(t==='(') {
        const first=level(0);
        if(peek()===',') {pos++;const second=level(0);need(')');operations++;return 'PAIR '+atom(first)+' '+atom(second);}
        need(')');
        return first;
      }
      if(t==='[') return list();
      if(t==='!'||t==='¬'||t==='~'||t==='not') {operations++;return 'NOT '+atom(level(7));}
      if(t==='√') {operations++;return 'SQRT '+atom(postfix());}
      if(!/^[a-z_]+$/.test(t)) fail();
      const spoken=wordNumber(t);
      if(spoken!==null) return spoken;
      if(t==='is') return primary();
      const name=blockNamed(t);
      if(!name) fail();
      const arity=engine.signature(name).inputs.length,args=[];
      if(peek()==='('&&arity) {
        const save=pos;pos++;
        do args.push(level(0)); while(peek()===','&&++pos);
        need(')');
        if(args.length>arity&&!['AVG','ADD','MUL','MAX','MIN'].includes(name)) {pos=save;args.length=0;}
      }
      while(args.length<arity && peek()!==undefined && /^(\d|[a-z_(\[])/.test(peek()) && !infix[peek()]) args.push(simple());
      // Everyday calls take any number of values. The blocks for that use a list.
      const many={AVG:'MEAN',ADD:'SUM',MUL:'PRODUCT',MAX:'MAXIMUM',MIN:'MINIMUM'}[name];
      if(many&&args.length>=arity) {
        while(peek()!==undefined&&/^(\d|\()/.test(peek())) args.push(simple());
        if(args.length>arity) {
          operations++;
          return many+' '+atom(args.reduceRight((rest,x)=>'CONS '+atom(x)+' '+atom(rest),'NIL'));
        }
      }
      if(args.length) operations++;
      return [name,...args.map(atom)].join(' ');
    }
    // Arguments bind tighter than a further call, as they do in the editor.
    function simple() {
      const t=peek();
      if(/^[a-z_]+$/.test(t)) {
        const name=wordNumber(t)??blockNamed(t);
        if(!name) fail();
        pos++;
        return name;
      }
      return primary();
    }
    function postfix() {
      let value=primary();
      for(;;) {
        const op={'!':'FACT','²':'SQUARE','³':'CUBE'}[peek()];
        if(!op) return value;
        pos++;operations++;value=op+' '+atom(value);
      }
    }
    function level(min) {
      let left=postfix();
      while(infix[peek()]?.[1]>=min) {
        const [name,rank]=infix[tokens[pos++]];
        operations++;
        // A trailing operator is an unfinished function: 2+ is ADD 2.
        if(pos===tokens.length) return name+' '+atom(left);
        left=name+' '+atom(left)+' '+atom(level(name==='POW'?rank:rank+1));
      }
      return left;
    }
    try {
      const term=level(0);
      return pos===tokens.length&&operations?term:null;
    } catch {return null;}
  }

  // One edit apart, or a swapped pair of letters.
  function nearly(a,b) {
    if(Math.abs(a.length-b.length)>1||a.length<3) return false;
    let i=0;
    while(i<a.length&&a[i]===b[i]) i++;
    const ra=a.slice(i),rb=b.slice(i);
    return ra.slice(1)===rb.slice(1)||ra===rb.slice(1)||ra.slice(1)===rb||(ra[0]===rb[1]&&ra[1]===rb[0]&&ra.slice(2)===rb.slice(2));
  }
  function initials(q,name) {
    let i=0;
    for(const c of name) if(c===q[i]) i++;
    return q.length>=3&&i===q.length&&name[0]===q[0];
  }
  function scoreWord(b,q) {
    const name=b.name.toLowerCase();
    if(name===q) return 100;
    const at=b.words.indexOf(q);
    if(at>=0) return 94-at*2-(b.group==='Signed numbers'?14:0)-(b.group==='Combinators'?6:0);
    if(symbol.test(q)) {
      const near=b.words.findIndex(w=>w.startsWith(q));
      return near<0?0:55-near;
    }
    if(name.startsWith(q)) return 86-name.length;
    const prefix=q.length>1?b.words.findIndex(w=>w.startsWith(q)):-1;
    if(prefix>=0) return 72-prefix*2;
    if(q.length>1&&name.includes(q)) return 60;
    if(q.length>2&&b.description.toLowerCase().split(/\W+/).some(w=>w.startsWith(q))) return 48;
    if(b.group.toLowerCase().split(' ').some(w=>q.length>2&&w.startsWith(q))) return 40;
    if(nearly(q,name)) return 38;
    if(b.words.some(w=>w.length>3&&nearly(q,w))) return 34;
    if(initials(q,name)) return 28;
    return 0;
  }
  function score(b,query) {
    const words=query.split(/\s+/);
    if(words.length===1) return scoreWord(b,query);
    if(b.description.toLowerCase().includes(query)) return 80;
    if(b.words.join(' ').includes(query)) return 90;
    const each=words.filter(w=>!['a','an','the','of','is','to'].includes(w)).map(w=>scoreWord(b,w));
    return each.length&&each.every(Boolean)?each.reduce((a,c)=>a+c)/each.length-4:0;
  }

  // What the unfinished expression is waiting for.
  function expects(terms) {
    if(!terms.length) return {type:'start',options:['ADD','MUL','AND','IF','PAIR','FACT']};
    let parts=terms;
    try {
      while(parts.length) {
        const inner=engine.parse(parts[0]).pieces;
        if(inner.length<2) break;
        parts=[...inner,...parts.slice(1)];
      }
    } catch {return null;}
    const head=engine.aliases[parts[0]]||parts[0];
    if(!engine.library[head]) return null;
    const {inputs}=engine.signature(head),left=inputs.slice(parts.length-1);
    if(!left.length) return null;
    const type=left[0];
    const tests=['FILTER','ANY','ALL','COUNT'],combine=['FOLD','FOLDL','ZIPWITH','ON','FORK','S'];
    const options={
      num:['1','2','3','5'],bool:['TRUE','FALSE'],
      fn:tests.includes(head)?['EVEN','ODD','POSITIVE']:combine.includes(head)?['ADD','MUL','MAX']:['SUCC','DOUBLE','SQUARE'],
      list:['RANGE 3','CONS 2 (CONS 4 NIL)','NIL'],pair:['PAIR 2 3','DUP 4'],int:['POS 3','NEG 5'],
      tree:['NODE LEAF 1 LEAF','LEAF'],maybe:['JUST 4','NOTHING'],either:['LEFT 4','RIGHT 4'],any:['1','2','TRUE','FALSE']
    }[type];
    return {type,head,left:left.length,options};
  }

  function suggest(raw,{terms=[],extras=[],custom=[],limit=40}={}) {
    const query=raw.trim(),lower=query.toLowerCase(),out=[],seen=new Set();
    if(!query) return out;
    const add=item=>{
      if(seen.has(item.term||item.title)) return;
      seen.add(item.term||item.title);out.push(item);
    };
    const awaiting=expects(terms);
    const digits=/^\d{1,5000}$/.test(query)?String(BigInt(query)):wordNumber(lower);
    if(digits!==null) {
      let detail='Church numeral. Applies a function '+(digits==='1'?'once.':digits+' times.');
      if(awaiting?.type==='num') {
        const whole=[...terms.map(atom),digits].join(' '),value=awaiting.left===1&&digits.length<4?engine.preview(whole):'';
        detail='Next input for '+awaiting.head+(value?'. Gives '+value+'.':'.');
      }
      add({kind:'number',term:digits,title:digits.length>14?digits.slice(0,12)+'…':digits,detail,score:120});
      if(digits.length<4&&digits!=='0') add({kind:'expression',term:'RANGE '+digits,title:'RANGE '+digits,detail:'List of the numbers from 1 to '+digits+'.',score:58});
    }
    const formula=digits===null?translate(lower):null;
    if(formula) {
      const value=engine.preview(formula);
      add({kind:'expression',term:formula,title:formula,value,detail:value?'':'Add this expression',score:118});
    }
    if(!formula&&digits===null&&(/[λ\\(]/.test(query)||/^[A-Z_]+\s/.test(query))) try {
      engine.parse(query);
      const term=query.replaceAll('\\','λ');
      add({kind:'expression',term,title:term,value:engine.preview(term),detail:'Your own expression',score:116});
    } catch {}
    for(const term of custom) if(term.toLowerCase().includes(lower)) add({kind:'expression',term,title:term,detail:'My blocks',score:70});
    for(const b of blocks) {
      const s=score(b,lower);
      if(s) add({kind:'block',term:b.name,title:b.name,detail:b.description,group:b.group,score:s});
    }
    for(const x of extras) {
      const text=(x.title+' '+(x.words||'')).toLowerCase();
      const hit=lower.length>1&&text.split(/\s+/).some(w=>w.startsWith(lower))||lower.length>3&&text.includes(lower);
      if(hit) add({...x,score:x.kind==='action'?66:46});
    }
    const best=out.sort((a,b)=>b.score-a.score);
    // Loose guesses only help when nothing better was found.
    const top=best[0]?.score||0;
    return best.filter(x=>x.score>=(top>=80?42:0)).slice(0,limit);
  }
  return {suggest,translate,expects,blocks,atom};
}
if(typeof module!=='undefined') module.exports=LambdaSearch;
