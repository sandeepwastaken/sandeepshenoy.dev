import * as T from "three";
import { seed, waves } from "./materials.js?v=95d6bec91e";

// The view behind the arcade. The land and sky were raised, eroded and lit
// ahead of time by .tools/landscape.cjs; here they are laid out by direction
// and the lake is worked out live: every pixel finds its spot on the water,
// tilts with the waves there and looks up what it would mirror.
const image = {
  sky: new URL("../images/rooms/sky.webp?v=2f2b7f2db8", import.meta.url),
  far: new URL("../images/rooms/far.webp?v=47521540f6", import.meta.url),
  mid: new URL("../images/rooms/mid.webp?v=2eafa52d0a", import.meta.url),
  near: new URL("../images/rooms/near.webp?v=e3bbc54c99", import.meta.url),
};
// Closer hills slide a little further as you walk.
const drift = { sky: 1, far: 1.03, mid: 1.08, near: 1.16 };
const layers = `
  uniform sampler2D sky,far,mid,near;
  uniform vec4 pan;
  const vec4 frame=vec4(-1.3,-.012,3.3,.98);
  vec4 land(sampler2D map,vec2 p){
    // The shore runs down past the horizon line, or sky would leak in there.
    if(p.y>-.0006)p.y=max(p.y,.0016);
    vec4 c=texture2D(map,vec2((p.x-frame.x)/frame.z,(p.y-frame.y)/.52));
    c.a*=step(frame.y+.002,p.y);return c;
  }
  vec4 view(vec2 p){
    vec4 c=vec4(texture2D(sky,vec2((p.x+pan.x-frame.x)/frame.z,max(p.y,.001)/frame.w)).rgb,step(0.,p.y));
    if(p.y<.5){
      vec4 a=land(far,p+vec2(pan.y,0.)),b=land(mid,p+vec2(pan.z,0.)),d=land(near,p+vec2(pan.w,0.));
      c=mix(c,vec4(a.rgb,1.),a.a);c=mix(c,vec4(b.rgb,1.),b.a);c=mix(c,vec4(d.rgb,1.),d.a);
    }
    return c;
  }`;

export function valley() {
  const pace = () => window.Pace?.level || 0;
  const pan = { value: new T.Vector4() };
  const maps = {};
  const loads = Object.entries(image).map(async ([name, url]) => {
    const map = (maps[name] = { value: null });
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    // Phones and slow machines get half the picture, which is all they show.
    let source = picture;
    if (pace() || Math.max(innerWidth, innerHeight) * devicePixelRatio < 1500) {
      source = document.createElement("canvas");
      source.width = picture.width / 2;
      source.height = picture.height >> 1;
      source.getContext("2d").drawImage(picture, 0, 0, source.width, source.height);
    }
    const t = (map.value = new T.Texture(source));
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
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
  const plain = new T.ShaderMaterial({
    uniforms: { ...maps, pan },
    depthTest: false,
    depthWrite: false,
    vertexShader: "varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: layers + "varying vec2 st;void main(){gl_FragColor=vec4(view(vec2(st.x*3.-1.5,st.y*.98)).rgb,1.);}",
  });
  const flat = new T.Scene(),
    eye = new T.Camera();
  flat.add(new T.Mesh(quad, plain));
  flat.children[0].frustumCulled = false;

  const uniforms = {
    ...maps,
    pan,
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
      ${layers}
      uniform sampler2D mirror,ripples;
      uniform float time;
      varying vec2 ray;
      vec3 above(vec2 p,float blur){
        return textureLod(mirror,vec2((p.x+1.5)/3.,clamp(abs(p.y),.0015,.97)/.98),blur).rgb;
      }
      vec4 slopes(vec2 p){return (texture2D(ripples,p)-.50196)*2.;}
      void main(){
        vec4 seen=view(ray);
        vec3 color=seen.rgb;
        if(seen.a<.999){
          float dip=max(-ray.y,.00035);
          float reach=9./dip;
          vec2 p=vec2((ray.x+pan.x)*reach,reach);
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
          vec3 sum=above(r.xy,lod)*.30;
          sum+=above(r.xy+vec2(.002,s*.45),lod)*.24+above(r.xy+vec2(-.002,-s*.4),lod)*.18;
          sum+=above(r.xy+vec2(-.004,s),lod)*.17+above(r.xy+vec2(.004,s*1.8),lod)*.11;
          float c=max(dot(-d,n),0.)+loose*.55;
          float f=.02+.98*pow(1.-min(c,1.),5.);
          // What comes back up through the water itself: cold, dark, green.
          vec3 deep=vec3(.010,.030,.034)+.05*above(vec2(ray.x,.55),5.);
          color=mix(deep,sum,f);
          // Facets that happen to face the sun.
          const vec2 sun=vec2(-.44,.082);
          vec3 l=normalize(vec3(sun.x-pan.x,sun.y,1.)),h=normalize(l-d);
          float open=loose*1.5+.012;
          vec2 miss=(vec2(-h.x,-h.z)/h.y-tilt*1.5)/open;
          color+=vec3(1.,.62,.30)*min(5.,.0017/(open*open)*exp(-.5*dot(miss,miss)))*f;
          // Air over a kilometre of lake carries its own light.
          vec3 air=above(vec2(ray.x,.012),4.5);
          color=mix(color,air,.42*(1.-exp(-reach/5200.)));
          color=mix(color,seen.rgb,smoothstep(.8,1.,seen.a));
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
  screen.add(birds.mesh);
  let at = NaN,
    from = 0.2,
    to = 0.78;
  return {
    screen,
    ready: Promise.all(loads),
    resize(ar, camera) {
      // Half the view's width and height one unit away, and how far up it looks.
      const half = Math.tan((camera.fov * Math.PI) / 360);
      uniforms.lens.value.set(half * ar, half, 0.02);
      from = ar < 0.95 ? 0.62 : 0.2;
      to = ar < 0.95 ? 1.1 : 0.78;
      at = NaN;
    },
    render(renderer, travel, time) {
      uniforms.time.value = time;
      const x = from + (to - from) * travel;
      birds.fly(time, x);
      if (Math.abs(x - at) < 0.0004 || !maps.near.value) return;
      at = x;
      pan.value.set(x, x * drift.far, x * drift.mid, x * drift.near);
      renderer.setRenderTarget(mirror);
      renderer.render(flat, eye);
      renderer.setRenderTarget(null);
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
