import { YESTERDAY } from './messages.mjs';
import { LIMIT, STARTER_RULES, TEAMS, TOTAL, begin, fromLink, mySort, score, send, sorter, tick, toLink, words } from './shift.mjs';

const $ = (s) => document.querySelector(s);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const show = (id) => { ['intro', 'desk', 'end', 'rules'].forEach((s) => { $(`#${s}`).hidden = s !== id; }); scrollTo(0, 0); };
const newSeed = () => Math.floor(Math.random() * 36 ** 6);
const people = (n) => `${n} ${n === 1 ? 'customer' : 'customers'}`;

const MODES = {
  hand: { column: 'By hand', label: 'By hand: you sort everything', rules: () => null },
  mine: { column: 'My rules', label: 'Rules on: they sort what they are sure of', rules: () => mySort },
  yours: { column: 'Your rules', label: 'Your rules, on customers they have never met', rules: () => sorter(lists()) },
};
const cards = new Map();
const runs = {};
const dare = fromLink(location.hash);
let shift = null, mode = 'hand', chosen = null, last = 0;

/* The shift */
TEAMS.forEach((name, team) => $('#teams').append(make('button', { type: 'button', onclick: () => route(team) }, make('kbd', { textContent: team + 1, ariaHidden: 'true' }), name)));

function start(which, seed = newSeed()) {
  mode = which;
  shift = begin({ rules: MODES[mode].rules(), clock: !$('#calm').checked, seed });
  chosen = null;
  cards.clear();
  $('#queue').replaceChildren();
  $('#say').textContent = 'Pick the team that should get the highlighted message.';
  $('#mode').textContent = MODES[mode].label;
  show('desk');
  last = performance.now();
  requestAnimationFrame(frame);
}

function frame(time) {
  if (!shift) return;
  // A hidden tab stops the clock instead of losing the shift.
  const events = tick(shift, Math.max(0, Math.min(0.25, (time - last) / 1000)));
  last = time;
  events.forEach(react);
  draw();
  if (shift.over) finish(); else requestAnimationFrame(frame);
}

function react({ type, message: m, team, byRule }) {
  if (type === 'new') {
    const text = make('span', { className: 'text', textContent: m.text });
    if (m.english) text.append(make('small', { textContent: m.english }));
    const button = make('button', { type: 'button', onclick: () => { if (m.rule === null) { chosen = m.id; draw(); } } }, make('span', { className: 'who', textContent: `${m.name} on ${m.channel}` }), make('span', { className: 'left' }), text, make('i'));
    if (m.rule !== null) { button.classList.add('rule'); button.querySelector('.left').textContent = `Rule: ${TEAMS[m.rule]}`; }
    const card = make('li', {}, button);
    cards.set(m.id, card);
    $('#queue').append(card);
    return;
  }
  if (type === 'back') {
    $('#say').textContent = byRule ? `Your rule sent ${m.name} to ${TEAMS[team]} by mistake. It is yours now.` : `${TEAMS[team]} sent it back. ${m.name} is still waiting.`;
    if (byRule) { cards.get(m.id).firstChild.classList.remove('rule'); cards.get(m.id).querySelector('.left').textContent = ''; return; }
    const b = $('#teams').children[team];
    b.classList.remove('no');
    void b.offsetWidth;
    b.classList.add('no');
    return;
  }
  cards.get(m.id).remove();
  cards.delete(m.id);
  if (chosen === m.id) chosen = null;
  if (type === 'late') $('#say').textContent = `Too late for ${m.name}. The manager has been told.`;
  if (type === 'you') $('#say').textContent = `${TEAMS[m.team]} has it. ${m.name} got an answer.`;
}

function draw() {
  const mine = shift.open.filter((m) => m.rule === null);
  if (!mine.some((m) => m.id === chosen)) chosen = mine[0]?.id ?? null;
  $('#quiet').hidden = shift.open.length > 0;
  $('#count').textContent = `${shift.done.length} of ${TOTAL} done`;
  for (const m of mine) {
    const button = cards.get(m.id).firstChild;
    const left = Math.max(0, m.due - shift.now);
    button.setAttribute('aria-pressed', m.id === chosen);
    if (!shift.clock) { button.querySelector('i').hidden = true; continue; }
    button.classList.toggle('soon', left < 4);
    button.querySelector('.left').textContent = `${Math.ceil(left)}s`;
    button.querySelector('i').style.transform = `scaleX(${left / LIMIT})`;
  }
}

function route(team) {
  if (!shift || shift.over || chosen === null) return;
  const event = send(shift, chosen, team);
  if (event) { react(event); draw(); }
}

/* The result */
function lesson(s) {
  if (mode === 'hand') {
    if (dare && shift.seed === dare.seed && shift.clock) return `The score to beat was ${dare.met} of ${TOTAL} with an average wait of ${dare.wait.toFixed(1)}s. You got ${s.met}, with ${s.wait.toFixed(1)}s.`;
    return s.late ? 'One person cannot read a rush fast enough. Now let the rules take the obvious messages.' : 'You read all sixteen yourself. Now see how few you need to touch with the rules on.';
  }
  if (mode === 'mine') return `The rules sorted ${s.byRule} of the ${TOTAL} and passed you ${s.toYou} they were unsure about. A good rule knows when to stay quiet. Can you write better ones?`;
  if (s.misled) return `Your rules sorted ${s.byRule} correctly and sent ${people(s.misled)} to the wrong team. A word that worked yesterday can mislead today.`;
  return `Your rules sorted ${s.byRule} of the ${TOTAL} without a single mistake, and left ${s.toYou} for you. Mine sort 11.`;
}

function finish() {
  const s = score(shift);
  runs[mode] = { ...s, clock: shift.clock, seed: shift.seed };
  $('#verdict').textContent = s.late ? `${people(s.late)} waited too long.` : s.sentBack ? 'Everyone got an answer in time.' : 'A perfect shift.';
  $('#lesson').textContent = lesson(s);
  const cols = Object.keys(MODES).filter((k) => runs[k]);
  const row = (name, f) => make('tr', {}, make('th', { scope: 'row', textContent: name }), ...cols.map((k) => make('td', { textContent: f(runs[k]) })));
  $('#table').replaceChildren(make('table', {},
    make('thead', {}, make('tr', {}, make('th', { textContent: `Out of ${TOTAL}`, scope: 'col' }), ...cols.map((k) => make('th', { textContent: MODES[k].column, scope: 'col' })))),
    make('tbody', {}, row('Answered in time', (r) => r.met), row('Left for you', (r) => r.toYou), row('Sent to the wrong team', (r) => r.sentBack), row('Average wait', (r) => (r.clock ? `${r.wait.toFixed(1)}s` : 'No clock')))));
  chart();
  const next = { hand: ['Now with the rules on', () => start('mine')], mine: ['Write your own rules', edit], yours: ['Change my rules', edit] }[mode];
  [$('#next').textContent, $('#next').onclick] = next;
  $('#dareyou').hidden = mode !== 'hand' || !shift.clock;
  $('#shared').textContent = '';
  shift = null;
  show('end');
  $('#verdict').focus();
}

function chart() {
  const list = [...shift.done].sort((a, b) => a.id - b.id);
  const slow = list.reduce((a, b) => (b.waited > a.waited ? b : a));
  const top = shift.clock ? LIMIT : slow.waited;
  const bars = list.map((m) => { const b = make('b', { className: m.how, title: `${m.name}: ${m.waited.toFixed(1)}s, ${TEAMS[m.team]}` }); b.style.height = `${Math.min(100, (m.waited / top) * 100)}%`; return b; });
  $('#chart').replaceChildren(...bars);
  $('#chart').setAttribute('role', 'img');
  $('#chart').setAttribute('aria-label', `How long each of the ${TOTAL} customers waited, in the order they wrote.`);
  $('#worst').textContent = `Each bar is one customer, in the order they wrote. ${slow.name} waited longest, ${slow.waited.toFixed(1)} seconds, with "${slow.text}"`;
}

$('#dareyou').onclick = async () => {
  const r = runs.hand;
  const url = location.href.split('#')[0] + toLink(r.seed, r.met, r.wait);
  const text = `I answered ${r.met} of ${TOTAL} customers in time. Same customers, your turn:`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text, url }); return; }
    await navigator.clipboard.writeText(`${text} ${url}`);
    $('#shared').textContent = 'Challenge copied. Paste it to a friend.';
  } catch (error) {
    if (error.name === 'AbortError') return;
    const box = make('input', { type: 'text', readOnly: true, value: `${text} ${url}`, ariaLabel: 'Your challenge' });
    $('#shared').replaceChildren('Copy this to a friend:', box);
    box.select();
  }
};

/* The rules */
const fields = TEAMS.map((name, i) => make('input', { type: 'text', value: STARTER_RULES[i], autocomplete: 'off', spellcheck: false, maxLength: 200, oninput: judge }));
$('#form').append(...TEAMS.map((name, i) => make('label', {}, name, fields[i])));
$('#form').onsubmit = (e) => e.preventDefault();
const lists = () => fields.map((f) => words(f.value));

function judge() {
  const rule = sorter(lists());
  const tally = { right: 0, wrong: 0, you: 0 };
  $('#tries').replaceChildren(...YESTERDAY.map((m) => {
    const team = rule(m.text);
    const kind = team === null ? 'you' : team === m.team ? 'right' : 'wrong';
    tally[kind]++;
    return make('li', { className: kind }, m.text, make('span', { textContent: { you: 'Left for you', right: `${TEAMS[m.team]}, correct`, wrong: `${TEAMS[team]}, but needs ${TEAMS[m.team]}` }[kind] }));
  }));
  $('#tally').textContent = `${tally.right} correct, ${tally.wrong} wrong, ${tally.you} left for you.`;
}
function edit() { judge(); show('rules'); $('#rulehead').focus(); }

$('#run').onclick = () => start('yours');
$('#reset').onclick = () => { fields.forEach((f, i) => { f.value = STARTER_RULES[i]; }); judge(); };
$('#again').onclick = () => start(mode);
$('#skip').onclick = edit;
$('#begin').onclick = () => start('hand', dare?.seed);
if (dare) {
  $('#dare').textContent = `A friend answered ${dare.met} of ${TOTAL} in time, with an average wait of ${dare.wait.toFixed(1)}s. Same customers, your turn.`;
  $('#begin').textContent = 'Take the challenge';
}
document.addEventListener('keydown', (e) => {
  const team = Number(e.key) - 1;
  if (shift && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && team in TEAMS) route(team);
});
