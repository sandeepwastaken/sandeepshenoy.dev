// kernel.ts, compiled. See there for what it does and how to rebuild it.
const code =
  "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";

// Loads the neighbor loop with its own memory. Returns null where the browser
// has no SIMD, and the plain loop in physics.js is used instead.
export function loadKernel() {
  let instance;
  try {
    const bytes = Uint8Array.from(atob(code), (c) => c.charCodeAt(0));
    instance = new WebAssembly.Instance(new WebAssembly.Module(bytes), {});
  } catch {
    return null;
  }
  const { run, memory } = instance.exports;
  let size = 0,
    cells = 0,
    pairs = 0,
    at = {};
  // Lay the arrays out one after another, aligned for the vector loads.
  function room(count, cellCount, stride) {
    if (count <= size && cellCount <= cells && stride <= pairs) return;
    size = Math.max(size, Math.ceil((count * 1.25) / 1024) * 1024);
    cells = Math.max(cells, cellCount);
    pairs = Math.max(pairs, stride);
    let next = 4096;
    const take = (length) => {
      const here = next;
      next = (next + length * 4 + 31) & ~15;
      return here;
    };
    at = { x: take(size), y: take(size), species: take(size), fx: take(size), fy: take(size), crowd: take(size) };
    at.start = take(cells + 1);
    at.values = take(pairs * pairs);
    at.density = take(pairs * pairs);
    at.reach = take(pairs);
    at.each = size * 4 + 16;
    at.list = take((at.each * 6) / 4);
    const pages = Math.ceil(next / 65536) - memory.buffer.byteLength / 65536;
    if (pages > 0) memory.grow(pages);
  }
  return {
    /** Forces for the particles in cells from..to. Returned arrays are views. */
    solve(input, rules, from, to) {
      const { count, cols, stride } = rules;
      room(count, cols * cols, stride);
      const f = new Float32Array(memory.buffer),
        n = new Int32Array(memory.buffer);
      f.set(input.x, at.x >> 2);
      f.set(input.y, at.y >> 2);
      n.set(input.species, at.species >> 2);
      n.set(input.start, at.start >> 2);
      f.set(input.values, at.values >> 2);
      f.set(input.density, at.density >> 2);
      f.set(input.reach, at.reach >> 2);
      run(at.x, at.y, at.species, at.start, cols, at.values, at.density, stride, at.reach, rules.world, rules.radius, rules.forceScale, rules.core, rules.contact, rules.response, from, to, at.fx, at.fy, at.crowd, at.list, at.each);
      const a = input.start[from],
        b = input.start[to];
      return {
        first: a,
        x: f.subarray((at.fx >> 2) + a, (at.fx >> 2) + b),
        y: f.subarray((at.fy >> 2) + a, (at.fy >> 2) + b),
        crowd: new Uint32Array(memory.buffer, at.crowd + a * 4, b - a),
      };
    },
  };
}
