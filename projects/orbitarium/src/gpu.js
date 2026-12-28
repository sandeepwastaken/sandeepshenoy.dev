// Small WebGL2 helpers shared by every deep-space scene.
export const FULL_VS = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

/** Compile many programs side by side without holding up the page. { name: [vertex, fragment] } */
export async function compileAll(gl, sources) {
  const ext = gl.getExtension('KHR_parallel_shader_compile'), out = {};
  for (const [name, texts] of Object.entries(sources)) {
    const p = gl.createProgram();
    p.parts = texts.map((text, i) => {
      const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p); out[name] = { p, u: {} };
  }
  for (const [name, { p, u }] of Object.entries(out)) {
    while (ext && !gl.isContextLost() && !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 12));
    if (gl.isContextLost()) throw new Error('The graphics chip was reset');
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + (p.parts.map(s => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p)));
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) {
      const id = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[id] = gl.getUniformLocation(p, id);
    }
  }
  return out;
}
/** The sky as light finds it that has been bent: what is on the screen where it is, and for all the rest a picture taken in every direction round the camera. */
export const ROUND = `uniform mediump samplerCube uRound; uniform float uWhole, uDusk;
vec3 skyFrom(vec3 d, vec2 at, vec3 seen) {      // d: where the light comes from. at: where that is on the screen, whose edges are at 1
  vec2 in_ = smoothstep(vec2(1.0), vec2(0.86), abs(at)); float here_ = in_.x * in_.y * step(0.0, dot(d, uLook)), w = uWhole * (1.0 - here_);
  return w > 0.0 ? mix(seen, texture(uRound, d).rgb * uDusk, w) : seen; }
`;
export function target(gl, w, h, { mips = false, repeat = false, nearest = false } = {}) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA16F, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : nearest ? gl.NEAREST : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fb, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); } };
}
export function bind(gl, prog, name, unit, tex) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(prog.u[name], unit);
}

