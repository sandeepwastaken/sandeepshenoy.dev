/**
 * Shares the force loop between workers.
 *
 * The next tick's forces depend only on where everything is now, so they are
 * started the moment a tick ends and are normally waiting when the next one is
 * due. The page only ever sorts, integrates and draws.
 */
export class Team {
  constructor(size, arrived) {
    this.arrived = arrived;
    this.ready = false;
    this.failed = false;
    this.turn = 0;
    this.left = 0;
    let waiting = size;
    this.members = Array.from({ length: size }, () => {
      const worker = new Worker(new URL("./force-worker.js?v=d0be191eb7", import.meta.url), { type: "module" });
      const member = { worker, buffer: null, result: null };
      worker.onmessage = ({ data }) => {
        if ("ready" in data) {
          if (!data.ready) this.failed = true;
          else if (!--waiting) this.ready = !this.failed;
          return;
        }
        member.buffer = data.buffer;
        member.result = data.result;
        if (data.turn !== this.turn) return;
        const { x, y, crowd } = this.forces,
          { first, n, result } = data;
        x.set(new Float32Array(result, 0, n), first);
        y.set(new Float32Array(result, n * 4, n), first);
        crowd.set(new Uint32Array(result, n * 8, n), first);
        if (!--this.left) this.arrived();
      };
      worker.onerror = (e) => {
        e.preventDefault();
        this.failed = true;
        this.ready = false;
        this.left = 0;
        this.arrived();
      };
      return member;
    });
  }
  /** True while any share of the current turn is still out. */
  get busy() {
    return this.left > 0;
  }
  start(input, rules, forces) {
    const { count, cols, stride } = rules,
      cells = cols * cols,
      start = input.start;
    this.forces = forces;
    this.turn++;
    this.left = 0;
    // A crowded cell costs its own count times its neighborhood's, so split
    // the world by that and not by area.
    if (!this.cost || this.cost.length !== cells) this.cost = new Float64Array(cells);
    let total = 0;
    for (let cy = 0; cy < cols; cy++) {
      const up = ((cy + cols - 1) % cols) * cols,
        mid = cy * cols,
        down = ((cy + 1) % cols) * cols;
      for (let cx = 0; cx < cols; cx++) {
        const c = mid + cx,
          own = start[c + 1] - start[c];
        if (own) {
          let near = 0;
          for (let a = cx - 1; a <= cx + 1; a++) {
            const k = (a + cols) % cols;
            near += start[up + k + 1] - start[up + k] + start[mid + k + 1] - start[mid + k] + start[down + k + 1] - start[down + k];
          }
          total += (own + 3) * near;
        }
        this.cost[c] = total;
      }
    }
    const need = (count * 3 + cells + 1 + stride * stride * 2 + stride) * 4;
    let from = 0;
    this.members.forEach((member, k) => {
      const goal = (total * (k + 1)) / this.members.length;
      let to = from;
      if (k === this.members.length - 1) to = cells;
      else while (to < cells && this.cost[to] < goal) to++;
      if (to === from) return;
      const room = Math.ceil(need * 1.2) & ~3;
      if (!member.buffer || member.buffer.byteLength < need) member.buffer = new ArrayBuffer(room);
      if (!member.result || member.result.byteLength < count * 12) member.result = new ArrayBuffer(Math.ceil(count * 1.2) * 12);
      let next = 0;
      for (const part of [input.x, input.y, input.species, start, input.values, input.density, input.reach]) {
        new part.constructor(member.buffer, next, part.length).set(part);
        next += part.length * 4;
      }
      this.left++;
      const { buffer, result } = member;
      member.buffer = member.result = null;
      member.worker.postMessage({ buffer, result, rules, from, to, turn: this.turn }, [buffer, result]);
      from = to;
    });
  }
}
