// Auto: logika gry (bez rysowania). Działa w przeglądarce i w Node.
(function (root) {
'use strict';

const COLS = 31, ROWS = 19, N = COLS * ROWS;
const GROUND = 0, WATER = 1, STONE = 2;
const DAY = 50;            // długość dnia w sekundach
const GAP = 0.36;          // odstęp między autami (w długościach krawędzi)
const SPEED = 1.5;         // krawędzie na sekundę na nowej drodze
const ONEWAY = 1.3;        // o ile szybciej jedzie się drogą jednokierunkową
const HIGHWAY = 2.4;       // o ile szybciej jedzie się autostradą
const HW_MIN = 3, HW_MAX = 12; // długość autostrady w polach
const LIGHT = 1, ROUND = 2; // urządzenia na skrzyżowaniach
const CAR_RATE = 0.05;     // ile paczek na sekundę dowozi średnio jedno auto
const ROT_TIME = 40;       // ile sekund przepełniona fabryka wytrzyma
const COLOR_DAYS = [1, 2, 4, 6, 9];

const MAPS = [
  { id: 'rownina', name: 'Równina', desc: 'Kilka stawów i dużo miejsca. Dobra na początek.', bridge: 3 },
  { id: 'kanal', name: 'Kanał', desc: 'Woda dzieli miasto, a lądem są tylko wąskie przejścia. Mosty skracają drogę.', bridge: 5 },
  { id: 'kamieniolom', name: 'Kamieniołom', desc: 'Ciasne przejazdy między skałami.', bridge: 2 },
];

const GIFTS = {
  bridge: { name: 'Mosty', desc: '3 pola mostu nad wodą' },
  light: { name: 'Światła', desc: '2 sygnalizacje: przepuszczają na zmianę całe kolumny aut' },
  round: { name: 'Ronda', desc: '2 ronda 2×2: auta krążą bez zatrzymywania i ustępują tylko przy wjeździe' },
  high: { name: 'Autostrada', desc: 'Szybki przejazd nad wszystkim, do 12 pól długości' },
  car: { name: 'Kierowcy', desc: 'Jedno auto więcej w każdym garażu' },
  cap: { name: 'Większe rampy', desc: 'Każda fabryka mieści o 2 paczki więcej' },
  road: { name: 'Asfalt', desc: 'Dodatkowe 14 pól drogi' },
};

// zdarzenia drogowe: sev = powaga, work = sekundy pracy ekipy; każde zamyka drogę w obu kierunkach,
// tow = auta wracają na lawecie (paczka wraca do fabryki), w = jak często, day = od którego dnia
const INCIDENTS = {
  paliwo: { name: 'Brak paliwa', sev: 1, work: 4, w: 3, day: 2, crew: ['laweta'] },
  opona: { name: 'Pęknięta opona', sev: 1, work: 5, w: 4, day: 2, crew: ['laweta'] },
  paczki: { name: 'Rozsypane paczki', sev: 1, work: 6, w: 3, day: 2, crew: ['patrol'] },
  silnik: { name: 'Przegrzany silnik', sev: 1, work: 7, w: 3, day: 3, crew: ['laweta'], tow: true },
  olej: { name: 'Plama oleju', sev: 2, work: 8, w: 2, day: 3, crew: ['straz'], empty: true },
  stluczka: { name: 'Stłuczka', sev: 2, work: 9, w: 3, day: 4, crew: ['patrol', 'laweta'], min: 2, max: 2, tow: true },
  dachowanie: { name: 'Dachowanie', sev: 2, work: 11, w: 2, day: 5, crew: ['straz', 'laweta'], tow: true },
  karambol: { name: 'Karambol', sev: 3, work: 16, w: 2, day: 6, crew: ['patrol', 'straz', 'dzwig'], min: 3, max: 6, tow: true },
};

function rng(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// siatka kwadratów; kierunki: E N W S
const NB = [];
for (let i = 0; i < N; i++) {
  const c = i % COLS, r = (i / COLS) | 0;
  NB.push([[1, 0], [0, -1], [-1, 0], [0, 1]].map(([dc, dr]) => {
    const x = c + dc, y = r + dr;
    return x < 0 || y < 0 || x >= COLS || y >= ROWS ? -1 : y * COLS + x;
  }));
}
const opp = d => (d + 2) % 4;
const dirTo = (a, b) => NB[a].indexOf(b);
const pos = i => [i % COLS, (i / COLS) | 0];
function dist(a, b) {
  const [ac, ar] = pos(a), [bc, br] = pos(b);
  return Math.abs(ac - bc) + Math.abs(ar - br);
}
const span = (a, b) => { const [x, y] = pos(a), [u, v] = pos(b); return Math.hypot(x - u, y - v); };
// pola ronda w kolejności jazdy, przeciwnie do wskazówek zegara
const ringCells = a => [a, a + COLS, a + COLS + 1, a + 1];
const distTo = (b, c) => Math.min(...b.cells.map(i => dist(i, c)));

class Game {
  constructor(mapIndex, seed) {
    this.map = MAPS[mapIndex];
    this.rand = rng(seed);
    this.terrain = new Uint8Array(N);
    this.road = new Uint8Array(N);
    this.edges = new Uint8Array(N);
    this.block = new Uint8Array(N); // bit d: z tego pola nie wolno wyjechać w kierunku d
    this.node = new Uint8Array(N);  // światła albo rondo
    this.ring = new Int16Array(N).fill(-1); // lewy górny róg ronda, do którego należy pole
    this.hw = new Int16Array(N).fill(-1); // drugi koniec autostrady
    this.axis = new Uint8Array(N); this.axisT = new Float32Array(N); this.used = new Float32Array(N); this.ask = new Uint8Array(N);
    this.heat = new Float32Array(N);
    this.lock = Array.from({ length: N }, () => []); // auta na skrzyżowaniu
    this.bld = new Array(N).fill(null);
    this.lanes = new Map();
    this.depots = []; this.stores = []; this.cars = [];
    this.inv = { road: 26, bridge: this.map.bridge, light: 1, round: 1, high: 1 };
    this.carsPer = 2; this.cap = 6;
    this.time = 0; this.day = 1; this.score = 0;
    this.hx = 6; this.hy = 4;
    this.over = false; this.offer = null; this.overAt = -1;
    this.events = []; this.incidents = []; this.incT = 30;
    this.spawnT = 6; this.storeT = 40; this.dispT = 0;
    for (let tries = 0; tries < 60; tries++) { // losuj, aż start będzie uczciwy
      this.terrain.fill(GROUND); this.bld.fill(null);
      this.depots.length = this.stores.length = this.cars.length = this.events.length = 0;
      this.makeMap();
      if (this.spawnStore(0) && this.spawnDepot(0) && this.spawnDepot(0) && this.fairStart()) break;
    }
  }

  makeMap() {
    const R = this.rand, T = this.terrain;
    const blob = (i, size, type) => {
      let cur = i;
      for (let k = 0; k < size; k++) {
        if (cur >= 0) T[cur] = type;
        const n = NB[cur][(R() * 4) | 0];
        if (n >= 0) cur = n;
      }
    };
    const any = () => (R() * N) | 0;
    if (this.map.id === 'rownina') {
      for (let k = 0; k < 9; k++) blob(any(), 7, WATER);
      for (let k = 0; k < 7; k++) blob(any(), 2, STONE);
    } else if (this.map.id === 'kanal') {
      let c = 13 + R() * 4, v = 0;
      for (let r = 0; r < ROWS; r++) {
        v = v * 0.6 + (R() - 0.5) * 1.8; c = Math.max(9, Math.min(21, c + v));
        const w = R() < 0.35 ? 1 : 0;
        for (let k = -1; k <= w; k++) T[r * COLS + Math.round(c) + k] = WATER;
      }
      for (let k = 0; k < 4; k++) blob(any(), 5, WATER);
      for (let k = 0; k < 6; k++) blob(any(), 2, STONE);
    } else {
      for (let k = 0; k < 30; k++) blob(any(), 5, STONE);
      for (let k = 0; k < 4; k++) blob(any(), 6, WATER);
    }
    this.connectLand();
    this.findReach();
  }

  fairStart() { // oba garaże dojadą do fabryki lądem i niedaleko
    const D = new Map(this.stores[0].gates.map(g => [NB[g.cell][g.dir], 1])), q = [...D.keys()];
    for (let h = 0; h < q.length; h++) for (const n of NB[q[h]]) {
      if (n < 0 || D.has(n) || !this.active(n) || this.terrain[n] !== GROUND) continue;
      D.set(n, D.get(q[h]) + 1);
      if (!this.bld[n]) q.push(n);
    }
    return this.depots.every(d => D.has(d.cell) && D.get(d.cell) <= 12);
  }

  // spójne obszary lądu w odsłoniętej części mapy, od największego
  lands() {
    const seen = new Uint8Array(N), out = [];
    const ok = i => i >= 0 && !seen[i] && this.terrain[i] === GROUND && this.active(i);
    for (let s = 0; s < N; s++) if (ok(s)) {
      const q = [s]; seen[s] = 1;
      for (let h = 0; h < q.length; h++) for (const n of NB[q[h]]) if (ok(n)) { seen[n] = 1; q.push(n); }
      out.push(q);
    }
    return out.sort((a, b) => b.length - a.length);
  }
  isBridge(i) { return i >= 0 && this.terrain[i] === WATER && !!this.road[i] && this.active(i); }
  // budynki stają na największym lądzie oraz tam, dokąd gracz doprowadził most
  findReach() {
    this.reach = new Uint8Array(N);
    const q = [...(this.lands()[0] || [])];
    for (const i of q) this.reach[i] = 1;
    for (let h = 0; h < q.length; h++) for (const n of NB[q[h]])
      if (n >= 0 && !this.reach[n] && (this.isBridge(n) || this.active(n) && this.terrain[n] === GROUND)) { this.reach[n] = 1; q.push(n); }
  }
  // przebija przejścia przez skały i wodę tak, by ląd był spójny każdego dnia gry
  connectLand() {
    const { hx, hy } = this;
    for (let day = 1; day <= 12; day++) {
      this.setView(day);
      for (;;) {
        const [main, next] = this.lands();
        if (!next || next.length < 6) break; // drobne skrawki pomijamy, nic tam nie stanie
        const goal = new Set(next), D = new Float32Array(N).fill(Infinity), P = new Int16Array(N).fill(-1);
        const q = [...main]; for (const c of main) D[c] = 0;
        let end = -1;
        while (q.length) { // przeszukiwanie 0-1: skała lub woda kosztuje 1
          const u = q.shift();
          if (goal.has(u)) { end = u; break; }
          for (const v of NB[u]) {
            if (!this.active(v)) continue;
            const w = this.terrain[v] === GROUND ? 0 : 1;
            if (D[u] + w < D[v]) { D[v] = D[u] + w; P[v] = u; if (w) q.push(v); else q.unshift(v); }
          }
        }
        for (let c = end; c >= 0; c = P[c]) this.terrain[c] = GROUND;
      }
    }
    this.hx = hx; this.hy = hy;
  }
  setView(day) { this.hx = Math.min(15, 5 + day); this.hy = Math.min(9, 4 + Math.floor((day - 1) * 0.6)); }
  // czy po postawieniu budynku wolny ląd nadal łączy wszystkie garaże i bramy
  keepsAccess(cells, gates) {
    const taken = new Set(cells), start = this.hub(gates);
    if (!this.freeLand(start) || taken.has(start)) return false;
    const land = this.walk(start, taken, false), both = this.walk(start, taken, true), before = this.access;
    if (!this.touches({ cells, gates }, both)) return false;
    // kto miał drogę lądem, nadal ją ma, nawet gdy gracz zbuduje most, a potem go usunie
    return [...this.depots, ...this.stores].every(b => (!this.touches(b, before.land) || this.touches(b, land)) && (!this.touches(b, before.both) || this.touches(b, both)));
  }
  hub(gates) { const g = (this.stores.length ? this.stores[0].gates : gates)[0]; return NB[g.cell][g.dir]; }
  touches(b, seen) { return b.gates ? b.gates.every(g => seen.has(NB[g.cell][g.dir])) : b.cells.some(c => NB[c].some(n => seen.has(n))); }
  walk(start, taken, bridges) { // wolne pola, na które można dojść od start
    const seen = new Set([start]), q = [start];
    for (let h = 0; h < q.length; h++) for (const n of NB[q[h]])
      if (!seen.has(n) && !taken.has(n) && (this.freeLand(n) || bridges && this.isBridge(n))) { seen.add(n); q.push(n); }
    return seen;
  }

  active(i) {
    if (i < 0) return false;
    return Math.abs(i % COLS - 15) <= this.hx && Math.abs(((i / COLS) | 0) - 9) <= this.hy;
  }

  // ---------- budowanie ----------
  need(i) { // czego brakuje, by pole mogło należeć do drogi: null = wszystko gra
    if (!this.active(i)) return 'poza';
    if (this.bld[i] || this.road[i]) return null;
    if (this.terrain[i] === STONE) return 'kamień';
    return this.terrain[i] === WATER ? 'bridge' : 'road';
  }
  // fabryka ma wjazd tylko przez bramę
  gateOk(a, b) {
    const ok = (x, y) => !this.bld[x] || !this.bld[x].gates || this.bld[x].gates.some(k => k.cell === x && NB[x][k.dir] === y);
    return ok(a, b) && ok(b, a);
  }
  addHighway(a, b) {
    if (a === b || this.bld[a] || this.bld[b]) return 'koniec';
    const l = span(a, b);
    if (l < HW_MIN || l > HW_MAX) return 'długość';
    if (this.hw[a] >= 0 || this.hw[b] >= 0 || this.ring[a] >= 0 || this.ring[b] >= 0) return 'zajęte';
    if (!this.inv.high) return 'high';
    const cost = { road: 0, bridge: 0 };
    for (const i of [a, b]) { const n = this.need(i); if (n === null) continue; if (!(n in cost)) return n; cost[n]++; }
    for (const k in cost) if (cost[k] > this.inv[k]) return k;
    for (const k in cost) this.inv[k] -= cost[k];
    this.inv.high--; this.road[a] = this.road[b] = 1; this.hw[a] = b; this.hw[b] = a;
    return true;
  }
  link(a, b) { // zwraca true albo powód niepowodzenia
    const d = dirTo(a, b);
    if (d < 0) return 'daleko';
    if (this.edges[a] >> d & 1) return true;
    const A = this.bld[a], B = this.bld[b];
    if (A && B && A.kind === B.kind) return 'budynki';
    if (!this.gateOk(a, b)) return 'brama';
    const cost = { road: 0, bridge: 0 };
    for (const i of [a, b]) {
      const n = this.need(i);
      if (n === null) continue;
      if (!(n in cost)) return n;
      cost[n]++;
    }
    if (cost.bridge > this.inv.bridge) return 'bridge';
    if (cost.road > this.inv.road) return 'road';
    this.inv.bridge -= cost.bridge; this.inv.road -= cost.road;
    for (const i of [a, b]) if (!this.bld[i] && !this.road[i]) { this.road[i] = 1; this.heat[i] = 0; }
    this.edges[a] |= 1 << d; this.edges[b] |= 1 << opp(d);
    return true;
  }
  // droga jednokierunkowa z a do b (buduje ją, jeśli trzeba); wjazd do budynku zawsze jest dwukierunkowy
  setOneWay(a, b) {
    const r = this.link(a, b);
    if (r !== true) return r;
    if (this.bld[a] || this.bld[b] || this.sameRing(a, b)) return true;
    this.block[a] &= ~(1 << dirTo(a, b)); this.block[b] |= 1 << dirTo(b, a);
    this.reroute();
    return true;
  }
  setTwoWay(a, b) {
    const r = this.link(a, b);
    if (r === true && !this.sameRing(a, b)) { this.block[a] &= ~(1 << dirTo(a, b)); this.block[b] &= ~(1 << dirTo(b, a)); }
    return r;
  }
  has(a, b) { return this.hw[a] === b || !!(this.edges[a] >> dirTo(a, b) & 1 && dirTo(a, b) >= 0); }
  open(a, b) { if (this.hw[a] === b) return true; const d = dirTo(a, b); return !!(this.edges[a] >> d & 1) && !(this.block[a] >> d & 1); }
  oneWay(a, b) { return this.open(a, b) && !this.open(b, a); }
  // garaż, z którego da się tylko dojechać albo tylko wrócić
  noReturn() {
    return this.depots.some(n => {
      const to = this.flood(n.cell).D, from = this.flood(n.cell, true).D;
      const same = this.stores.filter(m => m.color === n.color);
      const can = (D, m) => m.cells.some(c => D[c] < Infinity);
      return same.some(m => can(to, m) || can(from, m)) && !same.some(m => can(to, m) && can(from, m));
    });
  }
  erase(i) {
    if (!this.road[i] || (this.ring[i] >= 0 ? ringCells(this.ring[i]) : [i]).some(c => this.closed(c))) return false; // z wypadkiem nie da się usunąć
    const round = this.ring[i] >= 0, own = round ? ringCells(this.ring[i]) : [i], touched = [...own], far = this.hw[i];
    if (far >= 0) { this.hw[i] = this.hw[far] = -1; this.inv.high++; touched.push(far); }
    for (const c of own) {
      for (let d = 0; d < 4; d++) if (this.edges[c] >> d & 1) {
        const n = NB[c][d]; this.edges[n] &= ~(1 << opp(d)); this.block[n] &= ~(1 << opp(d)); touched.push(n);
      }
      this.edges[c] = 0; this.block[c] = 0;
      if (round) { this.ring[c] = -1; this.node[c] = 0; this.road[c] = 0; this.heat[c] = 0; }
    }
    if (round) this.inv.round++; // rondo znika w całości i wraca do puli
    for (const j of touched) if (this.road[j] && !this.edges[j] && this.hw[j] < 0) this.refund(j);
    this.reroute();
    return true;
  }
  sameRing(a, b) { return this.ring[a] >= 0 && this.ring[a] === this.ring[b]; }
  // rondo 2 x 2 z lewym górnym rogiem w a; drogi pod nim wracają do puli, a wloty zostają
  addRound(a) {
    const cells = a >= 0 && a % COLS < COLS - 1 && a < N - COLS ? ringCells(a) : [];
    if (!cells.length || cells.some(c => !this.active(c) || this.terrain[c] !== GROUND || this.bld[c] || this.hw[c] >= 0 || this.ring[c] >= 0 || this.closed(c))) return 'rondo';
    if (!this.inv.round) return 'round';
    this.inv.round--;
    for (const c of cells) {
      if (this.road[c]) this.inv.road++;
      this.dropNode(c); this.road[c] = 1; this.node[c] = ROUND; this.ring[c] = a;
    }
    cells.forEach((c, k) => { // ruch przeciwnie do wskazówek zegara
      const n = cells[(k + 1) % 4], d = dirTo(c, n), e = dirTo(n, c);
      this.edges[c] |= 1 << d; this.edges[n] |= 1 << e;
      this.block[c] &= ~(1 << d); this.block[n] |= 1 << e;
    });
    this.reroute();
    return true;
  }
  refund(i) {
    this.road[i] = 0; this.heat[i] = 0; this.lock[i] = [];
    this.inv[this.terrain[i] === WATER ? 'bridge' : 'road']++;
    this.dropNode(i);
  }
  dropNode(i) { if (this.node[i] === LIGHT) { this.inv.light++; this.node[i] = 0; } }
  toggleLight(i) { // zwraca true albo powód
    if (!this.road[i] || this.ring[i] >= 0 || this.degree(i) < 3 && !this.node[i]) return 'skrzyżowanie';
    if (this.node[i]) { this.dropNode(i); return true; }
    if (!this.inv.light) return 'light';
    this.inv.light--; this.node[i] = LIGHT;
    return true;
  }
  degree(i) { let m = this.edges[i], k = this.hw[i] >= 0 ? 1 : 0; while (m) { k += m & 1; m >>= 1; } return k; }
  // czy jadąc z u trzeba uważać przed v: na rondzie tylko przy wjeździe
  stops(u, v) { return this.ring[v] >= 0 ? !this.sameRing(u, v) : this.degree(v) >= 3; }
  yields(v) { // wjazd na rondo w polu v: pierwszeństwo mają auta, które już krążą
    if (this.lock[v].length) return false;
    const cells = ringCells(this.ring[v]), k = cells.indexOf(v), before = cells[(k + 3) % 4];
    const inRing = cells.reduce((n, c, j) => n + this.lane(c, cells[(j + 1) % 4]).length, 0);
    return inRing < 6 && !this.lane(before, v).some(a => a.t > 0.25 && this.sameRing(v, a.path[a.i + 2]));
  }
  axisOf(u, v) { const [a, b] = pos(u), [c, d] = pos(v); return Math.abs(a - c) >= Math.abs(b - d) ? 0 : 1; }
  canEnter(u, v) { // czy auto z u może wjechać na skrzyżowanie v
    if (this.ring[v] >= 0) return this.yields(v);
    if (this.node[v] !== LIGHT) return !this.lock[v].length;
    const x = this.axisOf(u, v);
    if (x === this.axis[v] && this.axisT[v] > 0.4) { this.used[v] = this.time; return true; }
    this.ask[v] |= 1 << x;
    return false;
  }
  lights(dt) { // zmiana, gdy ktoś czeka, a zielone trwa długo albo nikt z niego nie korzysta
    for (let i = 0; i < N; i++) if (this.node[i] === LIGHT) {
      this.axisT[i] += dt;
      const other = this.ask[i] >> (1 - this.axis[i]) & 1;
      if (other && (this.axisT[i] > 4 || this.axisT[i] > 1 && this.time - this.used[i] > 0.7)) { this.axis[i] ^= 1; this.axisT[i] = 0; }
      this.ask[i] = 0;
    }
  }

  // ---------- trasy ----------
  // najszybsze trasy DO src (albo Z src, gdy out); budynki są tylko końcami
  flood(src, out = false) {
    const D = new Float32Array(N).fill(Infinity), P = new Int16Array(N).fill(-1);
    const own = this.bld[src] ? this.bld[src].cells : [src], open = [...own];
    for (const c of own) D[c] = 0;
    while (open.length) {
      let k = 0;
      for (let j = 1; j < open.length; j++) if (D[open[j]] < D[open[k]]) k = j;
      const u = open[k]; open[k] = open[open.length - 1]; open.pop();
      if (this.bld[u] && !own.includes(u)) continue;
      for (let d = 0; d < 5; d++) if (d === 4 ? this.hw[u] >= 0 : this.edges[u] >> d & 1) {
        const v = d === 4 ? this.hw[u] : NB[u][d];
        if (!(out ? this.open(u, v) : this.open(v, u))) continue;
        const step = d === 4 ? span(u, v) / HIGHWAY : 1 / (1 + this.heat[v] * 0.8) / (!this.sameRing(u, v) && (this.oneWay(u, v) || this.oneWay(v, u)) ? ONEWAY : 1);
        const bar = this.incidents.length ? (out ? this.barrier(u, v, -1) : this.barrier(v, u, -1)) < 99 : false;
        const w = D[u] + step + (bar ? 9 : 0) + (this.stops(u, v) ? [0.5, 0.35, 0.15][this.node[v]] : 0);
        if (w < D[v] - 1e-6) { if (D[v] === Infinity) open.push(v); D[v] = w; P[v] = u; }
      }
    }
    return { D, P };
  }
  route(a, b) {
    const { D, P } = this.flood(b);
    if (this.bld[a]) for (const c of this.bld[a].cells) if (D[c] < D[a]) a = c; // najlepszy wyjazd
    return D[a] === Infinity ? null : this.trace(P, a);
  }
  trace(P, a) { const p = [a]; while (P[a] >= 0) p.push(a = P[a]); return p; }
  reroute() {
    for (const n of [...this.incidents]) if (n.crew.length && n.path.some((c, k) => k && !this.has(n.path[k - 1], c))) { // ekipie zniknęła droga
      n.crew = [];
      if (n.phase === 'back') this.incidents.splice(this.incidents.indexOf(n), 1); else { n.phase = 'call'; n.timer = 0.5; }
    }
    for (const a of this.cars) {
      if (a.state !== 'walk' && !(a.state === 'exit' && a.path)) continue;
      let ok = true;
      for (let k = a.i; k < a.path.length - 1; k++)
        // zaczęty odcinek wolno dokończyć nawet po zmianie kierunku
        if (!(k === a.i && a.state === 'walk' ? this.has(a.path[k], a.path[k + 1]) : this.open(a.path[k], a.path[k + 1]))) { ok = false; break; }
      if (ok) continue;
      if (a.state === 'exit') { if (a.carry) a.path = null; else this.sendHome(a, false); continue; }
      const u = a.path[a.i], v = a.path[a.i + 1];
      const goal = a.path[a.path.length - 1];
      const rest = this.has(u, v) ? this.route(v, goal) : null;
      if (rest) { a.path = [u, ...rest]; a.i = 0; } else this.sendHome(a, true);
    }
  }
  sendHome(a, puff) { // droga zniknęła spod kół
    if (puff) this.events.push({ type: 'puff', x: a.x, y: a.y, color: a.depot.color });
    this.leaveLane(a); this.unlock(a);
    if (a.carry && a.target) a.target.parcels++;
    a.state = 'idle'; a.carry = false; a.target = null; a.path = null;
  }

  // ---------- ruch ----------
  lane(u, v) {
    const k = u * 5 + (this.hw[u] === v ? 4 : dirTo(u, v));
    let l = this.lanes.get(k);
    if (!l) this.lanes.set(k, l = []);
    return l;
  }
  tail(u, v) { const l = this.lane(u, v); return Math.min(l.length ? l[l.length - 1].t : 99, this.barrier(u, v, -1)); }

  // ---------- wypadki i służba drogowa ----------
  // najbliższa przeszkoda zamykająca pas u -> v za punktem t
  barrier(u, v, t) {
    let b = 99;
    for (const n of this.incidents) for (const o of n.obs) if (o.u === u && o.v === v && o.t > t && o.t < b) b = o.t;
    return b;
  }
  closed(i) { return this.incidents.some(n => n.obs.some(o => o.u === i || o.v === i)); }
  addIncident(kind, a) { // a: auto, od którego się zaczyna; false, gdy w tym miejscu się nie da
    const K = INCIDENTS[kind], ok = (c, lo, hi) => {
      if (c.state !== 'walk' || c.hold >= 0) return false;
      const u = c.path[c.i], v = c.path[c.i + 1], l = this.hw[u] === v ? span(u, v) : 1;
      return !this.bld[u] && !this.bld[v] && !this.sameRing(u, v) && c.t >= lo && c.t <= l - hi && !this.closed(u) && !this.closed(v);
    };
    if (!ok(a, 0.4, 0.28)) return false;
    const u = a.path[a.i], v = a.path[a.i + 1], t = a.t, len = this.hw[u] === v ? span(u, v) : 1;
    const at = c => { const [x, y] = pos(c.path[c.i]), [p, q] = pos(c.path[c.i + 1]), k = c.t / Math.hypot(p - x, q - y); return [x + (p - x) * k, y + (q - y) * k]; };
    const [ax, ay] = at(a), cars = K.empty ? [] : [a];
    if (K.max) {
      const near = this.cars.filter(c => c !== a && ok(c, 0.3, 0.1) && (this.hw[c.path[c.i]] !== c.path[c.i + 1] || c.path[c.i] === u && c.path[c.i + 1] === v))
        .map(c => { const [x, y] = at(c); return [Math.hypot(x - ax, y - ay), c]; }).filter(x => x[0] < (K.sev === 3 ? 1.9 : 1.1)).sort((x, y) => x[0] - y[0]);
      cars.push(...near.slice(0, K.max - 1).map(x => x[1]));
      if (cars.length < K.min) return false;
    }
    const obs = [], shut = (u, v, t) => obs.push({ u, v, t }, { u: v, v: u, t: (this.hw[u] === v ? span(u, v) : 1) - t });
    shut(u, v, t);
    for (const c of cars) if (c !== a) shut(c.path[c.i], c.path[c.i + 1], c.t);
    for (const c of cars) { this.leaveLane(c); this.unlock(c); c.state = 'crash'; c.wait = 0; }
    this.incidents.push({ kind, u, v, t, len, cars, obs, phase: 'call', timer: 1.5, crew: [], path: null, goal: 0, tries: 0 });
    this.events.push({ type: 'incident', kind, count: cars.length, cell: u });
    this.detour();
    return true;
  }
  detour() { // auta, które mają objazd, z niego korzystają
    for (const a of this.cars) if (a.state === 'walk') {
      let hit = false;
      for (let k = a.i + 1; k < a.path.length - 1; k++) if (this.barrier(a.path[k], a.path[k + 1], -1) < 99) hit = true;
      if (!hit) continue;
      const p = this.route(a.path[a.i + 1], a.path[a.path.length - 1]);
      if (p && a.path[a.i] !== p[1]) { a.path = [a.path[a.i], ...p]; a.i = 0; }
    }
  }
  callCrew(n) { // ekipa rusza z najbliższego garażu; na sygnale może jechać pod prąd i omijać korek
    const D = new Map([[n.u, n.t], [n.v, n.len - n.t]]), P = new Map([[n.u, -1], [n.v, -1]]), open = [n.u, n.v], done = new Set();
    while (open.length) {
      let k = 0; for (let j = 1; j < open.length; j++) if (D.get(open[j]) < D.get(open[k])) k = j;
      const u = open.splice(k, 1)[0]; if (done.has(u)) continue; done.add(u);
      if (this.bld[u]) {
        if (this.bld[u].kind !== 'depot') continue;
        const path = [u]; while (P.get(path[path.length - 1]) >= 0) path.push(P.get(path[path.length - 1]));
        const end = path[path.length - 1]; path.push(end === n.u ? n.v : n.u);
        n.path = path; n.goal = D.get(u);
        n.crew = INCIDENTS[n.kind].crew.map((kind, k) => ({ kind, pos: -k * 0.55 }));
        return true;
      }
      for (let d = 0; d < 5; d++) {
        const v = d === 4 ? this.hw[u] : this.edges[u] >> d & 1 ? NB[u][d] : -1;
        if (v < 0 || done.has(v)) continue;
        const w = D.get(u) + (d === 4 ? span(u, v) : 1);
        if (!D.has(v) || w < D.get(v)) { D.set(v, w); P.set(v, u); open.push(v); }
      }
    }
    return false;
  }
  clearIncident(n) {
    const K = INCIDENTS[n.kind]; n.obs = [];
    for (const a of n.cars) {
      if (K.tow) { this.sendHome(a, false); continue; }
      a.state = 'walk'; a.lane = this.lane(a.path[a.i], a.path[a.i + 1]); // naprawione auto rusza dalej ze swojego miejsca
      let k = a.lane.findIndex(c => c.t < a.t); if (k < 0) k = a.lane.length;
      a.lane.splice(k, 0, a);
    }
    n.cars = [];
    this.reroute();
    this.events.push({ type: 'cleared', kind: n.kind, cell: n.u });
  }
  stepIncidents(dt) {
    for (const n of [...this.incidents]) {
      if (n.phase === 'call') {
        n.timer -= dt; if (n.timer > 0) continue;
        if (this.callCrew(n)) n.phase = 'go';
        else if (++n.tries > 8) { this.clearIncident(n); this.incidents.splice(this.incidents.indexOf(n), 1); } // brak dojazdu: kierowcy radzą sobie sami
        else n.timer = 2;
      } else if (n.phase === 'go') {
        let ready = true;
        n.crew.forEach((c, k) => { const stop = Math.max(0, n.goal - 0.42 - k * 0.45); c.pos = Math.min(stop, c.pos + dt * 2.3); if (c.pos < stop) ready = false; });
        if (ready) { n.phase = 'work'; n.timer = INCIDENTS[n.kind].work; }
      } else if (n.phase === 'work') {
        n.timer -= dt; if (n.timer <= 0) { n.phase = 'back'; this.clearIncident(n); }
      } else {
        for (const c of n.crew) c.pos -= dt * 1.9;
        n.crew = n.crew.filter(c => c.pos > 0);
        if (!n.crew.length) this.incidents.splice(this.incidents.indexOf(n), 1);
      }
    }
    if (this.day < 2) return;
    this.incT -= dt; if (this.incT > 0) return;
    this.incT = 3; // nieudana próba: spróbuj za chwilę
    if (this.incidents.filter(n => n.obs.length).length >= (this.day < 8 ? 1 : 2)) return;
    const kinds = Object.keys(INCIDENTS).filter(k => INCIDENTS[k].day <= this.day), cars = this.cars.filter(a => a.state === 'walk');
    let x = this.rand() * kinds.reduce((q, k) => q + INCIDENTS[k].w, 0), kind = kinds[0];
    for (const k of kinds) { x -= INCIDENTS[k].w; if (x <= 0) { kind = k; break; } }
    for (let k = 0; k < 40 && cars.length; k++) if (this.addIncident(kind, cars[(this.rand() * cars.length) | 0])) {
      this.incT = 28 + this.rand() * 34; return;
    }
  }

  leaveLane(a) {
    if (!a.lane) return;
    const k = a.lane.indexOf(a); if (k >= 0) a.lane.splice(k, 1);
    a.lane = null;
  }
  unlock(a) { if (a.hold >= 0) { const l = this.lock[a.hold], k = l.indexOf(a); if (k >= 0) l.splice(k, 1); a.hold = -1; } }

  moveCar(a, dt) {
    if (a.state === 'exit') {
      if (!a.path) {
        a.timer -= dt; if (a.timer > 0) return;
        a.timer = 0.5; a.path = this.route(a.target.cell, a.depot.cell); a.i = 0;
        if (!a.path) return;
      }
      if (this.tail(a.path[0], a.path[1]) < GAP) return;
      a.state = 'walk'; a.i = 0; a.t = 0; a.wait = 0;
      a.lane = this.lane(a.path[0], a.path[1]); a.lane.push(a);
    }
    if (a.state === 'dock') {
      a.timer -= dt; if (a.timer > 0) return;
      if (a.target.parcels > 0) {
        a.target.parcels--; a.carry = true;
        this.events.push({ type: 'pick', cell: a.target.cell });
      }
      a.state = 'exit'; a.path = null; a.timer = 0;
      return;
    }
    if (a.state !== 'walk') return;

    const u = a.path[a.i], v = a.path[a.i + 1], w = a.path[a.i + 2];
    const high = this.hw[u] === v, len = high ? span(u, v) : 1; // a.t to przejechana część odcinka, w polach
    const s = (this.heat[u] + this.heat[v]) / 2;
    const boost = high ? HIGHWAY : (1 + 0.8 * s) * (this.oneWay(u, v) && !this.sameRing(u, v) ? ONEWAY : 1);
    let nt = a.t + SPEED * boost * (a.hold >= 0 ? [0.6, 1, 0.85][this.node[a.hold]] : 1) * dt;
    const jam = this.incidents.some(n => n.obs.length); if (jam) a.wait = Math.min(a.wait, 3); // przy wypadku trzeba poczekać
    const force = a.wait > 6; // awaryjne rozładowanie zatoru
    const k = a.lane.indexOf(a);
    if (k > 0 && !force) nt = Math.min(nt, Math.max(a.t, a.lane[k - 1].t - GAP));
    const wall = this.incidents.length ? this.barrier(u, v, a.t) : 99;
    if (wall < 99) nt = Math.min(nt, Math.max(a.t, wall - 0.5)); // staje przed zaporą
    if (w !== undefined) {
      const stop = len - 0.28;
      if (this.stops(u, v) && nt > stop && a.hold !== v) {
        if (force || (this.canEnter(u, v) && this.tail(v, w) > 0.22 + GAP)) {
          this.unlock(a); this.lock[v].push(a); a.hold = v;
        } else nt = Math.max(a.t, Math.min(nt, stop));
      }
      if (nt >= len && !force && this.tail(v, w) < GAP) nt = Math.max(a.t, len - 0.001);
    }
    a.wait = nt - a.t < 1e-4 ? a.wait + dt : (force && nt < len ? a.wait : 0);
    a.t = nt;
    if (a.hold === u && a.t > 0.22) this.unlock(a);
    if (a.t < len) return;

    this.leaveLane(a);
    if (this.road[v]) this.heat[v] = Math.min(1, this.heat[v] + 0.05);
    if (w !== undefined) {
      a.i++; a.t = Math.min(a.t - len, 0.2);
      a.lane = this.lane(v, w); a.lane.push(a); a.wait = 0;
      return;
    }
    this.unlock(a);
    if (this.bld[v] === a.depot) {
      if (a.carry) {
        this.score++;
        this.events.push({ type: 'score', cell: v, color: a.depot.color });
      }
      a.state = 'idle'; a.carry = false; a.target = null; a.path = null;
    } else { a.state = 'dock'; a.timer = 0.45; }
  }

  dispatch() {
    const list = [...this.stores].sort((p, q) => q.rot - p.rot || q.parcels - p.parcels);
    for (const m of list) {
      let coming = 0;
      for (const a of this.cars) if (a.target === m && !a.carry && a.state !== 'idle') coming++;
      let want = m.parcels - coming;
      if (want <= 0 || !m.cells.some(c => this.edges[c])) continue;
      const { D, P } = this.flood(m.cell), back = this.flood(m.cell, true).D; // musi być też powrót
      while (want-- > 0) {
        let best = null;
        for (const a of this.cars)
          if (a.state === 'idle' && a.depot.color === m.color && back[a.depot.cell] < Infinity && D[a.depot.cell] < (best ? D[best.depot.cell] : Infinity)) best = a;
        if (!best) break;
        best.path = this.trace(P, best.depot.cell); best.i = 0; best.state = 'exit'; best.target = m;
      }
    }
  }

  // ---------- przybywanie budynków ----------
  // pola budynku w x h z lewym górnym rogiem w i; null, gdy się nie mieści
  footprint(i, w, h) {
    const c = i % COLS, r = (i / COLS) | 0, cells = [];
    if (c + w > COLS || r + h > ROWS) return null;
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      const X = c + x, Y = r + y;
      if (X < 0 || Y < 0 || X >= COLS || Y >= ROWS) continue;
      const k = Y * COLS + X;
      if (this.bld[k]) return null; // odstęp od innych budynków
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if (!this.active(k) || !this.reach[k] || this.terrain[k] !== GROUND || this.road[k]) return null;
      cells.push(k);
    }
    const free = new Set();
    for (const k of cells) for (const n of NB[k]) if (!cells.includes(n) && this.freeLand(n)) free.add(n);
    return free.size >= w + h ? cells : null;
  }
  freeLand(i) { return i >= 0 && this.active(i) && !!this.reach[i] && this.terrain[i] === GROUND && !this.bld[i]; }
  // możliwe układy bram: zwykła fabryka ma jedną, podwójna dwie po tej samej stronie
  gateSets(cells, w) {
    const all = w === 1 ? [] : w === 3
      ? [[[0, 1], [2, 1]], [[3, 3], [5, 3]]]
      : [[0, 1], [1, 1], [0, 2], [2, 2], [1, 0], [3, 0], [2, 3], [3, 3]].map(g => [g]);
    return all.map(set => set.map(([k, dir]) => ({ cell: cells[k], dir })))
      .filter(set => set.every(g => this.freeLand(NB[g.cell][g.dir])))
      .map(set => [this.rand(), set]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  place(w, h, score) {
    const found = [], none = new Set();
    this.findReach();
    this.access = { land: none, both: none };
    if (this.stores.length) { const s = this.hub(); this.access = { land: this.walk(s, none, false), both: this.walk(s, none, true) }; }
    const { land, both } = this.access, beyond = c => both.has(c) && !land.has(c); // teren otwarty dopiero przez most
    for (let k = 0; k < 400; k++) {
      const i = (this.rand() * N) | 0;
      if (!this.active(i)) continue;
      const cells = this.footprint(i, w, h);
      if (cells) found.push({ cells, s: score(i) + this.rand() * 3 + (cells.every(beyond) ? 4 : 0) });
    }
    found.sort((a, b) => b.s - a.s);
    for (const { cells } of found) {
      if (w === 1) { if (this.keepsAccess(cells, null)) return { cells }; continue; }
      const gates = this.gateSets(cells, w).find(g => this.keepsAccess(cells, g));
      if (gates) return { cells, gates };
    }
    return null;
  }
  addCar(depot) {
    const [x, y] = pos(depot.cell);
    this.cars.push({ depot, state: 'idle', target: null, path: null, i: 0, t: 0, timer: 0, wait: 0, hold: -1, lane: null, carry: false, x, y, a: 0 });
  }
  spawnDepot(color) {
    const same = this.depots.filter(n => n.color === color), sh = this.stores.filter(m => m.color === color);
    const spot = this.place(1, 1, c => {
      const dn = Math.min(9, ...same.map(n => dist(n.cell, c))), dm = Math.min(12, ...sh.map(m => distTo(m, c)));
      return (dn <= 3 ? 4 : 0) - Math.max(0, dm - 7) - (dm < 3 ? 5 : 0);
    });
    if (!spot) return false;
    const cells = spot.cells, i = cells[0];
    const n = { kind: 'depot', color, cell: i, cells, born: this.time };
    this.bld[i] = n; this.depots.push(n);
    for (let k = 0; k < this.carsPer; k++) this.addCar(n);
    this.events.push({ type: 'depot', cell: i, color });
    return true;
  }
  // second: kolor drugiej połowy; wtedy powstaje podwójna fabryka 3 x 2
  spawnStore(color, second = -1) {
    const big = second >= 0;
    const same = this.depots.filter(n => n.color === color);
    const spot = this.place(big ? 3 : 2, 2, c => {
      const dn = Math.min(6, ...same.map(n => dist(n.cell, c))), dm = Math.min(6, ...this.stores.map(m => dist(m.cell, c)));
      return dn + dm;
    });
    if (!spot) return false;
    const cells = spot.cells, i = cells[0];
    const half = (color, cells, gates) => {
      const m = { kind: 'store', color, cell: cells[0], cells, gates, big, pair: i, w: big ? 3 : 2, born: this.time, parcels: 0, next: 9, rot: 0 };
      for (const k of cells) this.bld[k] = m;
      this.stores.push(m);
    };
    if (big) { // każda połowa ma swój kolor, bramę i zapas
      half(color, [0, 1, 3, 4].map(k => cells[k]), [spot.gates[0]]);
      half(second, [2, 5].map(k => cells[k]), [spot.gates[1]]);
    } else half(color, cells, spot.gates);
    this.events.push({ type: 'store', cell: i, color });
    return true;
  }
  // ilu aut brakuje w kolorze c, by obsłużyć wszystkie jego fabryki (ahead: z zapasem na tyle sekund naprzód)
  missingCars(c, ahead = 0) {
    let need = 0; for (const m of this.stores) if (m.color === c) need += 1 / this.period(m, ahead);
    return Math.ceil(need / CAR_RATE) - this.cars.filter(a => a.depot.color === c).length;
  }
  period(m, ahead = 0) { return 13 / (1 + (this.time + ahead - m.born) / 170 + this.day * 0.035); }
  spawner(dt) {
    const colors = COLOR_DAYS.filter(d => d <= this.day).length;
    for (let c = 0; c < colors; c++) if (!this.stores.some(m => m.color === c)) {
      if (this.spawnStore(c)) { this.spawnDepot(c); this.spawnDepot(c); }
    }
    this.storeT -= dt;
    if (this.storeT <= 0) {
      this.storeT = 55;
      // najpierw kolory, które mają najmniej fabryk
      const order = Array.from({ length: colors }, (_, c) => [this.stores.filter(m => m.color === c).length + this.rand() * 0.5, c])
        .sort((a, b) => a[0] - b[0]).map(x => x[1]);
      const big = this.day >= 5 && this.rand() < 0.35;
      if (!big || !this.spawnStore(order[0], order[1])) this.spawnStore(order[0]);
    }
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 2.5;
    let worst = -1, lack = 0;
    for (let c = 0; c < colors; c++) { const k = this.missingCars(c, 45); if (k > lack) { lack = k; worst = c; } }
    if (worst < 0 || this.spawnDepot(worst)) return;
    // na mapie nie ma już miejsca: kolejne auto dostaje garaż, który ma ich najmniej
    const own = this.depots.filter(n => n.color === worst).sort((a, b) => (a.extra || 0) - (b.extra || 0))[0];
    if (own) { own.extra = (own.extra || 0) + 1; this.addCar(own); }
  }

  nextDay() {
    this.day++; this.inv.road += 9;
    this.setView(this.day);
    this.findReach();
    const pool = Object.keys(GIFTS).filter(g => g !== 'car' || this.day % 2 === 1);
    this.offer = [0, 1, 2].map(() => pool.splice((this.rand() * pool.length) | 0, 1)[0]);
  }
  choose(k) {
    const g = this.offer[k]; this.offer = null;
    if (g === 'bridge') this.inv.bridge += 3;
    if (g === 'light') this.inv.light += 2;
    if (g === 'round') this.inv.round += 2;
    if (g === 'high') this.inv.high++;
    if (g === 'road') this.inv.road += 14;
    if (g === 'cap') this.cap += 2;
    if (g === 'car') { this.carsPer++; for (const n of this.depots) this.addCar(n); }
  }

  step(dt) {
    if (this.over || this.offer) return;
    this.time += dt;
    for (const m of this.stores) {
      m.next -= dt;
      if (m.next <= 0) {
        m.next = this.period(m) * (0.7 + this.rand() * 0.6);
        m.parcels++; this.events.push({ type: 'parcel', cell: m.cell });
      }
      if (m.parcels > this.cap) m.rot += dt / ROT_TIME; else m.rot = Math.max(0, m.rot - dt / 15);
      if (m.rot >= 1) { this.over = true; this.overAt = m.cell; this.events.push({ type: 'over', cell: m.cell }); return; }
    }
    for (let i = 0; i < N; i++) if (this.heat[i] > 0) this.heat[i] = Math.max(0, this.heat[i] - dt * 0.012);
    this.dispT -= dt;
    if (this.dispT <= 0) { this.dispT = 0.25; this.dispatch(); }
    this.lights(dt);
    this.stepIncidents(dt);
    for (const a of this.cars) this.moveCar(a, dt);
    this.spawner(dt);
    if (this.time >= this.day * DAY) this.nextDay();
  }
}

// ---------- zapis ----------
const GRIDS = ['terrain', 'road', 'edges', 'block', 'node', 'ring', 'hw', 'heat'];
const FIELDS = ['inv', 'carsPer', 'cap', 'time', 'day', 'score', 'hx', 'hy', 'offer', 'spawnT', 'storeT', 'incT'];
Game.prototype.save = function () {
  const s = { v: 5, map: this.map.id };
  for (const k of GRIDS) s[k] = Array.from(this[k], v => Math.round(v * 1000) / 1000);
  for (const k of FIELDS) s[k] = this[k];
  s.depots = this.depots; s.stores = this.stores;
  s.cars = this.cars.map(a => ({ ...a, lane: null, depot: this.depots.indexOf(a.depot), target: this.stores.indexOf(a.target) }));
  s.incidents = this.incidents.map(n => ({ ...n, cars: n.cars.map(a => this.cars.indexOf(a)) }));
  return JSON.stringify(s);
};
// zapis sprzed bram, świateł i autostrad: bramy powstają tam, gdzie gracz już podłączył drogi
function upgrade(s) {
  s.node = s.wave; s.hw = new Array(N).fill(-1);
  s.inv.light = s.inv.wave; s.inv.round = s.inv.high = 1; delete s.inv.wave;
  for (const m of s.stores) {
    m.big = false; m.w = 2; m.gates = [];
    const sides = m.cells.flatMap(cell => [0, 1, 2, 3].map(dir => ({ cell, dir })))
      .filter(g => NB[g.cell][g.dir] >= 0 && !m.cells.includes(NB[g.cell][g.dir]));
    m.gates = sides.filter(g => s.edges[g.cell] >> g.dir & 1);
    if (!m.gates.length) m.gates = [sides.find(g => s.terrain[NB[g.cell][g.dir]] === GROUND) || sides[0]];
  }
  if (s.offer) s.offer = s.offer.map(k => k === 'wave' ? 'light' : k);
}
// zapis z jednokolorowymi podwójnymi fabrykami: podłączona połowa zachowuje kolor, druga dostaje nowy
function splitBig(s) {
  const colors = COLOR_DAYS.filter(d => d <= s.day).length;
  for (const m of [...s.stores]) {
    m.pair = m.cell;
    if (!m.big) continue;
    const all = m.cells, gates = m.gates, on = g => s.edges[g.cell] >> g.dir & 1;
    const parts = [[[0, 1, 3, 4].map(k => all[k]), gates[0]], [[2, 5].map(k => all[k]), gates[1]]];
    if (!on(gates[0]) && on(gates[1])) parts.reverse();
    const count = c => s.stores.filter(x => x.color === c).length;
    let other = -1;
    for (let c = 0; c < colors; c++) if (c !== m.color && (other < 0 || count(c) < count(other))) other = c;
    [m.cells, m.gates] = [parts[0][0], [parts[0][1]]]; m.cell = m.cells[0]; m.parcels = Math.min(m.parcels, s.cap);
    s.stores.push({ ...m, color: other, cells: parts[1][0], cell: parts[1][0][0], gates: [parts[1][1]], parcels: 0, next: 20, rot: 0 });
  }
}
Game.load = function (text) { // rzuca błąd, gdy zapis jest uszkodzony
  const s = JSON.parse(text), m = MAPS.findIndex(x => x.id === s.map);
  if (![1, 2, 3, 4, 5].includes(s.v) || m < 0) throw new Error('nieznany zapis');
  if (s.v === 1) upgrade(s);
  if (s.v < 3) splitBig(s);
  if (s.v < 4) { // dawne ronda na jednym polu wracają do puli
    s.ring = new Array(N).fill(-1);
    s.node = s.node.map(k => { if (k === ROUND) s.inv.round++; return k === ROUND ? 0 : k; });
  }
  if (s.v < 5) { s.incidents = []; s.incT = 30; }
  if (GRIDS.some(k => !s[k] || s[k].length !== N)) throw new Error('uszkodzony zapis');
  const g = new Game(m, (Math.random() * 2 ** 31) | 0);
  for (const k of GRIDS) g[k].set(s[k]);
  for (const k of FIELDS) g[k] = s[k];
  g.depots = s.depots; g.stores = s.stores; g.events = [];
  g.bld.fill(null); g.lock = g.lock.map(() => []); g.lanes.clear();
  for (const b of [...g.depots, ...g.stores]) for (const c of b.cells) g.bld[c] = b;
  g.cars = s.cars.map(a => ({ ...a, depot: g.depots[a.depot], target: g.stores[a.target] || null }));
  for (const a of [...g.cars].sort((p, q) => q.t - p.t)) { // pierwszy na pasie = najdalej
    if (a.state === 'walk') { a.lane = g.lane(a.path[a.i], a.path[a.i + 1]); a.lane.push(a); }
    if (a.hold >= 0) g.lock[a.hold].push(a);
  }
  g.incidents = s.incidents.map(n => ({ ...n, cars: n.cars.map(k => g.cars[k]) }));
  g.findReach();
  return g;
};

const api = { Game, MAPS, GIFTS, INCIDENTS, COLS, ROWS, N, NB, GROUND, WATER, STONE, DAY, LIGHT, ROUND, HW_MIN, HW_MAX, pos, dist, span, dirTo, ringCells };
if (typeof module !== 'undefined') module.exports = api; else root.Sim = api;
})(this);
