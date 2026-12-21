import { masonry, face, onRing, soffit, shard, front, spring } from "./masonry.js?v=cb40d31242";
import * as T from "three";
import { surface, seed, glowTexture } from "./materials.js?v=95d6bec91e";

import { leaves as foliage, kinds } from "./foliage.js?v=4f92f7af2b";
import { RoundedBoxGeometry } from "three/addons/RoundedBoxGeometry.js";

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
  const { material: leafMat, depth: leafDepth, glow } = foliage(pace);
  const mossMat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 1 });
  const breeze = { value: new T.Vector2() };
  const trailing = bark.clone();
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
  // Attached leaves share their stem's swing. The separate flutter term
  // bends only the tip. Apply both displacements in the shadow pass as well.
  for (const material of [leafMat, trailing, depth, leafDepth]) {
    material.onBeforeCompile = (shader) => {
      if (material === leafMat) glow(shader);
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
    // All of one pier's stems end up in two meshes: those that hold on to
    // the stone and those that hang free of it.
    const stems = [0, 1].map(() => ({ position: [], normal: [], uv: [], flex: [], index: [] }));
    function vine(points, radius, sway) {
      const curve = new T.CatmullRomCurve3(points);
      const tube = new T.TubeGeometry(curve, Math.max(6, Math.round(points.length * [1.3, 1, 0.7][pace])), radius, pace ? 4 : 6, false);
      const at = tube.attributes.position,
        turn = tube.attributes.uv,
        centre = new T.Vector3(),
        into = stems[sway ? 1 : 0],
        first = into.position.length / 3;
      for (let k = 0; k < at.count; k++) {
        const t = turn.getX(k);
        curve.getPointAt(t, centre);
        const knot = 1 + 0.28 * Math.max(0, 1 - Math.abs(((t * points.length * 0.5) % 1) - 0.5) * 5);
        const f = (1.15 - t) * Math.min(1, (1 - t) * 9) * (sway ? 1 : knot);
        into.position.push(
          centre.x + (at.getX(k) - centre.x) * f,
          centre.y + (at.getY(k) - centre.y) * f,
          centre.z + (at.getZ(k) - centre.z) * f,
        );
        into.flex.push(0, 0, sway ? t * sway.length : 0, sway ? sway.phase : 0);
      }
      for (const v of tube.attributes.normal.array) into.normal.push(v);
      for (const v of turn.array) into.uv.push(v);
      for (const v of tube.index.array) into.index.push(first + v);
    }
    // away: compass angle the leaf faces. hang: which way the tip points, 0
    // straight down. lift: how far it stands off whatever it grows on.
    const out = new T.Vector3(),
      along = new T.Vector3(),
      dir = new T.Vector3(),
      side = new T.Vector3(),
      up = new T.Vector3(),
      shade3 = new T.Color();
    const [cols, rows] = pace > 1 ? [1, 3] : [2, 4];
    function leaf(p, away, size, hang, lift, kind = kinds.ivy, weight = 0, anchor = phase + p.x + p.y * 0.45) {
      out.set(Math.cos(away), 0, Math.sin(away));
      along.set(-out.z, 0, out.x);
      dir.set(0, -Math.cos(hang), 0).addScaledVector(along, Math.sin(hang)).addScaledVector(out, lift).normalize();
      side.crossVectors(dir, out).normalize();
      up.crossVectors(side, dir);
      const twist = (rand() - 0.5) * 0.9;
      side.addScaledVector(up, twist).normalize();
      up.crossVectors(side, dir);
      // Old leaves are darker, new ones yellower, and a few are on their way out.
      const age = leafWear();
      if (kind === kinds.fern) shade3.setRGB(0.75 + age * 0.4, 0.85 + age * 0.35, 0.7);
      else if (age > 0.965) shade3.setRGB(2.5, 1.15, 0.5);
      else if (age > 0.9) shade3.setRGB(1.9, 1.35, 0.65);
      else shade3.setRGB(0.62 + age * 0.55, 0.68 + age * 0.5, 0.6 + age * 0.25);
      const cup = (leafWear() - 0.35) * 0.3,
        droop = 0.1 + leafWear() * 0.28 + (kind === kinds.fern ? 0.3 : 0);
      const first = leafPos.length / 3,
        cu = (kind % 2) * 0.5,
        cv = (kind >> 1) * 0.5;
      for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        for (let k = 0; k <= cols; k++) {
          const s = (k / cols) * 2 - 1;
          const high = size * (0.16 * Math.sin(t * 2.6) - droop * t * t - cup * s * s * (1 - 0.4 * t));
          leafPos.push(
            p.x + dir.x * t * size + side.x * s * size * 0.5 + up.x * high,
            p.y + dir.y * t * size + side.y * s * size * 0.5 + up.y * high,
            p.z + dir.z * t * size + side.z * s * size * 0.5 + up.z * high,
          );
          leafUv.push(cu + 0.004 + (s * 0.5 + 0.5) * 0.492, cv + 0.004 + t * 0.492);
          leafFlex.push(size * t * t, away * 4.1 + p.y * 5 + phase, weight, anchor);
          const deep = 0.72 + 0.34 * t;
          leafColors.push(shade3.r * deep, shade3.g * deep, shade3.b * deep);
          if (j && k) {
            const i = first + j * (cols + 1) + k,
              w = cols + 1;
            leafIndices.push(i - w - 1, i - w, i, i - w - 1, i, i - 1);
          }
        }
      }
    }
    const sprig = (p, away, near, k, weight, anchor) =>
      leaf(
        p,
        away + (rand() - 0.5) * 0.7,
        (0.075 + 0.1 * rand()) * (0.55 + 0.45 * near),
        (k % 2 ? 1 : -1) * (0.25 + rand() * 0.85),
        0.12 + rand() ** 2 * 0.9,
        near < 0.45 || rand() < 0.3 ? kinds.young : kinds.ivy,
        weight,
        anchor,
      );
    // Trailers root on top of the arch ring, fold over its front edge and
    // hang from there, so every one can be followed back to the stone.
    for (const sign of [-1, 1]) {
      for (let j = 0; j < Math.round(23 * plenty) + 1; j++) {
        const u = 0.12 + rand() * 1.4;
        const root = onRing(sign, u, 0.05 + rand() * 0.2);
        const lip = onRing(sign, u, 0);
        const near = Math.abs(root.x) < 1.15;
        const len = (0.2 + rand() ** 1.7 * 1.25) * (near ? 1 : 0.42) + root.y - lip.y;
        const sway = { length: Math.sqrt(len) * 0.8, phase: phase + root.x * 0.67 + 0.21 * j };
        const points = [];
        const steps = Math.max(5, Math.round(len / 0.052));
        let dx = 0,
          dz = 0;
        for (let k = 0; k <= steps; k++) {
          const y = k / steps;
          dx += (rand() - 0.5) * 0.014;
          dz += (rand() - 0.5) * 0.008;
          const p = new T.Vector3(
            root.x + dx,
            root.y - len * y,
            front.ring - 0.02 + 0.05 * Math.min(1, y * 7) + Math.max(-0.02, dz),
          );
          points.push(p);
          if (k) sprig(p, Math.PI / 2 + (rand() - 0.5) * 1.3, 1 - y * 0.75, k, y * sway.length, sway.phase);
        }
        vine(points, 0.0058, sway);
      }
    }
    // Ivy feels its way: each shoot keeps its heading, wavers, forks now and
    // then, and gives out when it has gone far enough. On the pier it lives
    // in angle and height, on the wall in x and y.
    const hold = 0.013;
    function climb(a, y, heading, length, radius, fork) {
      const points = [];
      let turn = 0;
      for (let k = 0; k < length; k++) {
        const p = face(y - 0.05, a).add(face(y, a)).add(face(y + 0.05, a)).multiplyScalar(1 / 3);
        const r = Math.max(face(y, a).setY(0).length(), p.setY(0).length()) + hold;
        p.setLength(r).y = y;
        points.push(p);
        if (k && rand() < 0.45 + plenty * 0.5) sprig(p, a, 1 - (k / length) * 0.6, k);
        if (fork && k > 4 && rand() < 0.085)
          climb(a, y, heading + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.5), 7 + rand() * 20, radius * 0.6, fork - 1);
        turn = turn * 0.72 + (rand() - 0.5) * 0.42 - (heading - 1.57) * 0.055;
        heading += turn;
        y += Math.sin(heading) * 0.047;
        a += (Math.cos(heading) * 0.047) / r;
        if (y < 0.01) y = 0.01;
        if (y > spring - 0.06) {
          // Over the capital and out onto the wall, if it faces us.
          if (p.z > 0.12) scramble(p.x, spring + 0.05, Math.PI / 2 - Math.sign(p.x) * 0.5, 16 + rand() * 34, radius * 0.75, 1, p);
          break;
        }
      }
      if (points.length > 2) vine(points, radius);
    }
    function scramble(x, y, heading, length, radius, fork, from) {
      const points = from ? [from] : [];
      let turn = 0,
        z = from ? from.z : front.wall;
      for (let k = 0; k < length; k++) {
        const under = soffit(Math.min(2.6, 3 - Math.abs(x)));
        if (y < under + 0.05 || y > 4.62 || Math.abs(x) > 2.95) break;
        const ring = y - under < 0.34 + Math.abs(x) * 0.12;
        z += ((ring ? front.ring : front.wall) + hold - z) * 0.5;
        const p = new T.Vector3(x, y, z);
        points.push(p);
        if (k && rand() < 0.45 + plenty * 0.5) sprig(p, Math.PI / 2, 1 - (k / length) * 0.6, k);
        if (fork && k > 3 && rand() < 0.14)
          scramble(x, y, heading + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.6), 6 + rand() * 16, radius * 0.6, fork - 1, p);
        // Follow the rise of the arch.
        const want = Math.PI / 2 - Math.sign(x) * (0.35 + 0.35 * Math.abs(x));
        turn = turn * 0.7 + (rand() - 0.5) * 0.4 + (want - heading) * 0.06;
        heading += turn;
        x += Math.cos(heading) * 0.05;
        y += Math.sin(heading) * 0.05;
      }
      if (points.length > 2) vine(points, radius);
    }
    for (let j = 0; j < Math.round(3 + 3 * plenty); j++) {
      // Thickest on the left of the pier, where the light comes from.
      const a = Math.PI * (j < 3 ? 0.68 + rand() * 0.38 : -0.05 + rand() * 0.95);
      climb(a, 0.02, 1.57 + (rand() - 0.5) * 0.9, 16 + rand() * 60 * (j < 3 ? 1 : 0.45), 0.008 + 0.009 * rand(), j < 3 ? 2 : 1);
    }
    for (let j = 0; j < Math.round(3 * plenty); j++) {
      const x = (rand() - 0.5) * 1.6;
      scramble(x, spring + 0.45 + rand() * 0.7, rand() * 3.1, 14 + rand() * 22, 0.007, 2);
    }
    // Ferns take hold where water collects: the plinth and the capital.
    for (let j = 0; j < Math.round(11 * plenty); j++) {
      const low = j % 4 !== 0;
      const angle = Math.PI * (-0.08 + 1.16 * rand());
      const p = face(low ? 0.17 : spring - 0.01, angle).multiplyScalar(low ? 0.97 : 0.95);
      p.y = low ? (rand() < 0.5 ? 0.31 : 0.02) : spring - 0.03;
      if (p.y < 0.1) p.multiplyScalar(1.12).setY(0.01);
      const fronds = 5 + Math.floor(rand() * 5),
        big = (low ? 0.24 : 0.15) + rand() * 0.16;
      for (let k = 0; k < fronds; k++)
        leaf(
          p,
          angle + (k / (fronds - 1) - 0.5) * 2.6 + (rand() - 0.5) * 0.3,
          big * (0.7 + rand() * 0.5),
          Math.PI + (rand() - 0.5) * 0.5,
          0.75 + rand() * 1.3,
          kinds.fern,
        );
    }
    // Ivy that never found the wall runs along the ground, among leaves that
    // have dropped.
    for (let j = 0; j < Math.round(230 * plenty); j++) {
      const a = Math.PI * (-0.25 + 1.5 * rand()),
        r = 0.55 + 0.62 * rand() ** 1.5;
      leaf(
        new T.Vector3(Math.cos(a) * r * 1.15, 0.015 + rand() * 0.05 * (1.2 - r), Math.sin(a) * r),
        a + (rand() - 0.5) * 1.6,
        0.07 + 0.11 * rand(),
        (rand() < 0.5 ? 1 : -1) * (1.6 + rand() * 1.2),
        1.6 + rand() * 3,
        rand() < 0.62 ? kinds.ivy : kinds.oval,
      );
    }
    for (const [n, stem] of stems.entries()) {
      if (!stem.index.length) continue;
      const g = new T.BufferGeometry();
      for (const [name, wide] of [["position", 3], ["normal", 3], ["uv", 2], ["flex", 4]])
        g.setAttribute(name, new T.Float32BufferAttribute(stem[name], wide));
      g.setIndex(stem.index);
      const mesh = add(g, n ? trailing : bark);
      if (n) mesh.customDepthMaterial = depth;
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
    add(leaves, leafMat).customDepthMaterial = leafDepth;
  }
  // Piers go up one per call. The first two are what the opening view shows.
  let next = -1;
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
