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
    "uniform sampler2D uScratch;",  // baked micro surface, see bakeMicro()
    "uniform vec3 uLight;",         // cursor light: xy across the mark, z strength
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
    "",
    `// Scene pass: dark brushed metal in a small studio, premultiplied into
    // the FBO. Bloom + chromatic aberration happen in the post pass.
    const vec2 BRUSH = vec2(.866, .5);     // the way the metal was brushed
    const vec2 ACROSS = vec2(-.5, .866);
    float hash2(vec2 p){ return fract(sin(dot(p, vec2(41.7, 289.3)))*1531.7); }
    float cloud(vec2 p){
      vec2 i = floor(p), f = fract(p);
      f = f*f*(3. - 2.*f);
      return mix(mix(hash2(i), hash2(i+vec2(1,0)), f.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), f.x), f.y);
    }
    float bar(float y,float c,float w){float d=(y-c)/w;return exp(-d*d);}
    // Light caught by the scratches. The bake stores each groove's direction
    // as a doubled angle, so it filters cleanly. A groove only shines while
    // the half vector h lies across it, which is what makes real scratches
    // ring a lamp in circles and light up in turn as it moves.
    float grooves(vec3 m, vec2 h, float width, float reach){
      float along = .5*(m.z*dot(h,h) + m.x*(h.x*h.x - h.y*h.y) + m.y*2.*h.x*h.y);
      return m.z*exp(-max(0., along)/max(m.z, .02)/(width*width))*exp(-dot(h,h)/(reach*reach));
    }
    vec3 shade(vec2 suv, vec2 nxy){
      vec4 micro = texture2D(uScratch, suv);
      vec3 groove = vec3(micro.rg*2. - 1.0039, micro.b);
      float grain = micro.a*2. - 1.;
      float smudge = cloud(suv*5. + 3.)*.6 + cloud(suv*13.)*.4;
      vec2 p = suv - .5;
      float t = uTime;
      float polish = smoothstep(.18, .7, length(nxy));   // the bevel is finer than the face
      float rough = smoothstep(.12, .75, groove.z);

      // brushing and grooves tip the surface, so reflections break over them
      vec2 bump = ACROSS*grain*mix(.014, .006, polish) + groove.yx*vec2(-1.,1.)*.03;
      float nz = sqrt(max(0., 1. - dot(nxy, nxy)));
      vec3 n = normalize(vec3(nxy + bump + uTilt*.16, max(nz, .08)));
      float rho = length(n.xy);                  // 0 on flat face, ~1 at the rim
      float rim = smoothstep(.74, .97, rho);
      float rimHot = smoothstep(.91, .996, rho);
      float rimSoft = smoothstep(.45, .86, rho);

      // dark glass body, with soft studio cards bending over the curvature
      float face = .010 + .026*pow(n.y*.5+.5, 2.35)*n.z;
      face += .012*smoothstep(-.25, .75, suv.x)*smoothstep(1.05, .25, suv.y);
      float panels = bar(suv.x*.68 + suv.y*.58 + n.x*.16, .72, .16)*.030
                   + bar(suv.x*.28 - suv.y*.82 + n.y*.17, -.32, .20)*.020
                   + bar(suv.x*.92 + suv.y*.10 + n.x*.10, .40, .11)*.014;
      float env = bar(n.y, .70, .034)*.16 + bar(n.y, -.58, .042)*.070
                + bar(n.x, .86, .050)*.080 + bar(n.x, -.82, .048)*.050;

      // rolling shine: soft light bands drifting in one direction, kinking
      // where the surface bends and feathering along the brushing
      float axis = suv.x*.72 + suv.y*.55 + (n.x*.32 - n.y*.20);
      float perp = suv.x*.55 - suv.y*.72;
      float wob = sin(perp*7.3 + t*.35)*.5 + sin(perp*13.1 - t*.22)*.3 + sin(perp*23.7 + t*.51)*.2;
      float d = fract(axis*1.35 - t*.08 + wob*.022 + grain*mix(.005, .002, polish)) - .5;
      float far = fract(d + 1.) - .5;
      float spill = exp(-pow(d/.30, 2.));
      float halo = exp(-pow(d/.095, 2.));
      float core = exp(-pow(d/.034, 2.));
      float band2 = exp(-pow(far/.10, 2.))*.20;
      float brush = mix(.48, 1.05, rough);
      float fres = .72 + .85*(1. - n.z);
      float hot = .85 + .30*sin(perp*9.7 + t*.30);
      float shine = ((spill*.008 + halo*.030)*brush
                  + (core + band2)*(.72 + 1.25*rimHot)*mix(.55, .80, rough)*hot)*fres;

      // Brushing only redistributes light: it averages to one, so the metal
      // keeps its tone and gains its texture.
      float weave = 1. + grain*mix(.17, .05, polish) + (smudge - .5)*mix(.24, .08, polish);
      float c = (face + panels*brush + shine)*weave
              + env*rim*mix(.7, 1., rough) + rimHot*.045 + rimSoft*.018 + pow(rho, 16.)*.05;

      // Scratches are the only thing the hand lamp really touches, along
      // with a trace of sheen, so it adds life without changing the color.
      vec3 hand = normalize(vec3(uLight.xy - p, .34));
      vec3 half3 = normalize(hand + normalize(vec3(-p, 2.5)));
      vec2 h = half3.xy/half3.z - (n.xy - uTilt*.13)/max(n.z, .2);
      float a = dot(h, BRUSH)/.10, b = dot(h, ACROSS)/.30;
      float pool = exp(-a*a - b*b)*.055*uLight.z*(1. + grain*.3);
      float ring = grooves(groove, h, .085, .50)*uLight.z*.42;
      float swept = grooves(groove, vec2(.795,.607)*d*2.2, .11, .26)*hot*.30;
      c += (pool + ring + swept)*(1. - .6*polish) + groove.z*.012;
      return vec3(clamp(c, 0., 1.));
    }`,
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
      vec3 c = shade(uv, field.rg*2.-1.);
      vec4 cut = texture2D(uScratch, uv + depth*vec2(.9,.6));
      float sky = pow(max(0., dot(n, normalize(vec3(-.34,.86,.38)))), 2.6);
      float side = pow(max(0., dot(n, normalize(vec3(.93,.1,.34)))), 4.);
      float under = pow(max(0., dot(n, normalize(vec3(-.5,-.8,.3)))), 5.);
      float tone = .022 + .11*sky + .085*side + .05*under;
      tone *= (.5 + .5*smoothstep(0., .03, facet.z))*(1. + .35*(cut.a*2. - 1.)*.5 + .3*cut.b);
      c += shown*tone;
      // The two edges of the side: the crease at the face and the sharp ridge.
      c += shown*(exp(-pow((facet.z-.0335)/.0013, 2.))*(.07+.3*sky+.2*side) + exp(-pow(facet.z/.0012, 2.))*(.04+.16*sky+.12*side));
      float cov = mix(field.a, 1., smoothstep(.0,.35,shown))*(1. - smoothstep(.16, .3, split));
    #else
      vec4 field = texture2D(uNormal, uv);
      float cov = field.a;
      vec3 c = shade(uv, field.rg*2.-1.);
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
      // the cubes are cut from the same brushed, scratched stock
      vec4 cut = texture2D(uScratch, uv + local.z*vec2(.021,.013));
      metal *= .87 + .26*cut.a;
      metal += cut.b*(.02 + .25*spec);
      metal += bevel*(.18+.62*spec+.14*max(n.y,0.));
      if(front<.5){
        c=vec3(metal);
        cov=smoothstep(0.,.16,split);
      } else {
        c=mix(c, .44*c+metal, smoothstep(0.,.68,split));
        cov=mix(cov,1.,smoothstep(.05,.3,split))*smoothstep(.0,.16,split);
      }
    #endif`,
    "  if(cov < 0.004){ discard; }",
    "  c = pow(c, vec3(0.92));",
    "  gl_FragColor = vec4(c*cov, cov);",   // premultiplied
    "}"
  ].join("\n");

  /* post pass: bloom + lens chromatic aberration over the rendered scene */
  var FRAG_POST = [
    "precision highp float;",
    "varying vec2 uv;",
    "uniform sampler2D uScene;",
    "void main(){",
    "  // lens CA: sample each channel at a slightly different radius",
    "  vec2 off = (uv - 0.5) * 0.007;",
    "  float r = texture2D(uScene, uv + off).r;",
    "  vec4  g = texture2D(uScene, uv);",
    "  float b = texture2D(uScene, uv - off).b;",
    "  vec3 col = vec3(r, g.g, b);",
    "  // bloom: a dense spiral, so highlights glow without rings",
    "  float acc = 0.0, sum = 0.0;",
    "  for (int i = 0; i < 30; i++) {",
    "    float k = (float(i) + 0.5) / 30.0, a = float(i) * 2.39996;",
    "    float w = exp(-k * 2.6);",
    "    float s = texture2D(uScene, uv + vec2(cos(a), sin(a)) * sqrt(k) * 0.026).g;",
    "    acc += s * w; sum += w;",
    "  }",
    "  float bloom = max(0.0, acc / sum - 0.16) * 0.85;",
    "  col += bloom;",
    "  // alpha: keep silhouette, let bloom spill additively past the edge",
    "  float a2 = max(g.a, min(bloom*1.4, 1.0));",
    "  // half a step of noise keeps the near-black gradients from banding",
    "  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 * g.a;",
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
  var prog, progPost, buf, uTime, uTilt, uLight, sceneTex, sceneFbo, depthBuffer, samples = 0, smoothFbo, smoothColor, texture, scratchTexture;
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
  uLight = gl.getUniformLocation(prog, "uLight");
  gl.uniform1i(gl.getUniformLocation(prog, "uNormal"), 0);
  gl.uniform1i(gl.getUniformLocation(prog, "uScratch"), 1);
  gl.uniform2f(uTilt, 0, 0);

  gl.useProgram(progPost);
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
    var x, y, s, last = N - 1;
    // running sums, so a wide blur costs the same as a narrow one
    for (y = 0; y < N; y++) {
      var row = y * N;
      s = src[row] * (r + 1);
      for (x = 1; x <= r; x++) s += src[row + Math.min(last, x)];
      for (x = 0; x < N; x++) {
        tmp[row + x] = s * inv;
        s += src[row + Math.min(last, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
    for (x = 0; x < N; x++) {
      s = tmp[x] * (r + 1);
      for (y = 1; y <= r; y++) s += tmp[Math.min(last, y) * N + x];
      for (y = 0; y < N; y++) {
        out[y * N + x] = s * inv;
        s += tmp[Math.min(last, y + r + 1) * N + x] - tmp[Math.max(0, y - r) * N + x];
      }
    }
    return out;
  }

  /* ---------- build a smooth normal map from the silhouette ---------- */
  var TEX = 1024;
  var normalReady = false;
  var scratchReady = false;

  function markReady() {
    ready = normalReady && scratchReady;
  }

  function buildNormalField(alpha, N, precise) {
    var fine = Math.max(1, Math.round(N / 512));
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
    nx = boxBlur(nx, N, fine); ny = boxBlur(ny, N, fine);

    // 4) feathered coverage: the outermost pixels dissolve to fully
    //    transparent over a ~3px breath, so the bright bevel light sits
    //    just inside the silhouette instead of ending in a hard rim
    var A = new Float32Array(N * N);
    for (var q = 0; q < N * N; q++) A[q] = alpha[q] / 255;
    var soft = boxBlur(A, N, 2 * fine);
    function feather(v) {
      var t = Math.min(1, Math.max(0, (v - 0.5) / 0.42));
      return t * t * (3 - 2 * t);
    }

    // 5) normalize and encode into RG, coverage into A. Floats where the
    //    GPU takes them: 8 bits show as steps in a sharp reflection
    var data = precise ? new Float32Array(N * N * 4) : new Uint8Array(N * N * 4);
    for (var m = 0; m < N * N; m++) {
      var X = nx[m], Y = ny[m], Z = 1.0;
      var inv = 1 / Math.sqrt(X * X + Y * Y + Z * Z);
      X *= inv; Y *= inv;
      if (precise) {
        data[m * 4] = X * 0.5 + 0.5;
        data[m * 4 + 1] = Y * 0.5 + 0.5;
        data[m * 4 + 3] = alpha[m] / 255 * feather(soft[m]);
        continue;
      }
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
    var precise = !!gl.texStorage2D;   // WebGL 2
    var field = buildNormalField(alpha, TEX, precise);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, precise ? gl.RGBA16F : gl.RGBA, TEX, TEX, 0, gl.RGBA, precise ? gl.FLOAT : gl.UNSIGNED_BYTE, field);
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
  bakeMicro();
  scratchReady = true;
  markReady();
  }

  /* ---------- micro surface ----------
     Drawn once on the GPU, at 2048 across the mark so it never repeats and
     never stretches. RG holds each scratch's direction as a doubled angle,
     B how strong it is, A the height of the brushed grain. */
  function bakeMicro() {
    var size = Math.min(pace && pace.level ? 1024 : 2048, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    var seed = 7;
    function random() {
      seed = (seed + 0x6d2b79f5) | 0;
      var v = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
      return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    }
    var mesh = [];
    function scratch(length, width, strength) {
      var x = random() * 2 - 1, y = random() * 2 - 1, angle = random() * Math.PI * 2;
      var steps = Math.max(5, Math.ceil(length * 60)), turn = (random() - 0.5) * 1.5 / steps;
      var before = null;
      for (var i = 0; i <= steps; i++) {
        var k = i / steps, taper = Math.pow(Math.sin(Math.PI * Math.min(1, k * 0.92 + 0.04)), 0.6);
        var w = width * (0.55 + 0.45 * taper), force = strength * taper * (0.65 + 0.35 * random());
        var ox = -Math.sin(angle) * w, oy = Math.cos(angle) * w;
        var c = Math.cos(angle * 2) * 0.5 + 0.5, s = Math.sin(angle * 2) * 0.5 + 0.5;
        var a = [x + ox, y + oy, 1, c, s, force], b = [x - ox, y - oy, -1, c, s, force];
        if (before) mesh.push.apply(mesh, before[0].concat(before[1], a, a, before[1], b));
        before = [a, b];
        x += Math.cos(angle) * length / steps;
        y += Math.sin(angle) * length / steps;
        angle += turn;
      }
    }
    var i, px = 1 / 1024;   // half a texel of the 2048 bake, in clip space
    for (i = 0; i < 750; i++) scratch(0.05 + 0.22 * random() * random(), px * (1.4 + 0.7 * random()), 0.06 + 0.20 * random());
    for (i = 0; i < 48; i++) scratch(0.08 + 0.35 * random(), px * (1.5 + 0.8 * random()), 0.25 + 0.25 * random());
    for (i = 0; i < 9; i++) scratch(0.08 + 0.4 * random() * random(), px * (2 + random()), 0.6);

    var grain = makeProgram(`precision highp float;
      varying vec2 uv;
      float hash(vec2 p){ p = fract(p*vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y)*p.x); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3. - 2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
      }
      void main(){
        vec2 q = vec2(dot(uv, vec2(.866,.5)), dot(uv, vec2(-.5,.866))) + 4.;
        q.y += .0016*sin(q.x*9.);
        float g = noise(q*vec2(9., 520.))*.42 + noise(q*vec2(15., 270.) + 71.)*.36 + noise(q*vec2(5., 88.) + 37.)*.22;
        gl_FragColor = vec4(.5, .5, 0., clamp((g - .5)*1.75 + .5, 0., 1.));
      }`);
    var line = makeProgram(`precision highp float;
      varying vec4 v;
      void main(){ gl_FragColor = vec4(v.yz, 1., v.w*smoothstep(1., .15, abs(v.x))); }`,
      "attribute vec2 at;attribute vec4 data;varying vec4 v;void main(){v=data;gl_Position=vec4(at,0.,1.);}");
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, scratchTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    var fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scratchTexture, 0);
    gl.viewport(0, 0, size, size);
    gl.disable(gl.BLEND);
    gl.useProgram(grain);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    var p = gl.getAttribLocation(grain, "p");
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(p);

    var lines = gl.createBuffer();
    gl.useProgram(line);
    gl.bindBuffer(gl.ARRAY_BUFFER, lines);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
    var at = gl.getAttribLocation(line, "at"), data = gl.getAttribLocation(line, "data");
    gl.enableVertexAttribArray(at);
    gl.enableVertexAttribArray(data);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(data, 4, gl.FLOAT, false, 24, 8);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.colorMask(true, true, true, false);   // leave the grain alone
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 6);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(at);
    gl.disableVertexAttribArray(data);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteBuffer(lines);
    gl.deleteProgram(grain);
    gl.deleteProgram(line);

    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var sharp = gl.getExtension("EXT_texture_filter_anisotropic");
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    // put back the triangle every full-screen pass draws with
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    [prog, progPost].forEach(function (q) {
      var loc = gl.getAttribLocation(q, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    });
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
     it approaches, and carry a small lamp that rakes across the scratches —
     that's what makes them glint. */
  var LEAN = 18;
  var targX = 0, targY = 0, tiltX = 0, tiltY = 0, spinX = 0, spinY = 0;
  // the lamp: where it is, where it is headed, and how much a hand holds it
  var lampX = -0.16, lampY = 0.2, handX = 0, handY = 0, near = 0, hovering = false;
  var arena = canvas.closest(".hero") || host;
  if (!reduce) {
    arena.addEventListener("pointermove", function (e) {
      var r = host.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      // -1…1 at the mark's edges, softly saturating beyond them
      targX = Math.max(-1.4, Math.min(1.4, (e.clientX - cx) / (r.width * 0.55)));
      targY = Math.max(-1.4, Math.min(1.4, (e.clientY - cy) / (r.height * 0.55)));
      handX = Math.max(-1.1, Math.min(1.1, (e.clientX - cx) / r.width));
      handY = Math.max(-1.1, Math.min(1.1, (cy - e.clientY) / r.height));
      hovering = true;
    }, { passive: true });
    ["pointerleave", "pointercancel"].forEach(function (type) {
      arena.addEventListener(type, function () { targX = 0; targY = 0; hovering = false; });
    });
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
    // a spring rather than a fade: it answers at once, still has weight, and
    // moves the same on 60 and 120Hz screens
    for (var step = 0, h = dt / 4000; step < 4; step++) {
      spinX += (((fw ? 0 : targX) - tiltX) * 150 - spinX * 20) * h;
      spinY += (((fw ? 0 : targY) - tiltY) * 150 - spinY * 20) * h;
      tiltX += spinX * h;
      tiltY += spinY * h;
    }
    // the lamp has almost none, so light is the first thing to move. With
    // nobody holding it, it wanders and keeps the scratches alive
    var idle = (now - start) * 0.001;
    near += ((hovering ? 1 : 0) - near) * (1 - Math.exp(-dt / 220));
    var follow = 1 - Math.exp(-dt / (hovering ? 38 : 420));
    if (!reduce) {
      lampX += ((hovering ? handX : 0.3 * Math.sin(idle * 0.43 - 0.6)) - lampX) * follow;
      lampY += ((hovering ? handY : 0.27 * Math.sin(idle * 0.61 + 0.9)) - lampY) * follow;
    }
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
        light: [lampX, lampY, 0.6 + 0.4 * near],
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
        gl.uniform3f(uLight, view.light[0], view.light[1], view.light[2]);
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
