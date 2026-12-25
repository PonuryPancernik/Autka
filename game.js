// Auto: rysowanie, sterowanie, dźwięk
(function () {
'use strict';
const { Game, MAPS, GIFTS, COLS, ROWS, N, NB, WATER, STONE, DAY, LIGHT, ROUND, HW_MIN, HW_MAX, pos, dist, span, ringCells, INCIDENTS } = Sim;
const $ = id => document.getElementById(id);
const cv = $('cv'), { V } = Render3D, R3 = Render3D.create(cv);
if (!R3) { $('menu').textContent = 'Ta przeglądarka nie obsługuje WebGL 2, a bez niego nie da się narysować gry w 3D.'; return; }
const T = 1, TAU = Math.PI * 2;
const hexc = h => [1, 3, 5].map(k => parseInt(h.substr(k, 2), 16) / 255);
const CSS = ['#ee7d2b', '#22a3b8', '#dd4783', '#f2c522', '#7f61dc'];
const COLORS = CSS.map(hexc), DARK = ['#8a3d0a', '#0d5663', '#7d1c46', '#7d5c00', '#3f2a8c'].map(hexc);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const P = Array.from({ length: N }, (_, i) => pos(i).map(v => v * T));
const VAR = Array.from({ length: N }, (_, i) => { const v = Math.sin(i * 127.1) * 43758.5; return v - Math.floor(v); });

let g = null, mapIndex = 0, playing = false, paused = false, fast = false, tool = 'road';
let fx = [], cam = null, clock = 0, best = {}, endAt = 0;
try { best = JSON.parse(localStorage.getItem('auto-rekordy')) || {}; } catch (e) { /* brak pamięci */ }

// ---------- zapis: jeden na mapę ----------
const SAVE = 'auto-zapis-';
let saveT = 0;
function readSave(id) {
  try { const t = localStorage.getItem(SAVE + id); return t && Game.load(t); } catch (e) { return null; }
}
function saveNow() {
  saveT = 5;
  if (!playing) return;
  try {
    if (g.over) localStorage.removeItem(SAVE + g.map.id);
    else localStorage.setItem(SAVE + g.map.id, g.save());
  } catch (e) { /* brak pamięci */ }
}
addEventListener('pagehide', saveNow);

// ---------- dźwięk ----------
let ac = null, muted = false;
function tone(freq, len, vol, type = 'triangle', slide = 1) {
  if (!ac || muted) return;
  const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(a).connect(ac.destination); o.start(t); o.stop(t + len);
}
addEventListener('pointerdown', () => {
  if (!ac) { try { ac = new AudioContext(); } catch (e) { /* bez dźwięku */ } }
  else if (ac.state === 'suspended') ac.resume();
});
const NOTES = [294, 349, 440, 523, 659];

// ---------- kamera ----------
let W = 0, H = 0, TOP = 0, turn = 0, yaw = 0, fitted = null, fitKey = '';
const TILT = 54 * Math.PI / 180, TAN = Math.tan(17 * Math.PI / 180);
// na słabszych kartach obraz 3D liczy się w niższej rozdzielczości, żeby gra była płynna
let quality = 1, slow = 0, seen = 0, before = 0, rest = 0;
function setQuality(q) { const c = cam; quality = q; resize(); cam = c; }
function tune(gap) {
  if (document.hidden || gap > 0.25 || (rest -= gap) > 0) return;
  seen++; slow += gap;
  if (seen < 40) return;
  const avg = slow / seen; seen = slow = 0;
  if (before && avg > before * 0.93) { setQuality(Math.min(1, quality / 0.75)); before = 0; rest = 8; } // nie pomogło: to nie wina karty
  else if (quality > 0.8 ? avg > 0.024 : avg > 0.04 && quality > 0.5) { // ostrość ważniejsza: poniżej 0.75 dopiero przy naprawdę małej liczbie klatek
     before = avg; setQuality(quality * 0.75); }
  else before = 0;
}
function resize() {
  const d = Math.min(2, devicePixelRatio || 1);
  // przyciski leżą na paskach obok obrazu, nie na nim: nakładanie ich na płótno kosztowało połowę klatek
  TOP = playing ? $('bar').offsetHeight : 0; const low = playing ? $('low').offsetHeight : 0;
  W = innerWidth; H = Math.max(120, innerHeight - TOP - low);
  cv.style.top = TOP + 'px'; cv.style.height = H + 'px';
  const q = d * quality;
  cv.width = Math.round(W * q); cv.height = Math.round(H * q);
  cam = null;
}
addEventListener('resize', resize);
function makeCam(x, z, d, a) {
  const s = Math.sin(TILT), c = Math.cos(TILT), f = [-Math.sin(a) * c, -s, -Math.cos(a) * c], r = [Math.cos(a), 0, -Math.sin(a)];
  return { x, z, d, a, f, r, u: V.cross(r, f), eye: [x - f[0] * d, -f[1] * d, z - f[2] * d], tan: TAN, asp: W / H };
}
function ndc(c, p) { const v = V.sub(p, c.eye), z = V.dot(v, c.f); return [V.dot(v, c.r) / (z * c.tan * c.asp), V.dot(v, c.u) / (z * c.tan)]; }
const toScreen = (x, y, z) => { const [a, b] = ndc(cam, [x, y, z]); return [(a + 1) * W / 2, (1 - b) * H / 2]; };
function fit(a) { // najbliższa kamera, w której mieści się cała odsłonięta plansza
  const pts = []; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const y of [-1.3, 0.9]) pts.push([15 + i * (g.hx + 0.8), y, 9 + j * (g.hy + 0.8)]);
  const lo = -1 + 2 * 12 / H, hi = 1 - 2 * 14 / H;
  let near = 4, far = 200, best = null;
  for (let n = 0; n < 24; n++) {
    const d = (near + far) / 2; let x = 15, z = 9, c, w, h;
    for (let k = 0; k < 7; k++) {
      c = makeCam(x, z, d, a);
      const q = pts.map(p => ndc(c, p)), xs = q.map(p => p[0]), ys = q.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      w = (x1 - x0) / 2; h = (y1 - y0) / 2;
      const ex = (x0 + x1) / 2 * d * TAN * c.asp, ey = ((y0 + y1) / 2 - (lo + hi) / 2) * d * TAN / Math.sin(TILT);
      x += c.r[0] * ex - Math.sin(a) * ey; z += c.r[2] * ex - Math.cos(a) * ey;
    }
    const inFront = pts.every(p => V.dot(V.sub(p, c.eye), c.f) > d * 0.3);
    if (inFront && w < 0.98 && h < (hi - lo) / 2) { far = d; best = { x, z, d }; } else near = d;
  }
  return best || { x: 15, z: 9, d: 60 };
}
// kółko przybliża w stronę kursora, środkowy przycisk przesuwa przybliżony widok
let zoom = 1, viewX = 15, viewZ = 9, hurry = 0, pan = null;
const aim = () => zoom > 1 ? { x: viewX, z: viewZ, d: fitted.d / zoom } : fitted;
const clampView = () => { viewX = Math.max(15 - g.hx, Math.min(15 + g.hx, viewX)); viewZ = Math.max(9 - g.hy, Math.min(9 + g.hy, viewZ)); };
function resetZoom() { zoom = 1; pan = null; hurry = 0; }
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (!playing || !cam || !fitted || e.ctrlKey) return;
  const step = Math.max(-240, Math.min(240, e.deltaY * (e.deltaMode ? 33 : 1)));
  const from = aim(), next = Math.max(1, Math.min(Math.max(1, fitted.d / 7), zoom * Math.exp(-step * 0.0018)));
  if (next === zoom) return;
  const real = cam; cam = makeCam(from.x, from.z, from.d, yaw);
  const p = world(e), q = zoom / next; cam = real;
  let x = p[0] + (from.x - p[0]) * q, z = p[1] + (from.z - p[1]) * q;
  if (next < zoom) { const w = (next - 1) / (zoom - 1); x = fitted.x + (from.x - fitted.x) * w; z = fitted.z + (from.z - fitted.z) * w; } // oddalanie wraca do widoku całości
  zoom = next; viewX = x; viewZ = z; clampView(); hurry = 0.6;
}, { passive: false });
cv.addEventListener('pointerdown', e => {
  if (e.button !== 1) return;
  e.preventDefault();
  if (playing && zoom > 1 && !drag) { pan = { id: e.pointerId, at: world(e) }; cv.setPointerCapture(e.pointerId); }
});
cv.addEventListener('pointermove', e => {
  if (!pan || pan.id !== e.pointerId) return;
  const p = world(e), x = viewX, z = viewZ;
  viewX = cam.x + pan.at[0] - p[0]; viewZ = cam.z + pan.at[1] - p[1]; clampView();
  if (x !== viewX || z !== viewZ) cam = makeCam(viewX, viewZ, cam.d, yaw);
});
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => { if (pan && pan.id === e.pointerId) pan = null; });
const held = new Set(); // przytrzymane A i D obracają kamerę dookoła
addEventListener('keydown', e => { if (playing && (e.code === 'KeyA' || e.code === 'KeyD') && !e.ctrlKey && !e.metaKey && !e.altKey) held.add(e.code); });
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());
function camera(dt) {
  if (!playing) held.clear();
  turn += ((held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0)) * dt * 1.7;
  yaw += (turn - yaw) * (1 - Math.exp(-dt * 6));
  if (Math.abs(turn - yaw) < 0.001) yaw = turn;
  const key = [g.hx, g.hy, W, H, yaw].join();
  if (key !== fitKey) { fitted = fit(yaw); fitKey = key; }
  hurry = Math.max(0, hurry - dt);
  const to = aim(), k = cam ? 1 - Math.exp(-dt * (yaw === turn && !hurry ? 2 : 12)) : 1, o = cam || to;
  cam = makeCam(o.x + (to.x - o.x) * k, o.z + (to.z - o.z) * k, o.d + (to.d - o.d) * k, yaw);
}
function world(e) { // punkt planszy pod kursorem
  const a = (e.clientX / W * 2 - 1) * cam.tan * cam.asp, b = (1 - (e.clientY - TOP) / H * 2) * cam.tan;
  const v = [0, 1, 2].map(k => cam.f[k] + cam.r[k] * a + cam.u[k] * b), t = -cam.eye[1] / v[1];
  return [cam.eye[0] + v[0] * t, cam.eye[2] + v[2] * t];
}
function cellAt(x, y) {
  const c = Math.round(x / T), r = Math.round(y / T);
  return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c;
}

// ---------- sterowanie ----------
let drag = null, hover = -1, point = [0, 0], msgT = 0;
const WHY = { road: 'Skończył się asfalt. Usuń zbędną drogę albo poczekaj do rana.', bridge: 'Nie masz mostów. Poprowadź drogę naokoło.', 'kamień': 'Przez skały nie przejedziesz.',
  brama: 'Do fabryki wjedziesz tylko przez bramę ze strzałką.',
  'skrzyżowanie': 'Światła stawia się na zwykłym skrzyżowaniu co najmniej trzech dróg.',
  light: 'Nie masz świateł. Czasem dostaniesz je rano.', round: 'Nie masz rond. Czasem dostaniesz je rano.',
  high: 'Nie masz autostrad. Czasem dostaniesz je rano.',
  'długość': `Autostrada musi mieć od ${HW_MIN} do ${HW_MAX} pól. Przeciągnij od początku do końca.`,
  'zajęte': 'Na jednym polu mieści się tylko jeden wjazd na autostradę i nie może to być rondo.',
  koniec: 'Autostradę zacznij i skończ na drodze albo pustym polu, nie na budynku.',
  rondo: 'Rondo zajmuje 2×2 pola suchego lądu bez budynków, skał, innych rond i zjazdów z autostrady.',
  poza: 'To pole jest jeszcze zakryte.' };
function say(t) { const m = $('msg'); m.textContent = t; m.classList.add('on'); msgT = 3.5; }
function eraseAt(i) { if (g.road[i] && g.closed(i)) say('Tu jest wypadek. Drogę usuniesz, gdy służba skończy pracę.'); else if (g.erase(i)) tone(170, 0.09, 0.08, 'triangle', 0.7); }
function walkTo(i) { // kursor mógł przeskoczyć kilka pól naraz
  let guard = 60;
  while (drag.last !== i && guard--) {
    let nx = -1, bd = Infinity;
    for (const n of NB[drag.last]) if (n >= 0) {
      const d = dist(n, i) * 1000 + Math.hypot(P[n][0] - P[i][0], P[n][1] - P[i][1]);
      if (d < bd) { bd = d; nx = n; }
    }
    if (drag.erase) eraseAt(nx);
    else {
      const state = () => g.edges[nx] + ',' + g.block[nx] + ',' + g.block[drag.last];
      const before = state(), r = drag.one ? g.setOneWay(drag.last, nx) : g.setTwoWay(drag.last, nx);
      if (r === true) { if (state() !== before) tone(230 + VAR[nx] * 50, 0.06, 0.07); }
      else {
        if (WHY[r]) say(WHY[r]);
        if (!g.road[nx] && !g.bld[nx]) { drag.last = -1; return; }
      }
    }
    drag.last = nx;
  }
}
const corner = () => Math.max(0, Math.min(ROWS - 1, Math.floor(point[1]))) * COLS + Math.max(0, Math.min(COLS - 1, Math.floor(point[0]))); // róg ronda pod kursorem
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!playing || g.over || g.offer || drag || pan || e.button === 1) return;
  point = world(e);
  const i = cellAt(...point); if (i < 0) return;
  hover = i;
  if ((tool === 'light' || tool === 'round') && e.button === 0) {
    const why = tool === 'light' ? g.toggleLight(i) : g.ring[i] >= 0 ? g.erase(i) : g.addRound(corner());
    if (why === true) tone(700, 0.12, 0.08, 'sine', 1.4); else say(WHY[why]);
    return;
  }
  cv.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, last: i, erase: tool === 'erase' || e.button === 2, one: tool === 'one' };
  if (tool === 'high' && !drag.erase) { drag.high = i; return; }
  if (drag.erase) eraseAt(i);
});
cv.addEventListener('pointermove', e => {
  if (!playing || !cam) return;
  point = world(e);
  const i = cellAt(...point); hover = i;
  if (!drag || drag.id !== e.pointerId || i < 0 || g.over || g.offer || drag.high !== undefined) return;
  if (drag.last < 0) { drag.last = i; return; }
  // margines przy krawędziach pola, żeby nie zahaczać o sąsiadów
  const [x, y] = world(e);
  if (Math.max(Math.abs(P[i][0] - x), Math.abs(P[i][1] - y)) < T * 0.44) walkTo(i);
});
const stop = e => {
  if (!drag || drag.id !== e.pointerId) return;
  if (drag.high !== undefined && e.type === 'pointerup') {
    const why = hover < 0 ? 'poza' : g.addHighway(drag.high, hover);
    if (why === true) tone(260, 0.35, 0.09, 'sine', 2); else say(WHY[why]);
  }
  if (drag.one && g.noReturn()) say('Któryś garaż nie ma pełnej pętli: auta muszą dojechać i wrócić.');
  drag = null;
};
cv.addEventListener('pointerup', stop); cv.addEventListener('pointercancel', stop);
cv.addEventListener('pointerleave', () => { hover = -1; });

function setTool(t) {
  tool = t;
  document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t));
}
document.querySelectorAll('[data-tool]').forEach(b => { b.onclick = () => setTool(b.dataset.tool); });
function setPause(v) { paused = v; $('pause').textContent = v ? 'Wznów' : 'Pauza'; }
$('pause').onclick = () => setPause(!paused);
$('speed').onclick = () => { fast = !fast; $('speed').textContent = fast ? '2×' : '1×'; };
$('turn').onclick = () => { turn += Math.PI / 4; };
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? 'Dźwięk: nie' : 'Dźwięk: tak'; };
$('quit').onclick = $('toMenu').onclick = showMenu;
$('again').onclick = () => start(mapIndex);
addEventListener('keydown', e => {
  if (!playing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space') { if (!g.offer && !g.over) { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); $('pause').click(); } }
  else if (e.key === '1') setTool('road');
  else if (e.key === '2') setTool('erase');
  else if (e.key === '3') setTool('light');
  else if (e.key === '4') setTool('one');
  else if (e.key === '5') setTool('round');
  else if (e.key === '6') setTool('high');
  else if (e.key.toLowerCase() === 'q') turn -= Math.PI / 4;
  else if (e.key.toLowerCase() === 'e') turn += Math.PI / 4;
  else if (e.key.toLowerCase() === 'f') $('speed').click();
  else if (e.key.toLowerCase() === 'm') $('mute').click();
});
addEventListener('keyup', e => { if (e.code === 'Space' && playing && e.target === document.body) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && playing && !g.over) { setPause(true); saveNow(); } });

// ---------- ekrany ----------
function pick(title, desc, extra, fn) {
  const b = document.createElement('button'); b.className = 'pick';
  for (const [tag, t] of [['b', title], ['span', desc], ['em', extra]]) if (t) {
    const el = document.createElement(tag); el.textContent = t; b.append(el);
  }
  b.onclick = fn; return b;
}
function showMenu() {
  saveNow();
  playing = false; drag = null; fx = [];
  $('hud').hidden = $('gift').hidden = $('end').hidden = true; $('menu').hidden = false;
  $('saves').replaceChildren(...MAPS.map(m => readSave(m.id)).filter(Boolean).map(s => {
    const b = document.createElement('button'); b.className = 'main';
    b.textContent = `Kontynuuj: ${s.map.name}, dzień ${s.day}, paczki: ${s.score}`;
    b.onclick = () => resume(s); return b;
  }));
  $('maps').replaceChildren(...MAPS.map((m, i) => pick(m.name, m.desc, 'Nowa gra' + (best[m.id] ? ' · rekord: ' + best[m.id] : ''), () => start(i))));
  g = new Game(0, 5); g.hx = 15; g.hy = 9; cam = null; resetZoom(); resetTiles(true); resize();
}
function resume(s) {
  begin(s);
  if (g.offer) showGift(); else setPause(true);
  say(g.offer ? 'Wczytano zapis.' : 'Wczytano zapis. Naciśnij „Wznów”, żeby grać dalej.'); msgT = 6;
}
function start(i) {
  begin(new Game(i, (Math.random() * 2 ** 31) | 0));
  say('Przeciągnij od garażu do fabryki w tym samym kolorze.'); msgT = 9;
}
function begin(game) {
  g = game; mapIndex = MAPS.indexOf(g.map); saveT = 5; resetZoom(); resetTiles(!!g.offer);
  fx = []; cam = null; playing = true; drag = null; endAt = 0;
  setPause(false); setTool('road');
  $('menu').hidden = $('end').hidden = $('gift').hidden = true; $('hud').hidden = false; resize();
}
function showGift() {
  drag = null;
  $('giftTitle').textContent = 'Świta dzień ' + g.day;
  $('gifts').replaceChildren(...g.offer.map((k, i) => pick(GIFTS[k].name, GIFTS[k].desc, '', () => {
    g.choose(i); saveNow(); $('gift').hidden = true; tone(523, 0.25, 0.08, 'sine', 1.5);
  })));
  $('gift').hidden = false; tone(392, 0.4, 0.08, 'sine', 1.5);
}
function showEnd() {
  const id = g.map.id, old = best[id] || 0, rec = g.score > old;
  if (rec) { best[id] = g.score; try { localStorage.setItem('auto-rekordy', JSON.stringify(best)); } catch (e) { /* brak pamięci */ } }
  $('endText').textContent = `Dostarczone paczki: ${g.score}. Dzień: ${g.day}. ` + (rec ? 'To nowy rekord tej mapy!' : `Rekord tej mapy: ${old}.`);
  $('end').hidden = false;
}
const put = (id, v) => { const el = $(id); if (el.textContent !== String(v)) el.textContent = v; };
let barAt = -1;
function hud() {
  put('score', g.score); put('day', g.day);
  put('nRoad', g.inv.road); put('nLight', g.inv.light); put('nRound', g.inv.round); put('nHigh', g.inv.high); put('nBridge', g.inv.bridge);
  const p = Math.max(0, Math.min(100, Math.round((g.time / DAY - g.day + 1) * 50) * 2)); // skokowo: zmiana co klatkę odświeżała cały pasek i zabierała kilkanaście FPS
  if (p !== barAt) { barAt = p; $('dayBar').style.width = p + '%'; }
}

// ---------- scena 3D ----------
const K = {}; // paleta
for (const [k, h] of Object.entries({ bg: '#cfe4e6', land1: '#cfdba6', land2: '#deE6bb', edge: '#d9cb98', water: '#62b3bf', wave: '#b9e4e2', earth: '#a47a58', earth2: '#86604a', foam: '#f4fdfc', sand: '#d9c391', rock1: '#a99c8f', rock2: '#c6baab', trunk: '#8a6248',
  leaf1: '#7fae66', leaf2: '#5f9457', cream: '#f8f1dc', road: '#5a5566', wood: '#9a7050', plum: '#4a3b52', wall: '#e9dcc3', red: '#d3261f', deck: '#2f7a7e', gold: '#ffd98a',
  green: '#4be38c', stop: '#ff5a48', white: '#fffaf0', lamp: '#fff0b8', tyre: '#2e2636' })) K[k] = hexc(h);
const { add, org } = R3;
const HIGH = 1.45; // wysokość autostrady
const group = (x, y, z, s) => { org.x = x; org.y = y; org.z = z; org.s = s; };
const ungroup = () => group(0, 0, 0, 1);
function pop(b) { const t = Math.min(1, (g.time - b.born) * 2.5); return b.born === 0 ? 1 : Math.max(0.01, t * (1 + 0.5 * Math.sin(t * Math.PI))); }
const center = b => b.kind === 'store' ? [P[b.pair][0] + (b.w - 1) / 2, P[b.pair][1] + 0.5] : P[b.cell];
const LOOK = { skyA: hexc('#a9d6ee'), skyB: hexc('#e9f4ee') }; // niebo
const WATER_MAT = 3, GRASS = 4, ROAD = 5, LEAF = 6, SHADE = 7, EARTH = 8, CLOUD = 9, FALL = 10; // materiały z render3d.js
const LEAVES = ['#6fa64c', '#5c9a4e', '#86b455', '#4d8c56', '#a3b850'].map(hexc), PETALS = ['#ffffff', '#ffd45e', '#ff9db0', '#c7b3ff'].map(hexc);
const mask = (i, f) => [NB[i].reduce((q, n, d) => q + (n >= 0 && f(n) ? 1 << d : 0), 0) / 15, CORNER.reduce((q, [a, b], d) => { const n = NB[i][a] >= 0 ? NB[NB[i][a]][b] : -1; return q + (n >= 0 && f(n) ? 1 << d : 0); }, 0) / 15];
const CORNER = [[0, 1], [2, 1], [2, 3], [0, 3]];

function symbol(c, x, y, z, s, col) { // kształt powtarza informację z koloru
  if (c === 2) add('box', x, y, z, s * 1.6, 0.03, s * 1.6, col);
  else if (c === 3) add('box', x, y, z, s * 1.6, 0.03, s * 1.6, col, Math.PI / 4);
  else add(['cyl', 'tri', '', '', 'star'][c], x, y, z, s * (c ? 1.25 : 1), 0.03, s * (c ? 1.25 : 1), col);
}
function chevron(x, y, z, a, s, col) { // grot strzałki w kierunku a
  for (const k of [-1, 1]) {
    const b = a + k * 0.75, dx = -Math.cos(b) * s / 2, dz = -Math.sin(b) * s / 2;
    add('box', x + dx + Math.cos(a) * s * 0.35, y, z + dz + Math.sin(a) * s * 0.35, s, 0.012, s * 0.28, col, b);
  }
}

// ---------- kafelki wysuwane od dołu ----------
const HIDDEN = -9, born = new Float64Array(N).fill(-1); // chwila, w której kafelek rusza; -1 = jeszcze czeka
function resetTiles(instant) { for (let i = 0; i < N; i++) born[i] = instant && g.active(i) ? -99 : -1; }
function releaseTiles() { // nowe pola ruszają dopiero po zamknięciu okna z bonusem
  if (g.offer) return;
  let fresh = 0;
  for (let i = 0; i < N; i++) if (born[i] === -1 && g.active(i)) { born[i] = clock + 0.15 + VAR[i] * 0.7 + dist(i, 9 * COLS + 15) * 0.02; fresh++; }
  if (fresh && playing) tone(95, 0.9, 0.1, 'sine', 1.9);
}
function lift(i) { // wysokość kafelka: 0 = na miejscu
  if (born[i] === -1 || !g.active(i)) return HIDDEN;
  const t = (clock - born[i]) / 0.9;
  if (t <= 0) return HIDDEN;
  return t >= 1 ? 0 : 5 * (2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);
}
const shown = i => i >= 0 && lift(i) > -0.35;

function waterfall(x, z, d, seed) { // woda przelewa się przez krawędź planszy i spada poza dół ekranu
  const [dx, dz] = DIR[d], a = Math.atan2(dz, dx), ox = x + dx * 0.53, oz = z + dz * 0.53;
  if (dx * cam.f[0] + dz * cam.f[2] > 0.15) { add('box', x + dx * 0.5, -0.17, z + dz * 0.5, 0.14, 0.045, 1, K.foam, a); return; } // za wyspą, niewidoczny
  const L = Math.max(14, fitted.d * 0.95);
  add('box', x + dx * 0.5, -0.17, z + dz * 0.5, 0.14, 0.045, 1, K.foam, a);
  add('sheet', ox, -0.16 - L, oz, 1, L, 1, [seed, 0, 0], a, 0, FALL);
  for (let k = 0; k < 3; k++) { // mgiełka tam, gdzie woda ginie w dole
    const t = (clock * 0.3 + k / 3 + seed) % 1, m = 0.35 + t * 0.7;
    add('ball', ox + dx * (0.35 + t * 0.4) - dz * (k - 1) * 0.35, -L * 0.8 + t * 1.2, oz + dz * (0.35 + t * 0.4) + dx * (k - 1) * 0.35, m, m, m, K.foam, 0, 0, -0.3 * (1 - t) - 0.01);
  }
}
function sceneClouds() {
  R3.cast(false);
  for (let k = 0; k < 9; k++) {
    const x = ((k * 7.7 + clock * 0.12) % 50) - 10, z = (k * 11.3) % 30 - 6, y = -5 - k % 3, q = 0.85 + VAR[k] * 0.7;
    add('cloud', x, y, z, q, q, q, K.white, k * 1.3, 0, CLOUD);
  }
  for (let k = 0; k < 7; k++) { // stado ptaków krąży nad miastem
    const a = clock * 0.16 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.05, rx = g.hx * 0.75, rz = g.hy * 0.7, back = Math.ceil(k / 2) * 0.22;
    const x = 15 + Math.cos(a) * (rx - (k % 2) * 0.5), z = 9 + Math.sin(a) * (rz - (k % 2) * 0.5), y = 3 + Math.sin(clock + k) * 0.08 - back * 0.1, w = a + Math.PI / 2, flap = Math.sin(clock * 9 + k * 1.3) * 0.6;
    add('bird', x, y, z, 1, 1, 1, K.white, w);
    for (const q of [-1, 1]) { const p = w + Math.PI / 2 * q; add('box', x + Math.cos(p) * 0.08, y + 0.015 + Math.sin(flap) * 0.08, z + Math.sin(p) * 0.08, 0.17, 0.01, 0.06, K.white, p, flap); }
  }
}
const WET = i => g.terrain[i] === WATER, DRY = i => g.terrain[i] !== WATER;
let shore = [], shoreKey = null; // brzegi liczymy raz na mapę
function shores() {
  if (shoreKey === g) return;
  shoreKey = g; shore = P.map((_, i) => mask(i, WET(i) ? DRY : WET));
}
function sceneGround() {
  releaseTiles(); shores(); sceneClouds();
  for (let i = 0; i < N; i++) {
    const y = lift(i); if (y === HIDDEN) continue;
    R3.cast(false);
    const [x, z] = P[i], t = g.terrain[i], v = VAR[i], [ms, mc] = shore[i];
    group(0, y, 0, 1);
    const open = [0, 1, 2, 3].filter(d => !shown(NB[i][d]));
    if (t === WATER) {
      if (open.length || y) { add('box', x, -0.3, z, 1, 0.155, 1, K.water); add('box', x, -1.3, z, 0.99, 1, 0.99, K.earth, 0, 0, EARTH); add('cone', x, -1.25, z, 0.62, 0.9 + v * 1.5, 0.62, K.earth, v * 6, Math.PI, EARTH); }
      add('tile', x, -0.14, z, 1, 1, 1, [ms, mc, 0], 0, 0, WATER_MAT);
      if (!g.road[i] && v > 0.72 && ms) add('lily', x + v * 0.3 - 0.2, -0.137, z + 0.12, 1, 1, 1, K.white, v * 40 + Math.sin(clock * 0.5 + i) * 0.1);
      if (y > -0.35) for (const d of open) waterfall(x, z, d, v);
      continue;
    }
    if (open.length || y) { add('box', x, -1.3, z, 0.995, 1.297, 0.995, K.earth, 0, 0, EARTH); add('cone', x, -1.25, z, 0.62, 0.9 + v * 1.5, 0.62, K.earth, v * 6, Math.PI, EARTH); } // bok i spód wyspy
    else if (ms) add('box', x, -0.3, z, 0.995, 0.297, 0.995, K.sand);
    add('tile', x, 0, z, 1, 1, 1, [ms, mc, t === STONE ? 1 : 0], 0, 0, GRASS);
    if (g.road[i] || g.bld[i]) continue;
    if (t === STONE) {
      add('tile', x, 0.006, z, 1.25, 1, 1.15, [0.42, 0.1, 0], 0, 0, SHADE);
      R3.cast(true); const q = 0.9 + v * 0.3; add('rocks', x, 0, z, q, q * (0.9 + v * 0.4), q, K.white, v * 6);
    } else if (v > 0.86) { // zagajnik: każdy trochę inny
      const q = 0.88 + (v * 71 % 1) * 0.34, leaf = LEAVES[(v * 997 | 0) % 5];
      add('tile', x, 0.006, z, 1.15, 1, 1.05, [0.34, 0.1, 0], 0, 0, SHADE);
      R3.cast(true); add(['pines', 'oaks', 'mixed'][(v * 443 | 0) % 3], x, 0, z, q, q * (0.92 + (v * 29 % 1) * 0.2), q, leaf, v * 90, 0, LEAF);
    } else if (ms && v > 0.45) { // trzciny przy brzegu
      const d = [0, 1, 2, 3].find(d => NB[i][d] >= 0 && WET(NB[i][d])), [dx, dz] = DIR[d];
      add('reeds', x + dx * 0.4 + dz * (v - 0.6), 0, z + dz * 0.4 + dx * (v - 0.6), 1, 1, 1, K.white, dx ? Math.PI / 2 : 0, 0, LEAF);
    } else if (v > 0.74) add('flowers', x + (v * 31 % 1 - 0.5) * 0.5, 0, z + (v * 47 % 1 - 0.5) * 0.5, 1, 1, 1, PETALS[(v * 613 | 0) % 4], v * 50, 0, LEAF);
    else if (v > 0.35) for (let k = 0; k < 2; k++) add('grass', x + (v * 31 * (k + 1) % 1 - 0.5) * 0.7, 0, z + (v * 47 * (k + 1) % 1 - 0.5) * 0.7, 1, 0.8 + v * 0.6, 1, LEAVES[(v * 331 + k | 0) % 3], v * 60 + k, 0, LEAF);
  }
  ungroup();
}
function sceneRoads() {
  for (let i = 0; i < N; i++) {
    if (!g.road[i] && !g.edges[i]) continue;
    const [x, z] = P[i], ring = g.ring[i], y = lift(i); if (y === HIDDEN) continue;
    group(0, y, 0, 1);
    if (g.road[i] && ring < 0) {
      if (g.terrain[i] === WATER) { // most
        add('box', x, -0.06, z, 0.62, 0.06, 0.62, K.wood);
        for (const a of [-0.22, 0.22]) for (const b of [-0.22, 0.22]) add('post', x + a, -0.2, z + b, 0.04, 0.16, 0.04, K.wood);
      }
      add('cyl', x, 0, z, 0.265, 0.035, 0.265, K.cream); add('cyl', x, 0, z, 0.215, 0.05, 0.215, K.road, 0, 0, ROAD);
    }
    if (g.edges[i]) for (let d = 0; d < 4; d++) if (g.edges[i] >> d & 1) {
      const n = NB[i][d]; if (g.sameRing(i, n)) continue;
      const [dx, dz] = DIR[d], a = Math.atan2(dz, dx), inside = g.bld[i];
      const wet = g.terrain[i] === WATER; if (wet) add('box', x + dx * 0.25, -0.06, z + dz * 0.25, 0.5, 0.06, 0.62, K.wood, a);
      add('box', x + dx * 0.25, 0, z + dz * 0.25, 0.5, 0.035, 0.53, K.cream, a);
      add('box', x + dx * 0.25, 0, z + dz * 0.25, 0.502, 0.05, 0.43, K.road, a, 0, ROAD);
      if (!inside) for (const k of ring < 0 ? [0.14, 0.36] : [0.4]) add('box', x + dx * k, 0.05, z + dz * k, 0.1, 0.006, 0.025, K.cream, a);
      if (g.oneWay(i, n)) chevron(x + dx * 0.5, 0.058, z + dz * 0.5, a, 0.17, K.white);
    }
    if (ring === i) sceneRound(x + 0.5, z + 0.5, i);
    if (g.node[i] === LIGHT) for (let d = 0; d < 4; d++) if (g.edges[i] >> d & 1) { // sygnalizator przy wlocie
      const [dx, dz] = DIR[d], go = g.axis[i] === (dx ? 0 : 1) && g.axisT[i] > 0.4, px = x + dx * 0.33 + dz * 0.33, pz = z + dz * 0.33 - dx * 0.33;
      add('post', px, 0, pz, 0.022, 0.42, 0.022, K.plum); add('box', px, 0.4, pz, 0.13, 0.24, 0.13, K.plum);
      add('ball', px, 0.68, pz, 0.085, 0.085, 0.085, go ? K.green : K.stop, 0, 0, 2);
    }
  }
  ungroup();
}
function sceneRound(x, z, i, a = 1) { // rondo 2 x 2 z wyspą
  const q = a < 1 ? a : 1;
  add('curb', x, 0, z, 0.985, 0.036, 0.985, K.cream, 0, 0, q); add('ring', x, 0, z, 0.93, 0.053, 0.93, a < 1 ? K.road : K.road, 0, 0, a < 1 ? q : ROAD);
  if (a < 1) return;
  add('cyl', x, 0, z, 0.45, 0.07, 0.45, K.cream); add('cyl', x, 0, z, 0.39, 0.12, 0.39, LEAVES[0], 0, 0, LEAF);
  R3.cast(true); add('oaks', x, 0.11, z, 0.95, 1.05, 0.95, LEAVES[1], 0.4, 0, LEAF); R3.cast(false);
  for (let k = 0; k < 5; k++) { const b = k * TAU / 5 + 0.5; add('flowers', x + Math.cos(b) * 0.27, 0.12, z + Math.sin(b) * 0.27, 0.6, 0.7, 0.6, PETALS[k % 4], b, 0, LEAF); }
  for (let k = 0; k < 4; k++) { // kierunek jazdy: przeciwnie do wskazówek zegara
    const b = k * Math.PI / 2; chevron(x + Math.cos(b) * 0.707, 0.056, z + Math.sin(b) * 0.707, b - Math.PI / 2, 0.15, K.white);
  }
}
const DIR = [[1, 0], [0, -1], [-1, 0], [0, 1]];
const rampOf = l => Math.min(1.5, l * 0.38);
function sceneHighway(a, b, alpha = 1) { // estakada z dwoma zjazdami
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.1) return;
  const ex = (b[0] - a[0]) / l, ez = (b[1] - a[1]) / l, yw = Math.atan2(ez, ex), r = rampOf(l), slope = Math.hypot(r, HIGH), pit = Math.atan2(HIGH, r);
  const strip = (k, y, len, p) => {
    const x = a[0] + ex * k, z = a[1] + ez * k;
    add('box', x, y - 0.03, z, len, 0.05, 0.56, K.cream, yw, p, alpha); add('box', x, y + 0.02, z, len, 0.018, 0.44, K.deck, yw, p, alpha);
    if (alpha < 1) return;
    for (const s of [-1, 1]) add('box', x - ez * s * 0.26, y, z + ex * s * 0.26, len, 0.11, 0.04, K.cream, yw, p);
  };
  strip(l / 2, HIGH, l - 2 * r + 0.05, 0); strip(r / 2, HIGH / 2 + 0.02, slope, pit); strip(l - r / 2, HIGH / 2 + 0.02, slope, -pit);
  if (alpha < 1) return;
  for (let k = r + 0.2; k < l - r; k += 0.4) add('box', a[0] + ex * k, HIGH + 0.04, a[1] + ez * k, 0.18, 0.006, 0.03, K.gold, yw);
  for (let k = r; k <= l - r + 0.01; k += Math.max(1, (l - 2 * r) / Math.max(1, Math.round((l - 2 * r) / 2)))) { // filary na wolnych polach
    const x = a[0] + ex * k, z = a[1] + ez * k, i = cellAt(x, z);
    if (i >= 0 && !g.bld[i] && !g.road[i]) add('box', x, -0.2, z, 0.14, HIGH + 0.18, 0.24, K.rock2, yw);
  }
}

function sceneDepot(n) {
  const C = COLORS[n.color], D = DARK[n.color];
  const y = lift(n.cell); if (y === HIDDEN) return;
  group(P[n.cell][0], y, P[n.cell][1], pop(n));
  add('garage', 0, 0, 0, 1, 1, 1, C); add('tile', 0.03, 0.008, 0.03, 1.3, 1, 1.3, [0.4, 0.55, 0], 0, 0, SHADE);
  add('cyl', 0, 0.52, -0.08, 0.215, 0.05, 0.215, D); add('cyl', 0, 0.53, -0.08, 0.195, 0.055, 0.195, K.white); symbol(n.color, 0, 0.582, -0.08, 0.12, D);
  let free = 0; for (const a of g.cars) if (a.depot === n && a.state === 'idle') free++;
  const slots = g.carsPer + (n.extra || 0), gap = Math.min(0.13, 0.8 / slots);
  for (let k = 0; k < slots; k++) add('box', (k - (slots - 1) / 2) * gap, 0.075, 0.32, gap * 0.7, k < free ? 0.07 : 0.008, 0.13, k < free ? C : K.rock1); // auta gotowe do drogi
  ungroup();
}
function sceneStore(m) { // fabryka 2 x 2 albo podwójna 3 x 2 w dwóch kolorach
  const parts = m.big ? g.stores.filter(o => o.pair === m.pair).sort((a, b) => a.cell - b.cell) : [m];
  if (parts[0] !== m) return; // drugą połowę rysuje pierwsza
  const y = Math.min(...parts.flatMap(p => p.cells.map(lift))); if (y === HIDDEN) return;
  const [x, z] = center(m), rot = Math.max(...parts.map(p => p.rot)), wall = m.w / 2 - 0.16;
  const shake = parts.some(p => p.parcels > g.cap) ? Math.sin(clock * 30) * 0.03 * rot : 0;
  group(x + shake, y, z, pop(m));
  add('yard' + m.w, 0, 0, 0, 1, 1, 1, K.white); add('tile', 0.05, 0.008, 0.05, m.w + 0.5, 1, 2.5, [0.45, 0.7, 0], 0, 0, SHADE);
  parts.forEach((p, k) => {
    const C = COLORS[p.color], D = DARK[p.color], L = m.big && k ? 0 : -wall, E = m.big && !k ? 0 : wall, w = E - L, mid = (L + E) / 2;
    add(m.big ? 'half' : 'hall', mid, 0, 0, 1, 1, 1, C);
    add('cyl', mid, 0.69, 0.43, 0.335, 0.06, 0.335, D); add('cyl', mid, 0.7, 0.43, 0.31, 0.065, 0.31, K.white); symbol(p.color, mid, 0.762, 0.43, 0.2, D);
    const cx = E - 0.2, cz = -0.62;
    for (let j = 0; j < 3; j++) { const t = (clock * 0.3 + j / 3 + VAR[p.cell]) % 1, s = 0.07 + t * 0.13; add('ball', cx + t * 0.3, 1.36 + t * 0.65, cz, s, s, s, K.white, t * 3, 0, -0.8 * (1 - t) - 0.01); }
    for (const e of p.gates) sceneGate(e, P[e.cell][0] - x, P[e.cell][1] - z, C, D);
    const per = m.big ? 6 : 8, show = Math.min(p.parcels, per * 4); // stos paczek nad dachem
    for (let j = 0; j < show; j++) {
      const row = (j / per) | 0, n = Math.min(per, show - row * per);
      add('crate', mid - 0.12 + (j % per - (n - 1) / 2) * 0.17, 1.12 + row * 0.165, -0.3, 0.145, 0.145, 0.145, j >= g.cap ? K.red : K.wood);
    }
  });
  ungroup();
}
function sceneGate(e, x, z, C, D) { // brama: jedyne miejsce wjazdu
  const [dx, dz] = DIR[e.dir], a = Math.atan2(dz, dx), at = k => [x + dx * k, z + dz * k], on = g.edges[e.cell] >> e.dir & 1;
  let [u, w] = at(0.36); add('box', u, 0.05, w, 0.18, 0.5, 0.62, K.white, a);
  [u, w] = at(0.38); add('box', u, 0.55, w, 0.24, 0.07, 0.7, D, a);
  [u, w] = at(0.44); add('box', u, 0.05, w, 0.04, 0.4, 0.46, K.tyre, a);
  [u, w] = at(0.47); add('box', u, 0.075, w, 0.08, 0.012, 0.5, C, a);
  if (on) return;
  const k = 0.95 + Math.sin(clock * 5) * 0.09; [u, w] = at(k); // brak drogi: strzałka zaprasza do podłączenia
  add('cone', u, 0.22, w, 0.17, 0.3, 0.17, C, a, Math.PI / 2); [u, w] = at(k + 0.14); add('box', u, 0.16, w, 0.28, 0.12, 0.12, C, a);
}

// ---------- auta ----------
const LANE = 0.095;
function spot(a, k, t) { // punkt i kierunek na odcinku k trasy, t w polach
  const i = a.path[k], j = a.path[k + 1], A = P[i], B = P[j];
  if (g.sameRing(i, j)) { // jazda po łuku ronda
    const o = P[g.ring[i]], b = Math.atan2(A[1] - o[1] - 0.5, A[0] - o[0] - 0.5) - t * Math.PI / 2;
    return [o[0] + 0.5 + Math.cos(b) * 0.707, o[1] + 0.5 + Math.sin(b) * 0.707, Math.sin(b), -Math.cos(b)];
  }
  const l = Math.hypot(B[0] - A[0], B[1] - A[1]), ex = (B[0] - A[0]) / l, ez = (B[1] - A[1]) / l;
  return [A[0] + ex * t - ez * LANE, A[1] + ez * t + ex * LANE, ex, ez];
}
function roadY(i, j, t) { // wysokość jezdni i nachylenie na odcinku i -> j
  if (g.hw[i] !== j) return [0.05, 0];
  const len = span(i, j), q = rampOf(len), k = Math.min(1, t / q, (len - t) / q);
  return [0.06 + k * HIGH, k < 1 ? Math.atan2(HIGH, q) * (t < len / 2 ? 1 : -1) : 0];
}
// rysowanie w układzie pojazdu: u do przodu, v w górę, q w prawo
const local = (x, y, z, yw, pitch) => {
  const c = Math.cos(yw), n = Math.sin(yw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return (m, u, v, q, sx, sy, sz, col, al, turnBy = 0) => { const fx = u * cp - v * sp, fy = u * sp + v * cp; add(m, x + fx * c - q * n, y + fy, z + fx * n + q * c, sx, sy, sz, col, yw + turnBy, pitch, al); };
};
function carBody(part, C, D, carry) {
  part('car', 0, 0, 0, 1, 1, 1, C); if (carry) part('cargo', 0, 0, 0, 1, 1, 1, K.white);
}

// ---------- wypadki i służba drogowa ----------
const TONE = { asphalt: hexc('#2b2633'), oil: hexc('#1d1a28'), yellow: hexc('#f5b81f'), fire: hexc('#c92f2a'), blue: hexc('#3f8cff'), vest: hexc('#ff7a1a'), steel: hexc('#b9bfca'), skin: hexc('#e9b48c'), smoke: hexc('#6f6a74') };
const puff = (x, y, z, col, seed, size = 1) => { for (let j = 0; j < 3; j++) { const t = (clock * 0.5 + j / 3 + seed) % 1, q = (0.05 + t * 0.12) * size; add('ball', x + t * 0.12, y + t * 0.6, z, q, q, q, col, t * 3, 0, -0.75 * (1 - t) - 0.01); } };
function crewBody(part, kind, on) {
  part('box', 0, 0.025, 0, 0.4, 0.03, 0.17, K.tyre); for (const u of [-0.14, 0.14]) for (const q of [-0.088, 0.088]) part('wheel', u, 0.04, q, 0.04, 0.04, 0.028, K.tyre);
  if (kind === 'patrol') {
    part('box', 0, 0.04, 0, 0.36, 0.07, 0.18, K.white); part('box', 0, 0.06, 0, 0.365, 0.025, 0.186, K.deck); part('box', -0.01, 0.11, 0, 0.18, 0.06, 0.16, K.tyre); part('box', -0.01, 0.17, 0, 0.17, 0.012, 0.16, K.white);
  } else if (kind === 'laweta') {
    part('box', 0.14, 0.04, 0, 0.14, 0.15, 0.18, TONE.yellow); part('box', 0.17, 0.12, 0, 0.085, 0.05, 0.184, K.tyre); part('box', -0.07, 0.05, 0, 0.3, 0.025, 0.19, TONE.steel); part('box', 0.05, 0.07, 0, 0.03, 0.14, 0.12, K.tyre);
  } else if (kind === 'straz') {
    part('box', 0, 0.04, 0, 0.46, 0.14, 0.19, TONE.fire); part('box', 0.17, 0.11, 0, 0.09, 0.05, 0.194, K.tyre); part('box', -0.05, 0.18, 0, 0.32, 0.025, 0.07, TONE.steel); part('box', 0, 0.07, 0, 0.464, 0.02, 0.194, K.white);
  } else { // dźwig
    part('box', 0, 0.04, 0, 0.5, 0.08, 0.2, TONE.yellow); part('box', 0.18, 0.12, 0, 0.12, 0.1, 0.18, TONE.yellow); part('box', 0.21, 0.15, 0, 0.07, 0.05, 0.184, K.tyre);
    part('box', -0.1, 0.12, 0, 0.14, 0.12, 0.15, K.tyre); part('box', -0.1, 0.22, 0, 0.05, on ? 0.75 : 0.12, 0.05, TONE.yellow); if (on) { part('box', 0.1, 0.92, 0, 0.45, 0.04, 0.04, TONE.yellow); part('box', 0.3, 0.55, 0, 0.012, 0.38, 0.012, K.tyre); }
  }
  const blink = Math.sin(clock * 14) > 0, top = { patrol: 0.185, laweta: 0.19, straz: 0.205, dzwig: 0.225 }[kind], u = kind === 'patrol' ? 0 : 0.16; // koguty
  for (const k of [-1, 1]) part('box', u, top, k * 0.045, 0.04, 0.035, 0.05, (k > 0) === blink ? kind === 'laweta' || kind === 'dzwig' ? K.gold : TONE.blue : K.tyre, 2);
}
function sceneIncident(n) {
  const [x, z, ex, ez] = spot({ path: [n.u, n.v] }, 0, n.t), [y] = roadY(n.u, n.v, n.t), yw = Math.atan2(ez, ex), seed = VAR[(n.u * 7 + 3) % N], active = n.obs.length > 0, sev = INCIDENTS[n.kind].sev;
  const near = local(x, y, z, yw, 0);
  if (active) {
    n.cars.forEach((a, k) => {
      const i = a.path[a.i], j = a.path[a.i + 1], p = spot(a, a.i, a.t), [cy, pit] = roadY(i, j, a.t), v = VAR[(i * 13 + k * 31) % N] - 0.5, C = COLORS[a.depot.color], D = DARK[a.depot.color];
      let w = Math.atan2(p[3], p[2]), up = cy, tilt = pit, side = 0;
      if (n.kind === 'dachowanie') { w += 0.6; tilt = Math.PI; up += 0.18; }
      else if (sev > 1) { w += (k % 2 ? -1 : 1) * (0.45 + Math.abs(v)) * (sev === 3 ? 1.7 : 1); side = v * 0.12; }
      else side = 0.07; // drobna awaria: auto zjechało na pobocze
      const part = local(p[0] - p[3] * side, up, p[1] + p[2] * side, w, tilt); carBody(part, C, D, a.carry);
      if (n.kind === 'stluczka' || n.kind === 'karambol') { part('box', 0.17, 0.05, 0.03, 0.06, 0.05, 0.1, TONE.asphalt); if (k % 2 === 0) puff(p[0], up + 0.16, p[1], TONE.smoke, v + 1, 1); }
    });
    if (n.kind === 'opona') { near('cyl', -0.2, 0.0, 0.2, 0.055, 0.04, 0.055, K.tyre); near('box', 0.02, 0, 0.17, 0.06, 0.05, 0.03, TONE.fire); }
    if (n.kind === 'paliwo') { near('box', -0.25, 0, 0.16, 0.08, 0.1, 0.06, TONE.fire); near('box', -0.25, 0.1, 0.16, 0.05, 0.02, 0.02, K.tyre); }
    if (n.kind === 'silnik') puff(x + ex * 0.13, y + 0.14, z + ez * 0.13, K.white, seed, 1.3);
    if (n.kind === 'paczki') for (let k = 0; k < 7; k++) near('box', -0.32 + k * 0.09, 0, Math.sin(k * 2.4 + seed * 9) * 0.17, 0.07, 0.07, 0.07, k % 3 ? K.wood : K.gold, 1, k * 0.7);
    if (n.kind === 'olej') for (const [u, q, m] of [[0, 0.08, 0.2], [-0.17, 0.02, 0.13], [0.17, 0.12, 0.12], [0.06, -0.09, 0.1]]) near('cyl', u, 0.003, q, m, 0.006, m * 0.8, TONE.oil);
    if (n.kind === 'dachowanie') puff(x, y + 0.2, z, TONE.smoke, seed, 1.2);
    if (sev > 1 && n.kind !== 'olej') for (let k = 0; k < 6; k++) near('box', Math.cos(k * 2.3 + seed) * 0.26, 0.002, Math.sin(k * 2.9 + seed) * 0.2, 0.035, 0.015, 0.025, TONE.steel, 1, k);
    if (n.kind === 'karambol') { const f = 0.09 + Math.sin(clock * 17) * 0.02; near('cone', 0.05, 0.12, 0, f, f * 2.6, f, K.stop, 2); near('cone', 0.05, 0.12, 0, f * 0.55, f * 1.7, f * 0.55, K.gold, 2); }
    for (const u of [-0.29, 0.28]) { // zapory po obu stronach: droga zamknięta
      for (const q of [-0.13, 0.13]) near('box', u, 0, q, 0.025, 0.14, 0.025, TONE.steel);
      for (let k = 0; k < 5; k++) near('box', u, 0.1, -0.16 + k * 0.08, 0.03, 0.06, 0.08, k % 2 ? K.white : K.stop);
    }
    if (n.phase === 'work') { // pachołki i ekipa przy pracy
      for (const [u, q] of [[-0.38, 0.2], [0.38, 0.2], [-0.38, -0.1], [0.38, -0.1]]) { near('cone', u, 0, q, 0.045, 0.13, 0.045, TONE.vest); near('cyl', u, 0.045, q, 0.032, 0.025, 0.032, K.white); }
      for (let k = 0; k < 1 + sev; k++) { const u = -0.2 + k * 0.17, q = k % 2 ? 0.24 : -0.2, hop = Math.abs(Math.sin(clock * 6 + k * 1.7)) * 0.03; near('cyl', u, hop, q, 0.028, 0.09, 0.028, K.deck); near('cyl', u, 0.07 + hop, q, 0.036, 0.07, 0.036, TONE.vest); near('ball', u, 0.17 + hop, q, 0.032, 0.032, 0.032, TONE.skin); near('cyl', u, 0.18 + hop, q, 0.034, 0.025, 0.034, TONE.yellow); }
    }
    const h = y + 1.05 + Math.sin(clock * 4) * 0.08, m = 0.13 + sev * 0.035, col = [0, K.gold, TONE.vest, K.stop][sev]; // znacznik widoczny z daleka
    add('cone', x, h, z, m, m * 1.9, m, col, 0, Math.PI, 2); add('ball', x, h + 0.13, z, m * 0.55, m * 0.55, m * 0.55, col, 0, 0, 2);
  }
  if (!n.path) return;
  const back = n.phase === 'back', path = back ? [...n.path].reverse() : n.path, lens = path.slice(1).map((c, k) => g.hw[path[k]] === c ? span(path[k], c) : 1), total = lens.reduce((q, l) => q + l, 0);
  for (const c of n.crew) {
    if (c.pos <= 0.35) continue; // jeszcze w garażu
    let t = back ? total - c.pos : c.pos, k = 0;
    while (k < lens.length - 1 && t > lens[k]) t -= lens[k++];
    const p = spot({ path }, k, t), [cy, pit] = roadY(path[k], path[k + 1], t), side = back ? 0 : -0.09; // na sygnale środkiem jezdni
    crewBody(local(p[0] - p[3] * side, cy + 0.004, p[1] + p[2] * side, Math.atan2(p[3], p[2]), pit), c.kind, n.phase === 'work');
  }
}
function sceneCar(a) {
  if (a.state === 'crash') return;
  if (a.state !== 'walk') { [a.x, a.y] = P[a.state === 'idle' || !a.carry && a.state === 'exit' ? a.depot.cell : a.target.cell]; return; }
  const i = a.path[a.i], j = a.path[a.i + 1], w = a.path[a.i + 2], high = g.hw[i] === j, hid = !shown(i), len = high ? span(i, j) : 1;
  let p = spot(a, a.i, a.t);
  const bend = (k, l, t) => { // łagodny zakręt między odcinkami k i k + 1
    if (g.sameRing(a.path[k], a.path[k + 1]) && g.sameRing(a.path[k + 1], a.path[k + 2])) return;
    const s = spot(a, k, l - 0.3), e = spot(a, k + 1, 0.3), q = 1 - t, h = 0.2;
    const c = [[s[0], s[1]], [s[0] + s[2] * h, s[1] + s[3] * h], [e[0] - e[2] * h, e[1] - e[3] * h], [e[0], e[1]]];
    const f = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t], d = [q * q, 2 * q * t, t * t], o = [0, 0, 0, 0];
    for (let n = 0; n < 4; n++) { o[0] += c[n][0] * f[n]; o[1] += c[n][1] * f[n]; if (n < 3) { o[2] += (c[n + 1][0] - c[n][0]) * d[n]; o[3] += (c[n + 1][1] - c[n][1]) * d[n]; } }
    p = o;
  };
  if (a.t > len - 0.3 && w !== undefined) bend(a.i, len, (a.t - len + 0.3) / 0.6);
  else if (a.t < 0.3 && a.i) { const o = a.path[a.i - 1]; bend(a.i - 1, g.hw[o] === i ? span(o, i) : 1, (a.t + 0.3) / 0.6); }
  const [y, pitch] = roadY(i, j, a.t);
  a.x = p[0]; a.y = p[1];
  if (!hid) carBody(local(p[0], y, p[1], Math.atan2(p[3], p[2]), pitch), COLORS[a.depot.color], DARK[a.depot.color], a.carry);
}

// ---------- efekty i nakładka ----------
function handleEvents() {
  for (const e of g.events) {
    const [x, y] = e.cell !== undefined ? (g.bld[e.cell] ? center(g.bld[e.cell]) : P[e.cell]) : [e.x, e.y], c = e.color || 0;
    if (e.type === 'score') { fx.push({ x, y, color: COLORS[c], text: '+1', t: 0, life: 0.9 }); if (playing) tone(NOTES[c], 0.22, 0.05); }
    if (e.type === 'depot' || e.type === 'store') {
      if (g.time > 0) fx.push({ x, y, color: COLORS[c], r: 1.6, t: 0, life: 1.1 });
      if (playing && g.time > 0) tone(e.type === 'store' ? 196 : 262, 0.3, 0.07, 'sine', 1.5);
    }
    if (e.type === 'incident' && playing) {
      const I = INCIDENTS[e.kind];
      say(`${I.name}${e.count > 2 ? ` (${e.count} aut)` : ''}: droga zamknięta. ${['', 'Jedzie pomoc drogowa.', 'Służby są w drodze.', 'Jadą patrol, straż i dźwig!'][I.sev]}`); msgT = 5;
      tone(620, 0.22, 0.05, 'triangle', 0.75); setTimeout(() => tone(620, 0.3, 0.05, 'triangle', 0.75), 260);
      fx.push({ x, y, color: I.sev === 3 ? K.red : TONE.vest, r: 1 + I.sev * 0.5, t: 0, life: 1 });
    }
    if (e.type === 'cleared' && playing) { say(`${INCIDENTS[e.kind].name}: posprzątane, można jechać.`); tone(440, 0.2, 0.05, 'sine', 1.5); }
    if (e.type === 'puff') fx.push({ x, y, color: COLORS[c], r: 0.5, t: 0, life: 0.5 });
    if (e.type === 'over') { fx.push({ x, y, color: K.red, r: 6, t: 0, life: 1.6 }); tone(220, 1.2, 0.12, 'sawtooth', 0.3); endAt = 1.8; }
  }
  g.events.length = 0;
}
function signs() { // zegary przepełnienia i napisy +1, zawsze zwrócone do kamery
  if (!playing) return;
  const at = (o, a, b) => [0, 1, 2].map(k => o[k] + cam.r[k] * a + cam.u[k] * b);
  for (const m of g.stores) if (m.rot > 0) { // wianek lampek zapala się na czerwono
    const x = m.cells.reduce((q, c) => q + P[c][0], 0) / m.cells.length, o = [x, 2.05, center(m)[1] - 0.3], n = 14;
    for (let k = 0; k < n; k++) {
      const b = Math.PI / 2 - k / n * TAU, on = k / n < m.rot, q = at(o, Math.cos(b) * 0.36, Math.sin(b) * 0.36), z = on ? 0.085 : 0.06;
      add('ball', ...q, z, z, z, on ? K.red : K.white, 0, 0, 2);
    }
    const z = 0.13 + Math.sin(clock * 6) * 0.03 * m.rot; add('ball', ...o, z, z, z, K.red, 0, 0, 2);
  }
  for (const f of fx) if (f.text) {
    const k = f.t / f.life, o = [f.x, 0.85 + k * 0.8, f.y], a = -(1 - k * k), y = -yaw;
    const bar = (u, v, w, h) => { const q = at(o, u, v - h / 2); add('box', ...q, w, h, 0.05, f.color, y, 0, a); };
    bar(-0.13, 0, 0.24, 0.07); bar(-0.13, 0, 0.07, 0.24); bar(0.12, 0, 0.08, 0.32); bar(0.07, 0.1, 0.06, 0.07);
  }
}
function draw(dt) {
  for (const n of g.depots) sceneDepot(n);
  for (const m of g.stores) sceneStore(m);
  for (let i = 0; i < N; i++) if (g.hw[i] > i) sceneHighway(P[i], P[g.hw[i]]);
  for (const a of g.cars) sceneCar(a);
  for (const n of g.incidents) sceneIncident(n);
  if (playing && hover >= 0 && !g.over) {
    if (drag && drag.high !== undefined) {
      const l = span(drag.high, hover), ok = l >= HW_MIN && l <= HW_MAX && !g.bld[hover] && !g.bld[drag.high];
      if (hover !== drag.high) sceneHighway(P[drag.high], P[hover], ok ? 0.65 : 0.25);
    } else if (tool === 'round' && !drag && g.active(hover) && g.ring[hover] < 0) { const [x, z] = P[corner()]; sceneRound(x + 0.5, z + 0.5, 0, 0.6); }
    else if (g.active(hover)) {
      const bad = drag ? drag.erase : tool === 'erase';
      add('box', P[hover][0], 0.06, P[hover][1], 0.94, 0.02, 0.94, bad ? K.red : K.white, 0, 0, 0.4);
    }
  }
  fx = fx.filter(f => (f.t += dt) < f.life);
  for (const f of fx) if (!f.text) { const k = f.t / f.life, r = 0.2 + f.r * k; add('thin', f.x, 0.07, f.y, r, 0.02, r, f.color, 0, 0, 0.9 * (1 - k)); }
  R3.cast(false); sceneRoads(); sceneGround(); R3.cast(true); // na końcu, bo zasłonięte fragmenty nie są wtedy liczone
  signs();
  LOOK.time = clock % 3600; R3.render(cam, LOOK, [15, 0, 9], Math.hypot(g.hx, g.hy) + 3);
}

let prev = performance.now(), acc = 0;
function frame(now) {
  tune((now - prev) / 1000);
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now; clock += dt;
  if (playing && !paused && !g.over && !g.offer) {
    acc += dt * (fast ? 2 : 1);
    while (acc >= 1 / 60) { g.step(1 / 60); acc -= 1 / 60; }
    if (g.offer) showGift();
    if (g.offer || g.over || (saveT -= dt) <= 0) saveNow();
  }
  if (endAt > 0 && playing && (endAt -= dt) <= 0) showEnd();
  if (msgT > 0 && (msgT -= dt) <= 0) $('msg').classList.remove('on');
  handleEvents(); camera(dt); draw(dt); if (playing) hud();
  requestAnimationFrame(frame);
}
resize(); showMenu(); requestAnimationFrame(frame);
window.autoGame = { get g() { return g; }, start, sharp(q) { rest = 1e9; setQuality(q); }, get yaw() { return yaw; }, get cam() { return cam; }, toScreen: (x, z) => { const [u, v] = toScreen(x, 0, z); return [u, v + TOP]; } }; // podgląd do testów
})();
