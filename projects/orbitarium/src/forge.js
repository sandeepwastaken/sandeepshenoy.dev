// The workshop: galaxies, clusters and nebulae are grown here, off the page's own thread.
import { rng } from './engine.js?v=cd27b04083';
import { cluster, nebula } from './cloud.js?v=2dd4b44257';
import { forgeGalaxy } from './galaxy.js?v=6e4d66aced';

import { scars, crust, hills, waves } from './ground.js?v=6c83139e85';
import { weather } from './jets.js?v=afcb3dc425';

onmessage = ({ data: { id, kind, object, seed, light } }) => {
  let out;
  if (kind === 'scars') out = { bytes: scars(rng(seed)) };
  else if (kind === 'hills') out = { bytes: hills(rng(seed)) };
  else if (kind === 'waves') out = { bytes: waves(rng(seed)) };
  else if (kind === 'weather') out = { bytes: weather(object, rng(seed * 911 + 3)) };
  else if (kind === 'crust') out = crust(object, rng(seed * 733 + 5));
  else if (kind === 'galaxy') out = forgeGalaxy(object, rng(seed * 104729 + 7), light);
  else {
    const made = /^(gc|oc|as)$/.test(object.type) ? cluster(object, rng(seed * 7919 + 3)) : nebula(object, rng(seed * 7919 + 3));
    out = { lights: made.lights.pack(), dark: made.dark?.n ? made.dark.pack() : null };
  }
  const move = [out.bytes?.buffer, out.slopes?.buffer, ...[out.lights, out.dark].flatMap(s => s ? [s.p.buffer, s.c.buffer, s.s.buffer] : [])].filter(Boolean);
  postMessage({ id, ...out }, move);
};
