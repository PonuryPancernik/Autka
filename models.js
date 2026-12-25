// Modele gry złożone z prostych części. Tryb koloru: 0 = stały, 1 = kolor gracza razy podany, 2 = świeci
(function () {
'use strict';
const { model } = Render3D, hex = h => [1, 3, 5].map(k => parseInt(h.substr(k, 2), 16) / 255), gray = v => [v, v, v];
const C = { dark: hex('#2b2835'), rubber: hex('#23212b'), glass: hex('#2c4258'), pane: hex('#ffe6a3'), sky: hex('#bfe6f5'), white: hex('#fbf6ea'), wall: hex('#efe3cb'), stone: hex('#d8cbb4'), steel: hex('#a9b2bd'), plum: hex('#544a5c'), wood: hex('#b98552'), wood2: hex('#8f6240'), gold: hex('#ffd36b'), lamp: hex('#fff3c4'), tail: hex('#ff4a3d'), trunk: hex('#7b563c'), moss: hex('#8cb556') };

model('car', p => {
  p('rbox', 0, 0.03, 0, 0.35, 0.06, 0.175, gray(1), 1, 0, 0, 0.022);                       // nadwozie
  p('rbox', 0.125, 0.07, 0, 0.09, 0.035, 0.155, gray(1.08), 1, 0, 0, 0.015);              // maska
  p('rbox', 0.045, 0.08, 0, 0.115, 0.072, 0.15, C.glass, 0, 0, 0, 0.018);                 // szyby
  p('rbox', 0.038, 0.142, 0, 0.095, 0.02, 0.145, gray(1.05), 1, 0, 0, 0.009);             // dach
  p('box', -0.095, 0.085, 0, 0.15, 0.012, 0.15, gray(0.55), 1);                           // pusta paka
  for (const q of [-0.078, 0.078]) p('box', -0.095, 0.085, q, 0.15, 0.03, 0.01, gray(0.8), 1);
  for (const u of [-0.105, 0.105]) for (const q of [-0.083, 0.083]) { p('wheel', u, 0.037, q, 0.037, 0.037, 0.028, C.rubber); p('box', u, 0.024, q * 1.19, 0.026, 0.026, 0.004, C.steel); }
  for (const q of [-0.058, 0.058]) { p('box', 0.175, 0.052, q, 0.008, 0.022, 0.034, C.lamp, 2); p('box', -0.175, 0.052, q, 0.008, 0.02, 0.03, C.tail, 2); }
});
model('cargo', p => {
  p('rbox', -0.095, 0.09, 0, 0.145, 0.115, 0.14, C.wood, 0, 0, 0, 0.012);
  p('box', -0.095, 0.09, 0, 0.034, 0.118, 0.143, C.gold); p('box', -0.095, 0.09, 0, 0.148, 0.118, 0.03, C.gold);
});
model('crate', p => { p('rbox', 0, 0, 0, 1, 1, 1, gray(1), 1, 0, 0, 0.09); p('box', 0, -0.005, 0, 0.24, 1.015, 1.015, C.gold); });

model('garage', p => {
  p('rbox', 0, -0.02, 0, 0.92, 0.085, 0.92, C.plum, 0, 0, 0, 0.03); p('rbox', 0, 0, 0, 0.85, 0.075, 0.85, C.wall, 0, 0, 0, 0.02);
  p('rbox', 0, 0.06, -0.08, 0.66, 0.32, 0.54, C.wall, 0, 0, 0, 0.025); p('box', 0, 0.075, -0.08, 0.675, 0.05, 0.555, gray(0.55), 1);
  p('barrel', 0, 0.365, -0.08, 0.74, 0.2, 0.62, gray(1), 1);
  for (const z of [-0.37, -0.08, 0.21]) p('barrel', 0, 0.365, z, 0.77, 0.215, 0.035, gray(0.62), 1);                     // żebra dachu
  p('rbox', 0, 0.07, 0.195, 0.44, 0.255, 0.04, gray(0.7), 1, 0, 0, 0.012); p('box', 0, 0.07, 0.212, 0.35, 0.2, 0.012, C.dark);
  for (let k = 0; k < 4; k++) p('box', 0, 0.12 + k * 0.04, 0.22, 0.34, 0.012, 0.01, C.steel);                          // roleta
  for (const s of [-1, 1]) { p('box', s * 0.332, 0.18, -0.08, 0.01, 0.11, 0.2, C.white); p('box', s * 0.336, 0.19, -0.08, 0.01, 0.09, 0.17, C.pane, 2); p('drum', s * 0.27, 0.2, 0.2, 0.022, 0.045, 0.022, C.lamp, 2); }
  p('box', 0, 0.18, -0.352, 0.26, 0.1, 0.01, C.pane, 2);
  p('drum', 0.23, 0.4, -0.24, 0.035, 0.2, 0.035, C.steel); p('drum', 0.23, 0.59, -0.24, 0.05, 0.025, 0.05, C.dark);
  for (const [x, z] of [[-0.36, 0.33], [0.36, 0.33]]) { p('drum', x, 0.07, z, 0.04, 0.045, 0.04, C.trunk); p('puff', x, 0.155, z, 0.055, 0.06, 0.055, C.moss); }
});

function factory(name, w) { // hala z pilastym dachem i tarasem na znak; w = szerokość
  model(name, p => {
    const L = -w / 2, n = Math.round(w / 0.42);
    p('rbox', 0, 0.06, 0, w - 0.01, 0.62, 1.66, gray(1), 1, 0, 0, 0.03);
    p('box', 0, 0.07, 0, w + 0.025, 0.1, 1.69, gray(0.5), 1); p('box', 0, 0.62, 0, w + 0.015, 0.045, 1.685, C.white);
    for (let j = 0; j < 3; j++) { // dach: skos z żebrami i pionowa szyba
      const x = L + (j + 0.5) * w / 3, q = w / 3;
      p('wedge', x, 0.67, -0.4, q, 0.31, 0.84, gray(j % 2 ? 0.66 : 0.58), 1);
      p('box', x - q / 2 + 0.004, 0.7, -0.4, 0.02, 0.24, 0.76, C.sky); for (let k = 0; k < 4; k++) p('box', x - q / 2 - 0.004, 0.7, -0.74 + k * 0.227, 0.02, 0.25, 0.022, C.white);
      for (const z of [-0.8, -0.4, 0]) p('box', x + 0.004, 0.83, z, Math.hypot(q, 0.31), 0.02, 0.03, gray(0.42), 1, 0, -Math.atan2(0.31, q));
    }
    p('rbox', 0, 0.65, 0.43, w - 0.02, 0.045, 0.79, gray(1.05), 1, 0, 0, 0.015);
    for (const z of [0.81]) p('box', 0, 0.755, z, w - 0.04, 0.014, 0.014, C.steel); // barierka
    for (const s of [-1, 1]) p('box', s * (w / 2 - 0.03), 0.755, 0.43, 0.014, 0.014, 0.76, C.steel);
    for (let k = 0; k <= 6; k++) p('box', L + 0.03 + k * (w - 0.06) / 6, 0.69, 0.81, 0.014, 0.075, 0.014, C.steel);
    for (const face of [1, -1]) for (let j = 0; j < n; j++) { // okna z ramami, parapety i filary
      const x = L + (j + 0.5) * w / n, z = 0.83 * face;
      p('rbox', x, 0.31, z, w / n * 0.68, 0.24, 0.02, C.white, 0, 0, 0, 0.006); p('box', x, 0.33, z + 0.006 * face, w / n * 0.58, 0.2, 0.014, C.pane, 2);
      p('box', x, 0.33, z + 0.009 * face, 0.014, 0.2, 0.014, C.white); p('box', x, 0.425, z + 0.009 * face, w / n * 0.58, 0.012, 0.014, C.white); p('box', x, 0.295, z + 0.012 * face, w / n * 0.74, 0.02, 0.04, C.stone);
      if (j) p('box', L + j * w / n, 0.1, z, 0.045, 0.53, 0.03, gray(0.78), 1);
    }
    for (const s of [-1, 1]) for (const z of [-0.5, 0, 0.5]) { p('box', s * w / 2, 0.31, z, 0.02, 0.22, 0.32, C.white); p('box', s * (w / 2 + 0.004), 0.325, z, 0.02, 0.19, 0.28, C.pane, 2); }
    const cx = w / 2 - 0.2, cz = -0.62; // komin w pasy, wentylacja i zbiornik
    p('cyl', cx, 0.6, cz, 0.115, 0.2, 0.115, C.stone); p('cyl', cx, 0.7, cz, 0.088, 0.6, 0.088, gray(0.75), 1);
    for (const y of [0.95, 1.12]) p('cyl', cx, y, cz, 0.093, 0.06, 0.093, C.white); p('cyl', cx, 1.28, cz, 0.105, 0.05, 0.105, C.dark);
    p('rbox', w / 2 - 0.17, 0.69, 0.66, 0.2, 0.11, 0.18, C.steel, 0, 0, 0, 0.015); p('drum', w / 2 - 0.17, 0.8, 0.66, 0.065, 0.012, 0.065, C.dark);
    p('drum', L + 0.15, 0.69, 0.68, 0.075, 0.14, 0.075, C.white); p('puff', L + 0.15, 0.83, 0.68, 0.075, 0.035, 0.075, C.steel);
  });
}
factory('hall', 1.68); factory('half', 1.34);
for (const w of [2, 3]) model('yard' + w, p => { // plac pod fabryką
  p('rbox', 0, -0.03, 0, w - 0.05, 0.09, 1.95, C.plum, 0, 0, 0, 0.03); p('rbox', 0, -0.01, 0, w - 0.13, 0.09, 1.87, C.wall, 0, 0, 0, 0.02);
});

const pine = (p, x, z, s) => {
  p('post', x, 0, z, 0.032 * s, 0.16 * s, 0.032 * s, C.trunk);
  [[0.1, 0.19, 0.26, 0.8], [0.25, 0.15, 0.24, 1], [0.39, 0.105, 0.23, 1.18]].forEach(([y, r, h, t]) => p('cone', x, y * s, z, r * s, h * s, r * s, gray(t), 1, y * 9));
};
const oak = (p, x, z, s) => {
  p('post', x, 0, z, 0.034 * s, 0.24 * s, 0.034 * s, C.trunk);
  [[0, 0.34, 0, 0.165, 1], [0.1, 0.27, 0.05, 0.11, 0.86], [-0.09, 0.28, -0.05, 0.115, 0.92], [0.01, 0.45, -0.02, 0.1, 1.16]].forEach(([u, y, q, r, t]) => p('puff', x + u * s, y * s, z + q * s, r * s, r * 0.95 * s, r * s, gray(t), 1, y * 7));
};
model('pines', p => { pine(p, -0.2, -0.14, 1.1); pine(p, 0.2, -0.1, 0.88); pine(p, 0, 0.22, 0.98); });
model('oaks', p => { oak(p, -0.2, -0.1, 1.05); oak(p, 0.2, 0.14, 0.85); });
model('mixed', p => { oak(p, -0.16, 0.1, 1); pine(p, 0.2, -0.16, 1.05); p('puff', 0.2, 0.05, 0.24, 0.09, 0.075, 0.09, gray(1.1), 1); });
model('grass', p => { for (let k = 0; k < 7; k++) { const a = k * 2.4, r = 0.03 + k * 0.012; p('tuft', Math.cos(a) * r, 0, Math.sin(a) * r, 0.018, 0.09 + k % 3 * 0.03, 0.018, gray(0.85 + k % 3 * 0.15), 1, a); } });
model('flowers', p => { for (let k = 0; k < 6; k++) { const a = k * 2.4, r = 0.06 + k * 0.025, h = 0.07 + k % 3 * 0.02, x = Math.cos(a) * r, z = Math.sin(a) * r; p('tuft', x, 0, z, 0.012, h, 0.012, C.moss); p('drum', x, h - 0.01, z, 0.03, 0.012, 0.03, gray(1), 1); p('drum', x, h, z, 0.012, 0.012, 0.012, C.gold); } });
model('reeds', p => { for (let k = 0; k < 7; k++) { const x = (k - 3) * 0.045, z = Math.sin(k * 5) * 0.05, h = 0.2 + k % 3 * 0.05; p('tuft', x, 0, z, 0.013, h, 0.013, C.moss); if (k % 2) p('post', x, h * 0.75, z, 0.015, 0.06, 0.015, C.trunk); } });
model('lily', p => { for (const [x, z, r] of [[0, 0, 0.1], [0.17, 0.09, 0.07], [-0.09, 0.16, 0.06]]) p('drum', x, 0, z, r, 0.01, r, C.moss); p('cone', 0.02, 0.01, 0, 0.04, 0.05, 0.04, hex('#ffd9e6')); });
model('rocks', p => {
  p('rock', -0.1, 0.13, -0.02, 0.33, 0.36, 0.3, hex('#a8a29c'), 0, 0.4); p('rock', 0.23, 0.07, 0.16, 0.18, 0.18, 0.17, hex('#bcb4a8'), 0, 2); p('rock', 0.17, 0.09, -0.24, 0.15, 0.2, 0.15, hex('#96918f'), 0, 4);
  p('puff', -0.12, 0.4, -0.02, 0.17, 0.06, 0.15, C.moss); p('puff', -0.28, 0.03, 0.22, 0.09, 0.06, 0.08, C.moss);
});
model('cloud', p => { for (const [x, y, z, r] of [[0, 0, 0, 1], [1, -0.1, 0.1, 0.75], [-1, -0.08, 0, 0.8], [0.45, 0.35, -0.15, 0.7], [-0.45, 0.3, 0.15, 0.62], [1.65, -0.2, 0, 0.45], [-1.6, -0.2, 0.1, 0.5]]) p('ball', x, y, z, r, r * 0.62, r * 0.8, gray(1), 1); });
model('bird', p => { p('rbox', 0, 0, 0, 0.16, 0.035, 0.04, C.white, 0, 0, 0, 0.01); p('box', 0.09, 0.01, 0, 0.03, 0.012, 0.012, C.gold); });
})();
