// Prosty bot do sprawdzania logiki i trudności: node bot.test.js
const S = require('./sim.js');
const assert = require('assert');
function connect(g, b) {
  const D = new Float64Array(S.N).fill(Infinity), P = new Int16Array(S.N).fill(-1);
  const q = [...b.cells]; for (const c of q) D[c] = 0;
  while (q.length) {
    q.sort((x, y) => D[y] - D[x]); const u = q.pop();
    const B = g.bld[u];
    if (B && B !== b) {
      if (B.kind !== b.kind && B.color === b.color) {
        for (let v = u; P[v] >= 0; v = P[v]) if (g.link(P[v], v) !== true) return false;
        return true;
      }
      continue;
    }
    for (const v of S.NB[u]) {
      if (v < 0) continue; const n = g.need(v);
      if (n === 'poza' || n === 'kamień') continue;
      if (!g.gateOk(u, v)) continue;
      const w = D[u] + (n === 'bridge' ? 4 : n === 'road' ? 1 : 0.35);
      if (w < D[v]) { D[v] = w; P[v] = u; q.push(v); }
    }
  }
  return false;
}
// każdy budynek ma drogę do innych: lądem albo przez most gracza; kto miał drogę lądem, nigdy jej nie traci
let beyond = 0;
function landAccess(g) {
  const out = k => S.NB[k.cell][k.dir], start = out(g.stores[0].gates[0]);
  const flood = bridges => {
    const free = i => i >= 0 && g.active(i) && (g.terrain[i] === S.GROUND && !g.bld[i] || bridges && g.terrain[i] === S.WATER && g.road[i]);
    const q = [start], seen = new Set(q); assert(free(start), 'zastawiona brama');
    for (let h = 0; h < q.length; h++) for (const n of S.NB[q[h]]) if (free(n) && !seen.has(n)) { seen.add(n); q.push(n); }
    return seen;
  };
  const land = flood(false), both = flood(true), known = g.known || (g.known = new Map());
  for (const m of g.stores) if (m.big) {
    const two = g.stores.filter(o => o.pair === m.pair);
    assert(two.length === 2 && two[0].color !== two[1].color, 'podwójna fabryka musi mieć dwa kolory');
  }
  for (const b of [...g.stores, ...g.depots]) {
    if (b.gates) assert(b.gates.length === 1);
    const at = s => b.gates ? s.has(out(b.gates[0])) : S.NB[b.cell].some(c => s.has(c)), id = b.kind + b.cell;
    if (!known.has(id)) { if (!at(land)) beyond++; known.set(id, at(land)); }
    if (known.get(id)) assert(at(land), 'budynek stracił drogę lądem');
  }
}
function check(g, unit) {
  if (!unit) {
    landAccess(g);
    for (let c = 0; c < 5; c++) if (g.stores.some(m => m.color === c) && g.stores.every(m => m.color !== c || g.time - m.born > 25))
      assert(g.missingCars(c) <= 0, 'za mało garaży w kolorze ' + c + ': brakuje aut ' + g.missingCars(c));
  }
  assert(Object.values(g.inv).every(v => v >= 0), 'ujemny zapas');
  for (let i = 0; i < S.N; i++) for (let d = 0; d < 4; d++) if (g.edges[i] >> d & 1)
    assert(g.edges[S.NB[i][d]] >> ((d + 2) % 4) & 1, 'krawędź jednostronna');
  for (const a of g.cars) if (a.state === 'walk') assert(Number.isFinite(a.t) && a.t >= 0 && a.t <= (g.hw[a.path[a.i]] === a.path[a.i + 1] ? S.span(a.path[a.i], a.path[a.i + 1]) : 1) + 0.01);
  const hurt = g.incidents.flatMap(n => n.cars); // rozbite auta należą dokładnie do jednego wypadku
  assert(new Set(hurt).size === hurt.length && hurt.every(a => a.state === 'crash') && g.cars.filter(a => a.state === 'crash').length === hurt.length, 'zgubione auto');
  for (const m of g.stores) assert(m.parcels >= 0);
  for (let i = 0; i < S.N; i++) {
    if (g.hw[i] >= 0) assert(g.hw[g.hw[i]] === i && g.road[i] && g.road[g.hw[i]], 'zerwana autostrada');
    assert(g.lock[i].every(a => a.hold === i), 'duch na skrzyżowaniu');
    if (g.node[i]) assert(g.road[i]);
    assert((g.node[i] === S.ROUND) === (g.ring[i] >= 0));
    if (g.ring[i] >= 0) { // pierścień jest cały i jednokierunkowy
      const c = S.ringCells(g.ring[i]), n = c[(c.indexOf(i) + 1) % 4];
      assert(g.sameRing(i, n) && g.oneWay(i, n), 'uszkodzone rondo');
    }
  }
  for (let i = 0; i < S.N; i++) assert(!(g.block[i] & ~g.edges[i]), 'zakaz bez drogi');
}
// pętla jednokierunkowa: auta jadą tylko zgodnie ze strzałkami i wracają drugą stroną
{
  const g = new S.Game(0, 1), at = (c, r) => r * S.COLS + c;
  g.terrain.fill(0); g.bld.fill(null); g.depots.length = g.stores.length = g.cars.length = 0; g.spawner = () => {}; g.incT = 1e9;
  const add = (b, l) => { l.push(b); for (const c of b.cells) g.bld[c] = b; };
  const n = { kind: 'depot', color: 0, cell: at(11, 9), cells: [at(11, 9)], born: 0 };
  const m = { kind: 'store', color: 0, cell: at(17, 9), cells: [at(17, 9), at(18, 9), at(17, 10), at(18, 10)], born: 0, w: 2, pair: at(17, 9), gates: [{ cell: at(17, 9), dir: 2 }, { cell: at(17, 10), dir: 2 }], parcels: 0, next: 1, rot: 0 };
  add(n, g.depots); add(m, g.stores); g.addCar(n); g.addCar(n); g.inv.road = 99;
  const run = (p, f) => { for (let k = 1; k < p.length; k++) assert.strictEqual(g[f](p[k - 1], p[k]), true); };
  const top = []; for (let c = 11; c <= 17; c++) top.push(at(c, 9));
  run(top, 'setOneWay');
  assert(g.noReturn()); for (let k = 0; k < 600; k++) g.step(1 / 30);
  assert(g.cars.every(a => a.state === 'idle'), 'bez powrotu nikt nie wyjeżdża');
  const low = [at(17, 10)]; for (let c = 16; c >= 11; c--) low.push(at(c, 10)); low.push(at(11, 9));
  run(low, 'setOneWay'); assert(!g.noReturn());
  for (let k = 0; k < 900; k++) {
    g.step(1 / 30);
    for (const a of g.cars) if (a.state === 'walk') assert(g.open(a.path[a.i], a.path[a.i + 1]), 'jazda pod prąd');
  }
  assert(g.score > 0);
  assert.strictEqual(g.link(at(17, 8), at(17, 9)), 'brama');
  run(low, 'setTwoWay'); assert(g.block[at(12, 10)] === 0 && g.block[at(13, 10)] === 0);
  // autostrada: auta z niej korzystają, a po usunięciu wraca do puli
  for (const c of [13, 14, 15]) { g.erase(at(c, 9)); g.erase(at(c, 10)); }
  run([at(17, 9), at(16, 9)], 'setTwoWay'); run([at(12, 9), at(11, 9)], 'setTwoWay');
  assert.strictEqual(g.addHighway(at(12, 9), at(13, 9)), 'długość');
  assert.strictEqual(g.addHighway(at(12, 9), at(16, 9)), true);
  const was = g.score; let used = 0;
  for (let k = 0; k < 1500; k++) { g.step(1 / 30); g.offer = null; for (const a of g.cars) if (a.state === 'walk' && g.hw[a.path[a.i]] === a.path[a.i + 1]) used++; }
  assert(used > 0 && g.score > was, 'autostrada nie działa');
  g.erase(at(12, 9)); assert(g.inv.high === 1 && g.hw[at(16, 9)] === -1);
  console.log('Jednokierunkowe, bramy, autostrada: OK, wynik', g.score);
}
// przepustowość czterokierunkowego skrzyżowania: zwykłe < światła i rondo
{
  const res = [0, S.LIGHT, S.ROUND].map(type => {
    const g = new S.Game(0, 1), at = (c, r) => r * S.COLS + c, X = at(15, 9);
    g.terrain.fill(0); g.bld.fill(null); g.depots = []; g.stores = []; g.cars = []; g.spawner = () => {}; g.incT = 1e9; g.inv.road = 99;
    const arm = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    arm.forEach(([x, y], k) => {
      const n = { kind: 'depot', color: k, cell: at(15 + x * 4, 9 + y * 4), born: 0 }; n.cells = [n.cell]; g.bld[n.cell] = n; g.depots.push(n);
      for (let j = 0; j < 9; j++) g.addCar(n);
      for (let d = 0; d < 4; d++) assert.strictEqual(g.link(at(15 + x * d, 9 + y * d), at(15 + x * (d + 1), 9 + y * (d + 1))), true);
    });
    arm.forEach(([x, y], k) => { // naprzeciw garażu stoi jego fabryka, tuż obok drugiego garażu
      const e = at(15 - x * 3, 9 - y * 3), side = y ? 0 : 3, c = S.NB[e][side];
      const m = { kind: 'store', color: k, cell: c, cells: [c], gates: [{ cell: c, dir: (side + 2) % 4 }], born: 0, parcels: 999, next: 1e9, rot: 0 };
      m.parcels = 999; g.bld[c] = m; g.stores.push(m); assert.strictEqual(g.link(e, c), true);
    });
    g.inv.light = g.inv.round = 1;
    if (type === S.LIGHT) assert.strictEqual(g.toggleLight(X), true);
    if (type === S.ROUND) assert.strictEqual(g.addRound(X), true);
    g.cap = 1e6; let jam = 0, round = 0;
    for (let k = 0; k < 40 * 60; k++) { g.step(1 / 60); g.offer = null; for (const a of g.cars) {
      if (a.wait > 6) jam++;
      if (a.state === 'walk' && g.sameRing(a.path[a.i], a.path[a.i + 1])) {
        const c = S.ringCells(X); round++;
        assert.strictEqual(c[(c.indexOf(a.path[a.i]) + 1) % 4], a.path[a.i + 1], 'jazda pod prąd na rondzie');
      }
    } }
    if (type === S.ROUND) {
      assert(round > 0, 'nikt nie jeździ po rondzie');
      const n = g.inv.road; g.erase(X); assert(g.inv.round === 1 && S.ringCells(X).every(c => !g.road[c]) && g.inv.road >= n);
    }
    return g.score + (jam ? ' (zator ' + jam + ')' : '');
  });
  console.log('Skrzyżowanie: zwykłe', res[0], '| światła', res[1], '| rondo', res[2]);
}
// drugi brzeg bez przejścia lądem: bez mostu nic tam nie staje, z mostem tak, a jego usunięcie nie psuje gry
for (const bridge of [false, true]) {
  const g = new S.Game(0, 3), at = (c, r) => r * S.COLS + c, far = i => i % S.COLS > 16;
  g.terrain.fill(S.GROUND); g.bld.fill(null); g.depots = []; g.stores = []; g.cars = []; g.setView(12); g.incT = 1e9;
  for (let r = 0; r < S.ROWS; r++) g.terrain[at(16, r)] = S.WATER;
  g.active = i => i >= 0; g.inv.bridge = 9; g.inv.road = 99;
  const R = g.rand; let tries = 0; while (tries++ < 50 && !g.stores.length) { g.spawnStore(0); if (g.stores.length && far(g.stores[0].cell)) { g.stores = []; g.bld.fill(null); } }
  if (bridge) { assert.strictEqual(g.link(at(15, 9), at(16, 9)), true); assert.strictEqual(g.link(at(16, 9), at(17, 9)), true); }
  let n = 0; for (let k = 0; k < 6; k++) { g.spawnStore(k % 3); g.spawnDepot(k % 3); }
  const count = () => [...g.stores, ...g.depots].filter(b => far(b.cell)).length; n = count();
  if (bridge) {
    assert(g.stores.some(b => far(b.cell)), 'za mostem nie stanęła fabryka');
    assert(g.erase(at(16, 9))); const all = g.stores.length + g.depots.length;
    g.spawnStore(1); g.spawnDepot(1); assert(g.stores.length + g.depots.length > all, 'po usunięciu mostu nic już nie powstaje'); assert.strictEqual(count(), n);
  } else assert.strictEqual(n, 0);
  console.log(bridge ? 'Z mostem' : 'Bez mostu', '| budynki na drugim brzegu:', n);
}
// każdy rodzaj wypadku da się wywołać, ekipa dojeżdża i wszystko wraca do normy
for (const kind in S.INCIDENTS) {
  const K = S.INCIDENTS[kind], g = new S.Game(0, 1), at = (c, r) => r * S.COLS + c;
  g.terrain.fill(0); g.bld.fill(null); g.depots = []; g.stores = []; g.cars = []; g.spawner = () => {}; g.incT = 1e9; g.inv.road = 99;
  const n = { kind: 'depot', color: 0, cell: at(10, 9), cells: [at(10, 9)], born: 0 }, m = { kind: 'store', color: 0, cell: at(20, 9), cells: [at(20, 9)], gates: [{ cell: at(20, 9), dir: 2 }], born: 0, parcels: 500, next: 1e9, rot: 0 };
  g.bld[n.cell] = n; g.bld[m.cell] = m; g.depots.push(n); g.stores.push(m); g.cap = 1e6;
  for (let j = 0; j < 14; j++) g.addCar(n);
  for (let c = 10; c < 20; c++) assert.strictEqual(g.link(at(c, 9), at(c + 1, 9)), true);
  const run = (sec, f) => { for (let k = 0; k < sec * 30; k++) { g.step(1 / 30); g.offer = null; check(g, true); if (f && f()) return k / 30; } return f ? -1 : 0; };
  run(8); let made = false;
  assert(run(40, () => made = g.cars.some(a => a.state === 'walk' && g.addIncident(kind, a))) >= 0, 'nie da się wywołać: ' + kind);
  const inc = g.incidents[0], hurt = inc.cars.length, road = inc.u;
  assert(hurt >= (K.empty ? 0 : K.min || 1)); assert.strictEqual(g.erase(road), false);
  // nikt nie przejeżdża przez miejsce wypadku, w żadnym kierunku
  const side = new Map(), obs = [...inc.obs]; assert(obs.length >= 2);
  const t = run(90, () => {
    if (!inc.obs.length) return true;
    for (const [k, o] of obs.entries()) for (const a of g.lane(o.u, o.v)) {
      const id = k + ':' + g.cars.indexOf(a), past = a.t > o.t;
      if (past) assert(side.get(id) === true || !side.has(id) && !inc.seen, 'auto przejechało przez wypadek: ' + kind);
      side.set(id, past);
    }
    inc.seen = true;
  }); assert(t > 0, 'nieusunięty: ' + kind);
  assert(run(60, () => !g.incidents.length) >= 0, 'ekipa nie wróciła'); const was = g.score; run(25); assert(g.score > was, 'ruch nie wrócił: ' + kind);
  console.log('Wypadek:', K.name, '| auta', hurt, '| usunięty po', t.toFixed(0), 's');
}
for (let map = 0; map < 3; map++) for (const mode of ['bot', 'chaos', 'nic']) {
  const days = [], scores = []; let loads = 0; const seen = {}; let stuck = 0;
  for (let seed = 1; seed <= 12; seed++) {
    let g = new S.Game(map, seed * 77), k = 0;
    while (!g.over && g.time < 2500) {
      g.step(1 / 30); for (const e of g.events) if (e.type === 'incident') seen[e.kind] = (seen[e.kind] || 0) + 1; g.events.length = 0;
      if (g.offer) g.choose(k % 2);
      if (++k % 60 === 0 && mode !== 'nic') {
        for (const b of [...g.stores, ...g.depots]) {
          const { D } = g.flood(b.cell);
          const ok = (b.kind === 'depot' ? g.stores : g.depots).some(o => o.color === b.color && o.cells.some(c => D[c] < Infinity));
          if (!ok) connect(g, b);
        }
        if (mode === 'chaos' && k % 600 === 0) for (let j = 0; j < 40; j++) g.erase(Math.floor(Math.random() * S.N));
        if (mode === 'chaos' && k % 300 === 0) for (let j = 0; j < 60; j++) { // losowe zmiany kierunku
          const a = Math.floor(Math.random() * S.N), b = S.NB[a][j % 4];
          if (b >= 0 && g.edges[a] >> (j % 4) & 1) g[j % 3 ? 'setTwoWay' : 'setOneWay'](a, b);
        }
        for (const k of ['round', 'light']) if (g.inv[k]) { // urządzenia tam, gdzie największy ruch
          const spots = []; for (let i = 0; i < S.N; i++) if (g.road[i] && !g.node[i] && g.degree(i) > 2) spots.push(i);
          spots.sort((a, b) => g.heat[b] - g.heat[a]);
          if (k === 'light') { if (spots.length) assert.strictEqual(g.toggleLight(spots[0]), true); }
          else spots.some(i => [0, 1, S.COLS, S.COLS + 1].some(o => g.addRound(i - o) === true));
        }
        if (mode === 'chaos') for (let j = 0; j < 20; j++) g.addHighway(Math.floor(Math.random() * S.N), Math.floor(Math.random() * S.N));
        check(g);
        if (mode === 'chaos' && k % 900 === 0) { // zapis i odczyt w trakcie jazdy
          const t = g.save(); g = S.Game.load(t); loads++;
          assert.strictEqual(g.save(), t, 'zapis po wczytaniu różni się');
          check(g);
        }
      }
      for (const a of g.cars) if (a.wait > 6) stuck++;
    }
    days.push(g.day); scores.push(g.score);
  }
  console.log(S.MAPS[map].name, mode, 'dni', days.join(' '), '| wynik', scores.join(' '), '| zatory', stuck, '| wczytania', loads, '| wypadki', JSON.stringify(seen).replace(/["{}]/g, ''));
}

console.log('Budynki, które stanęły dopiero dzięki mostom:', beyond);
