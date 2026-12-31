// Run with node --test projects/lambda/test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const Lambda = require('./lambda.js');
const LambdaSearch = require('./search.js');

function expression(text, order) {
  const e = Lambda();
  return e.machine(e.parse(text).pieces, order);
}
function evaluate(text, order) {
  const machine = expression(text, order);
  machine.seek(20000);
  const frame = machine.frame();
  assert.equal(frame.normal, true, text);
  return frame;
}
function check(text, expected, order) {
  assert.equal(evaluate(text, order).result, String(expected), text);
}
const formula = frame => frame.formula.map(f => f.str).join('');

test('arithmetic and comparisons on Church numerals', () => {
  for (let a=0; a<5; a++) {
    check('SUCC '+a,a+1);
    check('PRED '+a,Math.max(0,a-1));
    check('ZERO '+a,a?'FALSE':'TRUE');
    check('EVEN '+a,a%2?'FALSE':'TRUE');
    check('DOUBLE '+a,2*a);
    check('SQUARE '+a,a*a);
    check('CUBE '+a,a**3);
    for (let b=0;b<4;b++) {
      const results={ADD:a+b,MUL:a*b,SUB:Math.max(a-b,0),POW:a**b,
        MIN:Math.min(a,b),MAX:Math.max(a,b),EQ:a===b,NEQ:a!==b,
        LT:a<b,GT:a>b,LEQ:a<=b,GEQ:a>=b};
      for(const [op,value] of Object.entries(results)) {
        check([op,a,b].join(' '),String(value).toUpperCase());
      }
    }
  }
  check('FACT 4',24);
  check('ADD 500 500',1000);
  check('MUL 30 40',1200);
  check('ADD 987654321098765432109876543210 5','987654321098765432109876543215');
});

test('boolean truth tables and branching', () => {
  const bit = b => b?'TRUE':'FALSE';
  for (const a of [true,false]) {
    check('NOT '+bit(a),bit(!a));
    check('IF '+bit(a)+' 0 7',a?0:7);
    for (const b of [true,false]) {
      const gates={AND:a&&b,OR:a||b,XOR:a!==b,NAND:!(a&&b),NOR:!(a||b),XNOR:a===b};
      for(const [op,value] of Object.entries(gates)) check([op,bit(a),bit(b)].join(' '),bit(value));
    }
  }
});

test('combinators, pairs, lists, and macros nested in raw terms', () => {
  check('I 6',6);
  check('K 1 OMEGA',1);
  check('S K K 3',3);
  check('C SUB 2 5',3);
  check('W ADD 3',6);
  check('B DOUBLE SUCC 2',6);
  check('Y (λfx.x) 2',2);
  check('FST (PAIR 2 3)',2);
  check('SND (PAIR 2 3)',3);
  const list='(CONS 1 (CONS 2 (CONS 4 NIL)))';
  check('LENGTH '+list,3);
  check('HEAD (TAIL '+list+')',2);
  check('FOLD ADD 0 (MAP DOUBLE '+list+')',14);
  check('(\\x.MUL x (ADD x 1)) 5',30);
});

test('capture avoidance, scope and reduction order', () => {
  assert.equal(formula(evaluate('(λx.λy.x) y')),"λy'. y");
  assert.equal(formula(evaluate('(λx.λx.x) y')),'λx. x');
  assert.equal(formula(evaluate('(λx.x x) (λy.y z)')),'z z');
  for(const order of ['normal','applicative']) check('ADD 2 (MUL 2 3)',8,order);
  const divergent=expression('K 1 OMEGA','applicative');
  divergent.seek(1000);
  assert.equal(divergent.frame().normal,false);
});

test('step, seek backward, preview the next substitution and replay', () => {
  const m=expression('ADD 2 3');
  const initial=m.frame();
  assert.equal(initial.substitution.name,'m');
  assert.equal(initial.width,47);
  assert.equal(initial.height,19);
  assert.deepEqual(initial.spans,[{x:0,w:19},{x:20,w:11},{x:32,w:15}]);
  m.seek(3);
  const middle=m.frame();
  m.seek(30);
  assert.equal(m.frame().index,6);
  assert.equal(m.frame().result,'5');
  m.seek(3);
  assert.deepEqual(m.frame(),middle);
  m.seek(0);
  assert.deepEqual(m.frame(),initial);
  const loop=expression('OMEGA');
  loop.seek(600);
  loop.seek(1);
  assert.equal(loop.frame().index,1);
});

test('every library entry produces bounded, uniquely keyed geometry', () => {
  const e=Lambda();
  for(const term of [...Object.keys(e.library),'1000']) {
    const f=e.machine([term]).frame();
    if(term==='1000') {
      assert.ok(f.width<30&&f.height<15);
      assert.deepEqual(f.lines.filter(r=>r.text).map(r=>r.text),['×1000']);
    }
    assert.equal(new Set(f.lines.map(r=>r.key)).size,f.lines.length,term);
    for(const r of f.lines) {
      assert.ok(r.x>=0 && r.y>=0 && r.w>0 && r.h>0,term);
      assert.ok(r.x+r.w<=f.width && r.y+r.h<=f.height,term);
    }
  }
});

test('bad input fails before replacing a valid expression', () => {
  for(const term of ['', 'λ.', 'λx.', '()', 'ADD (2', 'NOPE', '-1', '2.5', 'x)']) {
    assert.throws(()=>expression(term));
  }
});

// ---- Library
const L='(CONS 3 (CONS 1 (CONS 2 NIL)))';
const T='(NODE (NODE LEAF 1 LEAF) 2 (NODE LEAF 3 LEAF))';
const same=(x,y)=>[x,y,'same'];
const cases=[['DIV 7 2',3],['DIV 12 4',3],['MOD 7 3',1],['MOD 9 3',0],['DIFF 2 5',3],['AVG 5 3',4],['MEAN (CONS 5 (CONS 3 (WRAP 2)))',3],['MEAN (RANGE 7)',4],['AVG 3 6',4],['TRIPLE 4',12],['HALF 7',3],['EXPTWO 5',32],
['FIB 0',0],['FIB 7',13],['FIB 10',55],['TRIANGLE 5',15],['SQRT 10',3],['SQRT 16',4],['LOGTWO 9',3],['GCD 6 4',2],['GCD 12 8',4],['COLLATZ 6',3],['COLLATZ 3',10],['TETRATE 2 3',16],['ACK 2 2',7],['SIGN 4',1],['SIGN 0',0],
['IMPLIES TRUE FALSE','FALSE'],['IMPLIES FALSE FALSE','TRUE'],['MAJORITY TRUE FALSE TRUE','TRUE'],['MAJORITY FALSE FALSE TRUE','FALSE'],['FST (HALFADDER TRUE TRUE)','FALSE'],['SND (HALFADDER TRUE TRUE)','TRUE'],['FST (FULLADDER TRUE TRUE TRUE)','TRUE'],
['POSITIVE 3','TRUE'],['POSITIVE 0','FALSE'],['ODD 3','TRUE'],['BETWEEN 1 5 3','TRUE'],['BETWEEN 1 5 7','FALSE'],['CLAMP 2 5 9',5],['CLAMP 2 5 0',2],['DIVIDES 3 6','TRUE'],['DIVIDES 4 6','FALSE'],
['PRIME 0','FALSE'],['PRIME 1','FALSE'],['PRIME 2','TRUE'],['PRIME 3','TRUE'],['PRIME 4','FALSE'],['PRIME 5','TRUE'],['PRIME 7','TRUE'],['PRIME 9','FALSE'],
['FST (SWAP (PAIR 1 2))',2],['SND (DUP 4)',4],['FST (MAPFST SUCC (PAIR 1 2))',2],['SND (MAPSND SUCC (PAIR 1 2))',3],['FST (MAPPAIR SUCC (PAIR 1 2))',2],['CURRY FST 4 5',4],['UNCURRY ADD (PAIR 2 3)',5],['TRIO 1 2 3 (λabc.b)',2],
same('RANGE 3','CONS 1 (CONS 2 (CONS 3 NIL))'),same('WRAP 2','CONS 2 NIL'),same('SNOC (WRAP 1) 2','CONS 1 (WRAP 2)'),same('REPLICATE 3 1','CONS 1 (CONS 1 (WRAP 1))'),
[`LAST ${L}`,2],[`NTH 1 ${L}`,1],[`ISNIL ${L}`,'FALSE'],['ISNIL NIL','TRUE'],[`LENGTH ${L}`,3],[`SUM ${L}`,6],[`PRODUCT ${L}`,6],[`MAXIMUM ${L}`,3],[`MINIMUM ${L}`,1],same(`FILTER ODD ${L}`,'CONS 3 (WRAP 1)'),[`FOLDL SUB 9 ${L}`,3],
same(`APPEND (WRAP 1) (WRAP 2)`,'RANGE 2'),same('CONCAT (CONS (WRAP 1) (WRAP (WRAP 2)))','RANGE 2'),same('FLATMAP (λx.CONS x (WRAP x)) (WRAP 2)','REPLICATE 2 2'),same(`REVERSE ${L}`,'CONS 2 (CONS 1 (WRAP 3))'),same(`TAKE 2 ${L}`,'CONS 3 (WRAP 1)'),same(`DROP 1 ${L}`,'CONS 1 (WRAP 2)'),
['SND (LAST (ZIP (RANGE 2) (CONS 7 (WRAP 8))))',8],same('ZIPWITH ADD (RANGE 2) (RANGE 3)','CONS 2 (WRAP 4)'),[`ANY EVEN ${L}`,'TRUE'],[`ALL EVEN ${L}`,'FALSE'],[`CONTAINS 2 ${L}`,'TRUE'],[`CONTAINS 5 ${L}`,'FALSE'],[`COUNT ODD ${L}`,2],same('INSERT 2 (CONS 1 (WRAP 3))','RANGE 3'),same(`SORT ${L}`,'RANGE 3'),same('SORT (CONS 4 (CONS 2 (CONS 3 (WRAP 1))))','RANGE 4'),
['ISJUST (JUST 1)','TRUE'],['ISJUST NOTHING','FALSE'],['MAYBE 0 SUCC (JUST 4)',5],['MAYBE 0 SUCC NOTHING',0],['ORELSE 3 NOTHING',3],['ORELSE 3 (JUST 1)',1],['ORELSE 0 (BIND (JUST 4) (λx.JUST (SUCC x)))',5],['EITHER SUCC PRED (LEFT 4)',5],['EITHER SUCC PRED (RIGHT 4)',3],
[`TREESUM ${T}`,6],[`TREESIZE ${T}`,3],[`DEPTH ${T}`,2],same(`FLATTEN ${T}`,'RANGE 3'),same(`FLATTEN (MIRROR ${T})`,'REVERSE (RANGE 3)'),
['IABS (IADD (POS 3) (NEG 5))',2],['SND (ISUB (POS 3) (POS 5))',5],['IABS (IMUL (NEG 2) (POS 3))',6],['IABS (NEGATE (POS 3))',3],
['APPLY SUCC 2',3],['PIPE SUCC DOUBLE 2',6],['TWICE SUCC 1',3],['THRICE SUCC 1',4],['ITERATE 4 DOUBLE 1',16],['ON ADD SQUARE 2 3',13],['FORK ADD SUCC DOUBLE 3',10],
['THETA (λrn.ZERO n 5 (r (PRED n))) 2',5],['Z (λrn.ZERO n 5 (r (PRED n))) 2',5],['FACTREC 3',6],['SUMREC 4',10],
['KI 1 2',2],['M I 3',3],['T 2 SUCC',3],['V 1 2 ADD',3],['L (K 4) I',4],['U I (K 3)',3],['O SUCC 1',2],['D ADD 1 SUCC 2',4],['E ADD 1 ADD 2 3',6],['F 1 2 SUB',1],['G ADD SUCC 2 3',6],['H (λabc.c) 1 2',1],['J (λab.b) 1 2 3',2],['Q SUCC DOUBLE 2',6],['R 1 SUB 3',2],['BB SUCC ADD 1 2',4],['IOTA IOTA 3',3]];
test('every other library block gives the right answer', () => {
  const shape=text=>evaluate(text).lines.map(l=>[l.x,l.y,l.w,l.h]);
  for(const [text,expected,kind] of cases) {
    if(kind) assert.deepEqual(shape(text),shape(expected),text);
    else assert.ok(evaluate(text).result.startsWith(String(expected)),text+' gave '+evaluate(text).result);
  }
});

test('signatures only use known types', () => {
  const e=Lambda();
  for(const name of Object.keys(e.library)) {
    const {inputs,output}=e.signature(name);
    for(const type of [...inputs,output]) assert.ok(e.typeNames[type],name+': '+type);
  }
});

test('duplicated arguments remember where they came from', () => {
  // The transition needs an origin for every stroke that a step creates.
  for(const text of ['ADD 2 3','ADD 14 9','MUL 3 40','20 SUCC 5','SQUARE 3','FACT 3','XOR TRUE FALSE','MAP SUCC (RANGE 2)']) {
    const m=expression(text);
    let before=m.frame();
    while(!before.normal && before.index<120) {
      m.seek(before.index+1);
      const after=m.frame(),old=new Set(before.lines.map(l=>l.key));
      for(const l of after.lines) assert.ok(old.has(l.key)||old.has(l.from),text+' step '+after.index+' '+l.key);
      before=after;
    }
  }
});

test('adaptive speed hurries small changes in large diagrams only', () => {
  const e=Lambda();
  const run=text=>{
    const m=expression(text),steps=[];
    let a=m.frame();
    while(!a.normal) {
      m.seek(a.index+1);
      const b=m.frame();
      steps.push({size:Math.max(a.lines.length,b.lines.length),pace:e.pace(a,b)});
      assert.equal(e.pace(a,b),e.pace(b,a));
      a=b;
    }
    return steps;
  };
  assert.ok(run('ADD 2 3').every(s=>s.pace===1));
  const steps=run('SORT (CONS 3 (CONS 1 (WRAP 2)))');
  assert.ok(steps.every(s=>s.pace>=.035&&s.pace<=1));
  assert.ok(steps.some(s=>s.size>600&&s.pace<.05));
  assert.equal(steps.at(-1).pace>.5,true);
});

test('large repeats become one numbered block and stay exact', () => {
  const blocks=f=>f.lines.filter(l=>l.text).map(l=>l.text);
  assert.deepEqual(blocks(expression('16').frame()),[]);
  assert.equal(expression('16').frame().lines.filter(l=>l.label==='Application').length,16);
  assert.deepEqual(blocks(expression('17').frame()),['×17']);
  assert.deepEqual(blocks(evaluate('ADD 9 9')),['×18']);
  assert.deepEqual(blocks(expression('12345678').frame()),['×1.23·10⁷']);
  assert.deepEqual(blocks(expression('1000000').frame()),['×10⁶']);
  for(const order of ['normal','applicative']) {
    check('ADD 14 9',23,order);
    check('MUL 25 40',1000,order);
    check('SUB 40 18',22,order);
    check('20 SUCC 5',25,order);
  }
  check('POW 2 10',1024);
  check('MOD 40 17',6);
  check('EVEN 50','TRUE');
  check('SUM (RANGE 20)',210);
  check('PRED 1000',999);
  // Each run peels one copy off the block.
  const m=expression('20 NOT TRUE');
  const seen=[];
  for(let i=0;i<60;i++) {m.seek(i);seen.push(...blocks(m.frame()));}
  assert.ok(seen.includes('×20')&&seen.includes('×19'));
  assert.equal(evaluate('20 NOT TRUE').result,'TRUE');
});

test('a repeat of a repeat combines in one step, exactly', () => {
  for(const order of ['normal','applicative']) {
    const f=evaluate('POW 100000 100000',order);
    assert.ok(f.index<10);
    assert.equal(f.result,'1'+'0'.repeat(500000));
    check('POW 7 30',7n**30n,order);
    check('MUL 1234 5678',1234*5678,order);
    check('POW 20 3',8000,order);
    check('POW 1 50',1,order);
    check('POW 0 50',0,order);
    check('20 I 3',3,order);
    check('17 (K 2) 5',2,order);
    check('20 (ADD 3) 1',61,order);
    check('18 1 SUCC 4',5,order);
    check('19 0 SUCC 4',4,order);
    check('MUL 5 (POW 2 20)',5*2**20,order);
  }
  const m=expression('POW 100000 100000');m.seek(20000);
  assert.equal(m.meaning().value,'10⁵⁰⁰⁰⁰⁰');
  assert.throws(()=>evaluate('POW 9999999 9999999'),/more than a million digits/);
});

test('looking ahead finds the true length of a run', () => {
  const e=Lambda(),plan=text=>e.plan(e.parse(text).pieces);
  for(const text of ['ADD 2 3','FACT 3','SORT (CONS 3 (CONS 1 (WRAP 2)))']) {
    const p=plan(text),last=p.marks.at(-1);
    assert.equal(p.end,'done');
    assert.equal(p.steps,evaluate(text).index);
    assert.equal(last.index,p.steps);
    assert.ok(Math.abs(last.plain-p.steps)<1e-6&&last.auto<=last.plain);
  }
  // Runs with a repeating pattern must not fool the samples.
  for(const text of ['FIB 8','FACT 5']) {
    const m=expression(text);
    let a=m.frame(),exact=0;
    for(let n=1;!a.normal;n++) {m.seek(n);const b=m.frame();exact+=e.pace(a,b);a=b;}
    assert.ok(Math.abs(plan(text).marks.at(-1).auto/exact-1)<.08,text);
  }
  assert.equal(plan('5').steps,0);
  assert.equal(plan('OMEGA').end,'endless');
  assert.notEqual(plan('Y SUCC').end,'done');
});

test('every result is explained', () => {
  const meaning=text=>{const m=expression(text);m.seek(20000);return m.meaning();};
  assert.equal(meaning('ADD 2 3').value,'5');
  const odd=meaning('ADD 2 5 XNOR');
  assert.equal(odd.title,'Function of 2 inputs');
  assert.match(odd.why,/ADD 2 5 already gives 7.*XNOR applied 7 times/);
  assert.deepEqual(odd.table[1],['TRUE FALSE','TRUE']);
  assert.equal(meaning('AVG 5 3 2').why,'AVG takes 2 inputs, and AVG 5 3 already gives 4. Giving 2 to 4 repeats 2 4 times, which makes a power: 2⁴ = 16.');
  assert.match(meaning('ADD 2').title,/needs 1 more input/);
  assert.match(meaning('ADD TRUE 3').why,/should be a number/);
  assert.equal(meaning('RANGE 3').value,'[1, 2, 3]');
  assert.equal(meaning('ISUB (POS 2) (POS 5)').value,'−3');
  assert.equal(meaning('JUST 4').value,'JUST 4');
  assert.match(meaning('x y').title,/Stuck on x/);
  assert.match(meaning('λx.ADD x 3').text,/adds 3/);
  assert.equal(expression('OMEGA').meaning(),null);
  for(const name of Object.keys(Lambda().library)) {
    const m=expression(name);
    if(m.frame().normal) assert.ok(m.meaning()?.title,name);
  }
});

test('search understands symbols, words, typos and expressions', () => {
  const s=LambdaSearch(Lambda()),first=(q,options)=>s.suggest(q,options)[0];
  const blocks={plus:'ADD','+':'ADD','-':'SUB','*':'MUL','/':'DIV','%':'MOD','^':'POW','!':'FACT','<':'LT','>=':'GEQ','==':'EQ','&&':'AND','||':'OR',
    '?':'IF',facotrial:'FACT',fibo:'FIB',compose:'B','square root':'SQRT','how many':'LENGTH','1':'1',one:'1',twenty:'20'};
  for(const [q,term] of Object.entries(blocks)) assert.equal(first(q)?.term,term,q);
  const answers={'2+3':'5','2 + 3*4':'14','(2+3)*4':'20','10-4-3':'3','2^3^2':'512','5!':'120','3²':'9','max(2,5)':'5','7 mod 3':'1','3 x 4':'12',
    '2 plus 3':'5','not true':'FALSE','true and false':'FALSE','sum [1,2,3]':'6','is 7 prime':'TRUE','square root of 16':'4','avg 5 3':'4','avg 5 3 2':'3','average(5,3,2,10)':'5','add 1 2 3':'6','max(4,9,2)':'9','mul 2 3 4':'24','2 < 3':'TRUE','(1,2)':'(1, 2)'};
  for(const [q,value] of Object.entries(answers)) assert.equal(first(q)?.value,value,q);
  assert.equal(first('2+').term,'ADD 2');
  assert.equal(first('\\x.x').term,'λx.x');
  assert.match(first('3',{terms:['ADD','2']}).detail,/Gives 5/);
  assert.equal(s.expects(['ADD','2']).type,'num');
  assert.equal(s.expects(['ADD','2','3']),null);
  assert.deepEqual(s.suggest('zzz'),[]);
  for(const q of ['(((','2+*3',')','[1,','max(','∑','<script>']) assert.doesNotThrow(()=>s.suggest(q));
});

test('every lesson matches what the engine does', () => {
  const chapters=require('./lessons.js')();
  const pages=chapters.flatMap(c=>c.lessons.flatMap(l=>l.pages));
  assert.ok(pages.length>=100);
  assert.ok(pages.filter(p=>p.solve).length>=30);
  const titles=chapters.flatMap(c=>c.lessons.map(l=>l.title));
  assert.equal(new Set(titles).size,titles.length);
  const finish=text=>{
    const e=Lambda(),m=e.machine(e.parse(text).pieces);
    m.seek(20000);
    return {...m.frame(),value:m.meaning()?.value};
  };
  for(const p of pages) {
    assert.ok(p.title&&p.text&&p.text.split('`').length%2,p.title);
    if(p.solve) {
      const steps=p.solve.map(s=>s[0]);
      assert.deepEqual(steps,[...new Set(steps)].sort((a,b)=>a-b),p.title);
      const end=finish(p.load);
      assert.ok(end.normal);
      assert.equal(steps.at(-1),end.index,p.title+' ends on its last caption');
    }
    if(p.ask) {
      const {options,answer,value,fact}=p.ask;
      assert.ok(options[answer]);
      if(!fact) {
        const got=finish(p.load).value,want=value||options[answer].replace('The identity','I');
        assert.equal(got,want,p.title);
      }
    }
    if(p.run||p.skip) assert.ok(finish(p.load).normal,p.title);
    if(p.build) {
      const {answer,value,uses,avoid,first}=p.build,end=finish(answer);
      assert.equal(end.value,value,p.title);
      assert.ok(end.index>0);
      if(first) assert.ok(answer.startsWith(first+' '));
      if(uses) assert.match(answer,RegExp('\\b'+uses+'\\b'));
      if(avoid) assert.doesNotMatch(answer,RegExp(avoid));
    }
  }
});
