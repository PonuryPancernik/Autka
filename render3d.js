// Mały silnik WebGL2: proste bryły rysowane instancjami, światło kierunkowe i cienie. Bez bibliotek.
(function () {
'use strict';
const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); },
};

// ---------- bryły (podstawa na y = 0, chyba że napisano inaczej) ----------
function builder() {
  const out = [];
  const tri = (a, b, c, away) => { // normalna skierowana w stronę away
    let n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
    if (V.dot(n, away) < 0) n = n.map(v => -v);
    for (const p of [a, b, c]) out.push(...p, ...n);
  };
  const soft = (...pn) => { for (const [p, n] of pn) out.push(...p, ...V.norm(n)); }; // trójkąt z własnymi normalnymi
  return { out, tri, soft, quad(a, b, c, d, away) { tri(a, b, c, away); tri(a, c, d, away); }, softQuad(a, b, c, d) { soft(a, b, c); soft(a, c, d); } };
}
function extrude(points, round) { // wielokąt w planie, wysokość 1
  const m = builder();
  points.forEach(([x, z], i) => {
    const [u, w] = points[(i + 1) % points.length];
    m.tri([0, 1, 0], [x, 1, z], [u, 1, w], [0, 1, 0]);
    if (round) m.softQuad([[x, 0, z], [x, 0, z]], [[u, 0, w], [u, 0, w]], [[u, 1, w], [u, 0, w]], [[x, 1, z], [x, 0, z]]);
    else m.quad([x, 0, z], [u, 0, w], [u, 1, w], [x, 1, z], [w - z, 0, x - u].map(v => v * Math.sign((w - z) * (x + u) + (x - u) * (z + w)) || 0));
  });
  return m.out;
}
const circle = (n, r = () => 1, off = -Math.PI / 2) => Array.from({ length: n }, (_, i) => { const a = off + i * 2 * Math.PI / n; return [Math.cos(a) * r(i), Math.sin(a) * r(i)]; });
function profile(pts) { // przekrój w osi x-y wyciągnięty wzdłuż z
  const m = builder(), cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  pts.forEach(([x, y], i) => {
    const [u, v] = pts[(i + 1) % pts.length];
    m.quad([x, y, -0.5], [u, v, -0.5], [u, v, 0.5], [x, y, 0.5], [(x + u) / 2 - cx, (y + v) / 2 - cy, 0]);
    for (const z of [-0.5, 0.5]) m.tri([cx, cy, z], [x, y, z], [u, v, z], [0, 0, z]);
  });
  return m.out;
}
function cone(n) {
  const m = builder(), c = circle(n);
  c.forEach(([x, z], i) => { const [u, w] = c[(i + 1) % n]; m.soft([[x, 0, z], [x, 0.6, z]], [[u, 0, w], [u, 0.6, w]], [[0, 1, 0], [x + u, 1.2, z + w]]); m.tri([x, 0, z], [u, 0, w], [0, 0, 0], [0, -1, 0]); });
  return m.out;
}
function ball(n, k, rough = 0) { // środek w zerze, promień 1; rough = kanciasty kamień
  const m = builder(), p = (i, j) => {
    const a = i % n * 2 * Math.PI / n, b = j * Math.PI / k, h = Math.sin((j % k ? i % n : 0) * 12.9 + j * 78.2) * 43758.5, q = 1 - rough * (h - Math.floor(h));
    return [Math.cos(a) * Math.sin(b) * q, Math.cos(b) * q, Math.sin(a) * Math.sin(b) * q];
  };
  for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) {
    const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1), o = [a[0] + c[0], a[1] + c[1], a[2] + c[2]];
    if (rough) { if (j) m.tri(a, b, c, o); if (j < k - 1) m.tri(a, c, d, o); }
    else { if (j) m.soft([a, a], [b, b], [c, c]); if (j < k - 1) m.soft([a, a], [c, c], [d, d]); }
  }
  return m.out;
}
function wheel(n) { // walec o osi z, promień 1, szerokość 1
  const m = builder(), c = circle(n);
  c.forEach(([x, y], i) => {
    const [u, v] = c[(i + 1) % n];
    m.softQuad([[x, y, -0.5], [x, y, 0]], [[u, v, -0.5], [u, v, 0]], [[u, v, 0.5], [u, v, 0]], [[x, y, 0.5], [x, y, 0]]);
    for (const z of [-0.5, 0.5]) m.tri([0, 0, z], [x, y, z], [u, v, z], [0, 0, z]);
  });
  return m.out;
}
function roundBox(sx, sy, sz, b) { // prostopadłościan ze ściętymi, gładkimi krawędziami; podstawa na y = 0
  const m = builder(), h = [sx / 2, sy / 2, sz / 2]; b = Math.min(b, h[0] * 0.8, h[1] * 0.8, h[2] * 0.8);
  const at = (s, k) => [s.map((v, i) => v * (h[i] - (i === k ? 0 : b)) + (i === 1 ? h[1] : 0)), s.map((v, i) => i === k ? v : 0)];
  const S = [-1, 1];
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3, j = (k + 2) % 3, sg = (a, c, d) => { const v = []; v[k] = a; v[i] = c; v[j] = d; return v; };
    for (const a of S) m.softQuad(at(sg(a, -1, -1), k), at(sg(a, 1, -1), k), at(sg(a, 1, 1), k), at(sg(a, -1, 1), k));
    for (const c of S) for (const d of S) m.softQuad(at(sg(-1, c, d), i), at(sg(1, c, d), i), at(sg(1, c, d), j), at(sg(-1, c, d), j));
  }
  for (const x of S) for (const y of S) for (const z of S) m.soft(at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2));
  return m.out;
}
function annulus(q) { // pierścień o promieniu 1 i wewnętrznym q
  const m = builder(), n = 40, c = circle(n);
  c.forEach(([x, z], i) => {
    const [u, w] = c[(i + 1) % n];
    m.quad([x, 1, z], [u, 1, w], [u * q, 1, w * q], [x * q, 1, z * q], [0, 1, 0]);
    m.quad([x, 0, z], [u, 0, w], [u, 1, w], [x, 1, z], [x + u, 0, z + w]);
    m.quad([x * q, 0, z * q], [u * q, 0, w * q], [u * q, 1, w * q], [x * q, 1, z * q], [-x - u, 0, -z - w]);
  });
  return m.out;
}
const MESH = {
  box: extrude([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]),
  cyl: extrude(circle(24), true), post: extrude(circle(6), true), drum: extrude(circle(12), true), wheel: wheel(9),
  tile: (() => { const m = builder(); m.quad([-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], [0, 1, 0]); return m.out; })(), tri: extrude(circle(3)), star: extrude(circle(10, i => i % 2 ? 0.5 : 1)),
  wedge: profile([[-0.5, 0], [0.5, 0], [-0.5, 1]]),
  barrel: profile(Array.from({ length: 9 }, (_, i) => [Math.cos(i * Math.PI / 8) / 2, Math.sin(i * Math.PI / 8)])),
  sheet: (() => { const m = builder(); m.quad([0, 0, -0.5], [0, 0, 0.5], [0, 1, 0.5], [0, 1, -0.5], [1, 0, 0]); return m.out; })(), // pionowa tafla
  cone: cone(8), ball: ball(9, 5), puff: ball(8, 5), tuft: cone(3), rock: ball(7, 5, 0.32),
  ring: annulus(0.54), curb: annulus(0.45), thin: annulus(0.88),
};

// model z wielu części w jednej siatce. tryb: 0 = stały kolor, 1 = kolor obiektu razy podany, 2 = świeci
const MODEL = {};
function model(name, build) {
  const out = [];
  build((mesh, x, y, z, sx, sy, sz, c, mode = 0, yaw = 0, pitch = 0, bevel = 0.02) => {
    const src = mesh === 'rbox' ? roundBox(sx, sy, sz, bevel) : MESH[mesh], S = mesh === 'rbox' ? [1, 1, 1] : [sx, sy, sz];
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sn = Math.sin(yaw);
    const turn = ([a, b, d]) => { const u = a * cp - b * sp, v = a * sp + b * cp; return [u * cy - d * sn, v, u * sn + d * cy]; };
    for (let i = 0; i < src.length; i += 6) {
      const p = turn([src[i] * S[0], src[i + 1] * S[1], src[i + 2] * S[2]]), n = V.norm(turn([src[i + 3] / S[0], src[i + 4] / S[1], src[i + 5] / S[2]]));
      out.push(p[0] + x, p[1] + y, p[2] + z, ...n, ...c, mode);
    }
  });
  MODEL[name] = out;
}

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
layout(location=2) in vec3 ip; layout(location=3) in vec3 is; layout(location=4) in vec2 ir; layout(location=5) in vec4 ic; layout(location=6) in vec4 vc;
uniform mat4 cam, sun; uniform bool depthOnly; uniform float time;
out vec3 nor; out vec4 col; out vec4 sh; out vec3 wp; out vec3 lp; flat out int mat;
vec3 turn(vec3 v){
  float c=cos(ir.y), s=sin(ir.y); v=vec3(v.x*c-v.y*s, v.x*s+v.y*c, v.z);
  c=cos(ir.x); s=sin(ir.x); return vec3(v.x*c-v.z*s, v.y, v.x*s+v.z*c);
}
void main(){
  vec3 w=turn(p*is)+ip; nor=normalize(turn(n/max(is,vec3(1e-4)))); lp=p;
  mat=ic.a>2.5?int(ic.a+.5):0;
  float a=mat>0?1.:ic.a;
  col=vc.a>1.5?vec4(vc.rgb,2.):vc.a>.5?vec4(ic.rgb*vc.rgb,a):vec4(vc.rgb,a);
  if(mat==6){ float k=max(p.y,0.)*is.y; w.xz+=k*k*.22*vec2(sin(time*1.7+ip.x*.8+ip.z*.5),cos(time*1.3+ip.z*.9)); } // wiatr
  wp=w; sh=sun*vec4(w+nor*0.03,1.); sh.xyz=sh.xyz*.5+.5;
  gl_Position=(depthOnly?sun:cam)*vec4(w,1.);
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 nor; in vec4 col; in vec4 sh; in vec3 wp; in vec3 lp; flat in int mat;
uniform sampler2DShadow map; uniform vec3 light, eye, skyA, skyB; uniform bool depthOnly; uniform float time, high; out vec4 o;
float hash(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
// odległość od sąsiednich pól zaznaczonych w maskach: boki E N W S, rogi NE NW SW SE
float edge(vec2 f, float sides, float corners){
  int a=int(sides*15.+.5), b=int(corners*15.+.5); float d=1.;
  if((a&1)>0) d=min(d,1.-f.x); if((a&2)>0) d=min(d,f.y); if((a&4)>0) d=min(d,f.x); if((a&8)>0) d=min(d,1.-f.y);
  if((b&1)>0) d=min(d,length(vec2(1.-f.x,f.y))); if((b&2)>0) d=min(d,length(f)); if((b&4)>0) d=min(d,length(vec2(f.x,1.-f.y))); if((b&8)>0) d=min(d,length(1.-f));
  return d;
}
void main(){
  if(depthOnly){ o=vec4(1.); return; }
  if(col.a>1.5){ o=vec4(col.rgb,1.); return; } // świecące
  if(col.a<0.){ o=vec4(col.rgb,-col.a); return; } // przezroczyste bez cieniowania
  vec3 sky=mix(skyB,skyA,gl_FragCoord.y/high);
  if(mat==7){ // miękki cień przy ziemi
    vec2 q=max(abs(lp.xz)*2.-col.g,0.)/(1.-col.g); float d=clamp(1.-length(q),0.,1.); o=vec4(.09,.13,.16,d*d*(3.-2.*d)*col.r); return; }
  if(mat==10){ // wodospad: smugi biegną w dół i giną we mgle
    float v=noise(vec2(lp.z*17.+col.r*50.,wp.y*.55+time*2.6)), w=noise(vec2(lp.z*41.+col.r*90.,wp.y*1.1+time*4.2)), t=1.-lp.y;
    vec3 c=mix(vec3(.30,.70,.80),vec3(.97,1.,1.),smoothstep(.35,.95,v*.62+w*.38+t*.18)); c=mix(vec3(1.),c,smoothstep(0.,.012,t));
    o=vec4(mix(c,sky,t*.35),smoothstep(0.,.5,lp.y)*.94); return; }
  vec3 N=normalize(nor), E=normalize(eye-wp), c=col.rgb; vec2 f=fract(wp.xz+.5); float gloss=.10, shine=22.;
  if(mat==9){ o=vec4(mix(mix(vec3(.74,.84,.93),vec3(1.),N.y*.5+.55),sky,.25+smoothstep(-4.,-9.,wp.y)*.35),1.); return; } // chmury
  if(mat==3){ // woda
    float d=edge(f,c.r,c.g); vec2 q=wp.xz;
    vec2 g=vec2(cos(q.x*5.+q.y*2.+time*1.3)*.5+cos(q.x*11.-q.y*7.+time*2.1)*.32,cos(q.y*6.-q.x*3.+time*1.1)*.5+cos(q.y*12.+q.x*6.-time*1.8)*.32);
    N=normalize(vec3(-g.x*.13,1.,-g.y*.13));
    float n=noise(q*3.+vec2(time*.35,-time*.2)), m=noise(q*3.4-vec2(time*.25,time*.3)+9.);
    c=mix(vec3(.46,.82,.78),vec3(.16,.51,.66),smoothstep(.02,.75,d)); c+=smoothstep(.10,.0,abs(n-m))*.11; // załamania światła
    float r=fract(time*.16+n*.12), foam=smoothstep(.085+.03*sin(time*1.4+n*7.),.03,d)+smoothstep(.035,.0,abs(d-.08-r*.3))*(1.-r)*.55;
    c=mix(c,vec3(.97,1.,.99),clamp(foam,0.,1.)*.9); gloss=.95; shine=140.;
  } else if(mat==4){ // trawa, przy wodzie piasek, wokół skał żwir
    float n=noise(wp.xz*.55), m=noise(wp.xz*2.7+7.), k=noise(wp.xz*13.);
    c=mix(vec3(.52,.66,.38),vec3(.68,.77,.46),n*.65+m*.35); c=mix(c,vec3(.80,.80,.45),smoothstep(.62,.9,m)*.35); c*=.93+k*.13;
    c=mix(c,vec3(.62,.58,.50)*(.88+k*.24),col.b*smoothstep(.62,.25,length(f-.5)+m*.16));
    float d=edge(f,c.r*0.+col.r,col.g)+ (m-.5)*.07; c=mix(vec3(.93,.85,.62)*(.94+k*.1),c,smoothstep(.09,.17,d));
    vec2 e=min(f,1.-f); c*=1.-.09*smoothstep(.028,.0,min(e.x,e.y)); gloss=0.;
  } else if(mat==5){ // asfalt
    float k=noise(wp.xz*26.);
    c*=(.92+k*.10+noise(wp.xz*3.)*.07); gloss=.05;
  } else if(mat==8){ // warstwy ziemi na krawędzi wyspy
    float u=wp.x+wp.z, k=noise(vec2(u*3.,wp.y*9.)), y=wp.y+noise(vec2(u*2.2,3.))*.16;
    c=y>-.12?vec3(.47,.64,.30):y>-.42?vec3(.60,.43,.29):y>-.80?vec3(.51,.36,.27):vec3(.43,.35,.34); c*=.84+k*.3; gloss=0.;
  } else if(mat==6) { N=normalize(N+vec3(0.,.7,0.)); c*=.86+.22*smoothstep(-.2,1.,N.y); gloss=.03; }
  float face=dot(N,light), lit=0.;
  if(face>0.) for(int k=0;k<4;k++) lit+=texture(map,vec3(sh.xy+vec2(k<2?-.9:.9,k%2==0?-.9:.9)/2048.,sh.z-.0014));
  lit*=.25;
  float d=max(face,0.)*lit, up=N.y*.5+.5;
  vec3 L=mix(vec3(.47,.43,.46),vec3(.56,.64,.75),up)+vec3(.55,.48,.35)*d;
  if(mat==0) L*=.82+.18*smoothstep(0.,.45,wp.y+step(wp.y,-.1)); // przy ziemi ciemniej
  c*=L;
  c+=vec3(1.,.95,.82)*pow(max(dot(N,normalize(light+E)),0.),shine)*gloss*lit;
  c+=skyA*pow(1.-max(dot(N,E),0.),3.)*(mat==3?.55:mat==0?.16:.05);
  c=c/(.86+.16*c); c=mix(c,c*c*(3.-2.*c),.22); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.10);
  c=mix(c,sky,smoothstep(-1.2,-7.,wp.y)*.85);
  o=vec4(clamp(c,0.,1.),col.a);
}`;
const SKYV = `#version 300 es
void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(p,.99999,1.); }`;
const SKYF = `#version 300 es
precision highp float; uniform vec3 skyA, skyB; uniform float high; out vec4 o;
void main(){ o=vec4(mix(skyB,skyA,gl_FragCoord.y/high),1.); }`;

function create(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const program = (v, f, names) => {
    const p = gl.createProgram(), U = {}; gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    for (const k of names) U[k] = gl.getUniformLocation(p, k);
    return [p, U];
  };
  const [pr, U] = program(VS, FS, ['cam', 'sun', 'depthOnly', 'map', 'light', 'eye', 'skyA', 'skyB', 'time', 'high']);
  const [sp, SU] = program(SKYV, SKYF, ['skyA', 'skyB', 'high']), none = gl.createVertexArray();

  const F = 12, parts = {};
  function upload(k, data) { // data: pozycja, normalna, kolor z trybem
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), list = n => ({ a: new Float32Array(F * n), n: 0, ib: gl.createBuffer() });
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    for (const [l, n, o] of [[0, 3, 0], [1, 3, 12], [6, 4, 24]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); }
    for (const l of [2, 3, 4, 5]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
    parts[k] = { vao, verts: data.length / 10, solid: list(16), flat: list(16), clear: list(16) };
  }
  for (const k in MESH) { const d = []; for (let i = 0; i < MESH[k].length; i += 6) d.push(...MESH[k].slice(i, i + 6), 1, 1, 1, 1); upload(k, d); }
  for (const k in MODEL) upload(k, MODEL[k]);
  const tex = gl.createTexture(), SZ = 2048;
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SZ, SZ);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // solid rzuca cień, flat (ziemia i drogi) tylko go przyjmuje
  let casts = true, tick = 0, sun = null;
  const org = { x: 0, y: 0, z: 0, s: 1 };
  // kolor: [r, g, b]; alpha < 1 przezroczyste, ujemna = przezroczyste bez cieniowania, 2 = świeci,
  // 3+ = materiał: 3 woda, 4 trawa, 5 asfalt, 6 liście, 7 miękki cień, 8 ziemia, 9 chmura, 10 wodospad
  function add(mesh, x, y, z, sx, sy, sz, c, yaw = 0, pitch = 0, alpha = 1) {
    const L = parts[mesh][alpha < 1 || alpha === 7 || alpha === 10 ? 'clear' : casts ? 'solid' : 'flat'], o = L.n * F;
    if (o + F > L.a.length) { const b = new Float32Array(L.a.length * 2); b.set(L.a); L.a = b; }
    const a = L.a, k = org.s;
    a[o] = org.x + x * k; a[o + 1] = org.y + y * k; a[o + 2] = org.z + z * k;
    a[o + 3] = sx * k; a[o + 4] = sy * k; a[o + 5] = sz * k; a[o + 6] = yaw; a[o + 7] = pitch;
    a[o + 8] = c[0]; a[o + 9] = c[1]; a[o + 10] = c[2]; a[o + 11] = alpha; L.n++;
  }
  function pass(kind, upload = true) {
    for (const k in parts) {
      const m = parts[k], L = m[kind]; if (!L.n) continue;
      gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, L.ib);
      if (upload) gl.bufferData(gl.ARRAY_BUFFER, L.a.subarray(0, L.n * F), gl.DYNAMIC_DRAW);
      for (const [l, n, o] of [[2, 3, 0], [3, 3, 12], [4, 2, 24], [5, 4, 32]]) gl.vertexAttribPointer(l, n, gl.FLOAT, false, F * 4, o);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, m.verts, L.n);
    }
  }
  const basis = (r, u, b, eye) => [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -V.dot(r, eye), -V.dot(u, eye), -V.dot(b, eye), 1];
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };

  function render(c, look, center, radius) { // c: kamera z game.js
    const near = c.d * 0.25, far = c.d * 3, t = 1 / c.tan;
    const P = [t / c.asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
    const cam = mul(P, basis(c.r, c.u, c.f.map(v => -v), c.eye));
    const shadows = tick++ % 2 === 0 || !sun; // cienie co drugą klatkę: różnicy nie widać, a to duża oszczędność
    const L = V.norm([-0.55, 1, 0.42]), r = V.norm(V.cross([0, 1, 0], L)), u = V.cross(L, r), R = radius;
    const O = [1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -1 / (R * 2), 0, 0, 0, 0, 1];
    if (shadows) sun = mul(O, basis(r, u, L, center));
    gl.useProgram(pr); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.uniformMatrix4fv(U.cam, false, cam); gl.uniformMatrix4fv(U.sun, false, sun); gl.uniform3fv(U.light, L); gl.uniform1i(U.map, 0);
    gl.uniform3fv(U.eye, c.eye); gl.uniform1f(U.time, look.time); gl.uniform1f(U.high, canvas.height);
    for (const k of ['skyA', 'skyB']) gl.uniform3fv(U[k], look[k]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    if (shadows) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, SZ, SZ); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1i(U.depthOnly, 1); pass('solid'); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniform1i(U.depthOnly, 0); pass('solid', !shadows); pass('flat');
    gl.useProgram(sp); gl.uniform3fv(SU.skyA, look.skyA); gl.uniform3fv(SU.skyB, look.skyB); gl.uniform1f(SU.high, canvas.height); // niebo tylko tam, gdzie nic nie zasłania
    gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS); gl.useProgram(pr);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); pass('clear'); gl.depthMask(true);
    gl.bindVertexArray(null);
    for (const k in parts) parts[k].solid.n = parts[k].flat.n = parts[k].clear.n = 0;
  }
  return { add, render, org, cast(v) { casts = v; } };
}
window.Render3D = { create, model, V };
})();
