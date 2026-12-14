import { masonry } from "./masonry.js?v=b703b403a6";
import * as T from "three";
import { surface, seed, glowTexture } from "./materials.js?v=742c692553";

export function garden(scene, bay, count) {
  const rand = seed(226),
    tau = 2 * Math.PI;
  const stone = surface("stone", 0xe7d4b8),
    tile = surface("stone", 0xbaa38d);
  stone.vertexColors = true;
  stone.side = T.DoubleSide;
  const bark = surface("wood", 0x765038);
  const shade = new T.MeshBasicMaterial({
    map: glowTexture(),
    transparent: true,
    color: 0x271315,
    opacity: 0.86,
    depthWrite: false,
  });
  const leafWear = seed(812);
  const leafMat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.8 });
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
  const floor = new T.BoxGeometry(1.49, 0.16, 1.49);
  const base = new T.Mesh(
    new T.BoxGeometry(bay * (count + 4), 0.2, 11),
    new T.MeshBasicMaterial({ color: 0x604b44 }),
  );
  base.position.set((bay * (count - 1)) / 2, -0.2, 3);
  scene.add(base);
  const paving = new T.InstancedMesh(floor, tile, (count + 4) * 4 * 7);
  const dummy = new T.Object3D();
  for (let i = 0; i < paving.count; i++) {
    dummy.position.set(Math.floor(i / 7) * 1.5 - 14 + ((i % 7) % 2) * 0.75, -0.08, 1.5 * (i % 7) - 1.5);
    dummy.rotation.y = (Math.floor(rand() * 4) * Math.PI) / 2;
    dummy.updateMatrix();
    paving.setMatrixAt(i, dummy.matrix);
    paving.setColorAt(i, new T.Color().setScalar(0.75 + 0.25 * rand()));
  }
  paving.receiveShadow = true;
  scene.add(paving);
  const rubble = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), tile, (count + 2) * 63);
  const scatter = seed(711);
  for (let i = 0; i < rubble.count; i++) {
    const a = scatter() * tau,
      r = 0.52 + scatter() ** 2 * 1.37,
      size = 0.014 + (0.165 * scatter() ** 3) / r;
    dummy.position.set((Math.floor(i / 63) - 1.5) * bay + Math.cos(a) * r, size * 0.19, Math.sin(a) * r);
    dummy.rotation.set(scatter() * 0.45, a, scatter() * 0.37);
    dummy.scale.set(size * 1.34, size * 0.5, size * 0.83);
    dummy.updateMatrix();
    rubble.setMatrixAt(i, dummy.matrix);
    rubble.setColorAt(i, new T.Color().setScalar(0.48 + 0.38 * scatter()));
  }
  rubble.receiveShadow = rubble.castShadow = true;
  scene.add(rubble);
  for (let i = -1; i <= count; i++) {
    const group = new T.Group();
    group.position.set(bay * (i - 0.5), 0, -0.12);
    scene.add(group);
    const leafPos = [],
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
    const { geometry, profile } = masonry(i, bay);
    add(geometry, stone);
    const shadow = add(new T.PlaneGeometry(3.7, 2.6), shade);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.006;
    shadow.castShadow = shadow.receiveShadow = false;
    function vine(points, radius, sway) {
      const curve = new T.CatmullRomCurve3(points);
      const tube = new T.TubeGeometry(curve, Math.max(12, points.length), radius, 6, false);
      if (!sway) return add(tube, bark);
      const flex = [];
      for (let k = 0; k < tube.attributes.position.count; k++) {
        const weight = tube.attributes.uv.getX(k) * sway.length;
        flex.push(0, 0, weight, sway.phase);
      }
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
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 18; j++) {
        const u = rand() * 1.56;
        const start = 2.78 + 1.72 * Math.sin(u);
        const x = sign * (0.13 + (bay / 2 - 0.126) * (1 - Math.cos(u)));
        const len = (0.25 + rand() ** 2 * 1.15) * (Math.abs(x) > 1.15 ? 0.48 : 1);
        const sway = { length: Math.sqrt(len), phase: phase + x * 0.67 + 0.21 * j };
        const points = [];
        for (let k = 0; k <= 14; k++) {
          const y = k / 14;
          const p = new T.Vector3(
            x + 0.05 * Math.sin(5 * y + j),
            start - len * y,
            0.39 + 0.045 * Math.cos(5 * y + j),
          );
          points.push(p);
          leaf(
            p,
            (k % 2) * Math.PI + 0.9 * rand(),
            (0.1 + 0.15 * rand()) * (1 - y * 0.65),
            0.24 + rand(),
            y * sway.length,
            sway.phase,
          );
        }
        vine(points, 0.009, sway);
      }
    }
    for (let j = 0; j < 4; j++) {
      const points = [];
      for (let k = 0; k <= 112; k++) {
        const t = k / 112,
          a = phase + j * 2 + t * (5 + j * 1.23) + 0.38 * Math.sin(t * 8 + phase + j);
        const p = profile(t, a);
        p.x += 0.045 * Math.cos(a);
        p.z += 0.045 * Math.sin(a);
        points.push(p);
        if (rand() < 0.64) leaf(p, a + (k % 2 ? 1 : -1) * rand(), 0.07 + rand() * 0.22, rand() - 0.3);
      }
      vine(points, 0.012 + 0.009 * rand());
    }
    // Fern fans emerge from damp joints and from the top of the stone.
    for (let j = 0; j < 16; j++) {
      const angle = rand() * Math.PI,
        t = j < 5 ? 0.1 + rand() * 0.04 : 0.7 + rand() * 0.27;
      const p = profile(t, angle);
      for (let k = 0; k < 15; k++) {
        const q = p.clone();
        q.x += 0.19 * (rand() - 0.5);
        q.z += 0.14 * rand();
        q.y += 0.15 * (rand() - 0.5);
        leaf(q, angle + (rand() - 0.5) * 3, 0.11 + 0.23 * rand(), rand() * 1.9 - 0.94);
      }
    }
    for (let j = 0; j < 280; j++) {
      const a = rand() * tau,
        r = 0.48 + 0.66 * rand();
      leaf(
        new T.Vector3(Math.cos(a) * r, 0.035, Math.sin(a) * r),
        a + rand() - 0.5,
        0.19 + 0.43 * rand(),
        -0.4 - rand() * 3,
      );
    }
    const leaves = new T.BufferGeometry();
    leaves.setAttribute("position", new T.Float32BufferAttribute(leafPos, 3));
    leaves.setAttribute("color", new T.Float32BufferAttribute(leafColors, 3));
    leaves.setAttribute("flex", new T.Float32BufferAttribute(leafFlex, 4));
    leaves.setIndex(leafIndices);
    leaves.computeVertexNormals();
    add(leaves, leafMat).customDepthMaterial = depth;
  }
  return (time, speed, dt) => {
    const w = breeze.value;
    w.x = time;
    w.y = T.MathUtils.damp(w.y, -Math.tanh(speed * 0.105), 6, dt);
  };
}
