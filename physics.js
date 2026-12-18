// Small 2D rigid-body engine for convex polygons: SAT + clipped manifolds,
// warm-started sequential impulses, friction, and a positional correction pass.
export const G = 20, SLOP = .008, MARGIN = .02, ITER = 14;
export const MATS = {
  cedar:   { d: .7,  f: .5,  c: '#b98a55', k: '#7a5230', cut: '#ecd29c' },
  bamboo:  { d: .45, f: .3,  c: '#a6b457', k: '#566023', cut: '#f0f2bb' },
  stone:   { d: 2.2, f: .6,  c: '#878b9d', k: '#363a4c', cut: '#d3d6e3' },
  lacquer: { d: .8,  f: .45, c: '#c63a26', k: '#4f120b', cut: '#ecd29c' },
  ink:     { d: .9,  f: .45, c: '#2a2b3a', k: '#0d0e18', cut: '#ecd29c' },
  ground:  { d: 1,   f: .9,  c: '#10122a', k: '#3a3f6b', cut: '#fff' }
};
let ID = 1;

export class Body {
  // wv: world-space polygon, CCW. o: {mat, angle, static, fresh, tex, texOff, shade}
  constructor(wv, o = {}) {
    const n = this.n = wv.length;
    this.id = ID++; this.matName = o.mat || 'cedar'; this.mat = MATS[this.matName];
    let A = 0, cx = 0, cy = 0;
    for (let i = 0; i < n; i++) {
      const a = wv[i], b = wv[(i + 1) % n], c = a.x * b.y - b.x * a.y;
      A += c; cx += (a.x + b.x) * c; cy += (a.y + b.y) * c;
    }
    A /= 2; cx /= 6 * A; cy /= 6 * A;
    this.area = A; this.pos = { x: cx, y: cy }; this.angle = o.angle || 0;
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    this.v = wv.map(p => ({ x: c * (p.x - cx) + s * (p.y - cy), y: -s * (p.x - cx) + c * (p.y - cy) }));
    this.fresh = o.fresh || wv.map(() => false);
    this.tex = o.tex || []; this.texOff = o.texOff || { x: 0, y: 0 }; this.shade = o.shade || 0;
    this.vx = this.vy = this.w = 0; this.life = 0;
    let I = 0;
    for (let i = 0; i < n; i++) {
      const a = this.v[i], b = this.v[(i + 1) % n];
      I += (a.x * b.y - a.y * b.x) * (a.x * a.x + a.y * a.y + a.x * b.x + a.y * b.y + b.x * b.x + b.y * b.y) / 12;
    }
    this.inv = o.static ? 0 : 1 / (A * this.mat.d);
    this.invI = o.static ? 0 : 1 / (I * this.mat.d);
    this.wx = new Float64Array(n); this.wy = new Float64Array(n);
    this.nx = new Float64Array(n); this.ny = new Float64Array(n);
    this.upd();
  }
  upd() {
    const c = this.c = Math.cos(this.angle), s = this.s = Math.sin(this.angle), n = this.n;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) {
      const v = this.v[i], x = this.wx[i] = this.pos.x + c * v.x - s * v.y, y = this.wy[i] = this.pos.y + s * v.x + c * v.y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, dx = this.wx[j] - this.wx[i], dy = this.wy[j] - this.wy[i], l = Math.hypot(dx, dy) || 1;
      this.nx[i] = dy / l; this.ny[i] = -dx / l;
    }
    this.x0 = x0 - MARGIN; this.x1 = x1 + MARGIN; this.y0 = y0 - MARGIN; this.y1 = y1 + MARGIN;
  }
  toLocal(x, y) { const dx = x - this.pos.x, dy = y - this.pos.y; return { x: this.c * dx + this.s * dy, y: -this.s * dx + this.c * dy }; }
  toWorld(p) { return { x: this.pos.x + this.c * p.x - this.s * p.y, y: this.pos.y + this.s * p.x + this.c * p.y }; }
}

function maxSep(A, B) {
  let best = -1e9, bi = 0;
  for (let i = 0; i < A.n; i++) {
    const nx = A.nx[i], ny = A.ny[i], vx = A.wx[i], vy = A.wy[i]; let m = 1e9;
    for (let j = 0; j < B.n; j++) { const s = nx * (B.wx[j] - vx) + ny * (B.wy[j] - vy); if (s < m) m = s; }
    if (m > best) { best = m; bi = i; }
  }
  return [best, bi];
}
function clip(p, ox, oy, px, py) {
  const d0 = ox * (p[0][0] - px) + oy * (p[0][1] - py), d1 = ox * (p[1][0] - px) + oy * (p[1][1] - py);
  if (d0 < 0 && d1 < 0) return []; if (d0 >= 0 && d1 >= 0) return p;
  const t = d0 / (d0 - d1), c = [p[0][0] + t * (p[1][0] - p[0][0]), p[0][1] + t * (p[1][1] - p[0][1])];
  return d0 < 0 ? [c, p[1]] : [p[0], c];
}
function collide(A, B) {
  const [sa, ia] = maxSep(A, B); if (sa > MARGIN) return null;
  const [sb, ib] = maxSep(B, A); if (sb > MARGIN) return null;
  const flip = sb > sa + .0005, R = flip ? B : A, I = flip ? A : B, ri = flip ? ib : ia, r2 = (ri + 1) % R.n;
  const nx = R.nx[ri], ny = R.ny[ri], v1x = R.wx[ri], v1y = R.wy[ri], v2x = R.wx[r2], v2y = R.wy[r2];
  let k = 0, md = 1e9;
  for (let i = 0; i < I.n; i++) { const d = I.nx[i] * nx + I.ny[i] * ny; if (d < md) { md = d; k = i; } }
  const k2 = (k + 1) % I.n, tx = -ny, ty = nx;
  let P = [[I.wx[k], I.wy[k]], [I.wx[k2], I.wy[k2]]];
  P = clip(P, tx, ty, v1x, v1y); if (P.length < 2) return null;
  P = clip(P, -tx, -ty, v2x, v2y); if (P.length < 2) return null;
  const sx = flip ? -nx : nx, sy = flip ? -ny : ny, pts = [];
  for (const [x, y] of P) {
    const s = nx * (x - v1x) + ny * (y - v1y); if (s > MARGIN) continue;
    const px = x - s * nx, py = y - s * ny, mx = (x + px) / 2, my = (y + py) / 2;
    const pa = A.toLocal(flip ? x : px, flip ? y : py), pb = B.toLocal(flip ? px : x, flip ? py : y);
    pts.push({ pa, pb, sep: s, rax: mx - A.pos.x, ray: my - A.pos.y, rbx: mx - B.pos.x, rby: my - B.pos.y, jn: 0, jt: 0, mn: 0, mt: 0 });
  }
  if (!pts.length) return null;
  return { a: A, b: B, nx: sx, ny: sy, lx: A.c * sx + A.s * sy, ly: -A.s * sx + A.c * sy, f: Math.sqrt(A.mat.f * B.mat.f), pts };
}
function apply(a, b, px, py, p) {
  a.vx -= px * a.inv; a.vy -= py * a.inv; a.w -= a.invI * (p.rax * py - p.ray * px);
  b.vx += px * b.inv; b.vy += py * b.inv; b.w += b.invI * (p.rbx * py - p.rby * px);
}
function prep(m) {
  const { a, b, nx, ny } = m, tx = -ny, ty = nx;
  for (const p of m.pts) {
    const rna = p.rax * ny - p.ray * nx, rnb = p.rbx * ny - p.rby * nx, rta = p.rax * ty - p.ray * tx, rtb = p.rbx * ty - p.rby * tx;
    p.mn = 1 / (a.inv + b.inv + a.invI * rna * rna + b.invI * rnb * rnb);
    p.mt = 1 / (a.inv + b.inv + a.invI * rta * rta + b.invI * rtb * rtb);
    apply(a, b, nx * p.jn + tx * p.jt, ny * p.jn + ty * p.jt, p);
  }
}
function solveVel(m, dt) {
  const { a, b, nx, ny } = m, tx = -ny, ty = nx;
  for (const p of m.pts) {
    let dx = b.vx - b.w * p.rby - a.vx + a.w * p.ray, dy = b.vy + b.w * p.rbx - a.vy - a.w * p.rax;
    const mx = m.f * p.jn, nj = Math.max(-mx, Math.min(mx, p.jt - (dx * tx + dy * ty) * p.mt)), l = nj - p.jt; p.jt = nj;
    apply(a, b, tx * l, ty * l, p);
    dx = b.vx - b.w * p.rby - a.vx + a.w * p.ray; dy = b.vy + b.w * p.rbx - a.vy - a.w * p.rax;
    const jn = Math.max(0, p.jn - (dx * nx + dy * ny + Math.max(p.sep, 0) / dt) * p.mn), ln = jn - p.jn; p.jn = jn;
    apply(a, b, nx * ln, ny * ln, p);
  }
}
function solvePos(m) {
  const { a, b } = m, nx = a.c * m.lx - a.s * m.ly, ny = a.s * m.lx + a.c * m.ly;
  for (const p of m.pts) {
    const A = a.toWorld(p.pa), B = b.toWorld(p.pb), sep = (B.x - A.x) * nx + (B.y - A.y) * ny;
    const C = Math.max(-.2, Math.min(0, .2 * (sep + SLOP))); if (!C) continue;
    const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, rax = mx - a.pos.x, ray = my - a.pos.y, rbx = mx - b.pos.x, rby = my - b.pos.y;
    const rna = rax * ny - ray * nx, rnb = rbx * ny - rby * nx, K = a.inv + b.inv + a.invI * rna * rna + b.invI * rnb * rnb;
    if (K <= 0) continue;
    const P = -C / K, px = P * nx, py = P * ny;
    a.pos.x -= px * a.inv; a.pos.y -= py * a.inv; a.angle -= a.invI * (rax * py - ray * px);
    b.pos.x += px * b.inv; b.pos.y += py * b.inv; b.angle += b.invI * (rbx * py - rby * px);
    if (a.inv) a.upd(); if (b.inv) b.upd();
  }
}

export class World {
  constructor() { this.bodies = []; this.cache = new Map(); }
  add(b) { this.bodies.push(b); return b; }
  remove(b) { const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); }
  step(dt) {
    const bs = this.bodies, M = [], old = this.cache, next = new Map();
    for (const b of bs) if (b.inv) { b.vy -= G * dt; const k = 1 / (1 + dt * .05); b.vx *= k; b.vy *= k; b.w /= 1 + dt * .4; }
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j];
      if (!a.inv && !b.inv) continue;
      if (a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0) continue;
      const m = collide(a, b); if (!m) continue;
      const key = a.id * 1e6 + b.id, o = old.get(key);
      if (o) for (const p of m.pts) for (const q of o.pts)
        if (Math.abs(p.pa.x - q.pa.x) + Math.abs(p.pa.y - q.pa.y) < .05) { p.jn = q.jn; p.jt = q.jt; break; }
      next.set(key, m); M.push(m);
    }
    this.cache = next;
    for (const m of M) prep(m);
    for (let i = 0; i < ITER; i++) for (const m of M) solveVel(m, dt);
    for (const b of bs) if (b.inv) { b.pos.x += b.vx * dt; b.pos.y += b.vy * dt; b.angle += b.w * dt; b.upd(); }
    for (let i = 0; i < 4; i++) for (const m of M) solvePos(m);
  }
}
