// Shared by the editor, the reduction worker and the tests. No DOM dependencies.
function Lambda() {
  // name: [definition, description, signature, extra search words]
  const groups = {
    Arithmetic: {
      ADD: ['λmnfx.m f (n f x)', 'Add two numbers.', 'num num → num', '+ plus sum total and'],
      SUB: ['λmn.n PRED m', 'Subtract the second number, stopping at zero.', 'num num → num', '- − minus subtract take away'],
      MUL: ['λmnf.m (n f)', 'Multiply two numbers.', 'num num → num', '* × · times multiply product'],
      POW: ['λmnfx.n m f x', 'Raise the first number to the power of the second.', 'num num → num', '^ ** power exponent raise'],
      // Division walks m places along an endless loop of n marks. Every nth
      // mark applies f. The remainder is the number on the mark it stops at.
      DIV: ['λmnfx.m (λks.s (λht.h (k t))) (λs.x) (SND (Y (λr.PAIR f (SND (n (PAIR I) r)))))', 'Divide and round down. Dividing by zero never finishes.', 'num num → num', '/ ÷ divide quotient over'],
      MOD: ['λmn.FST (m SND (Y (λr.n (λgi.PAIR i (g (SUCC i))) (λi.r) 0)))', 'Remainder after division.', 'num num → num', '% modulo remainder rem'],
      SUCC: ['λnfx.f (n f x)', 'Add one to a number.', 'num → num', '++ +1 successor increment next plus one'],
      PRED: ['λnfx.n (λgh.h (g f)) (λu.x) (λu.u)', 'Subtract one, stopping at zero.', 'num → num', '-- -1 predecessor decrement previous minus one'],
      DIFF: ['λmn.ADD (SUB m n) (SUB n m)', 'Distance between two numbers.', 'num num → num', '|-| absolute difference distance abs'],
      AVG: ['λmn.HALF (ADD m n)', 'Average of two numbers, rounded down. For more, use MEAN.', 'num num → num', 'average mean middle']
    },
    'Number functions': {
      DOUBLE: ['λnf.n (λx.f (f x))', 'Multiply a number by two.', 'num → num', '*2 2x twice'],
      TRIPLE: ['λnf.n (λx.f (f (f x)))', 'Multiply a number by three.', 'num → num', '*3 3x'],
      HALF: ['λnfx.FST (n (λp.PAIR (SND p) (f (FST p))) (PAIR x x))', 'Divide by two, rounded down.', 'num → num', '/2 halve'],
      SQUARE: ['λnf.n (n f)', 'Multiply a number by itself.', 'num → num', '^2 ² squared'],
      CUBE: ['λnf.n (n (n f))', 'Raise a number to the third power.', 'num → num', '^3 ³ cubed'],
      EXPTWO: ['λn.n 2', 'Two to the power of a number.', 'num → num', '2^ 2^n power of two'],
      FACT: ['λn.FST (n (λp.PAIR (MUL (FST p) (SND p)) (SUCC (SND p))) (PAIR 1 1))', 'Multiply every number from 1 up to n.', 'num → num', '! factorial'],
      FIB: ['λn.n (λgab.g b (ADD a b)) TRUE 0 1', 'The nth Fibonacci number.', 'num → num', 'fibonacci sequence golden'],
      TRIANGLE: ['λn.SUM (RANGE n)', 'Add every number from 1 up to n.', 'num → num', 'triangular sum to sigma Σ'],
      SQRT: ['Y (λrkn.GT (SQUARE (SUCC k)) n k (r (SUCC k) n)) 0', 'Square root, rounded down.', 'num → num', '√ square root'],
      LOGTWO: ['Y (λrkn.GT (SUCC k 2) n k (r (SUCC k) n)) 0', 'Base-two logarithm, rounded down.', 'num → num', 'log logarithm log2 lg'],
      GCD: ['Y (λrab.ZERO b a (r b (MOD a b)))', 'Greatest common divisor.', 'num num → num', 'greatest common divisor factor euclid'],
      COLLATZ: ['λn.EVEN n (HALF n) (SUCC (TRIPLE n))', 'One step of 3n + 1.', 'num → num', '3n+1 hailstone'],
      TETRATE: ['λmn.n (POW m) 1', 'A tower of powers. Grows very fast.', 'num num → num', '^^ tetration tower hyper'],
      ACK: ['λm.m (λgn.n g (g 1)) SUCC', 'The Ackermann function.', 'num num → num', 'ackermann'],
      SIGN: ['λnfx.n (λu.f x) x', 'Zero stays zero. Anything else becomes one.', 'num → num', 'signum positive']
    },
    Logic: {
      TRUE: ['λab.a', 'Choose the first of two values.', '→ bool', 'yes on t ⊤ first'],
      FALSE: ['λab.b', 'Choose the second of two values.', '→ bool', 'no off ⊥ second'],
      NOT: ['λp.p FALSE TRUE', 'Reverse a boolean.', 'bool → bool', '! ¬ ~ negate invert opposite'],
      AND: ['λpq.p q p', 'True when both inputs are true.', 'bool bool → bool', '& && ∧ both conjunction'],
      OR: ['λpq.p p q', 'True when either input is true.', 'bool bool → bool', '| || ∨ either disjunction'],
      XOR: ['λpq.p (NOT q) q', 'True when exactly one input is true.', 'bool bool → bool', '⊕ exclusive different'],
      NAND: ['λpq.NOT (AND p q)', 'False only when both inputs are true.', 'bool bool → bool', '↑ not and'],
      NOR: ['λpq.NOT (OR p q)', 'True only when both inputs are false.', 'bool bool → bool', '↓ not or neither'],
      XNOR: ['λpq.NOT (XOR p q)', 'True when both inputs agree.', 'bool bool → bool', '↔ iff same equivalent'],
      IMPLIES: ['λpq.p q TRUE', 'False only when the first is true and the second is not.', 'bool bool → bool', '→ => -> implication then'],
      IF: ['λpab.p a b', 'Choose between two branches using a boolean.', 'bool any any → any', '? ?: then else conditional choose branch ternary'],
      MAJORITY: ['λpqr.p (OR q r) (AND q r)', 'True when at least two of three inputs are true.', 'bool bool bool → bool', 'vote median'],
      HALFADDER: ['λpq.PAIR (XOR p q) (AND p q)', 'Add two bits into a pair of sum and carry.', 'bool bool → pair', 'bit adder circuit carry'],
      FULLADDER: ['λpqr.PAIR (XOR p (XOR q r)) (MAJORITY p q r)', 'Add three bits into a pair of sum and carry.', 'bool bool bool → pair', 'bit adder circuit carry']
    },
    Comparisons: {
      ZERO: ['λn.n (λx.FALSE) TRUE', 'Check whether a number is zero.', 'num → bool', '=0 ==0 is zero empty none'],
      POSITIVE: ['λn.n (λx.TRUE) FALSE', 'Check whether a number is above zero.', 'num → bool', '>0 nonzero is positive'],
      EVEN: ['λn.n NOT TRUE', 'Check whether a number is even.', 'num → bool', 'divisible by two parity'],
      ODD: ['λn.n NOT FALSE', 'Check whether a number is odd.', 'num → bool', 'parity'],
      EQ: ['λmn.AND (LEQ m n) (LEQ n m)', 'Test two numbers for equality.', 'num num → bool', '= == === equal equals same'],
      NEQ: ['λmn.NOT (EQ m n)', 'Test two numbers for inequality.', 'num num → bool', '!= ≠ <> not equal different'],
      LT: ['λmn.NOT (GEQ m n)', 'Strictly less than.', 'num num → bool', '< less smaller below'],
      GT: ['λmn.NOT (LEQ m n)', 'Strictly greater than.', 'num num → bool', '> greater bigger more above'],
      LEQ: ['λmn.ZERO (SUB m n)', 'Less than or equal to.', 'num num → bool', '<= ≤ at most less equal'],
      GEQ: ['λmn.LEQ n m', 'Greater than or equal to.', 'num num → bool', '>= ≥ at least greater equal'],
      MIN: ['λmn.LEQ m n m n', 'Choose the smaller number.', 'num num → num', 'minimum smallest lower'],
      MAX: ['λmn.LEQ m n n m', 'Choose the larger number.', 'num num → num', 'maximum largest higher'],
      BETWEEN: ['λabn.AND (LEQ a n) (LEQ n b)', 'Check that a number lies from the first to the second.', 'num num num → bool', 'range within inside'],
      CLAMP: ['λabn.MAX a (MIN b n)', 'Keep a number from the first to the second.', 'num num num → num', 'limit bound range'],
      DIVIDES: ['λmn.ZERO (MOD n m)', 'Check whether the first number divides the second.', 'num num → bool', '∣ divisible factor multiple'],
      PRIME: ['λn.AND (GT n 1) (NOT (ANY (λd.DIVIDES (SUCC d) n) (RANGE (SUB n 2))))', 'Check whether a number is prime. Slow beyond small numbers.', 'num → bool', 'is prime factor']
    },
    Pairs: {
      PAIR: ['λabp.p a b', 'Package two values together.', 'any any → pair', '( , tuple cons couple two'],
      FST: ['λp.p TRUE', 'Take the first value of a pair.', 'pair → any', 'first left car .0'],
      SND: ['λp.p FALSE', 'Take the second value of a pair.', 'pair → any', 'second right cdr .1'],
      SWAP: ['λp.PAIR (SND p) (FST p)', 'Exchange the two values.', 'pair → pair', 'flip reverse exchange'],
      DUP: ['λx.PAIR x x', 'Put the same value in both places.', 'any → pair', 'duplicate copy clone'],
      MAPFST: ['λfp.PAIR (f (FST p)) (SND p)', 'Change the first value with a function.', 'fn pair → pair', 'first over'],
      MAPSND: ['λfp.PAIR (FST p) (f (SND p))', 'Change the second value with a function.', 'fn pair → pair', 'second over'],
      MAPPAIR: ['λfp.PAIR (f (FST p)) (f (SND p))', 'Change both values with one function.', 'fn pair → pair', 'both bimap'],
      CURRY: ['λfab.f (PAIR a b)', 'Let a function of a pair take two inputs.', 'fn any any → any', 'schonfinkel split'],
      UNCURRY: ['λfp.f (FST p) (SND p)', 'Let a function of two inputs take a pair.', 'fn pair → any', 'join spread'],
      TRIO: ['λabcp.p a b c', 'Package three values together.', 'any any any → pair', 'triple tuple three']
    },
    Lists: {
      NIL: ['λcz.z', 'The empty list.', '→ list', '[] empty list null'],
      CONS: ['λhtcz.c h (t c z)', 'Put a value at the front of a list.', 'any list → list', ': :: prepend push add front'],
      WRAP: ['λhcz.c h z', 'A list of one value.', 'any → list', '[x] singleton single of'],
      SNOC: ['λlxcz.l c (c x z)', 'Put a value at the end of a list.', 'list any → list', 'append push back end'],
      RANGE: ['λncz.n (λri.c i (r (SUCC i))) (λi.z) 1', 'The numbers from 1 up to n.', 'num → list', '.. 1..n count iota sequence'],
      REPLICATE: ['λnxcz.n (c x) z', 'Repeat a value n times.', 'num any → list', 'repeat fill copies'],
      HEAD: ['λl.l TRUE NIL', 'The first value, or NIL.', 'list → any', 'first top front car'],
      TAIL: ['λl.FST (l (λhp.PAIR (SND p) (CONS h (SND p))) (PAIR NIL NIL))', 'Everything after the first value.', 'list → list', 'rest cdr drop first'],
      LAST: ['λl.HEAD (REVERSE l)', 'The last value, or NIL.', 'list → any', 'end final back'],
      NTH: ['λnl.HEAD (DROP n l)', 'The value at a position, counting from 0.', 'num list → any', '[] !! index at get'],
      ISNIL: ['λl.l (λht.FALSE) TRUE', 'Check whether a list is empty.', 'list → bool', 'empty null none'],
      LENGTH: ['λlfx.l (λht.f t) x', 'Count the values in a list.', 'list → num', '# size count how many'],
      SUM: ['λlfx.l (λn.n f) x', 'Add every number in a list.', 'list → num', '+ total add all Σ'],
      PRODUCT: ['λl.l MUL 1', 'Multiply every number in a list.', 'list → num', '* multiply all Π'],
      MEAN: ['λl.DIV (SUM l) (LENGTH l)', 'Average of every number in a list, rounded down.', 'list → num', 'average avg'],
      MAXIMUM: ['λl.l MAX 0', 'The largest number in a list.', 'list → num', 'max biggest largest'],
      MINIMUM: ['λl.l MIN (HEAD l)', 'The smallest number in a list.', 'list → num', 'min smallest lowest'],
      MAP: ['λflcz.l (λht.c (f h) t) z', 'Apply a function to every value.', 'fn list → list', 'each transform every select'],
      FILTER: ['λplcz.l (λht.p h (c h t) t) z', 'Keep the values that pass a test.', 'fn list → list', 'where keep only select'],
      FOLD: ['λfzl.l f z', 'Combine a list from the right.', 'fn any list → any', 'reduce foldr accumulate combine'],
      FOLDL: ['λfzl.l (λhka.k (f a h)) I z', 'Combine a list from the left.', 'fn any list → any', 'reduce left accumulate combine'],
      APPEND: ['λabcz.a c (b c z)', 'Join two lists.', 'list list → list', '++ concat join plus'],
      CONCAT: ['λlcz.l (λht.h c t) z', 'Join a list of lists.', 'list → list', 'flatten join'],
      FLATMAP: ['λflcz.l (λht.f h c t) z', 'Map to lists, then join them.', 'fn list → list', 'bind chain concatmap'],
      REVERSE: ['λlcz.l (λhka.k (c h a)) I z', 'Turn a list around.', 'list → list', 'backwards flip'],
      TAKE: ['λnl.l (λhrn.ZERO n NIL (CONS h (r (PRED n)))) (λn.NIL) n', 'Keep the first n values.', 'num list → list', 'first prefix slice limit'],
      DROP: ['λnl.n TAIL l', 'Skip the first n values.', 'num list → list', 'skip slice offset'],
      ZIP: ['λl.l (λhrm.ISNIL m NIL (CONS (PAIR h (HEAD m)) (r (TAIL m)))) (λm.NIL)', 'Pair up the values of two lists.', 'list list → list', 'combine together pairs'],
      ZIPWITH: ['λfl.l (λhrm.ISNIL m NIL (CONS (f h (HEAD m)) (r (TAIL m)))) (λm.NIL)', 'Combine two lists with a function.', 'fn list list → list', 'combine together'],
      ANY: ['λpl.l (λh.OR (p h)) FALSE', 'Check whether some value passes a test.', 'fn list → bool', '∃ exists some'],
      ALL: ['λpl.l (λh.AND (p h)) TRUE', 'Check whether every value passes a test.', 'fn list → bool', '∀ every each'],
      CONTAINS: ['λnl.l (λh.OR (EQ n h)) FALSE', 'Check whether a number is in a list.', 'num list → bool', '∈ in has includes elem member find'],
      COUNT: ['λplfx.l (λht.p h (f t) t) x', 'Count the values that pass a test.', 'fn list → num', 'how many'],
      INSERT: ['λnl.SND (l (λhp.PAIR (CONS h (FST p)) (LEQ n h (CONS n (CONS h (FST p))) (CONS h (SND p)))) (PAIR NIL (WRAP n)))', 'Put a number into a sorted list.', 'num list → list', 'sorted place'],
      SORT: ['λl.l INSERT NIL', 'Put numbers in order. Slow for long lists.', 'list → list', 'order arrange ascending']
    },
    'Maybe & either': {
      NOTHING: ['λns.n', 'A missing value.', '→ maybe', 'none null empty missing'],
      JUST: ['λxns.s x', 'A value that is present.', 'any → maybe', 'some present value'],
      ISJUST: ['λm.m FALSE (λx.TRUE)', 'Check whether a value is present.', 'maybe → bool', 'some exists has'],
      MAYBE: ['λdfm.m d f', 'Use a function, or a default when missing.', 'any fn maybe → any', 'match option'],
      ORELSE: ['λdm.m d I', 'The value, or a default when missing.', 'any maybe → any', '?? default fallback fromjust'],
      BIND: ['λmf.m NOTHING f', 'Continue with a function if a value is present.', 'maybe fn → maybe', '>>= then chain monad'],
      LEFT: ['λxlr.l x', 'The first of two alternatives.', 'any → either', 'error inl'],
      RIGHT: ['λxlr.r x', 'The second of two alternatives.', 'any → either', 'ok success inr'],
      EITHER: ['λfge.e f g', 'Handle both alternatives.', 'fn fn either → any', 'match case']
    },
    Trees: {
      LEAF: ['λnz.z', 'An empty tree.', '→ tree', 'empty tree end'],
      NODE: ['λlvrnz.n (l n z) v (r n z)', 'A value with a left and a right tree.', 'tree any tree → tree', 'branch binary tree fork'],
      TREESUM: ['λt.t (λlvr.ADD l (ADD v r)) 0', 'Add every number in a tree.', 'tree → num', 'total'],
      TREESIZE: ['λt.t (λlvr.SUCC (ADD l r)) 0', 'Count the values in a tree.', 'tree → num', 'count nodes length'],
      DEPTH: ['λt.t (λlvr.SUCC (MAX l r)) 0', 'The height of a tree.', 'tree → num', 'height levels'],
      FLATTEN: ['λt.t (λlvr.APPEND l (CONS v r)) NIL', 'List a tree from left to right.', 'tree → list', 'tolist inorder walk'],
      MIRROR: ['λtnz.t (λlvr.n r v l) z', 'Swap left and right everywhere.', 'tree → tree', 'flip reflect reverse']
    },
    'Signed numbers': {
      POS: ['λn.PAIR n 0', 'A positive signed number.', 'num → int', 'plus integer signed +'],
      NEG: ['λn.PAIR 0 n', 'A negative signed number.', 'num → int', 'minus integer signed - below zero'],
      NEGATE: ['λp.PAIR (SND p) (FST p)', 'Change the sign.', 'int → int', '- opposite flip'],
      IADD: ['λpq.PAIR (ADD (FST p) (FST q)) (ADD (SND p) (SND q))', 'Add signed numbers.', 'int int → int', '+ plus integer'],
      ISUB: ['λpq.PAIR (ADD (FST p) (SND q)) (ADD (SND p) (FST q))', 'Subtract signed numbers, going below zero.', 'int int → int', '- minus integer'],
      IMUL: ['λpq.PAIR (ADD (MUL (FST p) (FST q)) (MUL (SND p) (SND q))) (ADD (MUL (FST p) (SND q)) (MUL (SND p) (FST q)))', 'Multiply signed numbers.', 'int int → int', '* times integer'],
      IABS: ['λp.DIFF (FST p) (SND p)', 'Size of a signed number, without its sign.', 'int → num', '|x| absolute magnitude']
    },
    Functions: {
      APPLY: ['λfx.f x', 'Apply a function to a value.', 'fn any → any', '$ call run'],
      PIPE: ['λfgx.g (f x)', 'Run the first function, then the second.', 'fn fn any → any', '|> then sequence'],
      TWICE: ['λfx.f (f x)', 'Apply a function two times.', 'fn any → any', 'double repeat'],
      THRICE: ['λfx.f (f (f x))', 'Apply a function three times.', 'fn any → any', 'repeat triple'],
      ITERATE: ['λnfx.n f x', 'Apply a function n times.', 'num fn any → any', 'repeat loop for times'],
      ON: ['λfgxy.f (g x) (g y)', 'Prepare both inputs with one function, then combine.', 'fn fn any any → any', 'psi Ψ over'],
      FORK: ['λfghx.f (g x) (h x)', 'Give a value to two functions, then combine.', 'fn fn fn any → any', 'phi Φ phoenix lift split']
    },
    Recursion: {
      Y: ['λf.(λx.f (x x)) (λx.f (x x))', 'Curry’s fixed point, for recursion. Can run forever.', 'fn → any', 'fixed point fix recursion loop curry sage why'],
      THETA: ['(λxy.y (x x y)) (λxy.y (x x y))', 'Turing’s fixed point, as in the video.', 'fn → any', 'Θ turing fixed point fix recursion'],
      Z: ['λf.(λx.f (λv.x x v)) (λx.f (λv.x x v))', 'A fixed point that waits for its input.', 'fn → any', 'strict fixed point fix recursion'],
      FACTREC: ['Y (λrn.ZERO n 1 (MUL n (r (PRED n))))', 'Factorial that calls itself.', 'num → num', '! recursive factorial'],
      SUMREC: ['Y (λrn.ZERO n 0 (ADD n (r (PRED n))))', 'Sum from 1 to n that calls itself.', 'num → num', 'recursive total'],
      OMEGA: ['(λx.x x) (λx.x x)', 'Self-application that never finishes.', '→ any', 'Ω infinite loop forever diverge']
    },
    Combinators: {
      I: ['λx.x', 'Return the input unchanged.', 'any → any', 'identity id idiot same'],
      K: ['λxy.x', 'Keep the first input, discard the second.', 'any any → any', 'constant const kestrel'],
      KI: ['λxy.y', 'Keep the second input, discard the first.', 'any any → any', 'kite'],
      S: ['λxyz.x z (y z)', 'Share the last input with both functions.', 'fn fn any → any', 'starling substitution'],
      B: ['λfgx.f (g x)', 'Compose two functions.', 'fn fn any → any', '. ∘ compose bluebird after'],
      C: ['λfxy.f y x', 'Flip the order of two inputs.', 'fn any any → any', 'flip cardinal swap'],
      W: ['λfx.f x x', 'Use an input twice.', 'fn any → any', 'warbler duplicate join'],
      M: ['λx.x x', 'Apply a function to itself.', 'fn → any', 'mockingbird self ω'],
      T: ['λxf.f x', 'Give a value to a function.', 'any fn → any', 'thrush hold'],
      V: ['λxyf.f x y', 'Hold two values for a function.', 'any any fn → any', 'vireo pair'],
      L: ['λxy.x (y y)', 'Apply to a self-application.', 'fn fn → any', 'lark'],
      U: ['λxy.y (x x y)', 'Turing’s building block for recursion.', 'fn fn → any', 'turing bird'],
      O: ['λxy.y (x y)', 'Owl. Like SUCC for raw functions.', 'fn fn → any', 'owl'],
      D: ['λabcd.a b (c d)', 'Compose on the second input.', 'fn any fn any → any', 'dove'],
      E: ['λabcde.a b (c d e)', 'Compose a two-input function on the second input.', 'fn any fn any any → any', 'eagle'],
      F: ['λabc.c b a', 'Reverse three.', 'any any fn → any', 'finch'],
      G: ['λabcd.a d (b c)', 'Goldfinch.', 'fn fn any any → any', 'goldfinch'],
      H: ['λabc.a b c b', 'Use the second input again.', 'fn any any → any', 'hummingbird'],
      J: ['λabcd.a b (a d c)', 'Jay.', 'fn any any any → any', 'jay'],
      Q: ['λabc.b (a c)', 'Compose in reading order.', 'fn fn any → any', 'queer bird'],
      R: ['λabc.b c a', 'Rotate three.', 'any fn any → any', 'robin'],
      BB: ['λabcd.a (b c d)', 'Compose after a two-input function.', 'fn fn any any → any', 'blackbird'],
      IOTA: ['λx.x S K', 'One combinator that builds all others.', 'fn → any', 'ι universal']
    }
  };
  const library = Object.assign({}, ...Object.values(groups));
  const aliases = {PLUS:'ADD', MULT:'MUL', TIMES:'MUL', ISZERO:'ZERO', ID:'I', FIRST:'FST', SECOND:'SND', EXP:'POW',
    MINUS:'SUB', FACTORIAL:'FACT', AVERAGE:'AVG', FIBONACCI:'FIB', SOME:'JUST', NONE:'NOTHING', FLIP:'C', COMPOSE:'B', CONST:'K', IDENTITY:'I', NONZERO:'POSITIVE'};
  const signature = name => {
    const [inputs,output]=(library[aliases[name]||name]?.[2]||'→ any').split('→');
    return {inputs:inputs.trim().split(' ').filter(Boolean),output:output.trim()};
  };
  let serial = 0;
  // Above this, repeats are drawn as one block with the count written on it.
  // Tromp's notation gives each repeat a strand of its own, which stops being
  // readable long before it stops being correct.
  const strands=16, blockRows=3, blockHeight=5;
  const raised=n=>String(n).replace(/\d/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  // Writing out half a million digits is slow, and each frame asks again.
  let lastCount=0n,lastDigits='0';
  function digitsOf(n) {
    if(n!==lastCount) {lastDigits=String(n);lastCount=n;}
    return lastDigits;
  }
  function shorten(s,limit) {
    if(s.length<=limit) return s;
    const power='10'+raised(s.length-1);
    if(/^10*$/.test(s)) return power;
    const head=s.slice(1,3).replace(/0+$/,'');
    return s[0]+(head?'.'+head:'')+'·'+power;
  }
  const countLabel=n=>'×'+shorten(digitsOf(n),6);
  const exponent=n=>{
    const s=digitsOf(n);
    return s.length<=30?raised(s):'^('+shorten(s,6)+')';
  };
  // Variables point to a particular binder, never to a spelling. A beta
  // substitution can therefore move under a lambda without capturing names.
  function node(kind, section, fields, depth, size, id = ++serial) {
    if (depth > 900 || size > 18000) throw Error('This term is too large to draw. Try smaller inputs.');
    return {kind, section, id, depth, size, ...fields};
  }
  function variable(name, ref, s, id) {
    return node('var',s,{name,ref,normal:true,cols:1,rows:0},0,1,id);
  }
  function abs(name, body, s, id) {
    return node('abs',s,{name,body,normal:body.normal,cols:body.cols,rows:body.rows+1},body.depth+1,body.size+1,id);
  }
  function app(fn, arg, s, id, count=1n) {
    // Results can grow longer than either input. Fold long chains of the
    // same bound variable into the same representation as a large numeral.
    let run=1;
    const repeats=t=>fn.kind==='var' && fn.ref!==null && t.kind==='app' && t.fn.kind==='var' && t.fn.ref===fn.ref;
    if(repeats(arg)) {
      run+=arg.run;
      if(run>strands || count>1n || arg.count>1n || arg.depth>800) {
        while(repeats(arg)) {
          count+=arg.count;
          arg=arg.arg;
        }
        run=1;
      }
    }
    // A short run of one variable still gets a strand for each repeat.
    const copies=fn.kind==='var' && count<=BigInt(strands) ? Number(count) : 1;
    const block=count>1n && copies===1;
    // Spare columns between function and argument make room for the count.
    const pad=block?Math.max(0,Math.ceil((countLabel(count).length*2.5+1)/4)-fn.cols):0;
    const cols=fn.cols*copies+pad+arg.cols, rows=Math.max(fn.rows,arg.rows)+(block?blockRows:copies);
    return node('app',s,{fn,arg,count,run,copies,block,pad,cols,rows,normal:fn.kind!=='abs' && fn.normal && arg.normal},
      Math.max(fn.depth,arg.depth)+1,fn.size+arg.size+1,id);
  }
  function numeral(digits,s) {
    const n=BigInt(digits), f=++serial, x=++serial;
    let body=variable('x',x,s);
    // A run denotes f (f (... x)). Keep large decimal inputs exact, without
    // allocating a variable and an application for every repetition.
    if (n > BigInt(strands)) body=app(variable('f',f,s),body,s,undefined,n);
    else for(let k=0;k<Number(n);k++) body=app(variable('f',f,s),body,s);
    return abs('f',abs('x',body,s,x),s,f);
  }
  function parse(text, section=0) {
    if (text.length>12000) throw Error('Expression too long. Use up to 12,000 characters.');
    const source=text.replaceAll('\\','λ').replaceAll('Ω','OMEGA');
    const tokens=[...source.matchAll(/[A-Z_]+|[a-z]'*|\d+|[^\s]/gu)];
    let pos=0;
    const scope=new Map();
    const peek=()=>tokens[pos]?.[0];
    function atom(depth) {
      if(depth>160) throw Error('Too many nested parentheses or lambdas.');
      const t=peek();
      pos++;
      if(t==='(') {
        const tree=expression(depth+1);
        if(peek()!==')') throw Error('Expected a closing parenthesis.');
        pos++;
        return tree;
      }
      if(t==='λ') {
        const bindings=[];
        while (/^[a-z]/.test(peek()||'')) {
          const name=peek(), id=++serial;
          bindings.push([name,scope.get(name),id]);
          scope.set(name,id);
          pos++;
        }
        if(!bindings.length || peek()!=='.') throw Error('Write a function like λx.x or λxy.x y.');
        pos++;
        let body=expression(depth+1);
        for (const [name,old,id] of bindings.reverse()) {
          scope.set(name,old);
          body=abs(name,body,section,id);
        }
        return body;
      }
      if (/^\d/.test(t)) return numeral(t,section);
      if (/^[a-z]/.test(t)) return variable(t,scope.get(t)??null,section);
      const key=t.replaceAll('_','');
      const def=library[aliases[key]||key];
      if (def) return parse(def[0],section).root;
      throw Error('Unknown term “'+t+'”. Use a block name, a natural number or a lowercase variable.');
    }
    const pieces=[];
    function expression(depth) {
      let value;
      while(peek() && peek()!==')') {
        const start=tokens[pos].index;
        const child=atom(depth);
        if(!depth) {
          const end=tokens[pos-1];
          const raw=source.slice(start,end.index+end[0].length);
          pieces.push(raw.startsWith('(') ? raw.slice(1,-1).trim() : raw);
        }
        value=value?app(value,child,section):child;
      }
      if(!value) throw Error('Expected a term. Try ADD 2 3.');
      return value;
    }
    const root=expression(0);
    if(peek()) throw Error('Unexpected closing parenthesis.');
    return {root,pieces};
  }
  function compile(terms) {
    serial=0;
    let root;
    const spans=[];
    for(const [index,text] of terms.entries()) {
      const child=parse(text,index).root;
      spans.push({x:4*(root?.cols||0),w:4*child.cols-1});
      root=root?app(root,child,-1):child;
    }
    return {root,spans};
  }
  // Each copy remembers its original, so the view can move it out of there.
  function copy(t,refs=new Map()) {
    let next;
    if(t.kind==='var') next=variable(t.name,refs.get(t.ref)??t.ref,t.section);
    else if(t.kind==='abs') {
      const id=++serial;
      refs.set(t.id,id);
      next=abs(t.name,copy(t.body,refs),t.section,id);
    } else next=app(copy(t.fn,refs),copy(t.arg,refs),t.section,undefined,t.count);
    next.from=t.id;
    return next;
  }
  function substitute(t,ref,arg,used={value:false}) {
    if(t.kind==='var') {
      if(t.ref!==ref) return t;
      if(used.value) return copy(arg);
      used.value=true;
      return arg;
    }
    if(t.kind==='abs') {
      const body=substitute(t.body,ref,arg,used);
      return body===t.body?t:abs(t.name,body,t.section,t.id);
    }
    const f=substitute(t.fn,ref,arg,used), a=substitute(t.arg,ref,arg,used);
    return f===t.fn && a===t.arg ? t : app(f,a,t.section,t.id,t.count);
  }
  // Cache normality on immutable subtrees. Each step follows just the path
  // to its redex and shares untouched branches with the previous frame.
  // A repeat of a repeat needs no unrolling. These two shortcuts replace a
  // very long run of steps with the one that they add up to:
  //   (λx. g^m x)^k y  is  g^(m·k) y
  //   (λf x. f^m x)^k g  is  (λf x. f^(m^k) x) g
  function run(body,end) {
    if(body.kind!=='app'||body.fn.kind!=='var'&&mentions(body.fn,end)) return null;
    const g=body.fn;
    let total=0n,u=body;
    while(u.kind==='app'&&(u===body||g.kind==='var'&&u.fn.kind==='var'&&u.fn.ref===g.ref)) {total+=u.count;u=u.arg;}
    return u.kind==='var'&&u.ref===end&&!(g.kind==='var'&&g.ref===end)?{g,total,last:u}:null;
  }
  function combine(t) {
    const {fn,arg,count,section,id}=t;
    if(fn.body.kind==='var'&&fn.body.ref===fn.id) return arg;
    const line=run(fn.body,fn.id);
    if(line) return app(line.g,arg,section,id,line.total*count);
    const inner=fn.body.kind==='abs'&&run(fn.body.body,fn.body.id);
    if(!inner||inner.g.kind!=='var'||inner.g.ref!==fn.id) return null;
    const bits=(inner.total.toString(2).length-1)*Number(count);
    if(inner.total>1n&&bits>4e6) throw Error('This number has more than a million digits, too many to work out here.');
    const body=app(inner.g,inner.last,fn.body.body.section,undefined,inner.total**count);
    body.from=fn.body.body.id;
    return app(abs(fn.name,abs(fn.body.name,body,fn.body.section,fn.body.id),fn.section,fn.id),arg,section,id);
  }
  function remaining(t) {
    const rest=app(copy(t.fn),t.arg,t.section,undefined,t.count-1n);
    rest.from=t.id;
    return rest;
  }
  function step(t, order='normal') {
    if(t.normal) return t;
    if(t.kind==='abs') return abs(t.name,step(t.body,order),t.section,t.id);
    const {fn,arg,count,section,id}=t;
    if(count>1n && fn.kind==='abs' && (order==='normal'||(fn.normal && arg.normal))) {
      const combined=combine(t);
      if(combined) return combined;
    }
    if(fn.kind==='abs' && (order==='normal'||(fn.normal && arg.normal && count===1n))) {
      const value=count===1n?arg:remaining(t);
      return substitute(fn.body,fn.id,value);
    }
    // Every copy in a block is the same, so they all reduce together.
    if(count>1n && !fn.normal) return app(step(fn,order),arg,section,id,count);
    if(count>1n && fn.kind==='abs' && arg.normal) {
      const inner=step(app(copy(fn),arg,section),order);
      return app(fn,inner,section,id,count-1n);
    }
    if(!fn.normal) return app(step(fn,order),arg,section,id);
    return app(fn,step(arg,order),section,id,count);
  }
  function decode(t, first='') {
    if(!t?.normal || t.kind!=='abs') return '';
    const b=t.body;
    if(b.kind!=='abs') return b.kind==='var'&&b.ref===t.id?'I':'';
    let u=b.body, n=0n;
    if(u.kind==='var' && u.ref===t.id) return first==='K'?'K':'TRUE';
    while(u.kind==='app' && u.fn.kind==='var' && u.fn.ref===t.id) {
      n+=u.count;
      u=u.arg;
    }
    if(u.kind!=='var'||u.ref!==b.id) return '';
    if(!n) {
      // The three encodings coincide. Prefer the producing block, then
      // the conventional parameters used by the library for nested terms.
      const type=/^\d+$/.test(first)?'num':first==='list'||first==='bool'||first==='num'?first:signature(first).output;
      if(type==='list') return 'NIL';
      if(type==='bool') return 'FALSE';
      if(type!=='num') {
        return ({fx:'0',ab:'FALSE',cz:'NIL'})[t.name+b.name] || '0 / FALSE';
      }
    }
    return digitsOf(n);
  }
  function redex(t,order) {
    while(t && !t.normal) {
      if(t.kind==='abs') t=t.body;
      else if(t.fn.kind==='abs' && (order==='normal'||(t.fn.normal && t.arg.normal))) return t;
      else t=t.fn.normal?t.arg:t.fn;
    }
  }
  function scene(root,first,order='normal') {
    if(!root) return {lines:[],formula:[],tokens:[],normal:true,width:0,height:0,size:0,result:''};
    const lines=[], formula=[], tokens=[], names=new Map(), free=new Set(), active=new Set();
    const nextStep=redex(root,order);
    let argument='',inArgument=false;
    function findFree(t) {
      if(t.kind==='var' && t.ref===null) free.add(t.name);
      if(t.kind==='abs') findFree(t.body);
      if(t.kind==='app') {findFree(t.fn);findFree(t.arg);}
    }
    findFree(root);
    function write(str,s,t,part) {
      // Tokens let the written expression move along with the diagram.
      if(tokens.length<=240) tokens.push({str,s,key:t.id+part,from:t.from&&t.from+part});

      if(inArgument && argument.length<64) argument+=str;
      if(formula.length && formula.at(-1).s===s) formula.at(-1).str+=str;
      else formula.push({str,s});
    }
    function rect(t,part,x,y,w,h,label,text) {
      const binder=t.kind==='abs'?t.id:t.ref;
      const next=nextStep && (inArgument || binder===nextStep.fn.id || t===nextStep);
      lines.push({key:t.id+part,from:t.from&&t.from+part,s:t.section,x,y,w,h,label,binder,next,text});
    }
    const offset=free.size?2:0;
    // Tromp coordinates are measured in stroke widths. Each occurrence
    // occupies four columns, and each lambda or application adds two rows.
    function draw(t,x,y,end,context=0) {
      const s=t.section;
      if(t.kind==='var') {
        const binding=names.get(t.ref), name=binding?.name||t.name, start=binding?.y??0;
        write(name,s,t,'v');
        rect(t,'v',x+1,start,1,end-start+1,(binding?'Bound variable ':'Free variable ')+name);
        return;
      }
      if(t.kind==='abs') {
        let name=t.name;
        while(active.has(name)||free.has(name)) name+="'";
        names.set(t.id,{name,y});
        active.add(name);
        if(context>0) write('(',s,t,'(');
        if(context!==-1) write('λ',s,t,'l');
        write(name,s,t,'n');
        if(t.body.kind!=='abs') write('. ',s,t,'.');
        draw(t.body,x,y+2,end,-1);
        if(context>0) write(')',s,t,')');
        active.delete(name);
        rect(t,'l',x,y,4*t.cols-1,1,'Abstraction λ'+name);
        return;
      }
      if(context===2) write('(',s,t,'(');
      const next=x+(t.fn.cols+t.pad)*4, row=y+(t.rows-(t.block?blockRows:1))*2;
      draw(t.fn,x,y,row,1);
      if(t.count>1n) {
        write(exponent(t.count),s,t,'^');
      }
      write(' ',s,t,' ');
      if(t===nextStep) inArgument=true;
      const extra=t.copies-1;
      if(extra) {
        const binding=names.get(t.fn.ref),start=binding?.y??0;
        for(let j=1;j<=extra;j++) {
          const left=x+4*j+1,level=row-2*j;
          rect(t.fn,'v'+j,left,start,1,level-start+1,(binding?'Bound variable ':'Free variable ')+(binding?.name||t.fn.name));
          rect(t,'o'+j,left,level,1,3,'Application output');
          rect(t,'a'+j,left,level,5,1,'Application');
        }
      }
      draw(t.arg,next+extra*4,y,row-2*extra,2);
      if(t===nextStep) inArgument=false;
      if(context===2) write(')',s,t,')');
      rect(t,'o',x+1,row,1,end-row+1,'Application output');
      rect(t,'a',x+1,row,next-x+1,t.block?blockHeight:1,t.block?'Application, repeated '+(t.count<1000000n?t.count:countLabel(t.count).slice(1))+' times':'Application',t.block?countLabel(t.count):undefined);
    }
    if(root.cols>10000) throw Error('Too many columns to render. Try fewer blocks.');
    draw(root,0,offset,offset+root.rows*2);
    const substitution=nextStep && {
      name:names.get(nextStep.fn.id).name,
      argument:nextStep.count>1n?'repeated argument':argument.length>45?argument.slice(0,44)+'…':argument
    };
    return {lines,formula,tokens:tokens.length<=240?tokens:[],substitution,width:root.cols*4-1,height:root.rows*2+1+offset,size:root.size,
      normal:root.normal,result:decode(root,first)};
  }
  // ---- Meaning. Any normal form gets a name, a reason and, for a function,
  // a small table of what it does to ordinary inputs.
  const typeNames={num:'number',bool:'boolean',list:'list',pair:'pair',fn:'function',int:'signed number',tree:'tree',maybe:'maybe',either:'either',any:'value'};
  const a=word=>(/^[aeiou]/.test(word)?'an ':'a ')+word;
  const times=n=>n==='1'?'once':n==='2'?'twice':shorten(n,24)+' times';
  const producer=term=>{
    const name=(term||'').trim().match(/^\(*\s*([A-Z_]+|\d+)/)?.[1]?.replaceAll('_','');
    return name&&(aliases[name]||name);
  };
  function build(terms) {
    return terms.map(t=>parse(t).root).reduce((f,x)=>app(f,x,0));
  }
  function settle(t,steps,deadline) {
    try {
      for(let i=0;i<steps && !t.normal;i++) {
        if(t.size>6000 || (i%16===0 && Date.now()>deadline)) return null;
        t=step(t);
      }
      return t.normal?t:null;
    } catch {return null;}
  }
  const mentions=(t,ref)=>t.kind==='var'?t.ref===ref:t.kind==='abs'?mentions(t.body,ref):mentions(t.fn,ref)||mentions(t.arg,ref);
  function spine(t) {
    const args=[];
    while(t.kind==='app') {
      if(t.count>1n) return null;
      args.unshift(t.arg);t=t.fn;
    }
    return {head:t,args};
  }
  // Two terms are the same function when their nameless forms match.
  function nameless(t,depth=0,scope=new Map()) {
    if(t.kind==='var') return scope.has(t.ref)?String(depth-scope.get(t.ref)):t.name+'!';
    if(t.kind==='abs') {
      scope.set(t.id,depth);
      return 'λ'+nameless(t.body,depth+1,scope);
    }
    return '('+nameless(t.fn,depth,scope)+(t.count>1n?'^'+t.count:'')+' '+nameless(t.arg,depth,scope)+')';
  }
  let known;
  function lookup(t) {
    if(t.size>120||t.kind!=='abs') return '';
    if(!known) {
      known=new Map();
      const until=Date.now()+400;
      for(const name of ['TRUE','FALSE','I',...Object.keys(library)]) {
        if(groups.Recursion[name]) continue;
        const n=settle(parse(name).root,60,until);
        if(n && n.size<=120) {
          const key=nameless(n);
          if(!known.has(key)) known.set(key,name);
        }
      }
    }
    return known.get(nameless(t))||'';
  }
  function listItems(t) {
    if(t.kind!=='abs'||t.body.kind!=='abs') return null;
    const c=t.id,z=t.body.id,items=[];
    let u=t.body.body;
    while(u.kind==='app') {
      const s=spine(u);
      if(!s||s.head.kind!=='var'||s.head.ref!==c||s.args.length!==2) return null;
      if(mentions(s.args[0],c)||mentions(s.args[0],z)) return null;
      items.push(s.args[0]);
      u=s.args[1];
    }
    return u.kind==='var'&&u.ref===z&&items.length?items:null;
  }
  // What a normal form most plausibly encodes. The hint is an expected type.
  function identify(t,hint='any',depth=0) {
    const plain=decode(t,hint);
    if(/^\d+$/.test(plain)) return {kind:'num',value:plain};
    if(plain==='TRUE'||plain==='FALSE') return {kind:'bool',value:plain};
    if(plain==='NIL') return {kind:'list',value:'[ ]'};
    if(plain==='0 / FALSE') return {kind:'zero',value:'0'};
    if(depth<4 && t.kind==='abs') {
      const items=listItems(t);
      if(items) return {kind:'list',length:items.length,value:'['+items.slice(0,12).map(x=>identify(x,items.some(y=>/^[1-9]/.test(decode(y,'num')))?'num':'any',depth+1).value).join(', ')+(items.length>12?', …':'')+']'};
      const s=spine(t.body);
      if(s && s.args.length>1 && s.head.kind==='var' && s.head.ref===t.id && !s.args.some(x=>mentions(x,t.id))) {
        const numeric=hint==='int'||s.args.some(y=>/^[1-9]/.test(decode(y,'num')));
        const parts=s.args.map(x=>identify(x,numeric?'num':'any',depth+1));
        if(hint==='int' && parts.length===2 && parts.every(p=>p.kind==='num')) {
          const n=BigInt(parts[0].value)-BigInt(parts[1].value);
          return {kind:'int',value:(n>0n?'+':n<0n?'−':'')+(n<0n?-n:n)};
        }
        return {kind:'pair',length:parts.length,value:'('+parts.map(p=>p.value).join(', ')+')'};
      }
    }
    const name=lookup(t);
    if(name) return {kind:'fn',name,value:name};
    return {kind:t.kind==='abs'?'fn':'open',value:'ƒ'};
  }
  // These encodings look like ordinary functions. Only the type of the
  // block that made one says how to read it.
  function container(t,type) {
    if(!['maybe','either','tree'].includes(type)||t.kind!=='abs'||t.body.kind!=='abs') return '';
    const first=t.id,second=t.body.id,body=t.body.body,s=spine(body);
    const plain=x=>x.kind!=='abs'||x.size<400?identify(x).value:'ƒ';
    if(!s||s.head.kind!=='var') return '';
    if(type==='maybe') {
      if(body.kind==='var') return body.ref===first?'NOTHING':'';
      return s.head.ref===second&&s.args.length===1?'JUST '+plain(s.args[0]):'';
    }
    if(type==='either') return s.args.length!==1?'':s.head.ref===first?'LEFT '+plain(s.args[0]):s.head.ref===second?'RIGHT '+plain(s.args[0]):'';
    const walk=x=>{
      if(x.kind==='var') return x.ref===second?'·':null;
      const n=spine(x);
      if(!n||n.head.kind!=='var'||n.head.ref!==first||n.args.length!==3) return null;
      const l=walk(n.args[0]),r=walk(n.args[2]);
      return l&&r?'('+l+' '+plain(n.args[1])+' '+r+')':null;
    };
    return walk(body)||'';
  }
  // The written form again, with every recognisable piece called by its name.
  function readable(root) {
    let out='';
    const free=new Set(),active=new Map();
    const findFree=t=>t.kind==='var'?t.ref===null&&free.add(t.name):t.kind==='abs'?findFree(t.body):(findFree(t.fn),findFree(t.arg));
    findFree(root);
    const taken=name=>free.has(name)||[...active.values()].includes(name);
    function write(t,context) {
      if(out.length>420) return;
      if(t.kind==='var') {out+=active.get(t.ref)||t.name;return;}
      if(t.kind==='abs') {
        if(t!==root && t.size<=60) {
          const id=identify(t);
          // Inside λa.λb the second lambda belongs to the first. Name it only
          // when it is clearly a number of its own.
          const name=id.kind==='zero'?'FALSE':id.value;
          if(name!=='ƒ' && !['list','pair'].includes(id.kind) && (context!==-1||/^[1-9]/.test(name))) {
            out+=(context===-1?'. ':'')+name;
            return;
          }
        }
        let name=t.name;
        while(taken(name)) name+="'";
        active.set(t.id,name);
        if(context>0) out+='(';
        out+=(context===-1?'':'λ')+name+(t.body.kind==='abs'?'':'. ');
        write(t.body,t.body.kind==='abs'?-1:0);
        if(context>0) out+=')';
        active.delete(t.id);
        return;
      }
      if(context===2) out+='(';
      write(t.fn,1);
      if(t.count>1n) out+=exponent(t.count);
      out+=' ';
      write(t.arg,2);
      if(context===2) out+=')';
    }
    write(root,0);
    return out.length>400?out.slice(0,399)+'…':out;
  }
  function probe(root,types,deadline) {
    const samples={num:['0','1','2','3','4'],bool:['TRUE','FALSE']};
    if(!types.length||types.length>2||types.some(t=>!samples[t])) return null;
    const sets=types.length===1?samples[types[0]].map(x=>[x]):
      samples[types[0]].slice(0,3).flatMap(x=>samples[types[1]].slice(0,3).map(y=>[x,y]));
    const rows=[];
    for(const inputs of sets) {
      let t=root;
      try {for(const x of inputs) t=app(t,parse(x).root,0);} catch {return null;}
      const done=settle(t,500,deadline);
      if(!done) return null;
      rows.push([inputs,identify(done)]);
    }
    // One clear answer settles the ambiguous zeros in the other rows.
    const kinds=new Set(rows.map(r=>r[1].kind));
    if([...kinds].some(k=>!['num','bool','zero'].includes(k))) return null;
    if(kinds.has('num')&&kinds.has('bool')) return null;
    const bool=kinds.has('bool')||(!kinds.has('num')&&types[0]==='bool');
    return rows.map(([inputs,out])=>[inputs.join(' '),out.kind==='zero'&&bool?'FALSE':out.value]);
  }
  function explain(terms,root) {
    const deadline=Date.now()+450;
    let parts=terms;
    if(parts.length===1) parts=parse(parts[0]).pieces;
    // (ADD 2) 5 reads the same as ADD 2 5.
    while(parts.length>1) {
      let inner;
      try {inner=parse(parts[0]).pieces;} catch {break;}
      if(inner.length<2) break;
      parts=[...inner,...parts.slice(1)];
    }
    const head=producer(parts[0]), args=parts.slice(1);
    const headIsName=!!library[head] && /^[A-Z_]+$/.test(parts[0]);
    const {inputs,output}=headIsName?signature(head):{inputs:[],output:'any'};
    const source=[parts[0],...args.map(x=>/^(?:[a-z]'*|[A-Z_]+|\d+)$/.test(x)?x:'('+x+')')];
    const missing=headIsName?inputs.slice(args.length):[];
    const extra=headIsName && inputs.length?args.slice(inputs.length):[];
    let id=identify(root,missing.length||extra.length?'any':/^\d+$/.test(head||'')&&!args.length?'num':output);
    const result={kind:id.kind,value:id.value,exact:'',title:'',text:'',why:'',table:null,columns:null,expected:true,readable:readable(root)};
    const same='0, FALSE and the empty list are the same lambda term. Its context decides which one it is.';
    let probing=[];

    const held=!missing.length&&!extra.length&&['maybe','either','tree'].includes(output)?container(root,output):'';
    if(held) {
      id={kind:output,value:held};
      result.value=held;result.kind=output;
      result.title={maybe:'Maybe',either:'Either',tree:'Tree'}[output];
      result.text={maybe:held==='NOTHING'?'There is no value. Use ORELSE or MAYBE to supply one.':'There is a value inside. Use MAYBE or ORELSE to take it out.',
        either:'One of two alternatives. Use EITHER to handle both.',tree:held==='·'?'An empty tree.':'Each group is a left branch, a value and a right branch. A dot is empty.'}[output];
    } else if(id.kind==='num') {
      result.title='Number';
      result.text=id.value==='0'?same:'It applies a function '+times(id.value)+(BigInt(id.value)<=6n?': λf x. '+'f ('.repeat(Math.max(0,Number(id.value)-1))+'f x'+')'.repeat(Number(id.value)-1):'.');
    } else if(id.kind==='bool') {
      result.title='Boolean';
      result.text=id.value==='TRUE'?'It takes two values and returns the first.':'It takes two values and returns the second.'+(output==='bool'?'':' '+same);
    } else if(id.kind==='zero') {
      result.title='Zero or FALSE';result.text=same;
    } else if(id.kind==='list') {
      result.title='List';
      result.text=id.length?'It holds '+id.length+(id.length===1?' value.':' values.'):'It holds nothing. '+same;
    } else if(id.kind==='pair') {
      result.title=id.length===2?'Pair':id.length+' values together';
      result.text='It hands its '+(id.length===2?'two':id.length)+' values to whatever function comes next.';
    } else if(id.kind==='int') {
      result.title='Signed number';result.text='It is stored as a pair. The value is the first number minus the second.';
    }

    if(headIsName && missing.length && (id.kind==='fn'||args.length)) {
      const n=missing.length;
      result.kind='fn';result.expected=args.length===0;
      result.value=id.name||source.join(' ')+' '+missing.map(()=>'_').join(' ');
      result.title=args.length?'Unfinished: needs '+(n===1?'1 more input':n+' more inputs'):'Function of '+(n===1?'1 input':n+' inputs');
      result.text=args.length?head+' takes '+inputs.length+' inputs and has '+args.length+'. Add '+
        (n===1?a(typeNames[missing[0]]):n+' more values')+' to finish it.':library[head][1];
      if(args.length) result.why='A function with too few inputs is still a value. It waits for the rest.';
      if(id.name&&id.name!==head) result.text+=' On its own this is the same function as '+id.name+'.';
      probing=missing;
    } else if(id.kind==='fn'||id.kind==='open') {
      result.expected=false;
      if(id.name) {
        result.title='Function';
        result.text='This is the same function as '+id.name+'. '+library[id.name][1];
        probing=signature(id.name).inputs;
      } else if(root.kind==='abs') {
        let n=0,t=root;
        while(t.kind==='abs') {n++;t=t.body;}
        result.title='Function of '+(n===1?'1 input':n+' inputs');
        result.value='ƒ';
        result.text='This is a valid term, but not a number, a boolean or a list. It is waiting for '+(n===1?'an input.':n+' inputs.');
      } else {
        const s=spine(root),name=s?.head.name||'a variable';
        result.title=root.kind==='var'?'Free variable':'Stuck on '+name;
        result.value=root.kind==='var'?root.name:name+' …';
        result.text='Nothing defines '+name+', so '+(root.kind==='var'?'there is nothing left to do.':'it cannot use its input'+(s?.args.length===1?'':'s')+'. Replace '+name+' with a block to continue.');
      }
    }
    // Find where a sensible value was handed something it cannot use.
    let used=source;
    if(extra.length) {
      const done=settle(build(parts.slice(0,1+inputs.length)),2500,deadline);
      const value=done&&identify(done,output);
      if(value && value.value!=='ƒ') {
        const first=source.slice(0,1+inputs.length).join(' ');
        used=[value.value,...source.slice(1+inputs.length)];
        result.why=head+' takes '+inputs.length+(inputs.length===1?' input':' inputs')+', and '+first+' already gives '+value.value+'. ';
      }
    }
    const lead=used[0], rest=used.slice(1);
    if(rest.length===1 && /^\d+$/.test(lead) && /^\d+$/.test(rest[0]) && id.kind==='num') {
      result.why+='Giving '+rest[0]+' to '+lead+' repeats '+rest[0]+' '+times(lead)+', which makes a power: '+rest[0]+raised(lead)+' = '+shorten(id.value,15)+'.';
    } else if(rest.length && /^\d+$/.test(lead)) {
      result.why+=lead==='0'?'Used as a function, 0 ignores '+rest[0]+' and returns what comes next.':
        'Used as a function, '+lead+' repeats the next block '+times(lead)+', so this is '+rest[0]+' applied '+times(lead)+(rest[1]?', starting from '+rest[1]+'.':', still waiting for a starting value.');
    } else if(rest.length && (lead==='TRUE'||lead==='FALSE') && (extra.length||head===lead)) {
      result.why+='Used as a function, '+lead+' keeps the '+(lead==='TRUE'?'first':'second')+' of the next two values'+
        (rest.length>1?'.':'. It has only one so far.');
    } else if(extra.length && result.why) result.why+='The remaining '+(extra.length===1?'block is':'blocks are')+' then given to that value.';
    // Compare each input with the kind of value that the block expects.
    if(headIsName && !extra.length && !missing.length) {
      for(const [i,type] of inputs.entries()) {
        if(type==='any'||!args[i]) continue;
        const done=settle(build([args[i]]),800,deadline);
        const got=done&&identify(done,signature(producer(args[i])).output);
        if(!got||got.kind==='zero'||got.kind==='open'||got.kind===type) continue;
        if(['0','FALSE','[ ]'].includes(got.value)) continue;
        if(type==='fn'||['int','tree','maybe','either'].includes(type)) continue;
        result.expected=false;
        result.why='Input '+(i+1)+' of '+head+' should be '+a(typeNames[type])+', but '+source[i+1]+' is '+a(typeNames[got.kind])+'. Lambda calculus has no types, so it runs anyway and the answer may not mean much.';
        break;
      }
    }
    if(root.kind==='abs' && ['fn'].includes(result.kind)) {
      const tries=probing.length?[probing]:[['num'],['bool'],['bool','bool'],['num','num']];
      for(const types of tries) {
        const rows=Date.now()<deadline && probe(root,types,deadline);
        if(rows) {result.table=rows;result.columns=types.map(t=>typeNames[t]);break;}
      }
      const outs=result.columns?.length===1&&result.table.length===5?result.table.map(r=>Number(r[1])):[];
      if(outs.length&&outs.every(Number.isSafeInteger)&&!(headIsName&&!args.length)) {
        const step=outs[1]-outs[0],line=outs.every((v,i)=>v===outs[0]+step*i);
        if(line) result.text+=' Given a number, it '+(step===0?'always answers '+outs[0]:step===1?(outs[0]?'adds '+outs[0]:'returns it unchanged'):
          'multiplies it by '+step+(outs[0]?' and adds '+outs[0]:''))+'.';
      }
    }
    // Numbers past this length are shown rounded, like 9.87·10²⁹.
    if(/^\d+$/.test(result.value)) {
      const digits=result.value.length;
      if(digits>15&&digits<=5000) result.exact=result.value;
      result.value=shorten(result.value,15);
      if(digits>15) result.text='A number with '+digits.toLocaleString('en-US')+' digits. '+result.text;
    }
    return result;
  }
  // A quick answer for the search field. Gives up on anything slow.
  function preview(text) {
    try {
      const done=settle(parse(text).root,3000,Date.now()+60);
      if(!done) return '';
      const name=producer(text),{inputs,output}=signature(name);
      if(library[name]&&parse(text).pieces.length-1!==inputs.length) return '';
      const value=container(done,output)||identify(done,output).value;
      return value==='ƒ'?'':value;
    } catch {return '';}
  }
  // How long a step deserves, from 0 to 1. A step that rewrites everything
  // always gets its full time. The larger the diagram, the more a small
  // change is hurried along. Small diagrams never rush.
  function pace(before,after) {
    const [early,late]=before.index<=after.index?[before,after]:[after,before];
    const kept=new Set(early.lines.map(l=>l.key)),total=Math.max(early.lines.length,late.lines.length,1);
    const touched=early.lines.filter(l=>l.next).length+late.lines.filter(l=>!kept.has(l.key)).length;
    const crowd=Math.max(0,Math.log2(total/45));
    return Math.max(.035,Math.min(1,touched/total)**(crowd*.45));
  }
  function machine(terms,order='normal') {
    const {root,spans}=compile(terms);
    let current=root, index=0, weight=0;
    const history=[];
    function seek(to, budget=Infinity) {
      const start=Date.now();
      if(to<index) {
        if(index-to>history.length) {
          history.length=0; weight=0; current=root; index=0;
        } else while(index>to) {
          current=history.pop(); weight-=current.size; index--;
        }
      }
      while(index<to && current && !current.normal) {
        const next=step(current,order);
        history.push(current);
        weight+=current.size;
        while(history.length>512 || weight>150000) weight-=history.shift().size;
        current=next;
        index++;
        if(index%32===0 && Date.now()-start>=budget) break;
      }
      return index>=to||!current||current.normal;
    }
    function frame() {
      const hint=current?.normal && current.section>=0 ? terms[current.section] : terms[0];
      const producer=(hint||'').match(/^[A-Z_]+|^\d+\s*$/)?.[0];
      const first=aliases[producer]||producer||terms[0];
      return {...scene(current,first,order),spans:index===0?spans:[],index};
    }
    function meaning() {
      if(!current?.normal) return null;
      try {return explain(terms,current);} catch {return null;}
    }
    return {seek,frame,meaning,at:()=>index};
  }
  // Runs ahead without drawing, to learn how long a run will be. The marks
  // hold running totals, in full-length steps, for adaptive and fixed speed.
  function plan(terms,order='normal',limit=1000000,budget=4000) {
    const until=Date.now()+budget;
    let current=compile(terms).root,steps=0,end='done',key='',check=1;
    const early=Math.min(until,Date.now()+budget*.6);
    try {
      while(current && !current.normal) {
        if(steps>=limit||(steps%32===0&&Date.now()>early)) {end='limit';break;}
        current=step(current,order);
        steps++;
        // A term that comes back unchanged will do so forever.
        if(current.size<=200) {
          const now=nameless(current);
          if(now===key) {end='endless';break;}
          if(steps===check) {key=now;check*=2;}
        }
      }
    } catch {end='error';}
    // Look at one step in each part of the run, then go around again for as
    // long as there is time. A different step each time keeps the samples from
    // falling in line with a pattern, and enough rounds make short runs exact.
    const stride=Math.max(1,Math.ceil(steps/160)),parts=[];
    for(let i=0;i<steps;i+=stride) parts.push({from:i,span:Math.min(stride,steps-i),auto:0,plain:0,seen:0});
    let enough=until;
    for(let round=0;round<stride&&Date.now()<enough;round++) {
      const m=machine(terms,order);
      try {
        for(let n=0;n<parts.length&&Date.now()<enough;n++) {
          const part=parts[n];
          if(round>=part.span) continue;
          const at=part.from+(n*7919+round)%part.span;
          if(!m.seek(at,enough-Date.now())) break;
          const a=m.frame();
          m.seek(at+1);
          const b=m.frame(),still=a.lines.length+b.lines.length>=9000?.34:1;
          part.auto+=pace(a,b)*still;part.plain+=still;part.seen++;
        }
      } catch {}
      if(!round) enough=Math.min(until,Date.now()+1000);
    }
    const marks=[{index:0,auto:0,plain:0}];
    let near={auto:1,plain:1,seen:1};
    for(const part of parts) {
      if(part.seen) near=part;
      const last=marks.at(-1);
      marks.push({index:part.from+part.span,auto:last.auto+near.auto/near.seen*part.span,plain:last.plain+near.plain/near.seen*part.span});
    }
    return {steps,end,marks};
  }
  return {groups,library,aliases,signature,typeNames,parse,preview,pace,compile,scene,step,decode,machine,plan};
}

if (typeof module!=='undefined') module.exports=Lambda;
