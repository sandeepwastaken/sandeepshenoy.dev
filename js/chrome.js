/* ============================================================
   chrome.js — renders logo.svg as an animated 3D chrome mark.
   The SVG silhouette becomes a smooth beveled surface; per-pixel
   normals are computed in JS at full precision (no 8-bit height
   banding) and lit with a matcap-style chrome environment.
   Swap logo.svg and this updates automatically.
   ============================================================ */
(function () {
  "use strict";

  var canvas = document.getElementById("chromeCanvas");
  if (!canvas) return;

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var pace = window.Pace;

  /* ---------- no GPU ----------
     Blocked drivers, exhausted contexts and CPU rasterizers all end up
     here: the same mark, lit in a 2D canvas (chrome-flat.js). */
  var flat = false;
  function goFlat() {
    if (flat) return;
    flat = true;
    // A canvas that has held a WebGL context can never return a 2D one.
    var next = canvas.cloneNode(false);
    canvas.replaceWith(next);
    canvas = next;
    ready = false;
    drawCubes = drawSolid = null;
    host.classList.remove("solid");
    canvas.style.scale = "";
    loadMark(360, function (alpha) {
      import("/js/chrome-flat.js?v=f4d3b41f21").then(function (m) {
        var field = buildNormalField(alpha, m.size);
        var scratch = new Image();
        function finish(ok) {
          var pixels = null;
          if (ok) {
            var c = document.createElement("canvas");
            c.width = c.height = m.size;
            var g = c.getContext("2d");
            g.drawImage(scratch, 0, 0, m.size, m.size);
            pixels = g.getImageData(0, 0, m.size, m.size).data;
          }
          paintFlat = m.painter(canvas, field, pixels);
          ready = true;
          if (reduce) requestAnimationFrame(frame);
        }
        scratch.onload = function () { finish(true); };
        scratch.onerror = function () { finish(false); };
        scratch.src = "/scratch.png?v=f7299d0654";
      });
    });
  }
  var host = canvas.closest(".chrome") || canvas;
  var paintFlat = null, drawCubes = null, drawSolid = null, ready = false;

  // Rasterize the silhouette once at the size the renderer wants.
  function loadMark(size, done) {
    var svgImg = new Image();
    svgImg.crossOrigin = "anonymous";
    svgImg.onload = function () {
      var off = document.createElement("canvas");
      off.width = off.height = size;
      var ctx = off.getContext("2d");
      var box = size * 0.84;
      var sc = Math.min(box / svgImg.width, box / svgImg.height);
      var w = svgImg.width * sc, h = svgImg.height * sc;
      ctx.drawImage(svgImg, (size - w) / 2, (size - h) / 2, w, h);
      var px = ctx.getImageData(0, 0, size, size).data;
      var alpha = new Uint8Array(size * size);
      for (var i = 0; i < size * size; i++) alpha[i] = px[i * 4 + 3];
      done(alpha);
    };
    svgImg.src = "/logo.svg?v=56308f7f33";
  }

  // preserveDrawingBuffer: headline.js samples this canvas each frame
  // for the hover effects (the loop clears explicitly, so no ghosting)
  var asked = {
    premultipliedAlpha: true, antialias: false, alpha: true,
    preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true
  };
  var gl = canvas.getContext("webgl2", asked) || canvas.getContext("webgl", asked);
  if (gl && pace && pace.slowContext(gl)) gl = null;
  if (gl) canvas.addEventListener("webglcontextlost", function () { goFlat(); });

  /* ---------- shaders ---------- */
  var VERT =
    "attribute vec2 p;varying vec2 uv;" +
    "void main(){uv=p*0.5+0.5;gl_Position=vec4(p,0.,1.);}";

  var FRAG = [
    "precision highp float;",
    "varying vec2 uv;",
    "uniform sampler2D uNormal;",   // RG = encoded normal.xy, A = coverage
    "uniform sampler2D uScratch;",  // scratch/roughness texture
    "#ifdef SOLID",
    "varying vec3 viewNormal, local;",
    "varying float split, front;",
    "uniform float progress;",
    "#endif",
    "#ifdef BODY",
    "varying vec3 facet, across, along, ahead;",   // outward xy, inset
    "varying float split, depth;",
    "uniform float progress;",
    "#endif",
    "uniform float uTime;",
    "uniform vec2 uTilt;",          // hover tilt: shifts the lighting slightly
    "float bar(float y,float c,float w){float d=(y-c)/w;return exp(-d*d);}",
    "",
    "// scene pass: monochrome chrome shading, premultiplied into the FBO.",
    "// Bloom + chromatic aberration happen in the post pass.",
    "float shade(vec2 suv, vec2 nxy){",
    "  // scratch.png is near-black with bright hairline streaks — any",
    "  // brightness IS a scratch. Two offset scales break up repetition.",
    "  vec2 suv1 = fract(suv*1.65 + vec2(0.13, 0.07));",
    "  vec2 suv2 = fract(suv*3.70 + vec2(0.41, 0.23));",
    "  float s1 = texture2D(uScratch, suv1).r;",
    "  float s2 = texture2D(uScratch, suv2).r;",
    "  // high floor: only genuine bright hairlines count — the texture's",
    "  // broad faint smudges would otherwise read as dirt on the face",
    "  float rough = smoothstep(0.17, 0.60, s1*1.35 + s2*0.85);",
    "  // groove slope: the gradient points across each hairline. It bends",
    "  // the normal a little — and deflects the light bands a lot, so a",
    "  // reflection visibly jumps as it crosses a scratch",
    "  float e = 2.0/512.0;",
    "  vec2 slope = vec2(texture2D(uScratch, suv1 + vec2(e, 0.0)).r - s1,",
    "                    texture2D(uScratch, suv1 + vec2(0.0, e)).r - s1)",
    "             + vec2(texture2D(uScratch, suv2 + vec2(e, 0.0)).r - s2,",
    "                    texture2D(uScratch, suv2 + vec2(0.0, e)).r - s2) * 0.6;",
    "  vec2 grain = slope * 0.12;",
    "  float nz = sqrt(max(0.0, 1.0 - dot(nxy,nxy)));",
    "  vec3 n = normalize(vec3(nxy + grain + uTilt*0.16, max(nz, 0.08)));",
    "  float t = uTime;",
    "  float rho = length(n.xy);",         // 0 on flat face, ~1 at the rim
    "  float rim  = smoothstep(0.74, 0.97, rho);",
    "  float rimHot = smoothstep(0.91, 0.996, rho);",
    "  float rimSoft = smoothstep(0.45, 0.86, rho);",
    "  float corner = pow(rho, 16.0);",
    "  // dark glass body: keep the material nearly black, with roughness breaking the sheen",
    "  float face = 0.010 + 0.026*pow(n.y*0.5+0.5, 2.35)*n.z;",
    "  face += 0.012*smoothstep(-0.25, 0.75, suv.x)*smoothstep(1.05, 0.25, suv.y);",
    "  // soft studio cards reflected across the broad face",
    "  // panels ride the normal hard enough to visibly bend over curvature,",
    "  // the way a studio softbox smears around a fender",
    "  float panelA = bar(suv.x*0.68 + suv.y*0.58 + n.x*0.16, 0.72, 0.16);",
    "  float panelB = bar(suv.x*0.28 - suv.y*0.82 + n.y*0.17, -0.32, 0.20);",
    "  float panelC = bar(suv.x*0.92 + suv.y*0.10 + n.x*0.10, 0.40, 0.11);",
    "  // rim highlights stay thin and local instead of becoming a white border",
    "  float env = bar(n.y, 0.70, 0.034)*0.16 + bar(n.y, -0.58, 0.042)*0.070",
    "            + bar(n.x, 0.86, 0.050)*0.080 + bar(n.x, -0.82, 0.048)*0.050;",
    "  // rolling shine: a repeating train of soft light bands drifting in ONE",
    "  // direction across the mark (like reflections of passing strip lights),",
    "  // kinking where the surface bends via the normal offset",
    "  // strong normal coupling: the band is a reflected feature, so it",
    "  // wraps and kinks around the surface instead of sliding across it",
    "  float axis = suv.x*0.72 + suv.y*0.55 + (n.x*0.32 - n.y*0.20);",
    "  // ...and its edge is not a ruler: a slow drifting meander (three",
    "  // incommensurate sines along the band) keeps it organic",
    "  float perp = suv.x*0.55 - suv.y*0.72;",
    "  float wob = sin(perp*7.3 + t*0.35)*0.5 + sin(perp*13.1 - t*0.22)*0.3",
    "            + sin(perp*23.7 + t*0.51)*0.2;",
    "  float ph = fract(axis*1.35 - t*0.08 + dot(slope, vec2(0.85, -0.55))*0.075 + wob*0.022);",
    "  float d = ph - 0.5;",
    "  float spill = exp(-pow(d/0.30, 2.0));",
    "  float halo  = exp(-pow(d/0.095, 2.0));",
    "  float core  = exp(-pow(d/0.034, 2.0));",
    "  // a second, dimmer band half a period behind keeps the surface alive",
    "  float ph2 = fract(ph + 0.5) - 0.5;",
    "  float band2 = exp(-pow(ph2/0.10, 2.0)) * 0.20;",
    "  // brushed-metal response: scratches carve visible streaks through",
    "  // every reflection — dark grooves inside the light, bright burrs",
    "  // just outside it",
    "  // scratches live in the reflections: they modulate the moving",
    "  // light, not the resting color of the metal",
    "  float brush = mix(0.48, 1.05, rough);",
    "  float glintWin = bar(n.y, 0.16, 0.06) * bar(n.x, 0.10, 0.07);",
    "  float glint = rough * glintWin * (1.0 - rimSoft);",
    "  // deep black face, one crisp hot streak: the wash stays faint so",
    "  // the mark keeps its glassy contrast. Grazing metal catches more of",
    "  // the environment than the flat face (cheap fresnel).",
    "  float fres = 0.72 + 0.85*(1.0 - n.z);",
    "  // the streak's brightness drifts along its length — real reflections",
    "  // have hot spots, not uniform intensity",
    "  float hot = 0.85 + 0.30*sin(perp*9.7 + t*0.30);",
    "  float shine = ((spill*0.008 + halo*0.030)*brush",
    "              + (core + band2)*(0.72 + 1.25*rimHot)*mix(0.55, 1.18, rough)*hot) * fres;",
    "  float wear = rough * (halo*0.16 + band2*0.22) * (0.3 + 0.7*rimSoft);",
    "  float c = face + (panelA*0.030 + panelB*0.020 + panelC*0.014)*brush",
    "          + env*rim*mix(0.7, 1.0, rough) + rimHot*0.045 + rimSoft*0.018 + corner*0.05",
    "          + shine + glint*0.25 + wear;",
    "  return clamp(c, 0.0, 1.0);",
    "}",
    "",
    "void main(){",
    `#ifdef BODY
      // Seen straight on this is the flat mark, pixel for pixel: uv is where
      // each point of the solid lands on it. The sides only gain a tone of
      // their own by as much as the lean has turned them into view.
      vec4 field = texture2D(uNormal, uv);
      float wall = 1. - smoothstep(.0325, .0355, facet.z);
      vec2 rim = length(facet.xy) > .01 ? normalize(facet.xy) : vec2(0.);
      vec3 own = vec3(rim*.788, .616*sign(depth+1e-4));
      vec3 n = own.x*across + own.y*along + own.z*ahead;
      float shown = wall*smoothstep(.0, .24, n.z - own.z);
      float c = shade(uv, field.rg*2.-1.);
      float sky = pow(max(0., dot(n, normalize(vec3(-.34,.86,.38)))), 2.6);
      float side = pow(max(0., dot(n, normalize(vec3(.93,.1,.34)))), 4.);
      float under = pow(max(0., dot(n, normalize(vec3(-.5,-.8,.3)))), 5.);
      float tone = .022 + .11*sky + .085*side + .05*under;
      tone *= .5 + .5*smoothstep(0., .03, facet.z);
      c += shown*tone;
      // The two edges of the side: the crease at the face and the sharp ridge.
      c += shown*(exp(-pow((facet.z-.0335)/.0013, 2.))*(.07+.3*sky+.2*side) + exp(-pow(facet.z/.0012, 2.))*(.04+.16*sky+.12*side));
      float cov = mix(field.a, 1., smoothstep(.0,.35,shown))*(1. - smoothstep(.16, .3, split));
    #else
      vec4 field = texture2D(uNormal, uv);
      float cov = field.a;
      float c = shade(uv, field.rg*2.-1.);
    #endif
    #ifdef SOLID
      vec3 n = normalize(viewNormal);
      vec3 d = 1. - abs(local);
      float edge = min(max(d.x,d.y),min(max(d.y,d.z),max(d.z,d.x)));
      float bevel = exp(-edge*11.);
      float card = uv.x*1.45 + uv.y*.68 + n.x*.39 + n.y*.26 + local.z*.11 - uTime*.04;
      float spec = bar(fract(card),.54,.105) + .5*bar(fract(card),.36,.022);
      float metal = .047 + .16*abs(n.y) + .045*n.x + .42*spec;
      metal *= .54 + .46*smoothstep(-.85,.93,local.z);
      metal += bevel*(.18+.62*spec+.14*max(n.y,0.));
      if(front<.5){
        c=metal;
        cov=smoothstep(0.,.16,split);
      } else {
        c=mix(c, .44*c+metal, smoothstep(0.,.68,split));
        cov=mix(cov,1.,smoothstep(.05,.3,split))*smoothstep(.0,.16,split);
      }
    #endif`,
    "  if(cov < 0.004){ discard; }",
    "  c = pow(c, 0.92);",
    "  gl_FragColor = vec4(vec3(c)*cov, cov);",   // premultiplied
    "}"
  ].join("\n");

  /* post pass: bloom + lens chromatic aberration over the rendered scene */
  var FRAG_POST = [
    "precision highp float;",
    "varying vec2 uv;",
    "uniform sampler2D uScene;",
    "uniform vec2 uTexel;",
    "void main(){",
    "  // lens CA: sample each channel at a slightly different radius",
    "  vec2 off = (uv - 0.5) * 0.007;",
    "  float r = texture2D(uScene, uv + off).r;",
    "  vec4  g = texture2D(uScene, uv);",
    "  float b = texture2D(uScene, uv - off).b;",
    "  vec3 col = vec3(r, g.g, b);",
    "  // bloom: 12-tap disc blur of the bright part of the scene",
    "  float acc = 0.0;",
    "  vec2 rad1 = uTexel * 6.0, rad2 = uTexel * 14.0;",
    "  for (int i = 0; i < 6; i++) {",
    "    float a = 6.2832 * (float(i) / 6.0);",
    "    vec2 dir = vec2(cos(a), sin(a));",
    "    acc += texture2D(uScene, uv + dir*rad1).g;",
    "    acc += texture2D(uScene, uv + dir*rad2).g * 0.6;",
    "  }",
    "  float bloom = max(0.0, acc/9.6 - 0.16) * 0.85;",
    "  col += bloom;",
    "  // alpha: keep silhouette, let bloom spill additively past the edge",
    "  float a2 = max(g.a, min(bloom*1.4, 1.0));",
    "  gl_FragColor = vec4(col, a2);",   // premultiplied
    "}"
  ].join("\n");

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || "shader");
    return sh;
  }
  function makeProgram(fragSrc, vertSrc) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vertSrc || VERT));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
    return p;
  }
  var prog, progPost, buf, uTime, uTilt, uTexelPost, sceneTex, sceneFbo, depthBuffer, samples = 0, smoothFbo, smoothColor, texture, scratchTexture;
  function setup() {
  prog = makeProgram(FRAG);        // scene pass, only where the solid cannot be built
  progPost = makeProgram(FRAG_POST); // bloom + CA pass

  buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  [prog, progPost].forEach(function (p) {
    var loc = gl.getAttribLocation(p, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  });

  gl.useProgram(prog);
  uTime = gl.getUniformLocation(prog, "uTime");
  uTilt = gl.getUniformLocation(prog, "uTilt");
  gl.uniform1i(gl.getUniformLocation(prog, "uNormal"), 0);
  gl.uniform1i(gl.getUniformLocation(prog, "uScratch"), 1);
  gl.uniform2f(uTilt, 0, 0);

  gl.useProgram(progPost);
  uTexelPost = gl.getUniformLocation(progPost, "uTexel");
  gl.uniform1i(gl.getUniformLocation(progPost, "uScene"), 0);

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);   // image row 0 = top of screen
  gl.clearColor(0, 0, 0, 0);

  /* offscreen scene target the post pass reads from */
  sceneTex = gl.createTexture();
  sceneFbo = gl.createFramebuffer();
  depthBuffer = gl.createRenderbuffer();
  texture = gl.createTexture();
  if (gl.renderbufferStorageMultisample) {
    samples = Math.min(pace && pace.level ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES));
    smoothFbo = gl.createFramebuffer();
    smoothColor = gl.createRenderbuffer();
  }
  scratchTexture = gl.createTexture();
  }
  var fboW = 0, fboH = 0;
  function allocScene(w, h) {
    if (w === fboW && h === fboH) return;
    fboW = w; fboH = h;
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    if (samples) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, smoothFbo);
      gl.bindRenderbuffer(gl.RENDERBUFFER, smoothColor);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, smoothColor);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuffer);
    if (samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT16, w, h);
    else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthBuffer);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /* ---------- separable box blur (Float32) ---------- */
  function boxBlur(src, N, r) {
    var tmp = new Float32Array(N * N), out = new Float32Array(N * N), inv = 1 / (2 * r + 1);
    var x, y, k, s;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      s = 0; for (k = -r; k <= r; k++) s += src[y * N + Math.min(N - 1, Math.max(0, x + k))];
      tmp[y * N + x] = s * inv;
    }
    for (x = 0; x < N; x++) for (y = 0; y < N; y++) {
      s = 0; for (k = -r; k <= r; k++) s += tmp[Math.min(N - 1, Math.max(0, y + k)) * N + x];
      out[y * N + x] = s * inv;
    }
    return out;
  }

  /* ---------- build a smooth normal map from the silhouette ---------- */
  var TEX = 512;
  var normalReady = false;
  var scratchReady = false;

  function markReady() {
    ready = normalReady && scratchReady;
  }

  function buildNormalField(alpha, N) {
    // 1) smooth height = heavily blurred coverage → rounded bevel, flat core
    var H = new Float32Array(N * N);
    for (var i = 0; i < N * N; i++) H[i] = alpha[i] / 255;
    var r = Math.max(2, Math.round(N * 0.017));
    H = boxBlur(H, N, r); H = boxBlur(H, N, Math.max(1, Math.round(r * 0.65)));

    // 2) per-pixel normals from the FLOAT height (no 8-bit banding)
    var BUMP = N * 0.105;
    var nx = new Float32Array(N * N), ny = new Float32Array(N * N);
    function at(x, y) { return H[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))]; }
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      // Sobel gradient
      var gx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1))
             - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      var gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1))
             - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      nx[y * N + x] = -gx * BUMP;
      ny[y * N + x] =  gy * BUMP;   // +y is up in normal space
    }
    // 3) soften the normals a touch for glassy-smooth reflections
    nx = boxBlur(nx, N, 1); ny = boxBlur(ny, N, 1);

    // 4) feathered coverage: the outermost pixels dissolve to fully
    //    transparent over a ~3px breath, so the bright bevel light sits
    //    just inside the silhouette instead of ending in a hard rim
    var A = new Float32Array(N * N);
    for (var q = 0; q < N * N; q++) A[q] = alpha[q] / 255;
    var soft = boxBlur(A, N, 2);
    function feather(v) {
      var t = Math.min(1, Math.max(0, (v - 0.5) / 0.42));
      return t * t * (3 - 2 * t);
    }

    // 5) normalize and encode into RG, coverage into A
    var data = new Uint8Array(N * N * 4);
    for (var m = 0; m < N * N; m++) {
      var X = nx[m], Y = ny[m], Z = 1.0;
      var inv = 1 / Math.sqrt(X * X + Y * Y + Z * Z);
      X *= inv; Y *= inv;
      data[m * 4]     = Math.round((X * 0.5 + 0.5) * 255);
      data[m * 4 + 1] = Math.round((Y * 0.5 + 0.5) * 255);
      data[m * 4 + 2] = 0;
      data[m * 4 + 3] = Math.round(alpha[m] * feather(soft[m]));
    }
    return data;
  }

  function loadGpu() {
  loadMark(TEX, function (alpha) {
    if (flat) return;
    var field = buildNormalField(alpha, TEX);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TEX, TEX, 0, gl.RGBA, gl.UNSIGNED_BYTE, field);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // Cached homepages from before Craft was split out omit its script.
    if (!reduce && typeof chromeCubes === "function") drawCubes = chromeCubes(gl, alpha, TEX, makeProgram, FRAG);
    if (typeof chromeSolid !== "function") { normalReady = true; markReady(); return; }
    fetch("/logo.svg?v=56308f7f33").then(function (r) { return r.text(); }).then(function (svg) {
      if (flat) return;
      drawSolid = chromeSolid(gl, svg, makeProgram, FRAG);
      // The tilt is geometry from here on, so the page must not lean it too.
      host.classList.add("solid");
    }).catch(function (error) { console.warn(error); }).then(function () {
      normalReady = true;
      markReady();
    });
  });
  scratchImg.onload = uploadScratch;
  scratchImg.onerror = uploadFallbackScratch;
  scratchImg.src = "/scratch.png?v=f7299d0654";
  }

  var scratchImg = new Image();
  function uploadFallbackScratch() {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, scratchTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    scratchReady = true;
    markReady();
  }
  function uploadScratch() {
    if (flat) return;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, scratchTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scratchImg);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    scratchReady = true;
    markReady();
  }
  if (!gl) goFlat();
  else {
    try { setup(); loadGpu(); }
    catch (error) { console.warn(error); goFlat(); }
  }

  /* ---------- size + render loop ---------- */
  function resize() {
    if (flat) return;
    var dpr = Math.min(window.devicePixelRatio || 1, pace && pace.level ? 1.25 : 2);
    // layout size, not getBoundingClientRect — the rect is post-transform,
    // so the cursor tilt would re-allocate the buffer every frame
    var w = Math.max(2, Math.round(canvas.clientWidth * dpr));
    var h = Math.max(2, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  }
  window.addEventListener("resize", resize);
  resize();

  /* ---------- hover: 3D tilt (CSS) + shifted lighting (shader) ----------
     Tracked across the whole hero so the mark leans toward the cursor as
     it approaches, and the shifting light rakes across the scratch map —
     that's what makes the micro-cracks glint. */
  var LEAN = 18;
  var targX = 0, targY = 0, tiltX = 0, tiltY = 0;
  var arena = canvas.closest(".hero") || host;
  if (!reduce) {
    arena.addEventListener("mousemove", function (e) {
      var r = host.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      // -1…1 at the mark's edges, softly saturating beyond them
      targX = Math.max(-1.4, Math.min(1.4, (e.clientX - cx) / (r.width * 0.55)));
      targY = Math.max(-1.4, Math.min(1.4, (e.clientY - cy) / (r.height * 0.55)));
    });
    arena.addEventListener("mouseleave", function () { targX = 0; targY = 0; });
  }

  var phase=0, lastCraftTime=0, lastFlat=0;
  host.addEventListener("resetMark", function () { phase=0; });
  var start = performance.now();
  // Leave the GPU free for navigation once the mark is offscreen.
  var visible = true;
  if (!reduce && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
    }, { rootMargin: "120px" }).observe(host);
  }
  function frame(now) {
    if (!visible) {
      requestAnimationFrame(frame);
      return;
    }
    resize();
    var dt = Math.min(60,now-lastCraftTime);
    lastCraftTime=now;
    var held = host.classList.contains("disassemble");
    phase = Math.max(0,Math.min(1,phase+dt*(held?1/850:-1/720)));
    // Expand the drawing area in lockstep with the projection so the
    // outer cubes can drift past the original square without clipping.
    canvas.style.scale = (drawCubes || paintFlat) && phase>0 ? String(1+.62*phase) : "";
    // ease the tilt toward the cursor for a weighty, physical feel
    // while a headline effect runs (headline.js sets .face-forward) the
    // mark eases flat — a forward-facing mark has no tilt to warp
    var fw = host.classList.contains("face-forward");
    tiltX += ((fw ? 0 : targX) - tiltX) * 0.09;
    tiltY += ((fw ? 0 : targY) - tiltY) * 0.09;
    // written as a variable on the host so the canvas and any headline.js
    // overlay share one transform — they can never disagree by a frame
    host.style.setProperty("--tilt",
      "perspective(900px) rotateY(" + (tiltX * LEAN).toFixed(3) + "deg)" +
      " rotateX(" + (-tiltY * LEAN).toFixed(3) + "deg)");
    if (flat) {
      // The CPU has other work to do; the light moves slowly enough for 24fps.
      if (ready && (reduce || now - lastFlat > (phase > 0 ? 30 : 40))) {
        lastFlat = now;
        paintFlat(reduce ? 6 : (now - start) * 0.001, tiltX * 0.85, -tiltY * 0.85, reduce ? 0 : phase,
          [tiltX * LEAN * Math.PI / 180, -tiltY * LEAN * Math.PI / 180]);
      }
    } else if (ready) {
      allocScene(canvas.width, canvas.height);

      // pass 1: shade the mark into the offscreen scene texture
      gl.bindFramebuffer(gl.FRAMEBUFFER, samples ? smoothFbo : sceneFbo);
      gl.viewport(0, 0, fboW, fboH);
      gl.disable(gl.BLEND);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, scratchTexture);
      var view = {
        time: reduce ? 6.0 : (now - start) * 0.001,
        tilt: [tiltX * 0.85, -tiltY * 0.85],               // shader y is up
        lean: drawSolid ? [tiltX * LEAN * Math.PI / 180, -tiltY * LEAN * Math.PI / 180] : [0, 0],
        eye: 900 / Math.max(1, canvas.clientWidth),
        phase: phase
      };
      var apart = drawCubes && phase > 0;
      if (drawSolid || apart) {
        gl.enable(gl.DEPTH_TEST);
        if (drawSolid) drawSolid(view);
        if (apart) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.enable(gl.CULL_FACE);
          drawCubes(view);
          gl.disable(gl.CULL_FACE);
          gl.disable(gl.BLEND);
        }
        gl.disable(gl.DEPTH_TEST);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        [prog, progPost].forEach(function (p) {
          var loc = gl.getAttribLocation(p, "p");
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        });
      } else {
        gl.useProgram(prog);
        gl.uniform1f(uTime, view.time);
        gl.uniform2f(uTilt, view.tilt[0], view.tilt[1]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (samples) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, smoothFbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sceneFbo);
        gl.blitFramebuffer(0, 0, fboW, fboH, 0, 0, fboW, fboH, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      }

      // pass 2: bloom + chromatic aberration onto the page
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(progPost);
      gl.uniform2f(uTexelPost, 1 / fboW, 1 / fboH);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    if (!reduce) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (reduce && !flat) { var w8 = setInterval(function () { if (ready) { requestAnimationFrame(frame); clearInterval(w8); } }, 100); }
})();
