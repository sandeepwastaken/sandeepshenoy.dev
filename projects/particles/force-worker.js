// Works out the forces for one share of the world. The buffer that carried the
// positions in is sent back to carry the next ones.
import { loadKernel } from "./kernel.js?v=e7d427004a";
const kernel = loadKernel();
postMessage({ ready: !!kernel });
onmessage = ({ data: { buffer, result, rules, from, to, turn } }) => {
  const { count, cols, stride } = rules;
  let next = 0;
  const take = (Type, length) => {
    const part = new Type(buffer, next, length);
    next += length * 4;
    return part;
  };
  const input = {
    x: take(Float32Array, count),
    y: take(Float32Array, count),
    species: take(Int32Array, count),
    start: take(Int32Array, cols * cols + 1),
    values: take(Float32Array, stride * stride),
    density: take(Float32Array, stride * stride),
    reach: take(Float32Array, stride),
  };
  const out = kernel.solve(input, rules, from, to),
    n = out.x.length;
  new Float32Array(result, 0, n).set(out.x);
  new Float32Array(result, n * 4, n).set(out.y);
  new Uint32Array(result, n * 8, n).set(out.crowd);
  postMessage({ buffer, result, turn, first: out.first, n }, [buffer, result]);
};
