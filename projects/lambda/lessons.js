// The course, as plain data. tutorial.js shows it and test.cjs plays every
// page through the real engine, so a caption can never drift from its step.
//
//   text    what the page says. Only `code` marks are allowed.
//   load    the expression to show. Without it, the diagram stays as it was.
//   spot    which strokes to light: bars, uses, links or next.
//   solve   [step, caption] pairs. The page plays them by itself.
//   run, skip, step, expect, build    something for the learner to do.
//   ask     a question. The right answer plays the solve.
function LambdaLessons() {
  const play='Press Play.';
  return [
    {name:'Functions',lessons:[
      {title:'What a function is',pages:[
        {title:'One idea',load:'λx.x',text:'Lambda calculus has no numbers, no true or false, and no loops. It only has functions. This one is called the identity: it takes an input and gives it straight back.'},
        {title:'A bar is an input',spot:'bars',text:'You are looking at a John Tromp diagram. The horizontal bar introduces an input. In writing, that is the `λx` at the start.'},
        {title:'A line is a use',spot:'uses',text:'A vertical line hanging from the bar is a place where that input is used. In writing, it is the second `x`.'},
        {title:'See it work',load:'I 3',text:'Here the identity is given the number 3. Watch what happens to the bar.',solve:[
          [0,'The identity is on the left. Its input, 3, is on the right.'],
          [1,'The 3 slid into the line where the input was used. The bar did its job and is gone.']]}
      ]},
      {title:'Give it an input',pages:[
        {title:'Add a number',load:'I',target:'#search',text:'`I` is the library’s name for the identity. Give it something to work on.',expect:['I 3','Type 3 in the search field and press Return.','3']},
        {title:'A link applies',load:'I 3',keep:true,spot:'links',text:'The low link joins two pieces. It gives the piece on the right to the function on the left.'},
        {title:'Take a step',load:'I 3',keep:true,target:'#next',text:'Putting an input into a function is called beta reduction. It is the only rule there is.',step:[1,'Press Next step.']},
        {title:'Functions are inputs too',load:'I I',text:'An input does not have to be a number. Everything here is a function, and any function can be given to any other.',ask:{q:'What does the identity give back when you give it itself?',options:['The identity','Nothing','It runs forever'],answer:0,why:'It gives back whatever it gets, and here it got the identity.'}}
      ]},
      {title:'Copies',pages:[
        {title:'Using an input twice',load:'λx.x x',spot:'uses',text:'This function has one bar but two lines, so it uses its input twice. It gives the input to itself.'},
        {title:'Every line gets a copy',load:'(λx.x x) I',text:'When an input is used twice, it is copied.',solve:[
          [0,'One bar, two lines, and the identity waiting on the right.'],
          [1,'Each line got its own identity. Now the first one is given the second.'],
          [2,'The first gave the second straight back. One identity is left.']]},
        {title:'Not using it at all',load:'(λxy.y) 5',text:'A bar with no line below it ignores its input.',solve:[
          [0,'The top bar has no line. Nothing in this function asks for the 5.'],
          [1,'With nowhere to go, the 5 disappeared.']]},
        {title:'Count the copies',load:'(λx.x x x) I',text:'Look at the lines hanging from the bar on the left.',ask:{q:'How many identities will there be after one step?',options:['One','Two','Three'],answer:2,fact:true,why:'There are three lines, so there are three copies. Watch them collapse one by one.'}}
      ]},
      {title:'Names do not matter',pages:[
        {title:'Just a label',load:'λx.x',text:'The `x` is only a label for the bar. Any other letter would do.'},
        {title:'Same picture',load:'λy.y',text:'This is `λy.y`. The writing changed but the diagram did not. Diagrams have no names at all, only lines that reach up to their bar.'},
        {title:'Read a diagram',load:'λab.a',text:'Two bars, and one line. The line reaches up to the top bar.',ask:{q:'Which of these is the same function?',options:['λxy.x','λxy.y','λx.x'],answer:0,fact:true,why:'Two inputs, and it uses the first one. The letters are different but the shape is the same.'}},
        {title:'When names clash',load:'(λxy.x) y',text:'Writing has a problem that diagrams do not. Here the outside `y` could be mistaken for the inside one.',solve:[
          [0,'The input is called y, and the function has its own bar called y.'],
          [1,'The bar was renamed y′ to keep them apart. You will see these marks in the formula. The diagram never needs them.']]}
      ]},
      {title:'More than one input',pages:[
        {title:'One at a time',load:'K 1 2',text:'Every function takes exactly one input. For two, `K` takes the first and returns a new function that takes the second. This is called currying.',solve:[
          [0,'K has two bars. The 1 goes to the top one.'],
          [1,'One bar is left. This is a complete function that remembers the 1 and waits for something else.'],
          [2,'It never used its second input, so the 2 is gone. The answer is 1.']]},
        {title:'Waiting is fine',load:'ADD 2',text:'Nothing forces you to give every input. `ADD 2` is a perfectly good function: it adds two to whatever comes next.'},
        {title:'Change the order',load:'C K 1 2',text:'`C` flips two inputs before passing them on.',solve:[
          [0,'C is about to take K, then 1, then 2.'],
          [1,'K is inside now. C will hand it the inputs in the opposite order.'],
          [3,'There it is: K 2 1. The 2 now comes first.'],
          [5,'K kept the first input it saw. With C in front, that is 2.']]},
        {title:'Your guess',load:'K 7 4',text:'You have seen what `K` does with two inputs.',ask:{q:'What will this become?',options:['7','4','28'],answer:0,why:'K keeps the first input and drops the second.'}}
      ]}
    ]},
    {name:'Logic',lessons:[
      {title:'True and false',pages:[
        {title:'Truth is a choice',load:'TRUE 1 2',text:'`TRUE` takes two values and picks the first. That is all it is.',solve:[
          [0,'Two bars, and a line to the first. You have met this shape before: it is K.'],
          [1,'The 1 went in and is being held.'],
          [2,'The 2 was dropped. True picked the first.']]},
        {title:'The other one',load:'FALSE 1 2',target:'#play',text:'`FALSE` picks the second. Its line hangs from the lower bar.',run:play},
        {title:'Your guess',load:'FALSE 8 3',text:'A boolean is a function that chooses between two things.',ask:{q:'What does this choose?',options:['8','3','FALSE'],answer:1,why:'False takes the second.'}}
      ]},
      {title:'Not',pages:[
        {title:'Turn it around',load:'NOT',text:'`NOT` is written `λp.p FALSE TRUE`. It hands its input two choices in the wrong order.'},
        {title:'Not true',load:'NOT TRUE',text:'Remember that `TRUE` always picks the first of two.',solve:[
          [0,'NOT has one input, and it already holds FALSE and TRUE inside.'],
          [1,'TRUE took its place at the front. Now it has two things to choose from: FALSE, then TRUE.'],
          [2,'It is holding on to the first one.'],
          [3,'It picked FALSE. Not true is false.']]},
        {title:'Twice',load:'NOT (NOT FALSE)',text:'The inner `NOT` is an input to the outer one.',ask:{q:'What comes out?',options:['TRUE','FALSE'],answer:1,why:'Turning something around twice leaves it as it was.'}},
        {title:'Build it',load:'',target:'#search',text:'Search understands words as well as names.',build:{task:'Type “not false”, press Return, then play it.',value:'TRUE',first:'NOT',answer:'NOT FALSE'}}
      ]},
      {title:'And, or',pages:[
        {title:'And',load:'AND TRUE FALSE',text:'`AND p q` means: if p, then the answer is q. Otherwise it is p, which is false.',solve:[
          [0,'AND is written λpq.p q p. The first input will do the choosing.'],
          [1,'TRUE went to both places where p was used.'],
          [2,'Now TRUE has two choices: FALSE, then TRUE. It takes the first.'],
          [4,'The answer is FALSE. Both had to be true.']]},
        {title:'Or',load:'OR FALSE TRUE',text:'`OR p q` means: if p, then the answer is p, which is true. Otherwise it is q.',solve:[
          [0,'OR is written λpq.p p q. It is almost the same as AND.'],
          [1,'FALSE is in both places.'],
          [2,'FALSE has two choices: itself, then TRUE. It takes the second.'],
          [4,'The answer is TRUE. One was enough.']]},
        {title:'Build a gate',load:'',target:'#search',text:'Now make one yourself.',build:{task:'Type “true and true”, press Return, then play it.',value:'TRUE',first:'AND',answer:'AND TRUE TRUE'}},
        {title:'One or the other',load:'XOR TRUE TRUE',text:'`XOR` is true when exactly one of its inputs is true.',ask:{q:'So what is this?',options:['TRUE','FALSE'],answer:1,why:'Both are true, and XOR wants only one.'}}
      ]},
      {title:'Making decisions',pages:[
        {title:'If is almost nothing',load:'IF TRUE 1 2',text:'In most languages, `if` is a special word. Here booleans already choose, so `IF` only has to pass things along.',solve:[
          [0,'IF takes a boolean and two branches.'],
          [3,'After three steps, IF has vanished. What is left is TRUE 1 2, just like before.'],
          [5,'The boolean picked the first branch.']]},
        {title:'With a real question',load:'IF (LT 2 3) 7 8',target:'#play',text:'`LT 2 3` asks whether 2 is less than 3. Its answer will be a boolean, and that boolean will choose.',run:play},
        {title:'Your turn',load:'',target:'#search',text:'Use `IF` with any boolean, or any test that gives one.',build:{task:'Use IF to get 5.',value:'5',uses:'IF',answer:'IF FALSE 9 5'}}
      ]}
    ]},
    {name:'Numbers',lessons:[
      {title:'What a number is',pages:[
        {title:'A number is a repeat',load:'3',spot:'uses',text:'The number 3 is the function that does something three times. Count the lines that hang from the top bar: three, one for each repeat. The last line, from the second bar, is the starting point.'},
        {title:'Another number',load:'',target:'#search',text:'Any number works the same way.',expect:['5','Add the number 5.','5']},
        {title:'Zero',load:'0',text:'Zero repeats nothing, so it just gives back the starting point. Look closely: it is the same diagram as `FALSE`. They really are the same function.'},
        {title:'Large numbers',load:'1000',text:'A thousand lines would be a wall. Above 16, this editor draws one block with the count on it. That block is not part of John Tromp’s notation, but it means exactly the same thing.'}
      ]},
      {title:'Numbers do things',pages:[
        {title:'Two nots',load:'2 NOT TRUE',text:'Give a number a function and a starting point, and it does its job: it repeats.',solve:[
          [0,'The 2 is about to take NOT, and then TRUE.'],
          [2,'There are two NOTs in a row now, with TRUE at the end. The number has done its part.'],
          [5,'The NOTs work themselves out.'],
          [8,'Turned around twice, it is TRUE again.']]},
        {title:'Three nots',load:'3 NOT TRUE',text:'One more `NOT` this time.',ask:{q:'What will it be?',options:['TRUE','FALSE'],answer:1,why:'An odd number of turns ends on the other side.'}},
        {title:'You just built a test',load:'EVEN 4',target:'#play',text:'Starting from true and turning n times tells you whether n is even. That is how `EVEN` is made: `λn.n NOT TRUE`.',run:play},
        {title:'Zero times',load:'0 NOT TRUE',text:'Now with no repeats at all.',solve:[
          [0,'Zero never uses its first input.'],
          [1,'NOT is gone. Only the starting point matters.'],
          [2,'TRUE, untouched. And so zero is even.']]}
      ]},
      {title:'Add one',pages:[
        {title:'One more repeat',load:'SUCC 2',text:'To add one, repeat one more time. `SUCC` is `λnfx.f (n f x)`: do n repeats, then do f once more.',solve:[
          [0,'SUCC on the left, 2 on the right.'],
          [1,'The 2 is inside, with one extra f waiting in front of it.'],
          [2,'The 2 takes that same f.'],
          [3,'Two repeats and the extra one line up. That is 3.']]},
        {title:'Counting',load:'3 SUCC 0',text:'A number can repeat anything, even “add one”.',solve:[
          [0,'Do “add one” three times, starting from 0.'],
          [2,'Three SUCCs in a row.'],
          [3,'The first one has put down an f.'],
          [6,'That makes two.'],
          [9,'And three.'],
          [11,'Counting up from zero three times gives 3.']]},
        {title:'From somewhere else',load:'2 SUCC 3',text:'Same idea, but starting from 3.',ask:{q:'Where does it end up?',options:['5','6','8'],answer:0,why:'Two steps up from 3. You just did addition without an ADD block.'}}
      ]},
      {title:'Adding',pages:[
        {title:'Then some more',load:'ADD 2 3',text:'Adding is repeating m times, then n more, all with the same f.',solve:[
          [0,'ADD, then 2, then 3.'],
          [1,'The 2 is in place.'],
          [2,'So is the 3. Both are waiting to be given f.'],
          [4,'The 2 has turned into two repeats.'],
          [6,'The 3 joined on the end. Count the lines: five.']]},
        {title:'Write it your way',load:'',target:'#search',text:'Search understands ordinary math, so you do not need to remember the names.',build:{task:'Type 4+4, press Return, then play it.',value:'8',first:'ADD',answer:'ADD 4 4'}},
        {title:'Use one input twice',load:'W ADD 2',text:'`W` gives the same input twice.',solve:[
          [0,'W takes a function and one input.'],
          [2,'It turned into ADD 2 2. The 2 was copied.'],
          [8,'So W ADD is a way of saying “double it”.']]}
      ]},
      {title:'Multiplying',pages:[
        {title:'Repeat a repeat',load:'MUL 2 3',text:'`MUL` is `λmnf.m (n f)`. Do “n repeats of f”, m times.',solve:[
          [0,'It is shorter than ADD. There are only three bars.'],
          [2,'The 2 will repeat whatever “3 of f” turns out to be.'],
          [4,'The first group of three is ready.'],
          [5,'Three repeats are down.'],
          [7,'The second group landed. Two groups of three make 6.']]},
        {title:'Your guess',load:'MUL 4 0',text:'Four groups of nothing.',ask:{q:'What is it?',options:['4','0','1'],answer:1,why:'Repeating “do nothing” still does nothing.'}},
        {title:'Big ones too',load:'MUL 1000 1000',text:'A block of repeats inside another block of repeats multiplies in a single move.',solve:[
          [0,'A thousand times a thousand.'],
          [4,'A block of 1000, repeated 1000 times.'],
          [5,'A million, in five steps.']]},
        {title:'Make fifteen',load:'',target:'#search',text:'Use multiplication this time.',build:{task:'Build something with MUL that gives 15.',value:'15',uses:'MUL',avoid:'\\b15\\b',answer:'MUL 3 5'}}
      ]},
      {title:'Powers',pages:[
        {title:'A number of numbers',load:'2 3',text:'What if you give a number to a number? The 2 repeats “do it three times”.',solve:[
          [0,'There is no block here except 2 and 3.'],
          [1,'The 2 made two copies of the 3, one feeding the other.'],
          [4,'Three repeats, with more behind them.'],
          [6,'Six.'],
          [8,'Nine. Giving n to m makes n to the power of m, so this is 3².']]},
        {title:'Your guess',load:'3 2',text:'Now the other way around.',ask:{q:'What is 3 2?',options:['6','8','9'],answer:1,why:'It is 2 to the power of 3: two times two times two.'}},
        {title:'Something enormous',load:'POW 100000 100000',text:'This is 100,000 multiplied by itself 100,000 times. Written out, it has 500,001 digits.',solve:[
          [0,'Two blocks of 100,000.'],
          [2,'POW has done its part already. It only had to put them in the right order.'],
          [4,'One block, repeated 100,000 times.'],
          [5,'The two combined into a single block.'],
          [7,'Seven steps, and exact to the last digit.']]}
      ]},
      {title:'Taking away',pages:[
        {title:'Harder than it looks',load:'PRED 3',text:'Numbers know how to repeat, not how to undo. To subtract one, `PRED` runs all the repeats but makes the first one do nothing.',solve:[
          [0,'PRED swaps f for something sneakier that can be skipped.'],
          [3,'Three of them in a row. The last one holds a trap: a function that ignores its input.'],
          [8,'One real f is out.'],
          [10,'Two. And here is the trap, about to swallow the third.'],
          [11,'It is gone. Three minus one is 2.']]},
        {title:'Subtract',load:'SUB 5 2',target:'#play',text:'`SUB m n` does “minus one” n times, starting from m.',run:play},
        {title:'Below zero',load:'SUB 2 4',text:'There is nothing smaller than zero repeats.',ask:{q:'So what is 2 minus 4 here?',options:['−2','0','2'],answer:1,why:'It stops at zero. The library has separate blocks for negative numbers, in the Signed numbers group.'}}
      ]},
      {title:'Asking questions',pages:[
        {title:'Is it zero?',load:'ZERO 0',text:'`ZERO n` starts with `TRUE` and repeats “make it false” n times.',solve:[
          [0,'The question is on the left and 0 is on the right.'],
          [1,'Zero moved to the front. It has “make it false” and TRUE to work with.'],
          [2,'Zero repeats nothing, so “make it false” is dropped.'],
          [3,'TRUE is left. Yes, it is zero.']]},
        {title:'And if it is not?',load:'ZERO 3',text:'The same question, with 3.',solve:[
          [1,'This time there are three repeats of “make it false”.'],
          [3,'Three in a row. But the first one does not care what comes after it.'],
          [4,'FALSE, and all the rest was thrown away unread.']]},
        {title:'Compare',load:'LEQ 2 3',target:'#play',text:'Subtraction stops at zero, so m is at most n exactly when m minus n is zero. `LEQ` asks just that.',run:play},
        {title:'Build a test',load:'',target:'#search',text:'Search understands comparisons too.',build:{task:'Type 5>3, press Return, then play it.',value:'TRUE',first:'GT',answer:'GT 5 3'}}
      ]},
      {title:'Nonsense is allowed',pages:[
        {title:'One block too many',load:'ADD 2 5 XNOR',target:'#instant',text:'Nothing stops you from giving a logic gate to a sum. There are no types and no errors, only functions.',skip:'Skip to the result.'},
        {title:'Ask what it means',target:'#meaning',text:'The card says what you got and why. ADD 2 5 is already 7, and 7 means repeat, so this is XNOR repeated seven times.',card:'Click the card to see the details.'},
        {title:'An extra number',load:'AVG 5 3 2',text:'`AVG` takes two numbers, so the average is done before it ever sees the 2.',ask:{q:'The average is 4. What is 4 2?',options:['3, the average of all of them','8','16'],value:'16',answer:2,why:'A number given a number makes a power. 4 2 is 2⁴.'}}
      ]}
    ]},
    {name:'Data',lessons:[
      {title:'Pairs',pages:[
        {title:'Holding two things',load:'PAIR 1 2',text:'A pair is a function that holds two values and waits for someone to choose. It is `λp.p a b`.',solve:[
          [0,'PAIR has three bars. We are only filling two.'],
          [2,'The 1 and the 2 are inside. The last bar is waiting for a chooser.']]},
        {title:'Take the first',load:'FST (PAIR 1 2)',text:'You already know something that picks the first of two: `TRUE`. So `FST` just gives `TRUE` to the pair.',solve:[
          [0,'FST on the left, a pair on the right.'],
          [1,'The pair is in front, and TRUE is waiting behind it.'],
          [3,'The pair is full. Now it takes TRUE.'],
          [4,'TRUE 1 2. We have been here before.'],
          [6,'Out comes the 1.']]},
        {title:'Your guess',load:'SND (PAIR 6 9)',text:'`SND` does the same with a different boolean.',ask:{q:'Which boolean, and what comes out?',options:['TRUE, and 6','FALSE, and 9'],value:'9',answer:1,why:'False picks the second.'}},
        {title:'Swap them',load:'SWAP (PAIR 1 2)',target:'#play',text:'`SWAP` takes both values out and packs them the other way around.',run:play}
      ]},
      {title:'Lists',pages:[
        {title:'A chain',load:'CONS 1 (CONS 2 (WRAP 3))',target:'#play',text:'`CONS` puts a value at the front of a list, and `WRAP` makes a list of one. Together they build [1, 2, 3].',run:play},
        {title:'Look at the shape',spot:'uses',text:'The finished list has two inputs of its own: one for what to do with each value, and one for the end. A number says “repeat this”. A list says “repeat this, and here is a value each time”.'},
        {title:'Nothing in it',load:'NIL',text:'The empty list never does anything and just gives back the end. That makes it the same diagram as `FALSE`, and as zero.'},
        {title:'The first value',load:'HEAD (CONS 1 (WRAP 2))',text:'To get the first value, give the list something that always takes the first of two.',solve:[
          [0,'A list of 1 and 2.'],
          [1,'The list takes TRUE as “what to do with each value”.'],
          [5,'TRUE is holding the 1, with the whole rest of the list as its second choice.'],
          [7,'The rest was dropped without anyone looking inside.']]},
        {title:'Shorter to type',load:'',target:'#search',text:'You can type a list with square brackets.',build:{task:'Type [4, 5, 6], press Return, then play it.',value:'[4, 5, 6]',answer:'CONS 4 (CONS 5 (WRAP 6))'}}
      ]},
      {title:'Folding a list',pages:[
        {title:'How long is it?',load:'LENGTH (CONS 1 (WRAP 2))',text:'For each value, ignore it and count one.',solve:[
          [0,'LENGTH, and a list of two values.'],
          [5,'The first value has met “count one”.'],
          [7,'One f. The value itself was ignored.'],
          [12,'Two. The length of a list is a number, because both are repeats.']]},
        {title:'Add them up',load:'SUM (CONS 1 (CONS 2 (WRAP 3)))',text:'This time each value is a number, so let it do its own repeats.',solve:[
          [0,'Add up 1, 2 and 3.'],
          [8,'The 1 has put down one f.'],
          [15,'The 2 added two more.'],
          [21,'The 3 added three. Six lines, all in one row.']]},
        {title:'Any way you like',load:'FOLD ADD 0 (CONS 4 (WRAP 5))',text:'`FOLD` lets you choose what happens to each value and where to start.',ask:{q:'Add, starting from 0, over [4, 5]. What do you get?',options:['0','9','20'],answer:1,why:'4 + (5 + 0) is 9.'}},
        {title:'Your turn',load:'',target:'#search',text:'`RANGE 4` is the list [1, 2, 3, 4].',build:{task:'Get 10 out of a list.',value:'10',uses:'(RANGE|CONS|WRAP|REPLICATE|SNOC)',answer:'SUM (RANGE 4)'}}
      ]},
      {title:'Changing a list',pages:[
        {title:'Every value at once',load:'MAP SUCC (CONS 1 (WRAP 2))',text:'`MAP` builds a new list with a function applied to each value.',solve:[
          [0,'Add one to everything in [1, 2].'],
          [8,'The new list is growing on the left. Its first value is SUCC 1.'],
          [11,'That worked itself out to 2.'],
          [16,'Now the second value is SUCC 2.'],
          [19,'[2, 3]. The old list is gone.']]},
        {title:'Only some of them',load:'FILTER EVEN (RANGE 4)',text:'`FILTER` keeps the values that pass a test.',ask:{q:'What is left of [1, 2, 3, 4]?',options:['[1, 3]','[2, 4]','[TRUE, FALSE]'],answer:1,why:'Each value is tested with EVEN, and the boolean chooses whether to keep it.'}},
        {title:'Put it in order',load:'SORT (CONS 2 (WRAP 1))',target:'#play',text:'Even sorting is only functions given to functions. `SORT` puts each value into its place in a new list.',run:play},
        {title:'Turn it around',load:'',target:'#search',text:'Look in the Lists group if you are stuck.',build:{task:'Make the list [3, 2, 1].',value:'[3, 2, 1]',answer:'REVERSE (RANGE 3)'}}
      ]},
      {title:'Maybe a value',pages:[
        {title:'Nothing there',load:'ORELSE 5 NOTHING',text:'Sometimes there is no answer. `NOTHING` and `JUST` are two shapes for “missing” and “here it is”.',solve:[
          [0,'Use what is inside, or 5 if there is nothing.'],
          [2,'NOTHING went to the front. It chooses the first thing it sees.'],
          [4,'The default was used.']]},
        {title:'Something there',load:'ORELSE 5 (JUST 3)',text:'The same block, but with a value this time.',solve:[
          [0,'Now there is a 3 inside.'],
          [3,'JUST passes over the default.'],
          [5,'It hands its value to the identity.'],
          [6,'And we get the 3.']]}
      ]}
    ]},
    {name:'Repeating forever',lessons:[
      {title:'Forever',pages:[
        {title:'It makes itself',load:'OMEGA',target:'#next',text:'Remember the function that gives its input to itself? Here it is given a copy of itself.',step:[2,'Step forward twice.']},
        {title:'Nothing changed',text:'Each step rebuilds exactly what was there before. It will never finish. No program can always tell in advance which terms will stop. This is the halting problem.'},
        {title:'Will it stop?',load:'K 1 OMEGA',text:'`K` keeps its first input and drops the second, and the second one never finishes.',ask:{q:'What happens?',options:['It runs forever','It becomes 1'],value:'1',answer:1,why:'The endless part was thrown away before anyone tried to work it out.'}}
      ]},
      {title:'Order matters',pages:[
        {title:'Outside first',load:'K 1 OMEGA',text:'This editor normally works on the outermost function first. That is called normal order.',solve:[
          [0,'K is on the outside, so K goes first.'],
          [1,'It is holding the 1. OMEGA has not been touched.'],
          [2,'Done. If there is an answer, normal order always finds it.']]},
        {title:'Inputs first',load:'K 1 OMEGA',order:'applicative',target:'#next',text:'Now the editor is set to applicative order for this page. It works out inputs before using them, as most programming languages do.',step:[3,'Step forward three times.']},
        {title:'Stuck',order:'applicative',text:'It keeps trying to finish `OMEGA` first, so it never gets to drop it. You can switch the order yourself in the speed menu.'},
        {title:'Never two answers',load:'ADD 2 3',text:'The order can decide whether you get an answer, but not which one. If two orders both finish, they always end at the same place. This is the Church–Rosser theorem.'}
      ]},
      {title:'Calling yourself',pages:[
        {title:'No names',load:'Y',text:'A function cannot mention itself, because it has no name. The `Y` combinator gets around that. It is a tamer cousin of `OMEGA`: it hands a function a copy of itself.'},
        {title:'One turn of Y',load:'Y (K 3)',text:'The simplest case is a function that ignores the copy it gets.',solve:[
          [0,'Y on the left. On the right, a function that always answers 3.'],
          [1,'Y split into two halves that will rebuild each other.'],
          [2,'Now the function is in front, and its input is the whole machine again, ready for another turn.'],
          [4,'It did not want another turn, so everything stopped at 3.']]},
        {title:'When to stop',load:'FACTREC 2',target:'#play',text:'A useful function asks for another turn only until it is finished. `FACTREC n` says: if n is zero, 1. Otherwise n times the factorial of n minus 1.',run:'Press Play. It grows, then falls into place.'},
        {title:'Your guess',load:'SUMREC 3',text:'`SUMREC n` says: if n is zero, 0. Otherwise n plus the sum up to n minus 1.',ask:{q:'What is it for 3?',options:['3','6','9'],answer:1,why:'3 + 2 + 1 + 0 is 6.'}}
      ]},
      {title:'Without recursion',pages:[
        {title:'Numbers are loops',load:'FIB 4',target:'#play',text:'If you know how many turns you need, a number can do the looping. `FIB n` takes n steps along the Fibonacci numbers: 0, 1, 1, 2, 3, 5.',run:play},
        {title:'Your guess',load:'FIB 6',text:'Each number is the sum of the two before it: 0, 1, 1, 2, 3, 5, and so on, counting from the zeroth.',ask:{q:'What is the sixth?',options:['5','8','13'],answer:1,why:'3 + 5 is 8.'}},
        {title:'Growing out of hand',load:'FACT 4',target:'#instant',text:'`FACT 4` is only 24, but getting there takes hundreds of steps. The controls tell you how many before you start.',skip:'Skip to the result.'}
      ]}
    ]},
    {name:'Going further',lessons:[
      {title:'Three little functions',pages:[
        {title:'Combinators',load:'S',text:'A combinator is a function with no loose ends: every line reaches one of its own bars. A few of them have names. This is `S`, which gives its last input to both of the others.'},
        {title:'Making the identity',load:'S K K 3',text:'With `S` and `K` you can build every other function, without writing a single `λ`. Here is the identity.',solve:[
          [0,'S, two Ks, and a 3 to try it on.'],
          [3,'S gave the 3 to both Ks.'],
          [4,'The first K holds the 3 and does not care about the rest.'],
          [5,'The 3 came back unchanged. S K K is the identity.']]},
        {title:'One after the other',load:'B SUCC SUCC 1',text:'`B` joins two functions into one: do the second, then the first.',solve:[
          [0,'Two SUCCs, joined by B.'],
          [3,'One SUCC feeds the other, and the 1 is at the end.'],
          [6,'One is done.'],
          [9,'Add one, and add one again: 3.']]},
        {title:'Your guess',load:'B SQUARE SUCC 2',text:'The second function goes first.',ask:{q:'What do you get?',options:['5','9','6'],answer:1,why:'2 plus 1 is 3, and 3 squared is 9.'}}
      ]},
      {title:'Make it yours',pages:[
        {title:'Write a function',load:'',target:'#search',text:'You can type any lambda term into search. If you do not have a λ key, use a backslash.',build:{task:'Type (\\x.x x) 2, press Return, then play it.',value:'4',lambda:true,answer:'(λx.x x) 2'}},
        {title:'Keep it',target:'#custom',text:'New block, at the bottom of the library, saves a term under a name of your choice. It can use other blocks, and it works everywhere the built-in ones do.'},
        {title:'Look inside',load:'XOR',text:'None of the library is special. Click the name above any piece of a diagram to see what it is made of, or to change it.'}
      ]},
      {title:'Puzzles',pages:[
        {title:'Twelve',load:'',target:'#search',text:'Use any blocks you like. There are many ways to do it.',build:{task:'Get 12 without using the number 12.',value:'12',avoid:'\\b12\\b',answer:'MUL 3 4'}},
        {title:'A hundred',load:'',target:'#search',text:'Small pieces can go a long way.',build:{task:'Get 100 without any number above 10.',value:'100',avoid:'\\b(\\d{3,}|1[1-9]|[2-9]\\d)\\b',answer:'SQUARE 10'}},
        {title:'Nothing but numbers',load:'',target:'#search',text:'Remember what a number does to a number.',build:{task:'Get 27 using only the number 3. No named blocks.',value:'27',avoid:'[A-Zλ]|[^3\\D]|33',answer:'3 3'}},
        {title:'False, the hard way',load:'',target:'#search',text:'No logic blocks this time, and no zero.',build:{task:'Get FALSE from a question about numbers.',value:'FALSE',uses:'(EVEN|ODD|EQ|NEQ|LT|GT|LEQ|GEQ|ZERO|POSITIVE|PRIME|DIVIDES|BETWEEN)',avoid:'\\b(TRUE|FALSE|NOT|AND|OR|XOR|NAND|NOR|XNOR|0)\\b',answer:'EVEN 3'}},
        {title:'The first three evens',load:'',target:'#search',text:'You could type the list out, but there is a nicer way.',build:{task:'Make [2, 4, 6] using MAP.',value:'[2, 4, 6]',uses:'MAP',answer:'MAP DOUBLE (RANGE 3)'}}
      ]},
      {title:'That is all of it',pages:[
        {title:'One rule',load:'ADD 2 3',text:'Functions, inputs and one rule. In 1936 Alonzo Church used exactly this to describe everything that can be computed at all, before there were computers to do it.'},
        {title:'Keep going',load:'XOR TRUE FALSE',text:'Try the examples, open a library group you have not seen yet, or give a block something it was never meant for and see what the card says.'}
      ]}
    ]}
  ];
}
if(typeof module!=='undefined') module.exports=LambdaLessons;
