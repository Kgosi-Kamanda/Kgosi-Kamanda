import { CITY, FLAT, daysOf, pick, scene, stats } from './model.mjs';

const $ = (s) => document.querySelector(s);
const canvas = $('#city');
const pen = canvas.getContext('2d');
const tip = $('#tip');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const COLOURS = { amber: ['#5c4313', '#ffae00'], red: ['#5e2422', '#ff4d45'], green: ['#1c4d32', '#3ddc84'], blue: ['#26406b', '#6ea8ff'] };
const FLOOR = '#1b1b20';
const LATEST = 'https://raw.githubusercontent.com/Kgosi-Kamanda/Kgosi-Kamanda/main/docs/activity.json';

const say = (date, o = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) => date.toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
const things = (n, word) => `${n.toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`;
function mix(a, b, k) {
  const part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * k)).join()})`;
}
const dim = (rgb, k) => `rgb(${rgb.match(/\d+/g).map((v) => Math.round(v * (1 - k))).join()})`;

let days, boxes = [], chosen = null, colour = 'amber', shape = 'city', moving = 0;
// A narrow screen shows the city more end-on, so the towers stay readable.
const city = () => (canvas.clientWidth < 640 ? { ...CITY, yaw: 0.95, tilt: 0.66 } : { ...CITY });
let view;

function draw() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, w, h);
  boxes = scene(days, view, w, h);
  const fill = (points, style) => { pen.fillStyle = style; pen.beginPath(); points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y))); pen.closePath(); pen.fill(); };
  for (const box of boxes) {
    const top = box.d === chosen ? 'rgb(255,255,255)' : box.d.n ? mix(...COLOURS[colour], Math.sqrt(box.d.share)) : FLOOR;
    for (const side of box.sides) fill(side.points, dim(top, side.shade));
    fill(box.top, top);
  }
  place();
}

function place() {
  const box = chosen && boxes.find((b) => b.d === chosen);
  tip.hidden = !box;
  if (!box) return;
  const x = box.top.reduce((s, p) => s + p[0], 0) / 4;
  const y = Math.min(...box.top.map((p) => p[1]));
  const left = Math.max(0, Math.min(canvas.clientWidth - tip.offsetWidth, x - tip.offsetWidth / 2));
  const above = y - tip.offsetHeight - 10;
  tip.style.transform = `translate(${left}px,${above < 0 ? y + 24 : above}px)`;
}

function choose(day, aloud) {
  if (day === chosen) return;
  chosen = day;
  if (day) {
    const what = day.n ? things(day.n, 'contribution') : 'Nothing';
    tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: what }), say(day.date));
    if (aloud) $('#read').textContent = `${what} on ${say(day.date)}.`;
  }
  draw();
}

function glide(to) {
  cancelAnimationFrame(moving);
  if (calm.matches) { view = to; draw(); return; }
  const from = { ...view };
  let begun;
  const step = (time) => {
    begun ??= time;
    const t = Math.min(1, (time - begun) / 900);
    const k = 1 - (1 - t) ** 4;
    for (const key in to) view[key] = from[key] + (to[key] - from[key]) * k;
    draw();
    if (t < 1) moving = requestAnimationFrame(step);
  };
  moving = requestAnimationFrame(step);
}

let grip = null;
const point = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
canvas.addEventListener('pointerdown', (e) => { grip = { x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!grip) { if (e.pointerType === 'mouse') choose(pick(boxes, point(e))); return; }
  const [dx, dy] = [e.clientX - grip.x, e.clientY - grip.y];
  if (!grip.moved && Math.hypot(dx, dy) < 5) return;
  Object.assign(grip, { x: e.clientX, y: e.clientY, moved: true });
  if (shape === 'flat') return;
  cancelAnimationFrame(moving);
  view.yaw -= dx * 0.007;
  view.tilt = Math.max(0.2, Math.min(1.3, view.tilt + dy * 0.005));
  view.rise = 1;
  chosen = null;
  draw();
});
canvas.addEventListener('pointerup', (e) => { if (grip && !grip.moved) choose(pick(boxes, point(e)), true); grip = null; });
canvas.addEventListener('pointercancel', () => { grip = null; });
canvas.addEventListener('pointerleave', (e) => { if (!grip && e.pointerType === 'mouse') choose(null); });
canvas.addEventListener('blur', () => choose(null));
canvas.addEventListener('keydown', (e) => {
  const by = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (e.key === 'Escape') return choose(null);
  if (!by && e.key !== 'Home' && e.key !== 'End') return;
  e.preventDefault();
  const last = days.length - 1;
  const i = e.key === 'Home' ? 0 : e.key === 'End' || !chosen ? last : Math.max(0, Math.min(last, chosen.i + by));
  choose(days[i], true);
});
document.addEventListener('change', (e) => {
  if (e.target.name === 'shape') { shape = e.target.value; glide(shape === 'flat' ? { ...FLAT } : city()); }
  if (e.target.name === 'colour') { colour = e.target.value; document.documentElement.dataset.colour = colour; draw(); }
});

try {
  // The weekly commit does not republish this page, so ask the repository first.
  const load = async (url) => { const reply = await fetch(url, { signal: AbortSignal.timeout(4000) }); if (!reply.ok) throw new Error(reply.status); return reply.json(); };
  const data = await load(LATEST).catch(() => load('activity.json'));
  days = daysOf(data);
  const s = stats(days);
  $('#total').textContent = `${things(data.total, 'contribution')} on GitHub in twelve months.`;
  $('#stats').innerHTML = [['Active days', s.active, 'of the last year'], ['Best day', s.best.n, say(s.best.date, { day: 'numeric', month: 'long' })], ['Longest streak', things(s.longest, 'day'), 'without a gap'], ['Current streak', things(s.current, 'day'), `as of ${say(days.at(-1).date, { day: 'numeric', month: 'long' })}`]].map(([t, v, n]) => `<div><dt>${t}</dt><dd>${v}<small>${n}</small></dd></div>`).join('');
  view = calm.matches ? city() : { ...FLAT };
  new ResizeObserver(draw).observe(canvas);
  if (!calm.matches) setTimeout(() => shape === 'city' && glide(city()), 500);
} catch {
  $('.stage').hidden = true;
  $('#read').textContent = 'The numbers could not be loaded. Please refresh the page.';
}
