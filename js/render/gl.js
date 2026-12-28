// Canopy — js/render/gl.js: the few WebGL2 helpers the jungle is drawn with. The jungle and the camera's look use the GL context directly (one draw call for hundreds
// of plants, no garbage); three.js shares the same context and only draws the guests in stage.scene.
export class Gfx {
  constructor(gl) {
    this.gl = gl;
    this.float = gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
    this.multi = gl.getExtension('WEBGL_multi_draw'); this.par = gl.getExtension('KHR_parallel_shader_compile');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic'); this.maxAniso = this.aniso ? gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!this.float || !this.multi) throw new Error('Canopy needs WebGL2 with float render targets and multi-draw');
    this.empty = gl.createVertexArray(); this.programs = [];
    this.fmt = {      // internal format, format, type
      rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rgb10a2: [gl.RGB10_A2, gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], rg8: [gl.RG8, gl.RG, gl.UNSIGNED_BYTE],
      rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], r11g11b10f: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT], r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT], r32f: [gl.R32F, gl.RED, gl.FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT],
      r32ui: [gl.R32UI, gl.RED_INTEGER, gl.UNSIGNED_INT], d16: [gl.DEPTH_COMPONENT16, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT], d24: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT],
    };
    this.ubos = [];
  }
  // sampler2D and friends keep one unit each inside a program, in the order they are found, so binding is a plain loop
  program(name, vs, fs, defines = {}, ext = '') {
    const gl = this.gl, head = `#version 300 es\n${ext}\n${Object.entries(defines).map(([k, v]) => `#define ${k} ${v}`).join('\n')}\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp usampler2D;\n`;
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, head + src); gl.compileShader(s); return s; };
    const P = { name, p: gl.createProgram(), v: mk(gl.VERTEX_SHADER, vs), f: mk(gl.FRAGMENT_SHADER, fs), u: {}, unit: {}, gl, ok: false };
    gl.attachShader(P.p, P.v); gl.attachShader(P.p, P.f); gl.linkProgram(P.p); this.programs.push(P); return P;
  }
  async ready(onProgress) {      // wait for the driver without freezing the page, then look everything up
    const gl = this.gl, todo = this.programs.filter(P => !P.ok); let n = 0;
    for (const P of todo) {
      if (this.par) while (!gl.getProgramParameter(P.p, this.par.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 8));
      this.done(P); onProgress?.(++n / todo.length);
    }
  }
  // one program, in the middle of a flight: false while the driver is still at it (nothing waits), else everything is looked up and it can be used
  done(P) {
    const gl = this.gl; if (P.ok) return true; if (this.par && !gl.getProgramParameter(P.p, this.par.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) { const L = gl.getShaderInfoLog(P.v) + gl.getShaderInfoLog(P.f) + gl.getProgramInfoLog(P.p); throw new Error(`shader ${P.name}: ${L}`); }
    gl.useProgram(P.p); let unit = 0;
    for (let i = 0, c = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i < c; i++) {
      const a = gl.getActiveUniform(P.p, i), key = a.name.replace(/\[0\]$/, ''), loc = gl.getUniformLocation(P.p, a.name); if (!loc) continue; P.u[key] = loc;
      if ([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW, gl.UNSIGNED_INT_SAMPLER_2D].includes(a.type)) { P.unit[key] = unit; gl.uniform1i(loc, unit++); }
    }
    for (const [b, name] of this.ubos.entries()) { const k = gl.getUniformBlockIndex(P.p, name); if (k !== gl.INVALID_INDEX) gl.uniformBlockBinding(P.p, k, b); }
    return P.ok = true;
  }
  use(P) { this.gl.useProgram(P.p); this.P = P; return P; }
  tex(name, t, sampler = null) { const gl = this.gl, k = this.P.unit[name]; if (k === undefined) return; gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(t.target, t.id); gl.bindSampler(k, sampler); }
  f1(n, x) { const l = this.P.u[n]; if (l) this.gl.uniform1f(l, x); } f2(n, x, y) { const l = this.P.u[n]; if (l) this.gl.uniform2f(l, x, y); } f4(n, x, y, z, w) { const l = this.P.u[n]; if (l) this.gl.uniform4f(l, x, y, z, w); } i1(n, x) { const l = this.P.u[n]; if (l) this.gl.uniform1i(l, x); }
  // a texture: kind is a key of fmt; opt: levels, wrap, mag, min, layers (an array), depth (3D), aniso
  texture(w, h, kind, opt = {}) {
    const gl = this.gl, id = gl.createTexture(), target = opt.layers ? gl.TEXTURE_2D_ARRAY : opt.depth ? gl.TEXTURE_3D : gl.TEXTURE_2D, levels = opt.levels || 1, wrap = opt.wrap || gl.CLAMP_TO_EDGE; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target, id);
    if (target === gl.TEXTURE_2D) gl.texStorage2D(target, levels, this.fmt[kind][0], w, h); else gl.texStorage3D(target, levels, this.fmt[kind][0], w, h, opt.layers || opt.depth);
    const near = opt.near || kind === 'r32ui'; gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap); if (opt.depth) gl.texParameteri(target, gl.TEXTURE_WRAP_R, wrap);
    if (opt.aniso && this.aniso) gl.texParameterf(target, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(opt.aniso, this.maxAniso));
    return { id, target, w, h, kind, levels };
  }
  target(cols, depth = null, level = 0) {      // a framebuffer over textures made by texture()
    const gl = this.gl, id = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, id);
    cols.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.id, level)); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.id, 0);
    if (cols.length) gl.drawBuffers(cols.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer ' + s.toString(16) + ' ' + cols.map(c => c.kind)); return { id, cols, depth };
  }
  bind(fb, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, fb ? fb.id : null); gl.viewport(0, 0, w, h); }
  full() { const gl = this.gl; gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }      // one triangle over the whole view (positions from gl_VertexID)
  ubo(name, bytes) { const gl = this.gl, b = this.ubos.length; this.ubos.push(name); const id = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, id); gl.bufferData(gl.UNIFORM_BUFFER, bytes, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, b, id); return { id, b }; }
  drop(...list) { const gl = this.gl; for (const t of list) if (t) { if (t.cols) gl.deleteFramebuffer(t.id); else if (t.target) gl.deleteTexture(t.id); else gl.deleteBuffer(t.id); } }
}

// GPU time without stopping the pipe: one timer query at a time, answers read some frames later. A frame is timed in two parts: 'shapes' (sending pieces, trunks, plants, ground) and 'pixels'
// (all that is done to the whole picture); ms is both, px the second. The first also counts the time the card waits for the processor to send the next plants. With `each` on, every named pass is timed by itself.
export class GpuClock {
  constructor(g) { this.g = g; this.free = []; this.open = []; this.sum = {}; this.each = false; this.ms = this.px = this.shapes = 0; this.live = null; }
  start(name) { const { gl, timer } = this.g; if (!timer || this.live) return; const q = this.free.pop() || { q: gl.createQuery(), name: '' }; q.name = name; gl.beginQuery(timer.TIME_ELAPSED_EXT, q.q); this.live = q; }
  stop() { const { gl, timer } = this.g; if (!this.live) return; gl.endQuery(timer.TIME_ELAPSED_EXT); this.open.push(this.live); this.live = null; }
  mark(name) { if (this.each) { this.stop(); this.start(name); } }
  half() { if (!this.each) { this.stop(); this.start('pixels'); } }
  poll() {
    const { gl, timer } = this.g; if (!timer) return; const bad = gl.getParameter(timer.GPU_DISJOINT_EXT);
    while (this.open.length && gl.getQueryParameter(this.open[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.open.shift(), ms = gl.getQueryParameter(q.q, gl.QUERY_RESULT) / 1e6; this.free.push(q); if (bad) continue;
      if (q.name === 'shapes') this.shapes += (ms - this.shapes) * (this.shapes ? 0.1 : 1); else if (q.name === 'pixels') { this.px += (ms - this.px) * (this.px ? 0.1 : 1); this.ms = this.shapes + this.px; } else { const s = this.sum[q.name] || (this.sum[q.name] = [0, 0]); s[0] += ms; s[1]++; }
    }
  }
}

export const half2float = h => { const s = h >> 15 ? -1 : 1, e = h >> 10 & 31, f = h & 1023; return e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + f / 1024); };
