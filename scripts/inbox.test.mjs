import test from 'node:test';
import assert from 'node:assert/strict';
import { POOL, YESTERDAY } from '../docs/inbox/messages.mjs';
import { LIMIT, PENALTY, STARTER_RULES, begin, fromLink, mySort, score, send, sorter, tick, toLink, words } from '../docs/inbox/shift.mjs';

const seeds = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);
function play(options, act) {
  const s = begin(options);
  let steps = 0;
  while (!s.over) { tick(s, 0.1); act?.(s); assert.ok(++steps < 5000, 'the shift never ended'); }
  return score(s);
}
const perfect = (s) => s.open.filter((m) => m.rule === null).forEach((m) => send(s, m.id, m.team));
/** Someone who always answers correctly, but needs time for each message. */
const steady = (seconds) => { let since = 0; return (s) => { const m = s.open.find((x) => x.rule === null); if (!m) { since = s.now; return; } if (s.now - since >= seconds) { send(s, m.id, m.team); since = s.now; } }; };

test('my rules are never wrong on any message in the pool', () => { for (const m of POOL) assert.ok([null, m.team].includes(mySort(m.text)), m.text); });
test('no message is used twice, and practice messages never turn up in a shift', () => {
  const all = [...POOL, ...YESTERDAY].map((m) => m.text);
  assert.equal(new Set(all).size, all.length);
});
test('every shift is equally hard: 16 messages, 11 for my rules, 5 for a person', () => {
  for (const seed of seeds) { const r = play({ seed, rules: mySort }, perfect); assert.deepEqual([r.met, r.byRule, r.toYou, r.sentBack], [16, 11, 5, 0]); }
});
test('the rush beats a careful person by hand, but not with the rules on', () => {
  for (const seed of seeds) {
    assert.ok(play({ seed }, steady(3)).late > 0, `by hand ${seed}`);
    assert.equal(play({ seed, rules: mySort }, steady(3)).late, 0, `with rules ${seed}`);
  }
});
test('a fast person can still win by hand', () => { for (const seed of seeds) assert.equal(play({ seed }, steady(2)).late, 0); });
test('doing nothing makes every customer wait too long', () => assert.equal(play({}).late, 16));
test('the wrong team sends it back and costs time', () => {
  const s = begin({});
  tick(s, 0.5);
  const m = s.open[0];
  assert.equal(send(s, m.id, (m.team + 1) % 4).type, 'back');
  assert.equal(m.due, m.at + LIMIT - PENALTY);
  assert.equal(send(s, m.id, m.team).type, 'you');
  assert.equal(send(s, m.id, m.team), null);
});
test('a bad rule misleads a customer, who then comes to you with less time', () => {
  const r = play({ rules: () => 0 }, perfect);
  assert.deepEqual([r.byRule, r.toYou, r.misled, r.met], [4, 12, 12, 16]);
});
test('rules match whole words, ignore case, and stay quiet when two teams fit', () => {
  const rule = sorter([['order'], ['paid', 'm-pesa'], [], ['pin', 'c++ (x)']]);
  assert.equal(rule('My ORDER, please'), 0);
  assert.equal(rule('A disorderly opinion'), null);
  assert.equal(rule('I paid for my order'), null);
  assert.equal(rule('Sent by M-Pesa.'), 1);
  assert.equal(rule('about c++ (x) today'), 3);
  assert.equal(sorter([[], [], [], []])('anything'), null);
  assert.deepEqual(words(' Paid, ,paid , Receipt,'), ['paid', 'receipt']);
});
test('the starter rules make mistakes worth fixing', () => {
  const rule = sorter(STARTER_RULES.map(words));
  assert.equal(YESTERDAY.filter((m) => ![null, m.team].includes(rule(m.text))).length, 2);
});
test('with the clock off nothing is late and one message comes at a time', () => {
  const s = begin({ clock: false });
  for (let i = 0; i < 900; i++) tick(s, 0.1);
  assert.deepEqual([s.open.length, s.done.length], [1, 0]);
  assert.equal(play({ clock: false }, perfect).met, 16);
  assert.equal(play({ clock: false, rules: () => 0 }, perfect).met, 16);
});
test('a challenge link brings the same customers, and junk is ignored', () => {
  assert.deepEqual(fromLink(toLink(123456, 14, 3.24)), { seed: 123456, met: 14, wait: 3.2 });
  const list = (seed) => begin({ seed }).coming.map((m) => m.name + m.text).join();
  assert.equal(list(9), list(9));
  assert.notEqual(list(9), list(10));
  for (const bad of ['', '#', '#a.17.3', '#<b>.1.1', '#aaaaaaaa.1.1', '#a.1']) assert.equal(fromLink(bad), null);
});
