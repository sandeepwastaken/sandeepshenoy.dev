import * as T from "three";
import { seed, waves } from "./materials.js?v=95d6bec91e";

// The view behind the arcade. The land and sky were raised, eroded and lit
// ahead of time by .tools/landscape.cjs, which also measured how far away
// every part is. Here that becomes relief: slices of terrain, each vertex at
// its own distance, so walking shifts a near shore more than a far peak and
// ridges slide across one another. The lake is worked out live: every pixel
// finds its spot on the water, tilts with the waves there and looks up what
// it would mirror.
const image = {
  sky: new URL("../images/rooms/sky.webp?v=2f2b7f2db8", import.meta.url),
  depth: new URL("../images/rooms/depth.webp?v=3afd3745e1", import.meta.url),
  land1: new URL("../images/rooms/land1.webp?v=b161ef1068", import.meta.url),
  land2: new URL("../images/rooms/land2.webp?v=4beb781a63", import.meta.url),
  land3: new URL("../images/rooms/land3.webp?v=4f9f2cff05", import.meta.url),
  land4: new URL("../images/rooms/land4.webp?v=86ce846098", import.meta.url),
  land5: new URL("../images/rooms/land5.webp?v=e886d4855c", import.meta.url),
  land6: new URL("../images/rooms/land6.webp?v=00613bfa90", import.meta.url),
};
const cuts = [300, 2300, 3200, 4300, 6200, 8600, 12500, 23000];
// How far something at a distance moves across the view for each metre
// walked. The first term is plain perspective. Mountains would not stir at
// all over thirty metres, so the second lets the walk count for more out
// there; it only ever falls with distance, so near still passes far.
const slide = "float slide(float far){return 1./far+.0135/(1.+far/3600.);}";

export function valley() {
  const pace = () => window.Pace?.level || 0;
  // Where the view is centred in the picture, and metres walked from there.
  const stand = { value: new T.Vector2(0.23, 0) };
  const maps = { sky: { value: null } };
  const open = async (url) => {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    return picture;
  };
  const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
  const wide = 512,
    tall = 80;
  let measured;
  const relief = new T.Group();
  async function texture(url, name) {
    const picture = await open(url);
    // Phones and slow machines get half the picture, which is all they show.
    let source = picture;
    if (name === "sky" && (pace() || Math.max(innerWidth, innerHeight) * devicePixelRatio < 1500)) {
      source = canvas(picture.width >> 1, picture.height >> 1);
      source.getContext("2d").drawImage(picture, 0, 0, source.width, source.height);
    }
    const t = new T.Texture(source);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return [t, (picture.height / picture.width) * 3.3];
  }
  const depths = open(image.depth).then((picture) => {
    const c = canvas(picture.width, picture.height),
      g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(picture, 0, 0);
    measured = g.getImageData(0, 0, c.width, c.height).data;
  });
  const loads = Object.entries(image).map(async ([name, url]) => {
    if (name === "depth") return depths;
    const [map, high] = await texture(url, name);
    if (name === "sky") return void (maps.sky.value = map);
    await depths;
    const n = +name.at(-1),
      step = pace() ? 4 : 2;
    const cols = wide / step,
      rows = Math.min(tall, Math.ceil((high / 0.52) * tall) + 1);
    const at = [],
      uv = [],
      index = [];
    // Averaging neighbours keeps a skyline from fraying where the distance
    // jumps between one summit and the next.
    const far = (i, j) => {
      let sum = 0;
      for (let y = -1; y <= 1; y++)
        for (let x = -2; x <= 2; x++) {
          const u = Math.min(wide - 1, Math.max(0, i + x)),
            v = Math.min(tall - 1, Math.max(0, j + y));
          sum += measured[((n * tall + tall - 1 - v) * wide + u) * 4];
        }
      return cuts[n] + ((sum / 15 / 255) * (cuts[n + 1] - cuts[n]));
    };
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const v = Math.min(high, (j / tall) * 0.52);
        at.push((i / cols) * 3.3 - 1.3, v - 0.012, far(i * step, j));
        uv.push(i / cols, v / high);
        if (i && j) {
          const k = j * (cols + 1) + i,
            w = cols + 1;
          index.push(k - w - 1, k - w, k, k - w - 1, k, k - 1);
        }
      }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    const mesh = new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        uniforms: { map: { value: map }, stand, lens: uniforms.lens },
        depthTest: false,
        depthWrite: false,
        // Blended, yet drawn with the solid things so it stays behind them.
        blending: T.CustomBlending,
        blendSrc: T.SrcAlphaFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        blendSrcAlpha: T.OneFactor,
        side: T.DoubleSide,
        vertexShader: `
        uniform vec2 stand;uniform vec3 lens;varying vec2 st;
        ${slide}
        void main(){
          st=uv;
          vec2 p=vec2(position.x-stand.x-stand.y*slide(position.z),position.y);
          gl_Position=vec4(p.x/lens.x,(p.y-lens.z)/lens.y,1.,1.);
        }`,
        fragmentShader: `
        uniform sampler2D map;varying vec2 st;
        void main(){gl_FragColor=texture2D(map,st);\n#include <colorspace_fragment>\n}`,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = -100 + (7 - n) * 0.1;
    relief.add(mesh);
  });
  const quad = new T.PlaneGeometry(2, 2);
  // What the lake mirrors: the same view, small and mipmapped, so far-off
  // water can take the average of all the waves inside one pixel.
  const mirror = new T.WebGLRenderTarget(1536, 456, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    depthBuffer: false,
    type: T.HalfFloatType,
  });
  const heaven = `
  uniform sampler2D sky;uniform vec2 stand;
  vec3 above(vec2 p){return texture2D(sky,vec2((p.x+stand.x+1.3)/3.3,max(p.y,.001)/.98)).rgb;}`;
  const plain = new T.ShaderMaterial({
    uniforms: { ...maps, stand },
    depthTest: false,
    depthWrite: false,
    vertexShader: "varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: heaven + "varying vec2 st;void main(){gl_FragColor=vec4(above(vec2(st.x*3.-1.5,st.y*.98)),1.);}",
  });
  const flat = new T.Scene(),
    eye = new T.Camera();
  flat.add(new T.Mesh(quad, plain));
  flat.children[0].frustumCulled = false;
  flat.children[0].renderOrder = -101;

  const uniforms = {
    ...maps,
    stand,
    mirror: { value: mirror.texture },
    ripples: { value: waves() },
    time: { value: 0 },
    lens: { value: new T.Vector3() },
  };
  const screen = new T.Mesh(
    quad,
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      uniform vec3 lens;
      varying vec2 ray;
      void main(){ray=position.xy*lens.xy+vec2(0.,lens.z);gl_Position=vec4(position.xy,1.,1.);}
    `,
      fragmentShader: `
      ${heaven}
      ${slide}
      uniform sampler2D mirror,ripples;
      uniform float time;
      varying vec2 ray;
      vec3 facing(vec2 p,float blur){
        return textureLod(mirror,vec2((p.x+1.5)/3.,clamp(abs(p.y),.0015,.97)/.98),blur).rgb;
      }
      vec4 slopes(vec2 p){return (texture2D(ripples,p)-.50196)*2.;}
      void main(){
        vec3 color;
        if(ray.y>0.)color=above(ray);
        else{
          float dip=max(-ray.y,.00035);
          float reach=9./dip;
          vec2 p=vec2((ray.x+stand.x+stand.y*slide(reach))*reach,reach);
          // Two trains of swell and three of chop, each travelling at the
          // speed its own wavelength has in deep water.
          const mat2 a=mat2(.86,.51,-.51,.86),b=mat2(.64,-.77,.77,.64);
          vec4 one=slopes(p/58.+time*vec2(-.041,-.029)),two=slopes(a*p/37.+time*vec2(.034,-.052));
          vec4 fine=slopes(b*p/7.3+time*vec2(-.093,-.071)),tiny=slopes(a*p/3.1+time*vec2(.17,-.11));
          // Cat's paws: breaths of wind roughen some water and leave the rest slick.
          vec2 calm=slopes(p*vec2(.0011,.00052)+time*vec2(-.0009,.0004)).xy;
          float gust=smoothstep(-.35,.45,calm.x+calm.y*.6);
          float far=smoothstep(60.,1500.,reach);
          vec2 tilt=(one.xy+two.xy)*.036+(fine.zw+tiny.zw*.8)*mix(.022,.062,gust);
          float loose=mix(.012,.05,gust)*(.25+.75*far)+.006;
          tilt*=1.-.55*far;
          vec3 d=normalize(vec3(ray.x,-dip,1.));
          vec3 n=normalize(vec3(-tilt.x,1.,-tilt.y));
          vec3 r=reflect(d,n);r.y=abs(r.y)+.001;r/=r.z;
          // Waves too small to see still smear the picture, mostly upright.
          float s=loose*1.7,lod=log2(1.+loose*110.);
          vec3 sum=facing(r.xy,lod)*.30;
          sum+=facing(r.xy+vec2(.002,s*.45),lod)*.24+facing(r.xy+vec2(-.002,-s*.4),lod)*.18;
          sum+=facing(r.xy+vec2(-.004,s),lod)*.17+facing(r.xy+vec2(.004,s*1.8),lod)*.11;
          float c=max(dot(-d,n),0.)+loose*.55;
          float f=.02+.98*pow(1.-min(c,1.),5.);
          // What comes back up through the water itself: cold, dark, green.
          vec3 deep=vec3(.010,.030,.034)+.05*facing(vec2(ray.x,.55),5.);
          color=mix(deep,sum,f);
          // Facets that happen to face the sun.
          const vec2 sun=vec2(-.44,.082);
          vec3 l=normalize(vec3(sun.x-stand.x,sun.y,1.)),h=normalize(l-d);
          float open=loose*1.5+.012;
          vec2 miss=(vec2(-h.x,-h.z)/h.y-tilt*1.5)/open;
          color+=vec3(1.,.62,.30)*min(5.,.0017/(open*open)*exp(-.5*dot(miss,miss)))*f;
          // Air over a kilometre of lake carries its own light.
          vec3 air=facing(vec2(ray.x,.012),4.5);
          color=mix(color,air,.42*(1.-exp(-reach/5200.)));
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
    }),
  );
  screen.frustumCulled = false;
  screen.renderOrder = -100;
  const birds = flock(seed(625), uniforms.lens);
  screen.add(relief, birds.mesh);
  const small = new T.Vector3(1.5, 0.49, 0.49);
  let at = NaN,
    drawn = 0;
  return {
    screen,
    ready: Promise.all(loads),
    resize(ar, camera) {
      // Half the view's width and height one unit away, and how far up it looks.
      const half = Math.tan((camera.fov * Math.PI) / 360);
      uniforms.lens.value.set(half * ar, half, 0.02);
      stand.value.x = ar < 0.95 ? 0.72 : 0.23;
      at = NaN;
    },
    // walked: metres from the middle of the hall, where the land was measured.
    render(renderer, walked, time) {
      uniforms.time.value = time;
      stand.value.y = walked;
      birds.fly(time, stand.value.x + walked * 0.0135);
      if (Math.abs(walked - at) < 0.01 && drawn === relief.children.length) return;
      at = walked;
      drawn = relief.children.length;
      if (!maps.sky.value) return;
      const lens = uniforms.lens.value.clone();
      uniforms.lens.value.copy(small);
      flat.add(relief);
      renderer.setRenderTarget(mirror);
      renderer.render(flat, eye);
      renderer.setRenderTarget(null);
      screen.add(relief);
      uniforms.lens.value.copy(lens);
    },
  };
}

// Each wing has a shoulder, a bent wrist and a tapered tip. Flapping eases
// into glides on an independent cycle for each bird.
function flock(random, lens) {
  const geometry = new T.BufferGeometry();
  const birds = Array.from({ length: 23 }, (_, i) => ({
    phase: random() * 6.28,
    size: 0.0035 + random() * 0.0045,
    x: (i < 12 ? -0.35 : 0.95) + (i % 12) * 0.019 + random() * 0.03,
    y: 0.2 + random() * 0.05 - (i % 12) * 0.0033,
    speed: 0.02 + random() * 0.004,
  }));
  const vertices = new T.BufferAttribute(new Float32Array(birds.length * 15 * 3), 3);
  vertices.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", vertices);
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { lens },
      side: T.DoubleSide,
      depthTest: false,
      depthWrite: false,
      vertexShader:
        "uniform vec3 lens;void main(){gl_Position=vec4(position.x/lens.x,(position.y-lens.z)/lens.y,1.,1.);}",
      fragmentShader: "void main(){gl_FragColor=vec4(.10,.085,.10,1.);\n#include <colorspace_fragment>\n}",
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -99;
  function fly(time, pan) {
    let cursor = 0;
    for (const b of birds) {
      const t = time + b.phase;
      const x = ((b.x + time * b.speed + 1.5) % 3.6) - 1.5 - pan;
      const y = b.y + 0.013 * Math.sin(0.46 * time + b.phase * 0.4) + 0.004 * Math.cos(t * 1.64);
      const bank = 0.21 * Math.sin(0.96 * t);
      const flap = Math.sin(10 * t) * T.MathUtils.smoothstep(Math.sin(1.5 * t), -0.5, 0.61);
      const point = (u, v) => vertices.setXYZ(cursor++, x + u * b.size, y + (v + bank * u) * b.size, 0);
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
  }
  return { mesh, fly };
}
