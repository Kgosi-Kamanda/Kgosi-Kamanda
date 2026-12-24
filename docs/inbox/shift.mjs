// One shift at an invented shop's front desk. No page attached, so it can be tested.
import { CHANNELS, NAMES, POOL } from './messages.mjs';

export const TEAMS = ['Orders', 'Payments', 'Deliveries', 'Manager'];
export const TOTAL = 16;
export const LIMIT = 12; // seconds to reach the right team
export const PENALTY = 3; // seconds lost when a team sends a message back
const AUTO = 0.7; // seconds a rule takes
// Quiet, then a rush, then quiet again.
const gap = (i) => (i < 4 ? 3.2 : i < 12 ? 1.5 : 2.6);
// Each shift is equally hard: per team, how many clear messages and how many unclear ones.
const MIX = [[4, 0], [3, 1], [3, 1], [1, 3]];

const word = (w) => `(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`;

/** Turns "paid, receipt" into a list of words, dropping blanks and repeats. */
export const words = (line) => [...new Set(line.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean))].slice(0, 20);

/** Builds a sorter from one list of words per team. It returns a team, or null when none or several fit. */
export function sorter(lists) {
  const tests = lists.map((list) => (list.length ? new RegExp(list.map(word).join('|'), 'iu') : null));
  return (text) => {
    const hits = tests.flatMap((t, team) => (t?.test(text) ? [team] : []));
    return hits.length === 1 ? hits[0] : null;
  };
}

export const MY_RULES = [
  'in stock, order, how much, available, size, colour',
  'paid, receipt, charged, refund, invoice, payment, m-pesa',
  'parcel, driver, rider, deliver, delivered, arrived',
  'pin, scam, lawyer',
];
export const STARTER_RULES = ['order, how much', 'paid, receipt', 'parcel', 'pin'];
export const mySort = sorter(MY_RULES.map(words));

/** Repeatable random numbers, so a challenge link brings the same customers. */
export function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export function begin({ rules = null, clock = true, seed = 1 } = {}) {
  const random = dice(seed);
  const picked = MIX.flatMap(([clear, unclear], team) => {
    const mine = shuffle(POOL.filter((m) => m.team === team), random);
    return [...mine.filter((m) => mySort(m.text) !== null).slice(0, clear), ...mine.filter((m) => mySort(m.text) === null).slice(0, unclear)];
  });
  const names = shuffle(NAMES, random);
  let at = 0.4;
  const coming = shuffle(picked, random).map((m, id) => {
    const one = { ...m, id, name: names[id], channel: CHANNELS[Math.floor(random() * CHANNELS.length)], at };
    at += gap(id);
    return one;
  });
  return { rules, clock, seed, now: 0, coming, open: [], done: [], over: false };
}

function finish(s, m, how) {
  s.open.splice(s.open.indexOf(m), 1);
  s.done.push({ ...m, how, waited: s.now - m.at });
  s.over = !s.open.length && !s.coming.length;
  return { type: how, message: m };
}
function sendBack(s, m, team, byRule) {
  m.sentBack++;
  m.due -= PENALTY;
  if (byRule) { m.rule = null; m.misled = true; }
  return { type: 'back', message: m, team, byRule };
}

/** Moves time on and returns what happened. */
export function tick(s, seconds) {
  const events = [];
  if (s.over) return events;
  s.now += seconds;
  // With the clock off, the next message comes when the desk is clear.
  if (!s.clock && !s.open.length && s.coming.length) s.coming[0].at = s.now;
  while (s.coming.length && s.coming[0].at <= s.now && (s.clock || !s.open.length)) {
    const m = { ...s.coming.shift(), sentBack: 0, misled: false };
    m.due = m.at + LIMIT;
    m.rule = s.rules ? s.rules(m.text) : null;
    s.open.push(m);
    events.push({ type: 'new', message: m });
  }
  for (const m of [...s.open]) {
    if (m.rule !== null) {
      if (s.now - m.at >= AUTO) events.push(m.rule === m.team ? finish(s, m, 'rule') : sendBack(s, m, m.rule, true));
    } else if (s.clock && s.now >= m.due) events.push(finish(s, m, 'late'));
  }
  return events;
}

/** Sends a message to a team. The wrong team sends it back and time is lost. */
export function send(s, id, team) {
  const m = s.open.find((x) => x.id === id && x.rule === null);
  if (!m || s.over) return null;
  return m.team === team ? finish(s, m, 'you') : sendBack(s, m, team, false);
}

export function score(s) {
  const count = (f) => s.done.filter(f).length;
  return {
    late: count((m) => m.how === 'late'),
    met: count((m) => m.how !== 'late'),
    byRule: count((m) => m.how === 'rule'),
    toYou: count((m) => m.how !== 'rule'),
    misled: count((m) => m.misled),
    sentBack: s.done.reduce((n, m) => n + m.sentBack, 0),
    wait: s.done.reduce((n, m) => n + m.waited, 0) / (s.done.length || 1),
  };
}

/** A challenge link carries the shift and the score to beat, and nothing else. */
export const toLink = (seed, met, wait) => `#${seed.toString(36)}.${met}.${Math.round(wait * 10)}`;
export function fromLink(hash) {
  const m = /^#([0-9a-z]{1,6})\.(\d{1,2})\.(\d{1,3})$/.exec(hash);
  if (!m || Number(m[2]) > TOTAL) return null;
  return { seed: parseInt(m[1], 36), met: Number(m[2]), wait: Number(m[3]) / 10 };
}
