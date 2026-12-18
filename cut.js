import { Body } from './physics.js';

// Clip segment p->q against a convex body (Cyrus-Beck). Returns [t0,t1] or null.
export function clipSeg(b, p, q) {
  let t0 = 0, t1 = 1; const dx = q.x - p.x, dy = q.y - p.y;
  for (let i = 0; i < b.n; i++) {
    const nx = b.nx[i], ny = b.ny[i], num = nx * (b.wx[i] - p.x) + ny * (b.wy[i] - p.y), den = nx * dx + ny * dy;
    if (Math.abs(den) < 1e-9) { if (num < 0) return null; continue; }
    const t = num / den;
    if (den < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
    if (t0 > t1) return null;
  }
  return [t0, t1];
}
export function inside(b, x, y) {
  for (let i = 0; i < b.n; i++) if (b.nx[i] * (x - b.wx[i]) + b.ny[i] * (y - b.wy[i]) > 0) return false;
  return true;
}
const area = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p.x * q.y - q.x * p.y; } return a / 2; };

// Slice one convex body along the line through p and q. Both halves stay convex.
export function sliceBody(world, b, p, q, speed = 0) {
  const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy); if (L < .1) return false;
  const nx = -dy / L, ny = dx / L, n = b.n, E = 1e-6, S = [[], []];
  const d = Array.from({ length: n }, (_, i) => { const v = (b.wx[i] - p.x) * nx + (b.wy[i] - p.y) * ny; return Math.abs(v) < E ? 0 : v; });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, di = d[i], dj = d[j], P = { x: b.wx[i], y: b.wy[i], d: di, f: b.fresh[i] };
    if (di >= 0) S[0].push(P); if (di <= 0) S[1].push({ ...P });
    if (di * dj < 0) {
      const t = di / (di - dj), C = { x: b.wx[i] + t * (b.wx[j] - b.wx[i]), y: b.wy[i] + t * (b.wy[j] - b.wy[i]), d: 0 };
      S[0].push({ ...C, f: di > 0 ? true : b.fresh[i] }); S[1].push({ ...C, f: di > 0 ? b.fresh[i] : true });
    }
  }
  const polys = S.map(P => {
    P = P.filter((v, i) => Math.hypot(v.x - P[(i + 1) % P.length].x, v.y - P[(i + 1) % P.length].y) > 1e-5);
    P.forEach((v, i) => { if (v.d === 0 && P[(i + 1) % P.length].d === 0) v.f = true; });
    return P;
  });
  if (polys.some(P => P.length < 3 || area(P) < 1e-4)) return false;
  const kick = Math.min(.9, .12 + speed * .03), sx = dx / L, sy = dy / L, out = [];
  polys.forEach((P, side) => {
    const a = area(P); if (a < .004) return;                       // dust
    const c = new Body(P, { mat: b.matName, angle: b.angle, fresh: P.map(v => !!v.f), tex: b.tex, shade: b.shade });
    const lc = b.toLocal(c.pos.x, c.pos.y); c.texOff = { x: b.texOff.x - lc.x, y: b.texOff.y - lc.y };
    const s = side ? -1 : 1, k = Math.min(.8, speed * .02);
    c.vx = b.vx - b.w * (c.pos.y - b.pos.y) + nx * kick * s + sx * k; c.vy = b.vy + b.w * (c.pos.x - b.pos.x) + ny * kick * s + sy * k; c.w = b.w;
    if (a < .06) c.life = 2.5;                                      // chips fade away
    world.add(c); out.push(c);
  });
  world.remove(b);
  return true;
}

// One finger = one blade. A cut happens when the stroke enters and then leaves a body.
export class Blade {
  constructor(world, x, y) {
    this.w = world; this.p = { x, y }; this.e = new Map();
    for (const b of world.bodies) if (b.inv && inside(b, x, y)) this.e.set(b, b.toLocal(x, y));
  }
  move(x, y, speed, cb) {
    const p = this.p, q = { x, y };
    for (const b of [...this.w.bodies]) {
      if (!b.inv) continue;
      const c = clipSeg(b, p, q); if (!c) continue;
      const [t0, t1] = c, at = t => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      let from = null;
      if (t0 > 1e-9) { if (t1 < 1) from = at(t0); else this.e.set(b, b.toLocal(at(t0).x, at(t0).y)); }
      else if (t1 < 1 && this.e.has(b)) from = b.toWorld(this.e.get(b));
      if (from && sliceBody(this.w, b, from, at(t1), speed)) { this.e.delete(b); cb && cb(from, at(t1), b); }
    }
    this.p = q;
  }
}
