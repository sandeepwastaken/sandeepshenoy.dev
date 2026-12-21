// Makes the gallery's view: images/rooms/{sky,land0-6,depth}.webp.
//   PLAYWRIGHT=/path/to/node_modules/playwright node .tools/landscape.cjs [scale]
// Land is raised and cut by rivers until it settles into real drainage, then
// ray marched under a scattering sky. Distances are metres; the viewer stands
// at the origin, nine metres above the lake, looking down +z.
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const { execFileSync } = require("child_process");
const fs = require("fs"),
  os = require("os"),
  http = require("http"),
  path = require("path");
const scale = +process.argv[2] || 1;
const out = process.env.OUT || path.join(__dirname, "../images/rooms");
const only = process.env.ONLY?.split(",");

/* ---------------------------------------------------------------- land */
let s = 90210;
const random = () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const table = Float32Array.from({ length: 65536 }, random);
function value(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j;
  const at = (a, b) => table[(Math.imul(a, 7919) + Math.imul(b, 104729)) & 65535];
  const p = u * u * (3 - 2 * u),
    q = v * v * (3 - 2 * v);
  return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q;
}
const rough = (x, y, n = 5) => {
  let sum = 0,
    a = 0.5;
  for (let i = 0; i < n; i++, a /= 2, x = x * 2.03 + 17.7, y = y * 2.03 + 9.1) sum += a * (value(x, y) - 0.5) * 2;
  return sum;
};
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const X0 = -17000,
  Z0 = 0,
  WIDE = 34000,
  DEEP = 21250;

// Half-width of the lake at a distance, with headlands reaching into it.
function shore(x, z) {
  const bend = -1150 * smooth(4000, 11500, z) + 500 * rough(z / 3000, 4.2, 3);
  const half = z < 600 ? 6000 : 3000 - 1500 * smooth(1300, 4600, z) - 850 * smooth(6000, 12800, z);
  let d = Math.abs(x - bend) - half + 620 * rough(x / 1900 + 5, z / 1900, 4);
  d = Math.max(d, (z - 12600) * 0.9);
  const cape = (cx, cz, rx, rz) => {
    const e = 1 - Math.hypot((x - cx) / rx, (z - cz) / rz) + 0.32 * rough(x / 420, z / 420, 4);
    d = Math.max(d, e * Math.min(rx, rz));
  };
  cape(-2350, 2650, 1050, 420);
  cape(2550, 3300, 1150, 380);
  cape(620, 5200, 230, 95);
  cape(-560, 7000, 420, 150);
  return d;
}
const ranges = [
  // x, z, reach, strength
  [-3700, 3700, 1500, 0.4],
  [4300, 4700, 1700, 0.5],
  [-6300, 6300, 3500, 1.06],
  [-5200, 9900, 2600, 0.66],
  [5300, 7700, 3300, 1.3],
  [9900, 5300, 3600, 0.98],
  [3500, 11800, 2500, 0.86],
  [1200, 17000, 3300, 1.05],
  [-8200, 15000, 4200, 0.95],
  [8800, 15000, 4300, 1.2],
  [-12600, 4200, 3600, 0.9],
  [13600, 9000, 3800, 1.1],
];
function uplift(x, z, d) {
  let u = 0.13;
  for (const [cx, cz, r, k] of ranges) {
    const q = Math.hypot(x - cx, z - cz) / r;
    u = Math.max(u, k * Math.exp(-q * q * 1.15));
  }
  return u * (0.8 + 0.5 * rough(x / 2600, z / 2600, 4)) * smooth(0, 1500, d);
}
// Rivers cut in proportion to slope and to all the land draining through
// them. Solved from the outlets up, which stays stable at any step.
function carve(h, w, n, dx, up, steps, dt, K, talus) {
  const N = w * n,
    to = new Int32Array(N),
    dist = new Float32Array(N),
    area = new Float32Array(N),
    count = new Int32Array(N + 1),
    kids = new Int32Array(N),
    order = new Int32Array(N);
  const step = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  for (let it = 0; it < steps; it++) {
    count.fill(0);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        to[k] = k;
        dist[k] = dx;
        if (up[k] <= 0 || !i || !j || i === w - 1 || j === n - 1) continue;
        let best = 0;
        for (let q = 0; q < 8; q++) {
          const l = q < 4 ? dx : dx * Math.SQRT2,
            g = (h[k] - h[k + step[q]]) / l;
          if (g > best) {
            best = g;
            to[k] = k + step[q];
            dist[k] = l;
          }
        }
        if (to[k] !== k) count[to[k] + 1]++;
      }
    for (let k = 0; k < N; k++) count[k + 1] += count[k];
    const fill = count.slice(0, N);
    for (let k = 0; k < N; k++) if (to[k] !== k) kids[fill[to[k]]++] = k;
    let top = 0;
    for (let k = 0; k < N; k++) if (to[k] === k) order[top++] = k;
    for (let a = 0; a < top; a++) for (let c = count[order[a]]; c < count[order[a] + 1]; c++) order[top++] = kids[c];
    area.fill(dx * dx);
    for (let a = top - 1; a >= 0; a--) if (to[order[a]] !== order[a]) area[to[order[a]]] += area[order[a]];
    for (let a = 0; a < top; a++) {
      const k = order[a],
        r = to[k];
      if (up[k] <= 0) continue;
      h[k] += up[k] * dt;
      if (r === k) continue;
      const f = (K * dt * Math.sqrt(area[k])) / dist[k];
      h[k] = Math.min((h[k] + f * h[r]) / (1 + f), h[r] + talus * dist[k]);
    }
  }
  return area;
}
function double(h, w, n) {
  const W = w * 2,
    H = n * 2,
    o = new Float32Array(W * H);
  const c = (v, m) => Math.min(m - 1, Math.max(0, v));
  const cubic = (a, b, d, e, t) => b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)));
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = (i - 0.5) / 2,
        y = (j - 0.5) / 2,
        a = Math.floor(x),
        b = Math.floor(y);
      const row = (q) => {
        const k = c(q, n) * w;
        return cubic(h[k + c(a - 1, w)], h[k + c(a, w)], h[k + c(a + 1, w)], h[k + c(a + 2, w)], x - a);
      };
      o[j * W + i] = cubic(row(b - 1), row(b), row(b + 1), row(b + 2), y - b);
    }
  return o;
}
function land() {
  let w = 512,
    n = 320,
    h = new Float32Array(w * n),
    area;
  for (let level = 0; level < 4; level++) {
    const dx = WIDE / w;
    if (level) h = double(h, w / 2, n / 2);
    const up = new Float32Array(w * n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < w; i++) {
        const x = X0 + (i + 0.5) * dx,
          z = Z0 + (j + 0.5) * dx,
          k = j * w + i,
          d = shore(x, z);
        up[k] = d > 0 ? Math.max(0.0001, uplift(x, z, d)) : 0;
        if (d <= 0) h[k] = Math.max(-40, d * 0.12);
        else h[k] = Math.max(0.2, h[k]) + random() * [30, 12, 7, 4][level];
      }
    area = carve(h, w, n, dx, up, [260, 40, 16, 9][level], [26, 9, 4, 2.4][level], 0.0011, [1.2, 1.5, 1.9, 2.3][level]);
    if (level < 3) {
      w *= 2;
      n *= 2;
    }
  }
  let peak = 0;
  for (const v of h) peak = Math.max(peak, v);
  const lift = 3250 / peak;
  // height, steepness, how much water gathers, how exposed
  const dx = WIDE / w,
    data = new Float32Array(w * n * 4),
    wide = new Float32Array(w * n);
  for (let k = 0; k < h.length; k++) if (h[k] > 0) h[k] *= lift;
  const R = 9;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < w; i++) {
      let t = 0;
      for (let q = -R; q <= R; q++) t += h[j * w + Math.min(w - 1, Math.max(0, i + q))];
      wide[j * w + i] = t / (2 * R + 1);
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const x = h[k + (i < w - 1)] - h[k - (i > 0)],
        y = h[k + (j < n - 1 ? w : 0)] - h[k - (j ? w : 0)];
      let t = 0;
      for (let q = -R; q <= R; q++) t += wide[Math.min(n - 1, Math.max(0, j + q)) * w + i];
      data.set([h[k], Math.hypot(x, y) / (2 * dx), Math.log2(area[k] / (dx * dx)), (h[k] - t / (2 * R + 1)) / 40], k * 4);
    }
  console.log("peak", Math.round(peak), "x", lift.toFixed(2));
  return { w, n, data };
}

/* -------------------------------------------------------------- render */
const shader = String.raw`#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D land;
uniform vec2 size;       // whole image, pixels
uniform vec4 view;       // left, bottom, width, height in tangent units
uniform vec2 span;       // near and far distance of this layer
uniform vec2 shift;      // sample offset within a pixel
uniform bool sky,gauge;
out vec4 result;
const vec2 origin=vec2(${X0}.,${Z0}.), extent=vec2(${WIDE}.,${DEEP}.);
const float eye=9.;
const vec3 sun=normalize(vec3(sin(-.33)*cos(.082),sin(.082),cos(-.33)*cos(.082)));
const float PI=3.14159265;

float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float noise3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1)),f.x),f.y),f.z);}
const mat2 turn=mat2(.8,.6,-.6,.8);
float fbm(vec2 p,int n){float s=0.,a=.5;for(int i=0;i<n;i++){s+=a*noise(p);p=turn*p*2.03+7.1;a*=.5;}return s;}
float ridged(vec2 p,int n){float s=0.,a=.5,w=1.;for(int i=0;i<n;i++){float v=1.-abs(2.*noise(p)-1.);v*=v*w;w=clamp(v*1.6,0.,1.);s+=a*v;p=turn*p*2.07+3.7;a*=.5;}return s;}

vec4 field(vec2 p){return texture(land,(p-origin)/extent);}
// Smooth surface through the grid, so no cell edges catch the light.
float even(vec2 p){
  vec2 g=vec2(textureSize(land,0)),q=(p-origin)/extent*g-.5,i=floor(q),f=q-i;
  vec2 a=f*f,b=a*f;
  vec2 w0=(1.-3.*f+3.*a-b)/6.,w1=(4.-6.*a+3.*b)/6.,w2=(1.+3.*f+3.*a-3.*b)/6.,w3=b/6.;
  vec2 s0=w0+w1,s1=w2+w3,t0=(i-.5+w1/s0+0.)/g,t1=(i+1.5+w3/s1)/g;
  return (texture(land,t0).x*s0.x+texture(land,vec2(t1.x,t0.y)).x*s1.x)*s0.y+(texture(land,vec2(t0.x,t1.y)).x*s0.x+texture(land,t1).x*s1.x)*s1.y;
}
// Bare rock breaks along beds and gullies that the grid is too coarse for.
float ground(vec2 p,float px){
  vec4 f=field(p);
  float h=even(p),steep=smoothstep(.42,1.05,f.y),high=smoothstep(250.,1100.,h);
  if(h<1.)return h;
  int n=px<2.?7:px<5.?6:5;
  vec2 q=p+90.*vec2(noise(p/260.),noise(p/260.+40.))+h*vec2(.12,-.09);
  h+=(.12+steep)*(.3+high)*(105.*(ridged(q/760.,3)-.42)+48.*(ridged(q/190.+9.,n-1)-.42));
  // Tilted beds, uneven in thickness and only bared here and there.
  float bed=(h+.16*p.x-.07*p.y)/43.+3.4*fbm(p/510.,4),lip=fract(bed);
  h+=steep*high*9.*smoothstep(.45,.7,fbm(p/700.+8.,3))*(smoothstep(.1,.7,lip)-lip)*hash(vec2(floor(bed),4.));
  return h;
}
float wooded(vec2 p,float h,vec4 f){
  float line=1130.+280.*(noise(p/640.)-.5)-70.*f.w-110.*step(6.,f.z);
  float w=smoothstep(line,line-230.,h)*smoothstep(1.5,5.,h)*smoothstep(1.75,1.15,f.y);
  return w*smoothstep(.24,.40,fbm(p/430.+3.,4)+.25*(1.-h/1100.));
}
// Spruces: one per cell, each its own height, lean and girth.
vec3 trees(vec2 p,float density){
  const float cell=7.4;
  vec2 q=p/cell,i=floor(q);
  vec3 best=vec3(0.,0.,1.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 c=i+vec2(x,y),r=hash2(c);
    if(hash(c+31.7)>density)continue;
    float tall=9.+17.*hash(c+9.2)*(.55+.45*density),wide=2.3+.105*tall;
    float d=length((c+.15+.7*r-q)*cell);
    float angle=atan(q.y-c.y-r.y,q.x-c.x-r.x);
    d*=1.+.16*sin(angle*5.+r.x*40.);
    float v=tall*pow(max(0.,1.-d/wide),.86);
    if(v>best.x)best=vec3(v,hash(c+71.),d/wide);
  }
  return best;
}
float surface(vec2 p,float px,float y){
  float h=ground(p,px);
  if(h>1.&&h<1500.&&y-h<34.){
    float w=wooded(p,h,field(p));
    if(w>.02)h+=trees(p,w).x*smoothstep(9.,4.,px);
  }
  return h;
}
bool inside(vec2 p){vec2 q=(p-origin)/extent;return all(greaterThan(q,vec2(.002)))&&all(lessThan(q,vec2(.998)));}

/* sky: single scattering through air, dust and ozone */
const float earth=6360e3,air=6440e3;
const vec3 rayB=vec3(5.8,13.5,33.1)*1e-6,ozone=vec3(.65,1.88,.085)*1e-6;
const float mieB=7.5e-6;
float exitAt(vec3 o,vec3 d){float b=dot(o,d),c=dot(o,o)-air*air;return -b+sqrt(max(0.,b*b-c));}
vec3 density(float h){return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 through(vec3 o,vec3 d){
  float l=exitAt(o,d);vec3 t=vec3(0.);
  float last=0.;
  for(int i=0;i<24;i++){float f=pow((float(i)+1.)/24.,2.)*l;vec3 p=o+d*(f+last)*.5;t+=density(length(p)-earth)*(f-last);last=f;}
  return exp(-(rayB*t.x+mieB*1.11*t.y+ozone*t.z));
}
float phaseM(float c,float g){return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*c,1.5));}
float phaseR(float c){return 3./(16.*PI)*(1.+c*c);}
const float power=22.;
vec3 heaven(vec3 d){
  vec3 o=vec3(0.,earth+eye,0.);
  d=normalize(vec3(d.x,max(d.y,.0015),d.z));
  float l=exitAt(o,d),c=dot(d,sun),last=0.;
  vec3 od=vec3(0.),sum=vec3(0.),soft=vec3(0.);
  for(int i=0;i<48;i++){
    float f=pow((float(i)+1.)/48.,2.)*l,ds=f-last;vec3 p=o+d*(f+last)*.5;last=f;
    vec3 n=density(length(p)-earth)*ds;od+=n;
    vec3 t=exp(-(rayB*od.x+mieB*1.11*od.y+ozone*od.z));
    vec3 s=t*through(p,sun);
    sum+=s*(rayB*n.x*phaseR(c)+mieB*n.y*(.75*phaseM(c,.76)+.25*phaseM(c,.35)));
    // Light that has bounced once already arrives evenly and bluer.
    soft+=t*rayB*n.x*vec3(.020,.026,.040);
  }
  return (sum+soft)*power;
}
vec3 sunlight(float h){return through(vec3(0.,earth+max(h,0.),0.),sun)*power;}

float shade(vec3 p,float reach){
  float open=1.,t=18.;
  for(int i=0;i<70;i++){
    vec3 q=p+sun*t;if(q.y>3300.||t>reach||!inside(q.xz))break;
    open=min(open,(q.y-field(q.xz).x)/(t*.0095)+.5);
    if(open<=0.)return 0.;
    t*=1.075;t+=8.;
  }
  return smoothstep(0.,1.,open);
}
float exposure(vec2 p,float h){
  float sum=0.;
  for(int a=0;a<8;a++){
    float g=float(a)*PI/4.+.3,top=0.;vec2 d=vec2(cos(g),sin(g));
    for(int i=1;i<7;i++){float l=28.*pow(1.9,float(i));top=max(top,(field(p+d*l).x-h)/l);}
    sum+=1.-top/sqrt(1.+top*top);
  }
  return sum/8.;
}
/* haze: thin everywhere, thick on the water, lit only where the sun reaches */
vec3 haze(float h,vec2 p){
  float bank=exp(-max(h,0.)/46.)*smoothstep(.36,.72,fbm(p/vec2(1500.,900.)+2.,4))*smoothstep(1600.,4200.,length(p));
  return vec3(1.35*exp(-h/8000.),2.7*exp(-h/950.)+26.*bank,0.);
}
vec4 scatter(vec3 ro,vec3 rd,float from,float t,vec3 beam,vec3 amb,float dither,out vec3 fade){
  float c=dot(rd,sun);vec3 sum=vec3(0.),od=vec3(0.);
  float last=0.;
  const int N=44;
  for(int i=0;i<N;i++){
    float f=t*pow((float(i)+dither)/float(N),1.4),ds=f-last;last=f;
    vec3 p=ro+rd*f;vec3 n=haze(p.y,p.xz)*ds;od+=n;
    vec3 tr=exp(-(rayB*od.x+mieB*1.05*od.y));
    float lit=shade(p,14000.);
    sum+=tr*(rayB*n.x*(beam*lit*phaseR(c)+amb*.080)+mieB*n.y*(beam*lit*(.72*phaseM(c,.74)+.28*phaseM(c,.2))+amb*.080));
  }
  fade=exp(-(rayB*od.x+mieB*1.05*od.y));
  return vec4(sum,1.);
}

/* clouds */
float puff(vec3 p){
  float w=(p.y-3300.)/1250.;if(w<=0.||w>=1.)return 0.;
  vec3 q=p/vec3(3900.,1150.,2700.)+vec3(4.,0.,1.);
  float cover=noise(p.xz/11500.+vec2(6.2,1.3));
  q+=.45*vec3(noise3(q*1.7),0.,noise3(q*1.7+8.));
  float d=0.,a=.5;for(int i=0;i<8;i++){d+=a*noise3(q);q=q.zxy*vec3(2.17,2.05,2.09)+3.1;a*=.53;}
  d-=mix(.66,.47,smoothstep(.3,.72,cover));
  d-=.16*pow(abs(w-.32)*1.45,2.);
  return clamp(d*6.5,0.,1.)*smoothstep(0.,.1,w);
}
vec4 clouds(vec3 rd,vec3 beam,vec3 amb,float dither){
  if(rd.y<.03)return vec4(0.,0.,0.,1.);
  float a=3300./rd.y,b=4550./rd.y,c=dot(rd,sun);
  vec3 sum=vec3(0.);float tr=1.;
  const int N=120;float ds=(b-a)/float(N);
  for(int i=0;i<N;i++){
    vec3 p=rd*(a+(float(i)+dither)*ds);
    float d=puff(p);if(d<=0.)continue;
    float od=0.;for(int j=1;j<8;j++){float l=70.*float(j*j)*.42;od+=puff(p+sun*l)*70.*float(2*j-1)*.42;}
    float ext=d*.0021*ds;
    // Three orders of forward scattering keep the hearts of clouds bright.
    vec3 l=vec3(0.);float k=1.;for(int m=0;m<3;m++){l+=beam*k*exp(-od*.0021*k)*(.7*phaseM(c,.8*k)+.3*phaseM(c,-.1));k*=.45;}
    vec3 s=l*1.35+amb*.13*(.55+.45*(p.y-3300.)/1250.);
    float t=exp(-ext);sum+=tr*s*(1.-t);tr*=t;if(tr<.01)break;
  }
  float far=smoothstep(.025,.12,rd.y);
  return vec4(sum*far,mix(1.,tr,far));
}
// High ice, combed out by the wind.
float cirrus(vec2 p){
  p=turn*p/9000.;p.x*=.42;
  p+=.5*vec2(fbm(p*1.3,4),fbm(p*1.3+9.,4));
  float strands=fbm(vec2(p.x*2.2,p.y*15.+3.*fbm(p*2.,3)),6);
  return smoothstep(.40,.85,strands)*smoothstep(.42,.72,fbm(p*1.1+4.,4));
}
vec3 film(vec3 c){
  c*=1.05;
  c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;
  c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
  c=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);
  return mix(12.92*c,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c));
}
void main(){
  vec2 st=(gl_FragCoord.xy+shift)/size;
  float az=(view.x+st.x*view.z)*.75,el=view.y+st.y*view.w;
  vec3 rd=normalize(vec3(sin(az),el,cos(az))),ro=vec3(0.,eye,0.);
  float dither=hash(gl_FragCoord.xy+shift*17.),c=dot(rd,sun);
  vec3 beam=sunlight(200.),amb=(heaven(normalize(vec3(-.2,.9,.1)))+heaven(normalize(vec3(.7,.35,-.3)))+heaven(normalize(vec3(-.3,.25,.9))))/3.*PI*1.25;
  if(sky){
    vec3 col=heaven(rd);
    float ring=acos(clamp(c,-1.,1.));
    vec3 high=sunlight(9000.);
    vec2 up=rd.xz*(9500./max(rd.y,.02));
    float ice=cirrus(up)*smoothstep(.05,.2,rd.y);
    col=mix(col,high*(.10+.55*phaseM(c,.7))*.42+amb*.06,ice*.5);
    vec4 cl=clouds(rd,sunlight(3600.),amb,dither);
    col=col*cl.a+cl.rgb*exp(-rayB*3500./max(rd.y,.05)*.5);
    col+=beam*cl.a*(smoothstep(.0058,.0049,ring)*60.+.012*exp(-ring*26.)+.05*exp(-ring*110.));
    result=vec4(film(col),1.);return;
  }
  float t=span.x,px=0.;bool hit=false;vec3 p;
  for(int i=0;i<1500;i++){
    p=ro+rd*t;px=t*.0006;
    if(t>span.y||p.y>3500.||!inside(p.xz))break;
    float gap=p.y-surface(p.xz,px,p.y);
    // Starting out under the lake: a nearer layer has this pixel, or the lake does.
    if(gap<.02*px){hit=i>0||rd.y>0.;break;}
    t+=max(px*.35,gap*.26);
  }
  if(!hit){result=vec4(0.);return;}
  if(t>span.x+1.){float lo=t-max(px*.8,4.),hi=t;for(int i=0;i<9;i++){float m=.5*(lo+hi);vec3 q=ro+rd*m;if(q.y<surface(q.xz,px,q.y))hi=m;else lo=m;}t=hi;p=ro+rd*t;}
  if(gauge){result=vec4(vec3(clamp((t/length(vec2(1.,el))-span.x)/(span.y-span.x),0.,1.)),1.);if(ground(p.xz,px)<.6)result=vec4(0.);return;}
  float h=ground(p.xz,px);
  if(h<.6){result=vec4(0.);return;}
  vec4 f=field(p.xz);
  float e=max(px*1.1,.6);
  vec3 bare=normalize(vec3(ground(p.xz-vec2(e,0),px)-ground(p.xz+vec2(e,0),px),2.*e,ground(p.xz-vec2(0,e),px)-ground(p.xz+vec2(0,e),px)));
  float w=wooded(p.xz,h,f);vec3 tree=trees(p.xz,w)*step(.02,w);
  vec3 n=bare;
  float grain=fbm(p.xz/9.+p.y/7.,5),broad=fbm(p.xz/330.,4),slope=1.-bare.y;
  // Rock: grey gneiss, rust where water weeps, darker under overhangs.
  vec3 rock=mix(vec3(.17,.155,.15),vec3(.31,.28,.255),grain);
  rock*=.66+.68*fbm(vec2((p.y+.16*p.x)/21.+4.*broad,p.x/160.),5);
  rock=mix(rock,vec3(.30,.21,.15),.35*smoothstep(.5,.75,fbm(p.xz/140.+5.,4)));
  vec3 turf=mix(vec3(.085,.088,.035),vec3(.17,.135,.058),smoothstep(.3,.7,broad+.4*(grain-.5)));
  vec3 scree=vec3(.25,.235,.22)*(.72+.5*grain);
  vec3 col=mix(turf,scree,smoothstep(760.,1280.,h+300.*(broad-.5)));
  col=mix(col,rock,smoothstep(.17,.34,slope+.10*(grain-.5)));
  // Snow holds on shelves and in gullies, and slides off faces.
  float snow=smoothstep(1180.,1720.,h+520.*(broad-.5)-190.*f.w+45.*min(f.z,7.));
  snow*=smoothstep(.50,.30,slope+.16*(grain-.5)-.02*min(f.z,7.));
  col=mix(col,vec3(.83,.86,.90),snow);
  float spec=0.;
  if(tree.x>.4){
    vec3 q=vec3(trees(p.xz+vec2(e,0),w).x-trees(p.xz-vec2(e,0),w).x,0.,trees(p.xz+vec2(0,e),w).x-trees(p.xz-vec2(0,e),w).x)/(2.*e);
    n=normalize(mix(bare,normalize(vec3(-q.x,1.1,-q.z)),.8*smoothstep(8.,3.,px)));
    vec3 leaf=mix(vec3(.022,.038,.021),vec3(.058,.080,.030),tree.y);
    if(tree.y>.86&&h<420.)leaf=vec3(.15,.095,.024);
    col=leaf*(.45+.75*smoothstep(1.,.15,tree.z));
  }else if(w>.3)col*=.4;
  float strand=smoothstep(5.,1.2,h);col=mix(col,vec3(.17,.155,.135)*(.7+.6*grain),strand*.8);
  float lit=shade(p+n*3.,16000.),open=exposure(p.xz,h);
  open*=clamp(1.+.32*f.w,.55,1.15);
  vec3 light=beam*lit*max(0.,dot(n,sun))/PI;
  if(tree.x>.4)light+=beam*lit*.05*pow(max(0.,c),6.);
  light+=amb*open*(.52+.48*n.y)/PI*.98;
  light+=beam*vec3(.32,.3,.32)*.045*open*max(0.,1.-n.y*.5);
  vec3 lum=col*light,fade;
  vec4 hz=scatter(ro,rd,span.x,t,beam,amb,dither,fade);
  lum=lum*fade+hz.rgb;
  result=vec4(film(lum),1.);
}`;

// The land is cut into slices by distance, so that whatever a near ridge
// hides is still there when the viewer moves. depth.webp holds how far away
// every part of every slice is, nearest slice on top.
const cuts = [300, 2300, 3200, 4300, 6200, 8600, 12500, 23000];
const layers = { sky: { view: [-1.3, 0, 3.3, 0.98], width: 4096, sky: true, taps: 2, quality: 84 } };
for (let i = 0; i < cuts.length - 1; i++)
  layers["land" + i] = { view: [-1.3, -0.012, 3.3, 0.52], width: 4096, span: [cuts[i], cuts[i + 1]], taps: 4, quality: 80 };
const gauge = { width: 512, height: 80 };
// Empty pixels borrow from the closest land above or below, so edges never
// blend toward black and the relief has no holes.
function spread(px, w, h) {
  for (let x = 0; x < w; x++) {
    let last = -1;
    for (const down of [false, true])
      for (let n = 0; n < h; n++) {
        const k = ((down ? n : h - 1 - n) * w + x) * 4;
        if (px[k + 3] > (down ? 0 : 8)) last = k;
        else if (last >= 0) {
          px.copyWithin(k, last, last + 3);
          if (px === spread.solid) px[k + 3] = 255;
        }
      }
  }
}
(async () => {
  const started = Date.now();
  // Carving takes a while, so a finished land is kept until its recipe changes.
  const recipe = fs.readFileSync(__filename, "utf8").split("/* -------------------------------------------------------------- render */")[0];
  const kept = path.join(os.tmpdir(), "land-" + require("crypto").createHash("sha1").update(recipe).digest("hex").slice(0, 12) + ".bin");
  let ground;
  if (fs.existsSync(kept)) ground = { w: 4096, n: 2560, data: new Uint8Array(fs.readFileSync(kept)) };
  else {
    ground = land();
    fs.writeFileSync(kept, Buffer.from(ground.data.buffer));
  }
  console.log("land", Date.now() - started, "ms");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "land-"));
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  page.on("console", (m) => console.log(m.text()));
  const server = http.createServer((q, r) => {
    if (q.url.endsWith("bin")) r.end(Buffer.from(ground.data.buffer, ground.data.byteOffset, ground.data.byteLength));
    else r.setHeader("content-type", "text/html").end("<canvas></canvas>");
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  await page.evaluate(
    async ({ shader, w, n }) => {
      const gl = document.querySelector("canvas").getContext("webgl2", { powerPreference: "high-performance" });
      gl.getExtension("EXT_color_buffer_float");
      gl.getExtension("OES_texture_float_linear");
      const program = gl.createProgram();
      for (const [type, text] of [
        [gl.VERTEX_SHADER, "#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"],
        [gl.FRAGMENT_SHADER, shader],
      ]) {
        const part = gl.createShader(type);
        gl.shaderSource(part, text);
        gl.compileShader(part);
        if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part));
        gl.attachShader(program, part);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const at = gl.getAttribLocation(program, "p");
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, n, 0, gl.RGBA, gl.FLOAT, new Float32Array(await (await fetch("/land.bin")).arrayBuffer()));
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      const u = (name) => gl.getUniformLocation(program, name);
      window.draw = async ({ view, span, sky, taps, w, h, far }) => {
        const sum = gl.createTexture(),
          store = gl.createFramebuffer();
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, sum);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, store);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sum, 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.viewport(0, 0, w, h);
        gl.enable(gl.SCISSOR_TEST);
        gl.uniform2f(u("size"), w, h);
        gl.uniform4f(u("view"), ...view);
        gl.uniform2f(u("span"), ...(span || [0, 0]));
        gl.uniform1i(u("sky"), sky ? 1 : 0);
        gl.uniform1i(u("gauge"), far ? 1 : 0);
        const total = new Float32Array(w * h * 4),
          tile = 256,
          px = new Uint8Array(tile * tile * 4);
        const spots = [[-0.12, -0.37], [0.37, -0.12], [-0.37, 0.12], [0.12, 0.37]];
        for (let y = 0; y < h; y += tile)
          for (let x = 0; x < w; x += tile)
            for (let s = 0; s < taps; s++) {
              const a = Math.min(tile, w - x),
                b = Math.min(tile, h - y);
              gl.scissor(x, y, a, b);
              gl.uniform2f(u("shift"), ...spots[s * (taps === 2 ? 3 : 1)]);
              gl.drawArrays(gl.TRIANGLES, 0, 3);
              gl.readPixels(x, y, a, b, gl.RGBA, gl.UNSIGNED_BYTE, px);
              for (let j = 0; j < b; j++)
                for (let i = 0; i < a; i++) {
                  const k = ((h - 1 - y - j) * w + x + i) * 4,
                    q = (j * a + i) * 4;
                  for (let c = 0; c < 3; c++) total[k + c] += (px[q + c] * px[q + 3]) / 255;
                  total[k + 3] += px[q + 3];
                }
            }
        const image = new Uint8Array(w * h * 4);
        for (let k = 0; k < total.length; k += 4) {
          const n = total[k + 3] / 255 || 1;
          for (let c = 0; c < 3; c++) image[k + c] = Math.round(total[k + c] / n);
          image[k + 3] = total[k + 3] / taps;
        }
        let text = "";
        for (let i = 0; i < image.length; i += 32768) text += String.fromCharCode(...image.subarray(i, i + 32768));
        return btoa(text);
      };
    },
    { shader, w: ground.w, n: ground.n },
  );
  const depths = [];
  for (const [name, layer] of Object.entries(layers)) {
    if (only && !only.includes(name)) continue;
    const t = Date.now(),
      w = Math.round(layer.width * scale),
      h = Math.round((w * layer.view[3]) / layer.view[2]);
    const raw = Buffer.from(await page.evaluate((o) => window.draw(o), { ...layer, w, h }), "base64");
    let top = 0;
    if (!layer.sky) {
      while (top < h - 8 && !raw.subarray(top * w * 4, (top + 1) * w * 4).some((v, i) => i % 4 === 3 && v)) top++;
      spread(raw, w, h);
      const far = Buffer.from(await page.evaluate((o) => window.draw(o), { ...layer, w: gauge.width, h: gauge.height, taps: 1, far: true }), "base64");
      spread.solid = far;
      spread(far, gauge.width, gauge.height);
      depths.push(far);
    }
    const file = path.join(temp, name + ".rgba");
    fs.writeFileSync(file, raw);
    execFileSync("magick", ["-size", w + "x" + h, "-depth", "8", "rgba:" + file, ...(layer.sky ? ["-alpha", "off"] : ["-crop", w + "x" + (h - top) + "+0+" + top, "+repage", "-define", "webp:exact=true"]), "-quality", String(layer.quality), "-define", "webp:method=6", path.join(out, name + ".webp")]);
    console.log(name, w + "x" + h, Date.now() - t, "ms", Math.round(fs.statSync(path.join(out, name + ".webp")).size / 1024) + " KB");
  }
  if (depths.length === cuts.length - 1) {
    const file = path.join(temp, "depth.rgba");
    fs.writeFileSync(file, Buffer.concat(depths));
    execFileSync("magick", ["-size", gauge.width + "x" + gauge.height * depths.length, "-depth", "8", "rgba:" + file, "-alpha", "off", "-define", "webp:lossless=true", path.join(out, "depth.webp")]);
  }
  await browser.close();
  server.close();
  fs.rmSync(temp, { recursive: true });
})().catch((e) => {
  console.error(e.message.slice(0, 1500));
  process.exit(1);
});
