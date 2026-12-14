import { seating, drapery } from "./auditorium.js?v=5acfeb65fe";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/RoundedBoxGeometry.js";
import { surface, glowTexture } from "./materials.js?v=3cc379b7e7";

// Screen centre is the origin, dimensions in metres. Repeated furniture
// shares geometry and draw calls, including the curved backs and piping.
export function cinema(scene, rig, fixtures) {
  rig.filmW = 4.22;
  rig.filmH = (rig.filmW * 9) / 16;
  const velvet = surface("fabric", 0x75172b, 4, 5);
  const trim = surface("wood", 0x814124, 2, 1);
  const carpet = surface("fabric", 0x592331, 8, 8);

  const edge = surface("fabric", 0x501024);
  const gold = new T.MeshStandardMaterial({ color: 0xecad5a, metalness: 0.53, roughness: 0.35 });
  const dark = new T.MeshStandardMaterial({ color: 0x180d0e });
  const lamp = new T.MeshStandardMaterial({ emissive: 0xffa33e, color: 0xffd399 });
  fixtures.push(lamp);
  const glow = glowTexture();
  const sets = new Map();
  function box(mat, x, y, z, w, h, d, r = 0, tilt = 0) {
    const key = [mat.id, w, h, d, r].join(":");
    if (!sets.has(key))
      sets.set(key, {
        mat,
        geom: r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d),
        items: [],
      });
    const obj = new T.Object3D();
    obj.position.set(x, y, z);
    obj.rotation.x = tilt;
    obj.updateMatrix();
    sets.get(key).items.push(obj.matrix);
  }
  function sconce(x, y, z) {
    box(trim, x, y, z - 0.06, 0.27, 0.94, 0.12, 0.04);
    box(lamp, x, y, z, 0.16, 0.58, 0.15, 0.07);
    for (const side of [-1, 1]) {
      box(gold, x, y + side * 0.31, z, 0.21, 0.07, 0.19, 0.025);
      box(gold, x + side * 0.052, y, z + 0.077, 0.009, 0.59, 0.009);
    }
    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        blending: T.AdditiveBlending,
        color: 0xff8734,
        opacity: 0.57,
        depthWrite: false,
      }),
    );
    halo.position.set(x, y, z + 0.13);
    halo.scale.set(1.6, 2.2, 1);
    scene.add(halo);
    const light = new T.PointLight(0xff8b36, 2.8, 2.8);
    light.position.set(x, y, z + 0.28);
    scene.add(light);
  }
  box(dark, 0, 0.1, -0.33, 10, 5, 0.22);
  box(carpet, 0, -2.12, 3.8, 10, 0.12, 10);
  box(dark, 0, 2.22, 4, 10, 0.15, 10);
  for (let i = 0; i < 4; i++) {
    box(trim, 0, -1.76 + i * 0.1, 0.4 - i * 0.2, 5.7, 0.11, 0.4, 0.035);
    box(lamp, 0, -1.726 + i * 0.1, 0.607 - i * 0.2, 5.5, 0.009, 0.008);
  }
  for (const side of [-1, 1]) {
    const hw = rig.filmW / 2,
      hh = rig.filmH / 2;
    box(trim, 0, side * (hh + 0.09), -0.06, 4.54, 0.18, 0.19, 0.035);
    box(gold, 0, side * (hh + 0.034), 0.04, 4.38, 0.018, 0.018);
    box(trim, side * (hw + 0.08), 0, -0.06, 0.16, rig.filmH + 0.13, 0.18, 0.025);
    box(gold, side * (hw + 0.034), 0, 0.04, 0.018, rig.filmH + 0.08, 0.018);
    // Gather the pleats toward the tieback, easing out into a pooling hem.
    const cloth = new T.PlaneGeometry(1, 1, 170, 56);
    const p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5,
        v = p.getY(i) + 0.5;
      const tuck = Math.exp(-(((v - 0.32) * 3.6) ** 2));
      const phase =
        55 * u +
        0.8 * Math.sin(12 * u + v * 3 + side) +
        0.65 * Math.sin(v * 6.2 + side * 2) +
        0.23 * Math.sin(31 * u - 5 * v);
      const fold = Math.sin(phase) + Math.cos(phase * 2.07) * 0.28 + Math.sin(v * 17 + u * 4) * 0.08;
      const x = 2.17 + u * 1.46 + (0.31 * tuck - 0.04) * (1 - u);
      p.setXYZ(
        i,
        side * x,
        v * 4.06 - 1.8 + 0.04 * fold,
        0.12 + (0.139 - 0.083 * tuck) * fold + 0.064 * tuck + 0.021 * Math.sin(15 * v + u * 14),
      );
    }
    cloth.computeVertexNormals();
    velvet.side = T.DoubleSide;
    scene.add(new T.Mesh(cloth, velvet));

    box(trim, side * 4, 0, 0, 0.94, 4.3, 0.25);
    for (let j = 0; j < 8; j++) box(trim, side * (3.57 + j * 0.12), 0, 0.17, 0.056, 4.3, 0.16, 0.022);
    sconce(side * 3.87, 0.14, 0.38);
    box(trim, side * 4.44, 0, 4, 0.16, 4.3, 8);
    for (let j = 0; j < 4; j++) {
      box(velvet, side * 4.31, 0, 1 + j * 2, 0.16, 3.1, 1.78, 0.07);
      box(gold, side * 4.18, -0.84, 1 + j * 2, 0.08, 0.022, 2);
    }
  }
  // Perforated cornice and a strip of warm marquee bulbs.
  box(trim, 0, 1.72, 0.22, 9, 0.42, 0.38, 0.08);
  for (const y of [1.51, 1.58, 1.87]) box(gold, 0, y, 0.424, 9, 0.018, 0.04);
  for (let i = -26; i <= 26; i++) box(lamp, i * 0.167, 1.72, 0.43, 0.047, 0.047, 0.046, 0.022);
  seating(scene);
  drapery(scene, velvet, gold);
  for (let row = 0; row < 4; row++) {
    const z = 1.74 + row * 1.06,
      y = -1.48 + row * 0.108;
    box(carpet, 0, y - 0.61, z, 8.4, 0.23, 1.06);
    for (let i = -5; i <= 5; i++) {
      const x = i * 0.718 + (row % 2 ? 0.359 : 0);
      const rowZ = z + 0.024 * x * x;
      box(trim, x + 0.356, y - 0.1, rowZ - 0.18, 0.073, 0.53, 0.55, 0.035);
      box(edge, x + 0.356, y + 0.145, rowZ - 0.17, 0.104, 0.096, 0.57, 0.045);
    }
  }
  for (const { mat, geom, items } of sets.values()) {
    const batch = new T.InstancedMesh(geom, mat, items.length);
    items.forEach((matrix, i) => batch.setMatrixAt(i, matrix));
    scene.add(batch);
  }
}
