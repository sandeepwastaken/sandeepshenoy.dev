// The workshop: galaxies, clusters and nebulae are grown here, off the page's own thread.
import { rng } from './engine.js?v=86b263817c';
import { cluster, nebula } from './cloud.js?v=7f94d7301a';
import { carve } from './smoke.js?v=913c30258a';
import { build } from './wonders.js?v=fd495f698b';
import { forgeGalaxy } from './galaxy.js?v=20a4162c5f';

import { scars, crust, hills, waves, skin } from './ground.js?v=f2f5a75298';
import { puffs } from './storm.js?v=f33724f7c7';
import { weather } from './jets.js?v=afcb3dc425';

onmessage = ({ data: { id, kind, object, seed, light } }) => {
  let out;
  if (kind === 'scars') out = { bytes: scars(rng(seed)) };
  else if (kind === 'hills') out = { bytes: hills(rng(seed)) };
  else if (kind === 'waves') out = { bytes: waves(rng(seed)) };
  else if (kind === 'puffs') out = { bytes: puffs(rng(seed)) };
  else if (kind === 'skin') out = { bytes: skin(rng(seed)) };
  else if (kind === 'weather') out = { bytes: weather(object, rng(seed * 911 + 3)) };
  else if (kind === 'crust') out = crust(object, rng(seed * 733 + 5));
  else if (kind === 'galaxy') out = forgeGalaxy(object, rng(seed * 104729 + 7), light);
  else {
    const made = object.what ? build(object, rng(seed * 7919 + 3)) : /^(gc|oc|as)$/.test(object.type) ? cluster(object, rng(seed * 7919 + 3)) : nebula(object, rng(seed * 7919 + 3));
    out = { lights: made.lights.pack(), dark: made.dark?.n ? made.dark.pack() : null, gas: made.gas ? carve(made.gas, rng(seed * 3571 + 9), light) : null };
  }
  const move = [out.bytes?.buffer, out.slopes?.buffer, out.gas?.bytes.buffer, ...[out.lights, out.dark].flatMap(s => s ? [s.p.buffer, s.c.buffer, s.s.buffer] : [])].filter(Boolean);
  postMessage({ id, ...out }, move);
};
