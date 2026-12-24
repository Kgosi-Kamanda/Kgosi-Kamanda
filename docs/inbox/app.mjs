import { LIMIT, TEAMS, begin, score, send, tick } from './shift.mjs';

const $ = (s) => document.querySelector(s);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const show = (id) => ['intro', 'desk', 'end'].forEach((s) => { $(`#${s}`).hidden = s !== id; });
const cards = new Map();
const runs = {};
let shift = null, chosen = null, last = 0;

TEAMS.forEach((name, team) => $('#teams').append(make('button', { type: 'button', onclick: () => route(team) }, make('kbd', { textContent: team + 1, ariaHidden: 'true' }), name)));

function start(rules) {
  shift = begin({ rules, clock: !$('#calm').checked });
  chosen = null;
  cards.clear();
  $('#queue').replaceChildren();
  $('#say').textContent = '';
  $('#mode').textContent = rules ? 'Rules on: they sort what they are sure of' : 'By hand: you sort everything';
  show('desk');
  scrollTo(0, 0);
  last = performance.now();
  requestAnimationFrame(frame);
}

function frame(time) {
  if (!shift) return;
  // A hidden tab stops the clock instead of losing the shift.
  const events = tick(shift, Math.min(0.25, (time - last) / 1000));
  last = time;
  events.forEach(react);
  draw();
  if (shift.over) finish(); else requestAnimationFrame(frame);
}

function react({ type, message: m, team }) {
  if (type === 'new') {
    const text = make('span', { className: 'text', textContent: m.text });
    if (m.english) text.append(make('small', { textContent: m.english }));
    const button = make('button', { type: 'button', onclick: () => { if (m.rule === null) { chosen = m.id; draw(); } } }, make('span', { className: 'who', textContent: `${m.name} on ${m.channel}` }), make('span', { className: 'left' }), text, make('i'));
    if (m.rule !== null) { button.classList.add('rule'); button.querySelector('.left').textContent = `Rule: ${TEAMS[m.rule]}`; }
    const card = make('li', {}, button);
    cards.set(m.id, card);
    $('#queue').append(card);
    if (m.rule === null) $('#say').textContent = `${m.name}: ${m.text}`;
    return;
  }
  if (type === 'back') {
    $('#say').textContent = `${TEAMS[team]} sent it back. ${m.name} is still waiting.`;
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
  $('#count').textContent = `${shift.done.length} of 16 done`;
  for (const m of mine) {
    const button = cards.get(m.id).firstChild;
    const left = Math.max(0, m.due - shift.now);
    button.setAttribute('aria-pressed', m.id === chosen);
    if (!shift.clock) { button.querySelector('i').hidden = true; continue; }
    button.classList.toggle('soon', left < 5);
    button.querySelector('.left').textContent = `${Math.ceil(left)}s`;
    button.querySelector('i').style.transform = `scaleX(${left / LIMIT})`;
  }
}

function route(team) {
  if (!shift || shift.over || chosen === null) return;
  const event = send(shift, chosen, team);
  if (event) { react(event); draw(); }
}

function finish() {
  const s = score(shift);
  const { rules, clock } = shift;
  runs[rules ? 'rules' : 'hand'] = { ...s, clock };
  shift = null;
  $('#verdict').textContent = s.late === 0 ? (s.sentBack ? 'Nobody was left waiting.' : 'A perfect shift.') : `${s.late} ${s.late === 1 ? 'customer' : 'customers'} waited too long.`;
  $('#lesson').textContent = rules
    ? `The rules sorted ${s.byRule} of the 16 at once and passed you the ${s.total - s.byRule} they were unsure about. Those are the ones that need a person.`
    : 'You read and sorted all 16 yourself. Now let the rules take the obvious ones and keep only the hard ones.';
  const cols = [['By hand', runs.hand], ['Rules on', runs.rules]].filter(([, r]) => r);
  const row = (name, f) => make('tr', {}, make('th', { scope: 'row', textContent: name }), ...cols.map(([, r]) => make('td', { textContent: f(r) })));
  $('#table').replaceChildren(make('table', {},
    make('thead', {}, make('tr', {}, make('th', { textContent: 'Your shift', scope: 'col' }), ...cols.map(([n]) => make('th', { textContent: n, scope: 'col' })))),
    make('tbody', {}, row('Answered in time', (r) => `${r.met} of 16`), row('Sorted by you', (r) => r.byYou), row('Sent to the wrong team', (r) => r.sentBack), row('Average wait', (r) => (r.clock ? `${r.wait.toFixed(1)}s` : 'No clock')))));
  $('#next').textContent = rules ? 'Run it by hand again' : 'Run it with the rules on';
  $('#next').onclick = () => start(!rules);
  $('#other').textContent = rules ? 'Keep the rules and retry' : 'Retry by hand';
  $('#other').onclick = () => start(rules);
  show('end');
  $('#verdict').focus();
}

$('[data-start]').onclick = () => start(false);
document.addEventListener('keydown', (e) => {
  const team = Number(e.key) - 1;
  if (shift && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && team in TEAMS) route(team);
});
