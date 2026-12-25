// A helper on a processor core of its own: grows unlisted stars and says which of them fit a set of filters.
import { Finder } from './finder.js?v=8d74a66968';
import { enter } from './universe.js?v=0aa567a5f6';

const none = { stars: [], faint: [], dsos: [], bodies: [], index: [], starLabel: o => o.label }; let job = -1, one = null;
onmessage = ({ data: m }) => {
  if (m.job !== job) { job = m.job; enter(m.realm); const f = Object.assign(new Finder(none, () => []), { from: m.from, fromHole: m.fromHole, at: () => [0, 0, 0] }); one = null; for (const x of f.run(m.state)) if (x?.far) { one = x.far; break; } }
  const hits = []; let seen = 0; if (one) for (let k = m.at; k < m.to; k++) { let hit = false; for (const x of one(k)) { seen++; if (x) hit = true; } if (hit) hits.push(k); }
  postMessage({ job: m.job, at: m.at, to: m.to, seen, hits });
};
