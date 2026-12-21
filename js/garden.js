import { masonry, face, onRing, shard, front, spring } from "./masonry.js?v=c5146c4f1d";
import * as T from "three";
import { surface, seed, glowTexture } from "./materials.js?v=ecddcd9a7d";

import { RoundedBoxGeometry } from "three/addons/RoundedBoxGeometry.js";

// One leaf, veins and all. Multiplied over each leaf's own colour.
function leafTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#d2d2c4";
  g.fillRect(0, 0, 64, 128);
  const rand = seed(90);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = rand() < 0.5 ? "#ffffff12" : "#1c220e14";
    g.fillRect(rand() * 64, rand() * 128, 1 + rand() * 3, 1 + rand() * 3);
  }
  for (const [colour, off] of [
    ["#20260f4d", 1.4],
    ["#fffff0c8", 0],
  ]) {
    g.strokeStyle = colour;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(32 + off, 0);
    g.lineTo(32 + off, 128);
    g.stroke();
    g.lineWidth = 1.1;
    for (let y = 9; y < 118; y += 13)
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(32, y + off + (s > 0 ? 4 : 0));
        g.quadraticCurveTo(32 + s * 17, y + 5 + off, 32 + s * 31, y + 19 + off);
        g.stroke();
      }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function garden(scene, bay, count, pace = 0) {
  const plenty = [1, 0.62, 0.36][pace];
  const rand = seed(226),
    tau = 2 * Math.PI;
  const stone = surface("stone", 0xf0e4d0),
    tile = surface("stone", 0xb9a692);
  stone.vertexColors = true;
  stone.normalScale.set(1.15, 1.15);
  const bark = surface("wood", 0x765038);
  const shade = new T.MeshBasicMaterial({
    map: glowTexture(),
    transparent: true,
    color: 0x271315,
    opacity: 0.86,
    depthWrite: false,
  });
  const leafWear = seed(812);
  const leafMat = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.62,
    map: leafTexture(),
  });
  const mossMat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 1 });
  const breeze = { value: new T.Vector2() };
  const trailing = bark.clone();
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
  // Attached leaves share their stem's swing. The separate flutter term
  // bends only the tip. Apply both displacements in the shadow pass as well.
  for (const material of [leafMat, trailing, depth]) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.wind = breeze;
      shader.vertexShader =
        "uniform vec2 wind; attribute vec4 flex;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        float t=wind.x;
        float gust=sin(t*1.59+flex.w)+.47*sin(t*2.73-flex.w*.57);
        float reach=flex.z*flex.z;
        float lean=.082*gust+wind.y*.23;
        transformed.x+=reach*lean;
        transformed.z+=reach*(.048*cos(t*1.8+flex.w)+.026*gust);
        transformed.y+=reach*lean*lean*.48;
        float flutter=sin(4.63*t+flex.y)+.4*sin(7.21*t+flex.y*2.);
        transformed+=flex.x*vec3(
          gust*.074+flutter*.057+wind.y*.24,
          flutter*.082+.045*gust+.09*wind.y*cos(flex.y),
          .087*sin(t*3.7+flex.y)+.045*wind.y);
        `,
        );
    };
  }
  const floor = new RoundedBoxGeometry(1.484, 0.16, 1.484, 2, 0.016);
  const base = new T.Mesh(
    new T.BoxGeometry(bay * (count + 4), 0.2, 11),
    new T.MeshBasicMaterial({ color: 0x2b211d }),
  );
  base.position.set((bay * (count - 1)) / 2, -0.2, 3);
  scene.add(base);
  const paving = new T.InstancedMesh(floor, tile, (count + 4) * 4 * 7);
  const dummy = new T.Object3D();
  for (let i = 0; i < paving.count; i++) {
    // Two centuries of feet and frost: no two flags sit quite level.
    dummy.position.set(
      Math.floor(i / 7) * 1.5 - 14 + ((i % 7) % 2) * 0.75,
      -0.084 + rand() * 0.008,
      1.5 * (i % 7) - 1.5,
    );
    dummy.rotation.set((rand() - 0.5) * 0.006, 0, (rand() - 0.5) * 0.006);
    dummy.rotation.y = (Math.floor(rand() * 4) * Math.PI) / 2;
    dummy.updateMatrix();
    paving.setMatrixAt(i, dummy.matrix);
    paving.setColorAt(i, new T.Color().setScalar(0.72 + 0.3 * rand()));
  }
  paving.receiveShadow = true;
  scene.add(paving);
  const scatter = seed(711);
  const each = Math.round(24 * plenty);
  for (let kind = 0; kind < 3; kind++) {
    const rubble = new T.InstancedMesh(shard(31 + kind * 17), tile, (count + 2) * each);
    for (let i = 0; i < rubble.count; i++) {
      const a = scatter() * tau,
        r = 0.66 + scatter() ** 1.6 * 1.1,
        size = 0.012 + (0.085 * scatter() ** 3) / r;
      dummy.position.set((Math.floor(i / each) - 1.5) * bay + Math.cos(a) * r, size * 0.42, Math.sin(a) * r);
      dummy.rotation.set((scatter() - 0.5) * 0.3, a, (scatter() - 0.5) * 0.3);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      rubble.setMatrixAt(i, dummy.matrix);
      rubble.setColorAt(i, new T.Color().setScalar(0.62 + 0.4 * scatter()));
    }
    rubble.receiveShadow = rubble.castShadow = true;
    scene.add(rubble);
  }
  function plant(i) {
    const group = new T.Group();
    group.position.set(bay * (i - 0.5), 0, -0.12);
    scene.add(group);
    const leafPos = [],
      leafUv = [],
      leafIndices = [],
      leafFlex = [],
      leafColors = [];
    function add(geometry, mat) {
      const mesh = new T.Mesh(geometry, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    }
    const phase = rand() * tau;
    add(masonry(i, bay, pace), stone);
    const shadow = add(new T.PlaneGeometry(3.7, 2.6), shade);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.006;
    shadow.castShadow = shadow.receiveShadow = false;
    // Stems swell where they are oldest and run out to nothing at the tip.
    function vine(points, radius, sway) {
      const curve = new T.CatmullRomCurve3(points);
      const long = Math.max(10, Math.round(points.length * (sway ? 1 : 1.5)));
      const tube = new T.TubeGeometry(curve, long, radius, pace > 1 ? 4 : 6, false);
      const at = tube.attributes.position,
        turn = tube.attributes.uv,
        centre = new T.Vector3(),
        flex = [];
      for (let k = 0; k < at.count; k++) {
        const t = turn.getX(k);
        curve.getPointAt(t, centre);
        const knot = 1 + 0.22 * Math.max(0, 1 - Math.abs(((t * points.length * 0.5) % 1) - 0.5) * 5);
        const f = (1.15 - t) * Math.min(1, (1 - t) * 9) * (sway ? 1 : knot);
        at.setXYZ(
          k,
          centre.x + (at.getX(k) - centre.x) * f,
          centre.y + (at.getY(k) - centre.y) * f,
          centre.z + (at.getZ(k) - centre.z) * f,
        );
        if (sway) flex.push(0, 0, t * sway.length, sway.phase);
      }
      if (!sway) return add(tube, bark);
      tube.setAttribute("flex", new T.Float32BufferAttribute(flex, 4));
      add(tube, trailing).customDepthMaterial = depth;
    }
    function leaf(p, a, size, drop, weight = 0, anchor = phase + p.x + p.y * 0.45) {
      const dir = new T.Vector3(Math.cos(a), -drop, Math.sin(a)).normalize().multiplyScalar(size);
      const side = new T.Vector3(-Math.sin(a), 0.18 * Math.sin(a * 3), Math.cos(a)).multiplyScalar(
        size * 0.34,
      );
      const color = new T.Color().setHSL(0.17 + 0.115 * rand(), 0.33 + 0.28 * rand(), 0.15 + 0.24 * rand());
      // A nick cuts through one margin only. Older leaves lose pigment
      // at the cut and curl toward the dried tip.
      const nick = leafWear() < 0.21 ? 2 + Math.floor(leafWear() * 3) : -1;
      const margin = leafWear() < 0.5 ? 1 : -1;
      const dry = leafWear() < 0.19 ? 0.46 + leafWear() * 0.53 : 0;
      const curl = leafWear() * 0.32;
      // A bent midrib and curled margins keep even the silhouettes rounded.
      const first = leafPos.length / 3;
      for (let j = 0; j <= 5; j++) {
        const t = j / 5;
        const spread = (4 * t * (1 - t)) ** 0.84 * (1.2 - 0.5 * t);
        for (let k = -1; k <= 1; k++) {
          const damaged = j === nick && k === margin;
          const width = spread * (damaged ? 0.38 : 1 - 0.11 * k * margin);
          const v = p
            .clone()
            .addScaledVector(dir, t)
            .addScaledVector(side, k * width);
          v.y +=
            size * (0.56 * t * (1 - t) - (0.21 + curl) * t * t - (0.1 + dry * 0.15) * width * Math.abs(k));
          const gain = (k === 0 ? 1.26 : 0.88) * (0.58 + 0.57 * t);
          leafPos.push(v.x, v.y, v.z);
          leafUv.push(0.5 + k * 0.5 * Math.min(1, spread + 0.12), t);
          leafFlex.push(size * t * t, a * 4.1 + p.y * 5 + phase, weight, anchor);
          const brown = damaged ? 0.88 : dry * t ** 2;
          leafColors.push(
            (color.r + brown * 0.19) * gain,
            color.g * (1 - 0.45 * brown) * gain,
            color.b * (1 - 0.69 * brown) * gain,
          );
          if (j && k > -1) {
            const idx = first + 3 * j + k + 1;
            leafIndices.push(idx - 4, idx - 3, idx, idx - 4, idx, idx - 1);
          }
        }
      }
    }
    // Trailers root on top of the arch ring, fold over its front edge and
    // hang from there, so every one can be followed back to the stone.
    for (const sign of [-1, 1]) {
      for (let j = 0; j < Math.round(15 * plenty) + 1; j++) {
        const u = 0.16 + rand() * 1.32;
        const root = onRing(sign, u, 0.05 + rand() * 0.2);
        const lip = onRing(sign, u, 0);
        const near = Math.abs(root.x) < 1.15;
        const len = (0.24 + rand() ** 2 * 1.05) * (near ? 1 : 0.5) + root.y - lip.y;
        const sway = { length: Math.sqrt(len) * 0.8, phase: phase + root.x * 0.67 + 0.21 * j };
        const points = [];
        const drift = (rand() - 0.5) * 0.12;
        for (let k = 0; k <= 13; k++) {
          const y = k / 13;
          const p = new T.Vector3(
            root.x + drift * y + 0.022 * Math.sin(4 * y + j) * y,
            root.y - len * y,
            front.ring - 0.03 + 0.052 * Math.min(1, y * 7) + 0.03 * Math.sin(3 * y + j) * y,
          );
          points.push(p);
          if (k)
            leaf(
              p,
              Math.PI / 2 + (k % 2 ? 1 : -1) * (0.5 + 0.9 * rand()),
              (0.085 + 0.12 * rand()) * (1 - y * 0.6),
              0.3 + rand(),
              y * sway.length,
              sway.phase,
            );
        }
        vine(points, 0.0085, sway);
      }
    }
    // Climbers wind up the pier, step out round the capital and carry on
    // along the face of an arch until they thin out.
    for (let j = 0; j < 4; j++) {
      const points = [];
      const side = j % 2 ? 1 : -1;
      const from = Math.PI * (0.5 + side * (0.75 + 0.55 * rand())),
        to = Math.PI * (0.5 - side * (0.1 + 0.16 * rand()));
      const wave = rand() * tau,
        lift = 0.02 + 0.008 * rand();
      const steps = 62;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const a = T.MathUtils.lerp(from, to, t) + 0.17 * Math.sin(t * 9 + wave);
        const y = 0.01 + t * (spring - 0.02);
        // Round off the ledges, a stem does not turn a square corner.
        const p = face(y - 0.07, a).add(face(y, a)).add(face(y + 0.07, a)).multiplyScalar(1 / 3);
        const out = Math.max(face(y, a).setY(0).length(), p.setY(0).length()) + lift;
        p.setLength(out);
        p.y = y;
        points.push(p);
        if (k && rand() < 0.8 * (0.4 + plenty * 0.6))
          leaf(p, a + (k % 2 ? 1 : -1) * (0.3 + rand()), 0.065 + rand() * 0.15, rand() - 0.2);
      }
      const last = points.at(-1);
      const run = 0.55 + rand() * 0.75,
        across = 0.1 + 0.16 * rand();
      const arm = last.x > 0 ? 1 : -1;
      for (let k = 1; k <= 26; k++) {
        const t = k / 26;
        const p = onRing(arm, 0.05 + t * run, across + 0.05 * Math.sin(t * 8 + wave), front.ring + lift);
        if (k < 7) p.lerp(new T.Vector3(last.x, spring + 0.02 * k, last.z), (1 - k / 7) ** 1.3);
        points.push(p);
        if (rand() < 0.75) leaf(p, Math.PI / 2 + (k % 2 ? 1 : -1) * (0.4 + rand()), 0.06 + rand() * 0.12, rand());
      }
      vine(points, 0.015 + 0.007 * rand());
    }
    // Ferns take hold where water collects: the plinth and the capital.
    for (let j = 0; j < Math.round(13 * plenty); j++) {
      const low = j % 3 !== 0;
      const angle = Math.PI * (0.06 + 0.88 * rand());
      const p = face(low ? 0.17 : spring, angle).multiplyScalar(low ? 0.95 : 0.93);
      p.y = low ? 0.335 * (rand() < 0.5 ? 1 : 0.51) : spring + 0.005;
      for (let k = 0; k < 9; k++) {
        const q = p.clone();
        q.x += 0.05 * (rand() - 0.5);
        q.z += 0.04 * rand();
        leaf(q, angle + (k / 8 - 0.5) * 2.5, 0.09 + 0.13 * rand(), rand() * 1.3 - 0.9);
      }
    }
    for (let j = 0; j < Math.round(190 * plenty); j++) {
      const a = rand() * tau,
        r = 0.62 + 0.5 * rand();
      leaf(
        new T.Vector3(Math.cos(a) * r, 0.012, Math.sin(a) * r),
        a + rand() - 0.5,
        0.13 + 0.29 * rand(),
        -0.3 - rand() * 2.2,
      );
    }
    // Moss: short blades packed into the bed joints and along the ledges.
    const tufts = [],
      tint = [];
    for (let j = 0; j < Math.round(150 * plenty); j++) {
      const ledge = rand();
      const a = Math.PI * (0.02 + 0.96 * rand());
      const y = ledge < 0.34 ? 0.172 : ledge < 0.68 ? 0.334 : ledge < 0.8 ? spring + 0.002 : 0.005;
      const at = face(y - 0.01, a);
      if (y < 0.1) at.multiplyScalar(1.02);
      else at.multiplyScalar(0.97 - rand() * 0.05);
      const green = new T.Color().setHSL(0.2 + rand() * 0.07, 0.3 + rand() * 0.22, 0.11 + rand() * 0.13);
      for (let k = 0; k < 26; k++) {
        const x = at.x + (rand() - 0.5) * 0.11,
          z = at.z + (rand() - 0.5) * 0.045;
        const h = 0.008 + rand() * 0.021,
          b = 0.0022 + rand() * 0.002;
        const lx = (rand() - 0.5) * 0.02,
          lz = rand() * 0.014;
        tufts.push(x - b, y, z, x + b, y, z, x + lx, y + h, z + lz);
        for (const f of [0.55, 0.55, 1.5]) tint.push(green.r * f, green.g * f, green.b * f);
      }
    }
    const moss = new T.BufferGeometry();
    moss.setAttribute("position", new T.Float32BufferAttribute(tufts, 3));
    moss.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    moss.setAttribute("normal", new T.Float32BufferAttribute(tufts.map((_, k) => [0, 0.72, 0.69][k % 3]), 3));
    const patch = add(moss, mossMat);
    patch.castShadow = false;
    const leaves = new T.BufferGeometry();
    leaves.setAttribute("position", new T.Float32BufferAttribute(leafPos, 3));
    leaves.setAttribute("uv", new T.Float32BufferAttribute(leafUv, 2));
    leaves.setAttribute("color", new T.Float32BufferAttribute(leafColors, 3));
    leaves.setAttribute("flex", new T.Float32BufferAttribute(leafFlex, 4));
    leaves.setIndex(leafIndices);
    leaves.computeVertexNormals();
    add(leaves, leafMat).customDepthMaterial = depth;
  }
  // The first two are what the opening view shows.
  let next = -1;
  plant(next++);
  plant(next++);
  const grow = () => {
    if (next <= count) plant(next++);
    return next <= count;
  };
  const wind = (time, speed, dt) => {
    const w = breeze.value;
    w.x = time;
    w.y = T.MathUtils.damp(w.y, -Math.tanh(speed * 0.105), 6, dt);
  };
  return { wind, grow };
}
