// The mark as a solid. Its outline is the widest part, a sharp ridge halfway
// through the thickness, and flat facets climb from there to a smaller front
// face and a matching back. Seen from the edge it comes to a point.
const RISE = 0.046,
  SLOPE = 0.036;
const POSE = `
    uniform vec2 lean;
    uniform float eye;
    vec3 pose(vec3 p) {
      float a=cos(lean.y),b=sin(lean.y),c=cos(lean.x),s=sin(lean.x);
      p=vec3(p.x,a*p.y+b*p.z,a*p.z-b*p.y);
      return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x);
    }`;
// How one cell of the mark travels when Craft takes it apart. Cubes and the
// pieces of the solid share it, so they never disagree about where they are.
const TRAVEL = `
    attribute vec2 center;
    uniform float progress, uTime;
    varying float split;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(71.3, 163.7))) * 2819.31); }
    mat3 turn;
    vec3 travel() {
      float seed=hash(center);
      vec3 random=vec3(seed,hash(center+3.72),hash(center-2.56))-.5;
      float delay=.16*(.5-center.y)+.125*seed;
      split=smoothstep(delay,delay+.71,progress);
      float floatTime=uTime*(.71+seed*.38)+seed*41.;
      vec3 drift=vec3(sin(floatTime),cos(floatTime*1.3),sin(floatTime*.84));
      float yaw=split*(random.x*3.6+.37*drift.x);
      float pitch=split*(random.y*2.7+.36*drift.y);
      float c=cos(yaw),s=sin(yaw),a=cos(pitch),b=sin(pitch);
      turn=mat3(c,b*s,-a*s, 0.,a,b, s,-b*c,a*c);
      vec3 way=vec3(center*vec2(.34,.19),0.)+random*vec3(.14,.11,.41)+drift*.024;
      way.y+=.065-.022*split;
      return vec3(center,0.)+split*way;
    }`;

// Flatten the drawing's outline into points across a mark of width .84.
function chromeOutline(svg) {
  const d = svg.match(/<path[^>]*\sd="([^"]+)"/)[1];
  const [, , width, height] = svg.match(/viewBox="([^"]+)"/)[1].split(/[\s,]+/).map(Number);
  const points = [];
  let x = 0,
    y = 0,
    hx = 0,
    hy = 0;
  const go = (a, b) => {
    x = a;
    y = b;
    points.push([a, b]);
  };
  const curve = (ax, ay, bx, by, cx, cy) => {
    const sx = x,
      sy = y;
    for (let i = 1; i <= 14; i++) {
      const t = i / 14,
        u = 1 - t;
      go(u * u * u * sx + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * cx, u * u * u * sy + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * cy);
    }
    hx = 2 * cx - bx;
    hy = 2 * cy - by;
  };
  for (const [, letter, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+/g) || []).map(Number),
      kind = letter.toUpperCase(),
      own = letter !== kind;
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Z: 0 }[kind];
    if (size === undefined) throw Error("Outline uses " + letter);
    for (let i = 0; i < n.length; i += size) {
      const q = n.slice(i, i + size),
        ox = own ? x : 0,
        oy = own ? y : 0;
      if (kind === "H") go(ox + q[0], y);
      else if (kind === "V") go(x, oy + q[0]);
      else if (kind === "C") curve(ox + q[0], oy + q[1], ox + q[2], oy + q[3], ox + q[4], oy + q[5]);
      else if (kind === "S") curve(hx, hy, ox + q[0], oy + q[1], ox + q[2], oy + q[3]);
      else go(ox + q[0], oy + q[1]);
      if (kind !== "C" && kind !== "S") [hx, hy] = [x, y];
    }
  }
  const k = 0.84 / Math.max(width, height);
  const out = points
    .map(([a, b]) => [(a - width / 2) * k, (height / 2 - b) * k])
    .filter(([a, b], i, all) => Math.hypot(a - all.at(i - 1)[0], b - all.at(i - 1)[1]) > 4e-4);
  const area = out.reduce((sum, [a, b], i) => sum + a * out.at(i - 1)[1] - out.at(i - 1)[0] * b, 0);
  // Counterclockwise, so the outside is always on the right.
  return area > 0 ? out.reverse() : out;
}
// Rows of [x, y, z, outward x, outward y, inset, cell x, cell y].
function chromeBody(outline) {
  // One entry per direction the edge faces. A sharp corner turns through
  // several, which rounds the facet around it the way a cutter would.
  const rim = [];
  outline.forEach((p, i) => {
    const a = outline.at(i - 1),
      b = outline[(i + 1) % outline.length];
    const from = Math.atan2(a[0] - p[0], p[1] - a[1]),
      to = Math.atan2(p[0] - b[0], b[1] - p[1]);
    const bend = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    const steps = Math.abs(bend) > 0.3 ? Math.ceil(Math.abs(bend) / 0.2) : 0;
    for (let s = 0; s <= steps; s++) {
      const angle = from + bend * (steps ? s / steps : 0.5);
      rim.push({ p, n: [Math.cos(angle), Math.sin(angle)] });
    }
  });
  const gap = (x, y) => {
    let best = 9;
    for (let i = 0; i < outline.length; i++) {
      const [ax, ay] = outline[i],
        [bx, by] = outline[(i + 1) % outline.length];
      const dx = bx - ax,
        dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      best = Math.min(best, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
    }
    return Math.sqrt(best);
  };
  // Walk inward until the far side of a tight curve is just as close.
  for (const r of rim) {
    let t = SLOPE;
    for (let k = 0; k < 12 && gap(r.p[0] - r.n[0] * t, r.p[1] - r.n[1] * t) < t - 2e-4; k++) t *= 0.93;
    r.t = t;
    r.q = [r.p[0] - r.n[0] * t, r.p[1] - r.n[1] * t];
  }
  const triangles = [];
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i],
      b = rim[(i + 1) % rim.length];
    for (const side of [1, -1]) {
      const low = (r) => [...r.p, 0, ...r.n, 0],
        high = (r) => [...r.q, (side * RISE * r.t) / SLOPE, ...r.n, r.t];
      triangles.push([low(a), low(b), high(b)], [low(a), high(b), high(a)]);
    }
  }
  // Ear clipping. The face is small and is only ever cut once.
  const face = rim.map((r) => r.q).filter((q, i, all) => Math.hypot(q[0] - all.at(i - 1)[0], q[1] - all.at(i - 1)[1]) > 1e-5);
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let stuck = 0;
  for (let i = 0; face.length > 2 && stuck < face.length; ) {
    i %= face.length;
    const a = face.at(i - 1),
      b = face[i],
      c = face[(i + 1) % face.length];
    const ear = cross(a, b, c) > -1e-9 && !face.some((p) => p !== a && p !== b && p !== c && cross(a, b, p) > 1e-9 && cross(b, c, p) > 1e-9 && cross(c, a, p) > 1e-9);
    if (ear) {
      for (const side of [1, -1]) triangles.push([a, b, c].map((p) => [...p, side * RISE, 0, 0, SLOPE]));
      face.splice(i, 1);
      stuck = 0;
      // Step over the neighbour so the triangles stay fat.
      i++;
    } else {
      i++;
      stuck++;
    }
  }
  // Cut everything along the cell lines, so each cell can leave on its own.
  const cell = 0.06,
    mesh = [];
  const clip = (poly, axis, at, keep) => {
    const out = [];
    poly.forEach((b, i) => {
      const a = poly.at(i - 1),
        da = (a[axis] - at) * keep,
        db = (b[axis] - at) * keep;
      if (da >= 0 !== db >= 0) out.push(a.map((v, k) => v + ((b[k] - v) * da) / (da - db)));
      if (db >= 0) out.push(b);
    });
    return out;
  };
  const index = (v) => Math.max(-7, Math.min(6, Math.floor(v / cell)));
  for (const triangle of triangles) {
    const span = (axis) => [index(Math.min(...triangle.map((p) => p[axis]))), index(Math.max(...triangle.map((p) => p[axis])))];
    const [i0, i1] = span(0),
      [j0, j1] = span(1);
    for (let i = i0; i <= i1; i++) {
      let strip = triangle;
      if (i > i0) strip = clip(strip, 0, i * cell, 1);
      if (i < i1) strip = clip(strip, 0, (i + 1) * cell, -1);
      for (let j = j0; j <= j1; j++) {
        let piece = strip;
        if (j > j0) piece = clip(piece, 1, j * cell, 1);
        if (j < j1) piece = clip(piece, 1, (j + 1) * cell, -1);
        for (let k = 2; k < piece.length; k++)
          for (const v of [piece[0], piece[k - 1], piece[k]]) mesh.push(...v, (i + 0.5) * cell, (j + 0.5) * cell);
      }
    }
  }
  return new Float32Array(mesh);
}
function chromeSolid(gl, svg, program, sceneFragment) {
  const mesh = chromeBody(chromeOutline(svg));
  const shader = program(
    "#define BODY\n" + sceneFragment,
    `${POSE}${TRAVEL}
    attribute vec3 position;
    attribute vec3 rim;
    varying vec2 uv;
    varying vec3 facet;
    varying float depth;
    varying vec3 across, along, ahead;
    void main() {
      vec3 origin=travel();
      uv=position.xy/(1.-position.z/eye)+.5;
      facet=rim;
      depth=position.z;
      // The rest of the thickness folds into the cube that takes over.
      vec3 corner=vec3(position.xy-center,position.z);
      corner.xy*=1.-.19*split;
      corner.z=mix(corner.z,clamp(corner.z,-.02,.02),smoothstep(0.,.27,split));
      vec3 p=pose(origin+turn*corner);
      across=pose(turn*vec3(1.,0.,0.));
      along=pose(turn*vec3(0.,1.,0.));
      ahead=pose(turn*vec3(0.,0.,1.));
      float w=1.-p.z/eye;
      gl_Position=split>.32?vec4(2.,2.,2.,1.):vec4(p.xy*2./(1.+.62*progress),-p.z*.8,w);
    }`,
  );
  return chromeDraw(gl, shader, mesh, { position: [3, 0], rim: [3, 12], center: [2, 24] });
}
function chromeDraw(gl, shader, mesh, layout) {
  gl.useProgram(shader);
  gl.uniform1i(gl.getUniformLocation(shader, "uNormal"), 0);
  gl.uniform1i(gl.getUniformLocation(shader, "uScratch"), 1);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  const parts = Object.entries(layout).map(([name, [size, at]]) => [gl.getAttribLocation(shader, name), size, at]);
  const at = (name) => gl.getUniformLocation(shader, name);
  const time = at("uTime"),
    tilt = at("uTilt"),
    light = at("uLight"),
    progress = at("progress"),
    lean = at("lean"),
    eye = at("eye");
  return (view) => {
    gl.useProgram(shader);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [loc, size, offset] of parts)
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 32, offset);
      }
    gl.uniform1f(time, view.time);
    gl.uniform2f(tilt, ...view.tilt);
    gl.uniform3f(light, ...view.light);
    gl.uniform2f(lean, ...view.lean);
    gl.uniform1f(eye, view.eye);
    gl.uniform1f(progress, view.phase);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 8);
    for (const [loc] of parts) if (loc >= 0) gl.disableVertexAttribArray(loc);
  };
}
// Build six-sided chrome cubes once, sharing the idle shader, depth buffer
// and lens pass. The front faces sample the exact original logo UVs.
function chromeCubes(gl, alpha, size, program, sceneFragment) {
  const vertex = `${POSE}${TRAVEL}
    attribute vec3 position;
    attribute vec3 normal;
    varying vec2 uv;
    varying vec3 viewNormal, local;
    varying float front;
    void main() {
      vec3 origin=travel();
      viewNormal=pose(turn*normal);
      front=normal.z;
      local=position;
      
      vec3 corner=position*.03*(1.-.19*split);
      // Starts flush with the front of the mark and sinks to its middle.
      float grown=smoothstep(0.,.27,split);
      float lift=1.-smoothstep(0.,.5,split);
      corner.z=corner.z*grown+lift*(${RISE}-.03*grown)+.0006;
      uv=(center+position.xy*.03)/(1.-lift*${RISE}/eye)+.5;
      vec3 p=pose(origin+turn*corner);
      float w=1.-p.z/eye;
      gl_Position=vec4(p.xy*2./(1.+.62*progress),-p.z*.8,w);
    }`;
  const shader = program("#define SOLID\n" + sceneFragment, vertex);
  const mesh = [];
  // Each cell spans .06 of the mark canvas. Keep every touched edge
  // cell so the last fraction of the return has continuous coverage.
  for (let j = -7; j < 7; j++)
    for (let i = -7; i < 7; i++) {
      const cx = (i + 0.5) * 0.06,
        cy = (j + 0.5) * 0.06;
      const x0 = Math.floor((cx + 0.47) * size),
        y0 = Math.floor((0.47 - cy) * size);
      let occupied = false;
      for (let y = y0; y < (0.53 - cy) * size && !occupied; y++)
        for (let x = x0; x < (0.53 + cx) * size; x++)
          if (alpha[y * size + x] > 16) {
            occupied = true;
            break;
          }
      if (!occupied) continue;
      for (let axis = 0; axis < 3; axis++)
        for (const side of [-1, 1]) {
          const n = [0, 0, 0];
          n[axis] = side;
          for (const [u, v] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, -1],
            [1, 1],
            [-1, 1],
          ]) {
            const p = n.slice();
            p[(axis + 1) % 3] = u * side;
            p[(axis + 2) % 3] = v;
            mesh.push(...p, ...n, cx, cy);
          }
        }
    }
  return chromeDraw(gl, shader, new Float32Array(mesh), { position: [3, 0], normal: [3, 12], center: [2, 24] });
}
