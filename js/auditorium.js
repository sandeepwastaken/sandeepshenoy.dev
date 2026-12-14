import * as T from "three";
import { seed, surface } from "./materials.js?v=742c692553";

// Upholstery wraps around the sides and folds into a welt near the perimeter.
// All copies share the cushion mesh, with slight variations in fit and dye.
export function seating(scene) {
  const random = seed(73012),
    slots = [];
  const red = surface("fabric", 0x862033, 2, 2);
  red.vertexColors = true;
  red.roughness = 0.85;
  const cord = surface("fabric", 0xc15846, 6, 1);
  const brass = surface("wood", 0xd3a563, 1, 1);
  brass.metalness = 0.38;
  const dark = new T.MeshStandardMaterial({ color: 0x2b1410, roughness: 0.56 });
  for (let row = 0; row < 4; row++)
    for (let i = -5; i <= 5; i++) {
      const holder = new T.Object3D();
      const x = i * 0.718 + (row % 2 ? 0.359 : 0);
      holder.position.set(
        x,
        -1.48 + row * 0.108 + (random() - 0.5) * 0.033,
        1.74 + row * 1.06 + 0.024 * x * x + (random() - 0.5) * 0.02,
      );
      holder.rotation.set(
        0.1 + random() * 0.056,
        -x * 0.055 + (random() - 0.5) * 0.039,
        (random() - 0.5) * 0.036,
      );
      holder.scale.set(0.98 + random() * 0.04, 0.967 + random() * 0.059, 1);
      holder.updateMatrix();
      slots.push({ matrix: holder.matrix, shade: 0.67 + random() * 0.46 });
    }
  function batch(geo, mat) {
    const mesh = new T.InstancedMesh(geo, mat, slots.length);
    slots.forEach(({ matrix, shade }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new T.Color().setScalar(shade));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  // Compressed gathers start at the seam and taper as the padding
  // pushes back. The worn patches sit just where hands grip a seat.
  const gathers = Array.from({ length: 13 }, () => ({
    x: random() * 1.8 - 0.9,
    width: 0.014 + random() * 0.05,
    slant: (random() - 0.5) * 1.3,
    depth: 0.004 + random() * 0.011,
  }));
  // Arc, corner radius and a slight backward bow in the middle of each chair.
  function point(u, v) {
    const x = u * (0.326 - 0.025 * (1 - v) ** 2);
    const y = -0.475 + v * (0.947 - 0.084 * (1 - Math.sqrt(Math.max(0, 1 - u * u))) - 0.034 * u ** 4);
    const edge = Math.min((1 - Math.abs(u)) * 0.31, Math.min(v, 1 - v) * 0.92);
    const roll = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - edge / 0.073) ** 2));
    const seam = Math.exp(-(((edge - 0.046) / 0.012) ** 2));
    let puckers = 0;
    if (v > 0.8)
      for (const fold of gathers) {
        const delta = (u - fold.x - fold.slant * (1 - v)) / fold.width;
        puckers -= fold.depth * Math.max(0, 1 - Math.abs(delta)) * (1 - 5 * (1 - v)) ** 2;
      }
    const button = Math.exp(-((Math.abs(u) - 0.59) ** 2 * 129 + (v - 0.78) ** 2 * 374));
    const z =
      0.043 + 0.116 * roll - 0.063 * u * u + 0.06 * v * (1 - v) - 0.015 * seam + puckers - 0.022 * button;
    return new T.Vector3(x, y, z);
  }
  const cloth = new T.PlaneGeometry(1, 1, 52, 43);
  const p = cloth.attributes.position,
    colors = [];
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2,
      v = p.getY(i) + 0.5;
    const pos = point(u, v);
    p.setXYZ(i, pos.x, pos.y, pos.z);
    const edge = Math.min((1 - Math.abs(u)) * 0.31, Math.min(v, 1 - v) * 0.92);
    const shadow = 0.43 + 0.66 * v - 0.41 * Math.exp(-(((edge - 0.047) / 0.016) ** 2));
    const rub = Math.max(0, 1 - ((u + 0.41) / 0.42) ** 2 - ((v - 0.976) / 0.058) ** 2);
    const fade = shadow * (1 + 0.23 * rub);
    colors.push(fade, fade * (0.92 + 0.32 * rub), fade * (0.87 + 0.21 * rub));
  }
  cloth.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  cloth.computeVertexNormals();
  red.side = T.DoubleSide;
  batch(cloth, red);
  // The stitched piping is a real tube. Its highlights change with the movie.
  const seam = [];
  for (let i = 0; i <= 16; i++) seam.push(point(-0.866, 0.047 + i * 0.056));
  for (let i = 1; i <= 34; i++) seam.push(point(-0.866 + (i * 1.732) / 34, 0.952));
  for (let i = 1; i <= 16; i++) seam.push(point(0.866, 0.952 - i * 0.056));
  for (const v of seam) v.z += 0.009;
  batch(new T.TubeGeometry(new T.CatmullRomCurve3(seam), 76, 0.0045, 5), cord);
  for (const s of [-1, 1]) {
    const { x, y, z } = point(0.59 * s, 0.78);
    batch(new T.SphereGeometry(0.016, 10, 7).scale(1, 1, 0.6).translate(x, y, z + 0.008), cord);
  }
  // Loose stitches and short darns on selected seats. One batch of
  // tapered triangles follows the upholstery instead of a repeated decal.
  const fibres = [],
    threadColors = [];
  function thread(a, b, width, tint) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const scale = width / Math.max(0.001, Math.hypot(dx, dy));
    fibres.push(
      a.x - dy * scale,
      a.y + dx * scale,
      a.z,
      a.x + dy * scale,
      a.y - dx * scale,
      a.z,
      b.x,
      b.y,
      b.z,
    );
    for (let v = 0; v < 3; v++) threadColors.push(tint, 0.29 * tint, 0.16 * tint);
  }
  slots.forEach(({ matrix }, i) => {
    const stitch = (u, v) => {
      const p = point(u, v);
      p.z += 0.006;
      return p.applyMatrix4(matrix);
    };
    const wear = random();
    const start = random() * 0.98 - 0.65;
    for (let j = 0; j < 9 + wear * 20; j++) {
      const u = start + random() * 0.28;
      const v = 0.961 + random() * 0.029;
      thread(
        stitch(u, v),
        stitch(u + 0.017 + random() * 0.039, v + random() * 0.004),
        0.0009 + random() * 0.0016,
        0.37 + wear * 0.65,
      );
    }
    if (i % 7 === 2 || i === 38) {
      for (let j = 0; j < 7; j++) {
        const u = start + 0.031 * j;
        const v = 0.905 - j * 0.003 + random() * 0.005;
        thread(stitch(u, v), stitch(u + 0.012, v + 0.013 + random() * 0.006), 0.0028, 0.87);
      }
    }
  });
  const patches = new T.BufferGeometry();
  patches.setAttribute("position", new T.Float32BufferAttribute(fibres, 3));
  patches.setAttribute("color", new T.Float32BufferAttribute(threadColors, 3));
  scene.add(
    new T.Mesh(
      patches,
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.93 }),
    ),
  );
  // Aged brass oval number plates with recessed fasteners.
  const label = document.createElement("canvas");
  label.width = 128;
  label.height = 64 * slots.length;
  const g = label.getContext("2d");
  g.textAlign = "center";
  g.fillStyle = "#26160e";
  g.font = "bold 46px Georgia";
  for (let i = 0; i < slots.length; i++)
    g.fillText(String.fromCharCode(65 + Math.floor(i / 11)) + (1 + (i % 11)), 64, i * 64 + 47);
  const numbers = new T.CanvasTexture(label);
  numbers.colorSpace = T.SRGBColorSpace;
  const labels = new T.MeshBasicMaterial({ map: numbers, transparent: true, depthWrite: false });
  const vertices = [],
    uv = [];
  for (let i = 0; i < slots.length; i++) {
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      const v = new T.Vector3((x - 0.5) * 0.087, 0.231 + (y - 0.5) * 0.046, 0.191).applyMatrix4(
        slots[i].matrix,
      );
      vertices.push(v.x, v.y, v.z);
      uv.push(x, 1 - (i + 1 - y) / slots.length);
    }
  }
  const decals = new T.BufferGeometry();
  decals.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  decals.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  scene.add(new T.Mesh(decals, labels));
  batch(new T.SphereGeometry(1, 24, 12).scale(0.071, 0.031, 0.008).translate(0, 0.231, 0.181), brass);
  for (const s of [-1, 1]) batch(new T.SphereGeometry(0.0048, 6, 5).translate(0.052 * s, 0.231, 0.188), dark);
}

// Folded swags and braided gold cords along the top of the proscenium.
export function drapery(scene, velvet, gold) {
  const tailor = seed(4981);
  const rope = surface("fabric", 0xe4ac51, 3, 1);
  function braid(points, radius) {
    const geo = new T.TubeGeometry(new T.CatmullRomCurve3(points), 64, radius, 7);
    scene.add(new T.Mesh(geo, rope));
  }
  for (const sign of [-1, 1]) {
    for (let strand = 0; strand < 3; strand++) {
      const points = [];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28;
        points.push(
          new T.Vector3(
            sign * (2.425 + 1.17 * t),
            -0.42 - (0.41 + 0.049 * strand) * t * (1 - t) - 0.039 * strand + sign * t * 0.026,
            0.35 + 0.048 * t * (1 - t) + strand * 0.004,
          ),
        );
      }
      braid(points, 0.018);
    }
    braid(
      [
        new T.Vector3(sign * 2.5, -0.49, 0.38),
        new T.Vector3(sign * 2.67, -0.64, 0.43),
        new T.Vector3(sign * 2.7, -0.86, 0.36),
      ],
      0.019,
    );
    // Small bundles hang from the binding, with unequal frayed ends.
    const tassel = new T.InstancedMesh(new T.CylinderGeometry(0.004, 0.008, 0.24, 5), rope, 84);
    const tuft = new T.Object3D();
    for (let n = 0; n < tassel.count; n++) {
      const u = tailor() - 0.5,
        v = tailor() - 0.5;
      tuft.scale.y = 0.87 + tailor() * 0.27;
      tuft.rotation.set(-v * 0.38, 0, u * 0.39);
      tuft.position.set(sign * 2.7 + u * 0.098, -0.866 - 0.12 * tuft.scale.y, 0.36 + v * 0.095);
      tuft.updateMatrix();
      tassel.setMatrixAt(n, tuft.matrix);
      tassel.setColorAt(n, new T.Color().setScalar(0.56 + tailor() * 0.63));
    }
    const knot = new T.Mesh(new T.SphereGeometry(0.052, 12, 10), gold);
    knot.position.set(sign * 2.7, -0.86, 0.36);
    scene.add(tassel, knot);
  }
  for (let bay = -2; bay <= 2; bay++) {
    const geo = new T.PlaneGeometry(1, 1, 65, 30),
      p = geo.attributes.position;
    const cord = [];
    const slack = 0.164 + tailor() * 0.047;
    const creases = [0.14, 0.33, 0.58, 0.85].map((y) => y + (tailor() - 0.5) * 0.08);
    function fold(t, v) {
      const curve = 4 * t * (1 - t);
      let depth = 0.045 * curve;
      for (const crease of creases) {
        const distance = (v - crease + curve * 0.065) / 0.102;
        depth -= 0.086 * Math.max(0, 1 - Math.abs(distance)) ** 2;
      }
      return new T.Vector3(
        (bay + t - 0.5) * 1.78,
        1.58 - slack * curve + v * (0.41 + 0.16 * curve),
        0.22 + depth + 0.064 * curve,
      );
    }
    for (let k = 0; k < p.count; k++) {
      const v = fold(p.getX(k) + 0.5, p.getY(k) + 0.5);
      p.setXYZ(k, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    scene.add(new T.Mesh(geo, velvet));
    for (let k = 0; k <= 37; k++) cord.push(fold(k / 37, 0));
    braid(cord, 0.014);
  }
}

// The projector is above and behind the eye. Integrate a few lightly
// scattering samples through its rectangular frustum. The aperture stays
// clear during playback so haze never covers a dark shot.
export function projector(scene) {
  const uniforms = { time: { value: 0 }, level: { value: 1 } };
  const beams = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);

        gl_Position=vec4(position.xy,0.,1.);
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform float time,level;
      float random(vec2 x){
        vec3 p=fract(x.xyx*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float mist(vec2 uv){
        vec2 u=floor(uv),f=fract(uv);
        f=f*f*(3.-2.*f);
        return mix(mix(random(u),random(u+vec2(1,0)),f.x),
          mix(random(u+vec2(0,1)),random(u+vec2(1)),f.x),f.y);
      }
      void main(){
        vec3 rd=vec3(dot(ray,viewMatrix[0].xyz),dot(ray,viewMatrix[1].xyz),dot(ray,viewMatrix[2].xyz));

        vec3 end=cameraPosition-rd*cameraPosition.z/rd.z;
        float haze=0.;
        float grain=random(gl_FragCoord.xy);
        for(int i=0;i<7;i++){
          vec3 p=mix(cameraPosition,end,(float(i)+grain)/7.);
          float span=max(.05,1.-p.z/9.6);
          vec2 at=(p.xy-vec2(.05,1.95)*(1.-span))/span;
          vec2 d=abs(at)/vec2(2.11,1.19);
          float cone=1.-smoothstep(.87,1.1,max(d.x,d.y));
          float smoke=mist(1.6*p.xy+vec2(.24*p.z-time*.08,time*.04));
          float dust=mist(at*vec2(5.,.64)+.1*time);
          haze+=cone*(.3+.7*smoke)*(.28+dust)/(span*7.);
        }
        float vignette=1.-smoothstep(1.5,4.5,length(end.xy));
        float speckle=.79+.36*grain;
        gl_FragColor=vec4(vec3(1.,.78,.55),level*(.070*haze+.023*vignette)*speckle);
      }`,
    }),
  );
  beams.frustumCulled = false;
  beams.renderOrder = 10;
  scene.add(beams);
  return (time, house) => {
    uniforms.time.value = time;
    uniforms.level.value = 0.12 + 0.88 * house;
  };
}

// A distressed leader card made from irregular emulsion, pinholes and
// fine scratches. Leave the type in the page for sharpness at every size.
export function leaderCard() {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const g = canvas.getContext("2d"),
    random = seed(4162);
  const image = g.createImageData(1280, 720);
  for (let y = 0; y < 720; y++)
    for (let x = 0; x < 1280; x++) {
      const k = (y * 1280 + x) * 4;
      const vignette = Math.max(0, 1 - ((x - 633) / 790) ** 2 - ((y - 333) / 520) ** 2);
      const spill = Math.exp(-(((x - 230) / 440) ** 2 + ((y - 640) / 180) ** 2));
      const light = vignette * 55 + spill * 30;
      image.data[k] = 18 + light;
      image.data[k + 1] = 11 + light * 0.61;
      image.data[k + 2] = 12 + light * 0.42;
      image.data[k + 3] = 255;
    }
  g.putImageData(image, 0, 0);
  // Scratches left by the gate follow the film travel in narrow groups.
  for (let lane = 0; lane < 14; lane++) {
    const x = random() * 1280;
    for (let n = 0; n < 6; n++) {
      const start = random() * 720 - 150,
        drift = random() * 4;
      g.strokeStyle = "rgba(255,227,200," + random() * 0.14 + ")";
      g.lineWidth = 0.35 + random();
      g.beginPath();
      g.moveTo(x + drift, start);
      g.quadraticCurveTo(x + drift + 2, start + 41, x + drift, start + 65 + random() * 387);
      g.stroke();
    }
  }
  // Tiny curls of lint caught at the edges of the aperture.
  for (let n = 0; n < 42; n++) {
    const x = random() * 1280,
      y = (n % 2 ? 700 : 20) + (random() - 0.5) * 130;
    g.strokeStyle = "rgba(252,217,178,.23)";
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x - 4, y - 11, x + 22, y - 4, x + 16, y + 8);
    g.stroke();
  }
  for (let i = 0; i < 130; i++) {
    const x = random() * 1280,
      y = random() * 720;
    g.fillStyle = "rgba(255,234,196," + (0.14 + random() * 0.4) + ")";
    g.beginPath();
    g.arc(x, y, random() * 1.65, 0, Math.PI * 2);
    g.fill();
  }
  // Thin stepped key lines and engraved corner ornaments.
  for (const x of [0, 1280])
    for (const y of [0, 720]) {
      g.save();
      g.translate(x, y);
      g.scale(x ? -1 : 1, y ? -1 : 1);
      g.strokeStyle = "#dcb883b0";
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(24, 364);
      g.lineTo(24, 38);
      g.lineTo(38, 24);
      g.lineTo(642, 24);
      g.moveTo(38, 364);
      g.lineTo(38, 73);
      g.lineTo(73, 38);
      g.lineTo(642, 38);
      g.stroke();
      g.translate(66, 66);
      g.rotate(0.785);
      for (let i = 0; i < 4; i++) {
        g.strokeRect(-8, -8, 16, 16);
        g.translate(8, 0);
        g.scale(0.72, 0.72);
      }
      g.restore();
    }
  return canvas;
}
