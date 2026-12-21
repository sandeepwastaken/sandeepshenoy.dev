import * as T from "three";
import { seed } from "./materials.js?v=ecddcd9a7d";

// Render the sky, ridges and birds into a shared view. The lake samples that
// view each frame so the moving birds and the parallax stay in the reflection.
export function valley() {
  const random = seed(625),
    w = 3200,
    h = 1500,
    horizon = 883;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, horizon);
  ["#4e6786", "#8599b1", "#dfb4b4", "#ffd8a3", "#fff0bf"].forEach((col, i) =>
    grad.addColorStop(i / 4, col),
  );
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const heights = (step, amplitude, out) => {
    let a = random() - 0.5,
      b = random() - 0.5;
    for (let x = 0; x < w; x++) {
      if (x % step === 0) {
        a = b;
        b = random() - 0.5;
      }
      const t = (x % step) / step;
      out[x] += amplitude * (a + (b - a) * t * t * (3 - 2 * t));
    }
  };
  for (let i = 0; i < 48; i++) {
    const x = random() * w,
      y = 130 + random() * 590,
      spread = random() * 365 + 70;
    const line = new Float32Array(w);
    for (let s = 128; s > 1; s /= 2) heights(s, s * 0.33, line);
    ctx.fillStyle = "rgba(255,226,200,.08)";
    for (let j = -spread; j < spread; j++) {
      const u = Math.round(x + j);
      ctx.fillRect(u, y + line[u], 1, (1 - (j * j) / (spread * spread)) * (12 + Math.abs(line[u])));
    }
  }
  const sx = 925,
    sy = 545;
  const sun = ctx.createRadialGradient(sx, sy, 0, sx, sy, 575);
  ["#ffffea", "#fffabbcb", "#ffbc6699", "#ff965300"].forEach((col, i) =>
    sun.addColorStop([0, 0.12, 0.32, 1][i], col),
  );
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, horizon);
  ctx.beginPath();
  ctx.arc(sx, sy, 65, 0, 2 * Math.PI);
  ctx.fillStyle = "#ffffeb";
  ctx.fill();
  const sky = new T.CanvasTexture(c);
  sky.colorSpace = T.SRGBColorSpace;
  const landscape = new T.Scene();
  landscape.background = sky;
  // Map points at a focal distance of 1500 to the original landscape coordinates.
  const eye = new T.PerspectiveCamera((2 * Math.atan(0.5) * 180) / Math.PI, w / h, 10, 20000);
  const ridgeColors = ["#daa196", "#b78888", "#926e7c", "#675969", "#393f4b"];
  const mistColors = ["#ffdda3", "#ffd5ad", "#eab8a8", "#ba9293", "#635765"];
  const depths = [8.1, 5.9, 4.35, 3.15, 2.35];
  for (const [i, depth] of depths.entries()) {
    const line = new Float32Array(w);
    for (let s = 512; s >= 1; s /= 2) heights(s, Math.pow(s, 0.79) * 1.55, line);
    const ridge = new T.Color(ridgeColors[i]),
      mist = new T.Color(mistColors[i]);
    const positions = [],
      colors = [],
      indices = [];
    // Each ridge runs beyond the camera track. Its crest, mid-slope, and
    // foothills project at slightly different distances.
    const stride = i === 4 ? 1 : 3;
    const rows = 5;
    for (let x = -120; x < w + 1450; x += stride) {
      const j = x < w ? Math.abs(x) : 2 * w - x - 1;
      const gap = Math.exp(-(((x - sx) / 530) ** 2));
      const y = Math.min(
        horizon + 8,
        510 + i * 72 + line[j] + gap * (138 - i * 9) - (i === 4 ? random() * 10 : 0),
      );
      const undulation = 0.042 * Math.sin(x * 0.009 + i * 3) + 0.023 * Math.sin(x * 0.021);
      for (let k = 0; k < rows; k++) {
        const t = k / (rows - 1);
        const d = depth * (1 + undulation - 0.112 * t);
        const height = T.MathUtils.lerp(y, horizon + 14, t);
        const color = ridge
          .clone()
          .lerp(mist, T.MathUtils.clamp((height - 600) / (horizon - 600), 0, 1));
        color.multiplyScalar(
          1 + (1 - t) * (0.038 * Math.sin(x * 0.065 + t * 6) + 0.053 * Math.sin(x * 0.017 + t * 2)),
        );
        const n = positions.length / 3;
        positions.push((x - w / 2) * d, (h / 2 - height) * d, -1500 * d);
        colors.push(color.r, color.g, color.b);
        if (k && x > -120) indices.push(n - rows - 1, n - 1, n, n - rows - 1, n, n - rows);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    landscape.add(new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  }

  const birds = flock(landscape, random);
  const target = new T.WebGLRenderTarget(1, 1);
  target.texture.colorSpace = T.SRGBColorSpace;
  const uniforms = {
    viewMap: { value: target.texture },
    time: { value: 0 },
    sunX: { value: sx / w },
    crop: { value: new T.Vector4() },
    horizon: { value: 1 - horizon / h },
  };
  const screen = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}
    `,
      fragmentShader: `
      uniform sampler2D viewMap;
      uniform float time, sunX, horizon;
      uniform vec4 crop;
      varying vec2 st;
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
          mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
      }
      void main(){
        vec2 uv=st*crop.xy+crop.zw;
        vec3 color;
        if(uv.y>=horizon){
          color=texture2D(viewMap,uv).rgb;
        }else{
          float d=horizon-uv.y;
          // Perspective-compressed capillary waves cross a slower swell.
          float y=log(1.+d*8.)*106.;
          vec2 p=vec2(uv.x*62.,y);
          float swell=noise(p*vec2(.39,.19)+vec2(.24,-.47)*time);
          float wave=noise(p+vec2(.64,1.6)*time+swell*1.8);
          float fine=noise(p*vec2(2.22,2.64)+vec2(-.72,2.09)*time);
          float slope=.5*wave+.32*fine+.18*swell-.5;
          vec2 reflection=vec2(uv.x+slope*d*.17,horizon+d*(.89+.48*slope)+.002);
          color=mix(texture2D(viewMap,reflection).rgb,vec3(.19,.18,.28),.19+d*.65);
          color*=.94+.34*slope;
          float dx=(uv.x-sunX)/(.019+.14*d);
          float glint=exp(-dx*dx)*smoothstep(.006,.085,d);
          color+=vec3(1.,.71,.36)*glint*(.12+1.36*smoothstep(.59,.82,wave*.56+fine*.44));
        }
        // Patches of sunlit mist pool between the hills and spill onto
        // the lake. Different wind speeds keep the banks from tiling.
        vec2 f=vec2(uv.x*10.-time*.031,(uv.y-horizon)*38.);
        float drift=noise(f+noise(f*.51+time*.018)*1.7);
        float vapor=.53*drift+.29*noise(f*2.2-time*.051)+.18*noise(f*5.23);
        float bank=uv.y-horizon-.047-.018*sin(uv.x*26.+time*.085);
        float density=exp(-bank*bank*193.)*smoothstep(.27,.83,vapor);
        color=mix(color,vec3(.85,.62,.49),density*.27);
        color*=.992+.016*hash(gl_FragCoord.xy);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
    }),
  );
  screen.frustumCulled = false;
  screen.renderOrder = -100;
  let drawn = -9,
    at = 0;
  return {
    screen,
    resize(ar) {
      const u = Math.min(1, ar / (w / h)),
        v = Math.min(1, w / h / ar);
      uniforms.crop.value.set(u, v, (1 - u) * (ar < 0.95 ? 0.22 : 0.5), (1 - v) * 0.5);
      const pace = window.Pace?.level || 0;
      const k = Math.min([1, 0.6, 0.4][pace], Math.max(0.4, (innerHeight * devicePixelRatio) / h / v));
      drawn = -9;
      target.setSize(Math.round(w * k), Math.round(h * k));
    },
    render(renderer, travel, time) {
      uniforms.time.value = time;
      // Distant ridges and birds barely change between frames. The water
      // still moves on every one.
      const pace = window.Pace?.level || 0;
      if (pace && time - drawn < 0.09 && Math.abs(travel - at) < 0.004) return;
      drawn = time;
      at = travel;
      eye.position.x = travel * 1080;
      birds(time, eye.position.x);
      renderer.setRenderTarget(target);
      renderer.render(landscape, eye);
      renderer.setRenderTarget(null);
    },
  };
}

// Each wing has a shoulder, a bent wrist and a tapered tip. Flapping eases
// into glides on an independent cycle for each bird.
function flock(scene, random) {
  const geometry = new T.BufferGeometry();
  const birds = Array.from({ length: 23 }, (_, i) => ({
    phase: random() * 6.28,
    size: 7 + random() * 9,
    x: (i < 12 ? 635 : 2220) + (i % 12) * 29 + random() * 40,
    y: 390 + random() * 80 + (i % 12) * 5,
    depth: 3.8 + random() * 0.82,
    speed: 39 + random() * 8,
  }));
  const vertices = new T.BufferAttribute(new Float32Array(birds.length * 15 * 3), 3);
  vertices.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", vertices);
  const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ color: 0x533b42, side: T.DoubleSide }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  return (time, travel) => {
    let cursor = 0;
    for (const b of birds) {
      const t = time + b.phase;
      const x = ((b.x + time * b.speed + 300) % 4100) - 300 - travel / b.depth;
      const y = b.y + 20 * Math.sin(0.46 * time + b.phase * 0.4) + 6 * Math.cos(t * 1.64);
      const bank = 0.21 * Math.sin(0.96 * t);
      const flap = Math.sin(10 * t) * T.MathUtils.smoothstep(Math.sin(1.5 * t), -0.5, 0.61);
      const point = (u, v) =>
        vertices.setXYZ(
          cursor++,
          (x - 1600 + u * b.size) * b.depth + travel,
          (750 - y + (v + bank * u) * b.size) * b.depth,
          -1500 * b.depth,
        );
      for (const s of [-1, 1]) {
        const elbow = 0.33 + flap * 0.29;
        point(0, -0.12);
        point(0, 0.1);
        point(0.49 * s, elbow);
        point(0, -0.12);
        point(0.49 * s, elbow);
        point(s, 0.18 + 0.66 * flap);
      }
      point(-0.26, 0.035);
      point(0.25, 0.05);
      point(-0.04, -0.21);
    }
    vertices.needsUpdate = true;
  };
}
