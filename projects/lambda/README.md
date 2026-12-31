# Lambda

An editor for [John Tromp’s lambda diagrams](https://tromp.github.io/cl/diagrams.html). Open `index.html` directly or serve this directory from a static host. There is no build step and no network request.

## Use it

- **Search** (⌘K or `/`) takes a number, a word, a symbol or a whole expression: `1`, `plus`, `+`, `2+3*4`, `5!`, `max(2,5)`, `sum [1,2,3]`, `is 7 prime`, `λx.x`. Return adds the first match. Return on an empty field runs the diagram.
- **Next** suggests inputs of the right kind while a block is unfinished.
- **Library** blocks can be clicked or dragged. Drop on a section to replace it, hold Shift to give it an input, or drop between sections to insert. Click a section to edit, color or group it.
- **Results** always come with a meaning. A leftover function says why it happened, and shows what it does to ordinary inputs when that can be worked out.
- **Learn** opens a course on the live editor: solves that play and explain themselves, questions, exercises and puzzles. It remembers your place, and your diagram comes back when you leave.
- Keys: Space plays, ← → step, Return skips to the result, R rewinds, E edits the expression, C colors, H pans, 0 fits, F focuses.

Block names are uppercase and inputs are single lowercase letters. Application goes left to right and a function body extends as far right as possible.

## Files

- `lambda.js` holds the library, parser, reducer, layout and result explanations. It is one self-contained function, because the reduction worker is built from its source. Each block is `[definition, description, signature, search words]`.
- `search.js` turns typed text into blocks. It does not touch the page.
- `diagram.js` draws and animates the canvas. `editor.js` runs the interface. `lessons.js` holds the course as data and `tutorial.js` shows it. The tests play every lesson through the engine.

### Step transitions

Copies made by a substitution keep a `from` reference to the node they were copied from. The renderer uses it to slide every copy out of the argument’s old position as one solid piece. The binder, its variables and the used application fade behind, painted as solid mixtures with the background so overlapping strokes never show. One step takes 1.7 seconds at 1×. The speed slider runs from 0.25× to 128× in powers of two. Adaptive, a separate switch that is on by default, shortens steps further but never lengthens them, using `pace` in `lambda.js`: the share of strokes a step touches, which counts for more as the diagram grows. Stepping back plays the same motion in reverse.

### Large numbers

Tromp’s notation draws a strand for every repeat, so 1000 is a thousand strands. Above 16 repeats this editor departs from it and draws one solid block: the function enters on the left, the starting value on the right, and the count is written on it (`×1000`). Counts longer than six digits are shortened, as in `×9.87·10²⁹`, while the reducer keeps them exact. The block takes part in every step. When a repeated function runs, one copy leaves and the count drops by one. See `strands` in `lambda.js`.

A repeat of a repeat combines in one step: `(λx. fᵐ x)` repeated k times is `f` repeated m·k times, and a number m repeated k times is the number mᵏ. That makes `POW 100000 100000` seven steps, exact to all 500,001 digits. Answers above about 1.2 million digits are refused.

### Run length

When a diagram changes, a second worker runs ahead without drawing (`plan` in `lambda.js`) to count the steps and total their time. The controls show the time left at 1×, and the speed menu shows it for every speed. Adaptive playback uses it to stay within one minute. Shorter runs are left alone. Above about 64×, or whenever the screen cannot show every step in time, playback skips some and slows for the last ones. Terms that repeat themselves, such as `OMEGA`, are recognised as endless and play at their normal pace.

### Limits

Evaluation pauses once at 1,000,000 steps. Pressing Play lifts that limit. Numbers accept 5,000 digits. Very large transitions skip the animation. A Content Security Policy must allow blob workers and the inline theme script.

Run the tests with `node --test projects/lambda/test.cjs` from the repository root.
