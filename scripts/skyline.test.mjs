import test from 'node:test';
import assert from 'node:assert/strict';
import { CITY, FLAT, daysOf, pick, scene, stats } from '../docs/model.mjs';

const year = (counts, start = '2026-01-01') => daysOf({ start, counts });
const centre = (points) => [0, 1].map((k) => points.reduce((s, p) => s + p[k], 0) / points.length);

test('days land on the right weekday, and weeks start on Sunday', () => {
  const d = year([0, 0, 0, 1]); // 1 January 2026 is a Thursday
  assert.deepEqual(d.map((x) => [x.week, x.day]), [[0, 4], [0, 5], [0, 6], [1, 0]]);
});
test('a streak survives a quiet today but not a quiet yesterday', () => {
  assert.equal(stats(year([1, 1, 0, 2, 2, 2])).current, 3);
  assert.equal(stats(year([1, 1, 1, 0])).current, 3);
  assert.equal(stats(year([1, 1, 0, 0])).current, 0);
  assert.equal(stats(year([1, 1, 0, 5])).longest, 2);
  assert.equal(stats(year([0, 0, 0])).current, 0);
});
test('everything stays on the canvas, whichever way it is turned', () => {
  const d = year(Array.from({ length: 366 }, (_, i) => (i * 7) % 40));
  for (const [w, h] of [[1184, 540], [354, 320]]) for (let yaw = 0; yaw < 6.3; yaw += 0.3) for (const tilt of [0.2, 0.56, 1.3]) {
    for (const b of scene(d, { yaw, tilt, rise: 1 }, w, h)) for (const [x, y] of [...b.top, ...b.sides.flatMap((s) => s.points)]) assert.ok(x >= 0 && x <= w && y >= 0 && y <= h, `${yaw} ${tilt} ${x} ${y}`);
  }
});
test('pointing at a day finds that day, flat or standing', () => {
  const d = year(Array.from({ length: 366 }, (_, i) => (i === 200 ? 50 : 0)));
  for (const b of scene(d, FLAT, 1184, 540)) assert.equal(pick(scene(d, FLAT, 1184, 540), centre(b.top)), b.d);
  const city = scene(d, CITY, 1184, 540);
  assert.equal(pick(city, centre(city.find((b) => b.d.n).top)).i, 200);
  assert.equal(pick(city, [1, 1]), null);
});
