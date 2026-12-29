// One WebGL layer that draws model VALUES and colors them on the GPU. Same layer does swipe and difference.
import { WEATHER_BELOW } from './basemap.js';
const worker = new Worker(new URL('./gridworker.js', import.meta.url), { type: 'module' });
const cache = new Map(), waiting = new Map(); const MAX = 60;
let man, onError = () => {};
export const manifest = async () => (man ??= await (await fetch('/sample/manifest.json')).json());
export const keyOf = (v, m, t) => `${v}_${m}_${new Date(t).toISOString().slice(0, 13).replace(/[-T]/g, '')}`;
export const cached = k => cache.has(k);
worker.onmessage = ({ data }) => {
  const w = waiting.get(data.key); waiting.delete(data.key);
  if (data.error) return w?.no(new Error(data.error));
  cache.set(data.key, { rg: data.rg }); w?.ok(cache.get(data.key));
  while (cache.size > MAX) { const [k, e] = cache.entries().next().value; if (Object.values(layer.want).includes(k)) { cache.delete(k); cache.set(k, e); continue; } if (e.tex) layer.gl?.deleteTexture(e.tex); cache.delete(k); }
};
export function load(key, keep = false) {
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (waiting.has(key)) { const w = waiting.get(key); w.keep ||= keep; return w.p; }
  const w = { keep }; w.p = new Promise((ok, no) => { w.ok = ok; w.no = no; }); waiting.set(key, w);
  worker.postMessage({ key, url: `/sample/${key}.webp`, w: man.width, h: man.height }); return w.p;
}
export function cancelExcept(keys) { for (const [k, w] of waiting) if (!w.keep && !keys.includes(k)) worker.postMessage({ cancel: k }); }

const my = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
const decode = (code, v) => { const s = man.variables[v]; return s.vmin + (code / 255) ** s.gamma * (s.vmax - s.vmin); };
export function valueAt(key, v, lng, lat) { // undefined = not loaded, null = model has no data here
  const e = cache.get(key); if (!e) return undefined;
  const [W, S, E, N] = man.bounds, x = Math.floor((lng - W) / (E - W) * man.width), y = Math.floor((my(N) - my(lat)) / (my(N) - my(S)) * man.height);
  if (x < 0 || y < 0 || x >= man.width || y >= man.height) return null;
  const i = 2 * (y * man.width + x); return e.rg[i + 1] ? decode(e.rg[i], v) : null;
}

const VS = `#version 300 es
uniform mat4 m; uniform vec4 b; in vec2 p; out vec2 uv; void main(){ uv=p; gl_Position=m*vec4(mix(b.xy,b.zw,p),0.,1.); }`;
const FS = `#version 300 es
precision highp float; uniform sampler2D A,B,L; uniform int mode; uniform float split,op,range,lo,hi,g; in vec2 uv; out vec4 o;
float dec(float c){ return lo+pow(c,g)*(hi-lo); }
void main(){ vec2 a=texture(A,uv).rg, c=texture(B,uv).rg; vec4 k;
 if(mode==2){ if(min(a.g,c.g)<.99) discard; k=texture(L,vec2(clamp((dec(a.r)-dec(c.r))/range*.5+.5,.002,.998),.5)); }
 else { vec2 s=(mode==1&&gl_FragCoord.x>split)?c:a; if(s.g<.99) discard; k=texture(L,vec2(s.r*(255./256.)+.5/256.,.5)); }
 float al=k.a*op; o=vec4(k.rgb*al,al); }`;

export const layer = {
  id: 'grid', type: 'custom', renderingMode: '2d', want: {}, shown: null, mode: 0, split: .5, opacity: .8, range: 10, lut: null, variable: null,
  onAdd(map, gl) {
    this.map = map; this.gl = gl; const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = this.p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    this.u = Object.fromEntries(['m', 'b', 'A', 'B', 'L', 'mode', 'split', 'op', 'range', 'lo', 'hi', 'g'].map(n => [n, gl.getUniformLocation(p, n)]));
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    this.lutTex = gl.createTexture();
  },
  tex(e) { const gl = this.gl; if (!e.tex) { e.tex = gl.createTexture(); this.up(e.tex, gl.RG8, man.width, man.height, gl.RG, e.rg); } return e.tex; },
  up(t, ifmt, w, h, fmt, data) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, gl.UNSIGNED_BYTE, data); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); },
  // Swap to a new frame only when it is ready, so the old one never blanks.
  async show(req) { // {a,b,mode,lut,variable,range}
    this.want = { a: req.a, b: req.b }; const id = this.id_ = {}; const [a, b] = await Promise.all([load(req.a), req.b ? load(req.b) : null]);
    if (this.id_ !== id) return false; Object.assign(this, { shown: { a, b: b ?? a }, mode: req.mode, lut: req.lut, variable: req.variable, range: req.range ?? 10, dirty: true }); this.map.triggerRepaint(); return true;
  },
  hide() { this.id_ = {}; this.want = {}; this.shown = null; this.map?.triggerRepaint(); },
  render(gl, args) {
    if (!this.shown) return; const { u } = this, s = man.variables[this.variable], [W, S, E, N] = man.bounds, X = l => (l + 180) / 360, Y = l => .5 - my(l) / (2 * Math.PI);
    if (this.dirty) { this.up(this.lutTex, gl.RGBA8, 256, 1, gl.RGBA, this.lut); this.dirty = false; }
    const tex = [this.tex(this.shown.a), this.tex(this.shown.b), this.lutTex];
    gl.useProgram(this.p); tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.uniform1i(u.A, 0); gl.uniform1i(u.B, 1); gl.uniform1i(u.L, 2); gl.uniformMatrix4fv(u.m, false, args.defaultProjectionData.mainMatrix); gl.uniform4f(u.b, X(W), Y(N), X(E), Y(S));
    gl.uniform1i(u.mode, this.mode); gl.uniform1f(u.split, this.split * gl.drawingBufferWidth); gl.uniform1f(u.op, this.opacity); gl.uniform1f(u.range, this.range); gl.uniform1f(u.lo, s.vmin); gl.uniform1f(u.hi, s.vmax); gl.uniform1f(u.g, s.gamma);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null);
  },
};
export const addGrid = map => map.addLayer(layer, WEATHER_BELOW);
