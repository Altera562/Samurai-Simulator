import { Body } from './physics.js';
const rnd = (a, b) => a + Math.random() * (b - a);

function grain(w, h, m) {            // texture strokes in material space (centered on the block)
  const L = [];
  if (m === 'bamboo') for (let y = -h / 2 + rnd(.5, .9); y < h / 2; y += rnd(.8, 1.2)) L.push([-w / 2, y, w / 2, y]);
  else if (m === 'stone') for (let i = 0; i < w * h * 4 + 3; i++) { const x = rnd(-w / 2, w / 2), y = rnd(-h / 2, h / 2), l = rnd(.05, .22), a = rnd(0, 6.28); L.push([x, y, x + Math.cos(a) * l, y + Math.sin(a) * l]); }
  else for (let y = -h / 2 + .08; y < h / 2; y += rnd(.07, .16)) { const x = rnd(-w / 2, w / 4); L.push([x, y, x + rnd(.3, w), y]); }
  return L;
}
// Block standing on y (bottom edge), centered on x.
function box(x, y, w, h, mat) {
  const cy = y + h / 2;
  return new Body([{ x: x - w / 2, y }, { x: x + w / 2, y }, { x: x + w / 2, y: y + h }, { x: x - w / 2, y: y + h }],
    { mat, tex: grain(w, h, mat), shade: rnd(-.07, .07) });
}

export const SCENES = [
  { name: 'Bamboo', make() {
    const b = []; let x = -2.6;
    for (let i = 0; i < 6; i++) { b.push(box(x, 0, rnd(.36, .5), rnd(3.2, 5.4), 'bamboo')); x += 1.04; }
    return { bodies: b, w: 6, h: 5.6 };
  } },
  { name: 'Torii gate', make() {
    return { w: 6.4, h: 5, bodies: [
      box(-1.9, 0, .55, 4, 'lacquer'), box(1.9, 0, .55, 4, 'lacquer'),
      box(0, 4, 5.4, .35, 'lacquer'), box(0, 4.35, 6.4, .42, 'ink')] };
  } },
  { name: 'Stone wall', make() {
    const b = [];
    for (let r = 0; r < 7; r++) {
      let x = -3;
      while (x < 2.9) { const w = Math.min(rnd(1.1, 1.9), 3 - x); if (3 - x - w < .5) { b.push(box(x + (3 - x) / 2, r * .6, 3 - x - .004, .6, r % 3 ? 'stone' : 'cedar')); break; } b.push(box(x + w / 2, r * .6, w - .004, .6, r % 3 ? 'stone' : 'cedar')); x += w; }
    }
    return { bodies: b, w: 6, h: 4.2 };
  } },
  { name: 'Crate tower', make() {
    const b = [box(0, 0, 2.2, .8, 'stone')];
    for (let i = 0; i < 6; i++) b.push(box(rnd(-.12, .12), .8 + i * .9, 1.1, .9, 'cedar'));
    return { bodies: b, w: 2.4, h: 6.2 };
  } },
  { name: 'Pyramid', make() {
    const b = [];
    for (let r = 0; r < 6; r++) for (let i = 0; i < 6 - r; i++) b.push(box((i - (5 - r) / 2) * 1.4, r * .8, 1.396, .8, r % 2 ? 'cedar' : 'stone'));
    return { bodies: b, w: 8.4, h: 4.8 };
  } }
];
