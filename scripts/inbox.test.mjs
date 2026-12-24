import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMIT, MESSAGES, PENALTY, begin, score, send, sort, tick } from '../docs/inbox/shift.mjs';

function play(options, act) {
  const s = begin(options);
  let steps = 0;
  while (!s.over) { tick(s, 0.1); act?.(s); assert.ok(++steps < 5000, 'the shift never ended'); }
  return s;
}
const perfect = (s) => s.open.filter((m) => m.rule === null).forEach((m) => send(s, m.id, m.team));

test('a rule is never wrong, and leaves five messages to a person', () => {
  const unsure = MESSAGES.filter((m) => sort(m.text) === null);
  for (const m of MESSAGES) assert.ok([null, m.team].includes(sort(m.text)), m.text);
  assert.equal(unsure.length, 5);
});
test('a message that fits two teams goes to a person', () => assert.equal(sort('I paid the driver'), null));
test('doing nothing makes every customer wait too long', () => assert.deepEqual([score(play({})).late, score(play({})).met], [16, 0]));
test('a perfect shift answers everyone', () => { const r = score(play({}, perfect)); assert.deepEqual([r.met, r.byYou, r.late], [16, 16, 0]); });
test('with the rules on, only the five hard ones reach you', () => {
  const r = score(play({ rules: true }, perfect));
  assert.deepEqual([r.byRule, r.byYou, r.late], [11, 5, 0]);
  assert.equal(score(play({ rules: true })).late, 5);
});
test('the wrong team sends it back and costs time', () => {
  const s = begin({});
  tick(s, 0.5);
  const m = s.open[0];
  assert.equal(send(s, m.id, (m.team + 1) % 4).type, 'back');
  assert.equal(m.due, m.at + LIMIT - PENALTY);
  assert.equal(send(s, m.id, m.team).type, 'you');
  assert.equal(send(s, m.id, m.team), null);
});
test('with the clock off nothing is late and one message comes at a time', () => {
  const s = begin({ clock: false });
  for (let i = 0; i < 900; i++) tick(s, 0.1);
  assert.deepEqual([s.open.length, s.done.length], [1, 0]);
  assert.equal(score(play({ clock: false }, perfect)).met, 16);
  assert.equal(score(play({ clock: false, rules: true }, perfect)).met, 16);
});
