// Build six-sided chrome cubes once, sharing the idle shader, depth buffer
// and lens pass. The front faces sample the exact original logo UVs.
function chromeCubes(gl, alpha, size, program, sceneFragment) {
  const vertex = `
    attribute vec3 position;
    attribute vec3 normal;
    attribute vec2 center;
    uniform float progress, uTime;
    varying vec2 uv;
    varying vec3 viewNormal, local;
    varying float split, front;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(71.3, 163.7))) * 2819.31); }
    void main() {
      float seed=hash(center);
      vec3 random=vec3(seed,hash(center+3.72),hash(center-2.56))-.5;
      float delay=.16*(.5-center.y)+.125*seed;
      split=smoothstep(delay,delay+.71,progress);
      float floatTime=uTime*(.71+seed*.38)+seed*41.;
      vec3 drift=vec3(sin(floatTime),cos(floatTime*1.3),sin(floatTime*.84));
      float yaw=split*(random.x*3.6+.37*drift.x);
      float pitch=split*(random.y*2.7+.36*drift.y);
      float c=cos(yaw),s=sin(yaw),a=cos(pitch),b=sin(pitch);
      mat3 turn=mat3(c,b*s,-a*s, 0.,a,b, s,-b*c,a*c);
      viewNormal=turn*normal;
      front=normal.z;
      local=position;
      uv=center+.5+position.xy*.03;
      vec3 origin=vec3(center,0.);
      vec3 travel=vec3(center*vec2(.34,.19),0.)+random*vec3(.14,.11,.41)+drift*.024;
      travel.y+=.065-.022*split;
      vec3 corner=position*.03*(1.-.19*split);
      corner.z*=smoothstep(0.,.27,split);
      vec3 p=origin+split*travel+turn*corner;
      float w=1.-.54*p.z;
      gl_Position=vec4(p.xy*2./(1.+.62*progress),-p.z,w);
    }`;
  const shader = program("#define SOLID\n" + sceneFragment, vertex);
  gl.useProgram(shader);
  gl.uniform1i(gl.getUniformLocation(shader, "uScratch"), 1);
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
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
  const attr = ["position", "normal", "center"].map((name) => gl.getAttribLocation(shader, name));
  const time = gl.getUniformLocation(shader, "uTime");
  const tilt = gl.getUniformLocation(shader, "uTilt");
  const progress = gl.getUniformLocation(shader, "progress");
  return (t, tx, ty, fraction) => {
    gl.useProgram(shader);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    attr.forEach((loc, i) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, i === 2 ? 2 : 3, gl.FLOAT, false, 32, 12 * i);
    });
    gl.uniform1f(time, t);
    gl.uniform2f(tilt, tx, ty);
    gl.uniform1f(progress, fraction);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 8);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    attr.forEach((loc) => gl.disableVertexAttribArray(loc));
  };
}
