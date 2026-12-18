import { World, Body } from './physics.js';
import { Blade } from './cut.js';
import { SCENES } from './scenes.js';

const $ = id => document.getElementById(id), cv = $('c'), ctx = cv.getContext('2d');
let W, H, S = 50, GY, dpr = 1, world, sc = 0, scene, cuts = 0, slow = false, bg, shake = 0, started = false;
const parts = [], flashes = [], trails = [], ptrs = new Map();

function load(i) {
  sc = (i + SCENES.length) % SCENES.length; world = new World();
  world.add(new Body([{ x: -80, y: -10 }, { x: 80, y: -10 }, { x: 80, y: 0 }, { x: -80, y: 0 }], { mat: 'ground', static: 1 }));
  scene = SCENES[sc].make(); scene.bodies.forEach(b => world.add(b));
  parts.length = flashes.length = 0; cuts = 0; ptrs.clear(); layout();
  $('scene').textContent = SCENES[sc].name; $('count').textContent = 'Cuts 0';
}
function layout() {
  GY = H * (W > H ? .8 : .74);
  S = Math.min((W - 32) / (scene.w + 1), (GY - 90) / (scene.h + .6), 72); bg = null;
}
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr; if (scene) layout();
}
addEventListener('resize', resize);

function paintBg() {
  bg = document.createElement('canvas'); bg.width = W * dpr; bg.height = H * dpr;
  const g = bg.getContext('2d'); g.scale(dpr, dpr);
  const sky = g.createLinearGradient(0, 0, 0, GY); sky.addColorStop(0, '#0f1229'); sky.addColorStop(.6, '#262b59'); sky.addColorStop(1, '#8a4c5e');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  let r = 7; const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#e9e4ff'; for (let i = 0; i < 70; i++) { g.globalAlpha = rand() * .6; g.fillRect(rand() * W, rand() * GY * .6, 1.5, 1.5); }
  g.globalAlpha = 1;
  const mx = W * .74, my = GY * .26, mr = Math.min(W, H) * .085, halo = g.createRadialGradient(mx, my, mr * .8, mx, my, mr * 3.2);
  halo.addColorStop(0, 'rgba(240,230,205,.28)'); halo.addColorStop(1, 'rgba(240,230,205,0)');
  g.fillStyle = halo; g.fillRect(0, 0, W, GY); g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill();
  [['#232850', .3, 5, .9], ['#181b3a', .18, 3, 2.3]].forEach(([c, h, f, o]) => {
    g.fillStyle = c; g.beginPath(); g.moveTo(0, GY);
    for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, GY - GY * h * (.55 + .3 * Math.sin(x / W * f + o) + .15 * Math.sin(x / W * f * 3.1 + o * 2)));
    g.lineTo(W, GY); g.fill();
  });
  g.fillStyle = '#0d0f22'; g.fillRect(0, GY, W, H - GY); g.fillStyle = '#3a3f6b'; g.fillRect(0, GY, W, 2);
}

const wp = e => ({ x: (e.clientX - W / 2) / S, y: (GY - e.clientY) / S });
cv.addEventListener('pointerdown', e => {
  if (!started) return; cv.setPointerCapture(e.pointerId);
  const p = wp(e), t = performance.now(), tr = [{ x: e.clientX, y: e.clientY, t }]; trails.push(tr);
  ptrs.set(e.pointerId, { b: new Blade(world, p.x, p.y), tr, p, t });
});
cv.addEventListener('pointermove', e => {
  const s = ptrs.get(e.pointerId); if (!s) return;
  for (const ev of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) {
    const p = wp(ev), t = performance.now(), sp = Math.min(40, Math.hypot(p.x - s.p.x, p.y - s.p.y) / Math.max((t - s.t) / 1000, .008));
    s.tr.push({ x: ev.clientX, y: ev.clientY, t }); s.b.move(p.x, p.y, sp, onCut); s.p = p; s.t = t;
  }
});
['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, e => ptrs.delete(e.pointerId)));

function onCut(P, Q, b) {
  $('count').textContent = 'Cuts ' + (++cuts); $('hint').classList.add('off');
  flashes.push({ P, Q, t: 0 }); shake = Math.min(5, Math.hypot(Q.x - P.x, Q.y - P.y) * 3);
  navigator.vibrate && navigator.vibrate(10);
  for (let i = 0; i < 9; i++) {
    const k = Math.random(), a = Math.random() * 6.28, sp = 1 + Math.random() * 3;
    parts.push({ x: P.x + (Q.x - P.x) * k, y: P.y + (Q.y - P.y) * k, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 1.5, r: Math.random() * 6, life: .7 + Math.random() * .5, c: Math.random() < .5 ? b.mat.cut : b.mat.k });
  }
}

function drawBody(b) {
  const a = b.life ? Math.min(1, b.life / .6) : 1, m = b.mat;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2 + b.pos.x * S, GY - b.pos.y * S); ctx.scale(S, -S); ctx.rotate(b.angle);
  ctx.beginPath(); b.v.forEach((v, i) => i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)); ctx.closePath();
  ctx.fillStyle = m.c; ctx.fill();
  ctx.save(); ctx.clip(); ctx.translate(b.texOff.x, b.texOff.y);
  ctx.fillStyle = b.shade > 0 ? `rgba(255,255,255,${b.shade})` : `rgba(0,0,0,${-b.shade})`; ctx.fillRect(-9, -9, 18, 18);
  ctx.strokeStyle = m.k; ctx.globalAlpha = .35 * a; ctx.lineWidth = .025; ctx.beginPath();
  for (const l of b.tex) { ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]); } ctx.stroke(); ctx.restore();
  ctx.globalAlpha = a; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (let i = 0; i < b.n; i++) {
    const v = b.v[i], w = b.v[(i + 1) % b.n]; ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(w.x, w.y);
    if (b.fresh[i]) { ctx.strokeStyle = m.cut; ctx.lineWidth = .09; ctx.save(); ctx.clip(); ctx.stroke(); ctx.restore(); }
    else { ctx.strokeStyle = m.k; ctx.lineWidth = .04; ctx.stroke(); }
  }
  ctx.restore();
}

let last = 0, acc = 0;
function frame(t) {
  const dt = Math.min((t - last) / 1000, .05); last = t;
  acc += dt * (slow ? .3 : 1); while (acc >= 1 / 120) { world.step(1 / 120); acc -= 1 / 120; }
  for (const b of [...world.bodies]) {
    if (b.life && (b.life -= dt) <= 0) world.remove(b);
    else if (b.pos.y < -25 || Math.abs(b.pos.x) > 40) world.remove(b);
  }
  if (!bg) paintBg();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.drawImage(bg, 0, 0, W, H);
  shake *= .85; if (shake > .2) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  for (const b of world.bodies) if (b.inv) drawBody(b);
  for (const p of parts) { p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  for (let i = parts.length; i--;) if (parts[i].life <= 0) parts.splice(i, 1);
  for (const p of parts) { ctx.fillStyle = p.c; ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillRect(W / 2 + p.x * S, GY - p.y * S, 1 + p.r * .6, 1 + p.r * .6); }
  ctx.globalAlpha = 1; ctx.lineCap = 'round';
  for (let i = flashes.length; i--;) {
    const f = flashes[i]; f.t += dt; if (f.t > .25) { flashes.splice(i, 1); continue; }
    const k = 1 - f.t / .25; ctx.strokeStyle = `rgba(255,255,255,${k})`; ctx.lineWidth = 1 + 5 * k * k;
    ctx.beginPath(); ctx.moveTo(W / 2 + f.P.x * S, GY - f.P.y * S); ctx.lineTo(W / 2 + f.Q.x * S, GY - f.Q.y * S); ctx.stroke();
  }
  const now = performance.now();
  for (let i = trails.length; i--;) {
    const tr = trails[i]; while (tr.length && now - tr[0].t > 200) tr.shift();
    if (!tr.length) { trails.splice(i, 1); continue; }
    for (let j = 1; j < tr.length; j++) {
      const k = 1 - (now - tr[j].t) / 200;
      ctx.strokeStyle = `rgba(190,215,255,${k * .35})`; ctx.lineWidth = 12 * k; ctx.beginPath(); ctx.moveTo(tr[j - 1].x, tr[j - 1].y); ctx.lineTo(tr[j].x, tr[j].y); ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${k})`; ctx.lineWidth = 3.5 * k; ctx.stroke();
    }
  }
  requestAnimationFrame(frame);
}

$('begin').onclick = () => { started = true; $('splash').classList.add('off'); };
$('reset').onclick = () => load(sc);
$('scene').onclick = () => load(sc + 1);
$('slow').onclick = e => { slow = !slow; e.currentTarget.setAttribute('aria-pressed', slow); };
let dip; addEventListener('beforeinstallprompt', e => { e.preventDefault(); dip = e; $('install').hidden = false; });
$('install').onclick = async () => { dip.prompt(); await dip.userChoice; $('install').hidden = true; };
if (/iphone|ipad/i.test(navigator.userAgent) && !navigator.standalone) $('ios').hidden = false;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

resize(); load(0); requestAnimationFrame(t => { last = t; frame(t); });
