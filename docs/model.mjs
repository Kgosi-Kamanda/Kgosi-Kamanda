// The numbers and the geometry, with no page attached, so both can be tested.
export const FLAT = { yaw: 0, tilt: Math.PI / 2, rise: 0 };
export const CITY = { yaw: 0.42, tilt: 0.56, rise: 1 };
const TALL = 13;

const at = (start, i) => new Date(Date.parse(`${start}T00:00:00Z`) + i * 864e5);

/** One entry a day, placed on a grid of weeks by weekdays. */
export function daysOf({ start, counts }) {
  const lead = at(start, 0).getUTCDay();
  const most = Math.max(1, ...counts);
  return counts.map((n, i) => ({ i, n, share: n / most, week: Math.floor((i + lead) / 7), day: (i + lead) % 7, date: at(start, i) }));
}

export function stats(days) {
  let run = 0;
  let longest = 0;
  for (const d of days) { run = d.n ? run + 1 : 0; longest = Math.max(longest, run); }
  // Today may not have begun, so a streak that reached yesterday still counts.
  let current = 0;
  for (let i = days.length - 1 - (days.at(-1).n ? 0 : 1); i >= 0 && days[i].n; i--) current++;
  const best = days.reduce((a, b) => (b.n > a.n ? b : a));
  return { longest, current, best, active: days.filter((d) => d.n).length };
}

/** Every day as screen polygons, furthest first, sized to fit the canvas. */
export function scene(days, view, width, height) {
  const weeks = days.at(-1).week + 1;
  const [sin, cos] = [Math.sin(view.yaw), Math.cos(view.yaw)];
  const [lay, stand] = [Math.sin(view.tilt), Math.cos(view.tilt)];
  const turn = (x, z) => [x * cos - z * sin, x * sin + z * cos];
  const put = (x, z, up) => { const [a, b] = turn(x - weeks / 2, z - 3.5); return [a, b * lay - up * stand]; };
  const tall = (d) => (d.n ? 0.35 + (TALL - 0.35) * d.share : 0) * view.rise;

  const wide = weeks * Math.abs(cos) + 7 * Math.abs(sin);
  const deep = (weeks * Math.abs(sin) + 7 * Math.abs(cos)) * lay;
  const over = TALL * view.rise * stand;
  const size = Math.min((width * 0.94) / wide, (height * 0.9) / (deep + over));
  const move = ([x, y]) => [width / 2 + x * size, height / 2 + (y + over / 2) * size];

  return days.map((d) => {
    const [x0, x1, z0, z1, up] = [d.week + 0.1, d.week + 0.9, d.day + 0.1, d.day + 0.9, tall(d)];
    const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    const sides = up * stand > 0.01 ? [[0, 1, 0, -1], [1, 2, 1, 0], [2, 3, 0, 1], [3, 0, -1, 0]].flatMap(([a, b, nx, nz]) => {
      const [lit, facing] = turn(nx, nz);
      if (facing <= 0.001) return [];
      return [{ shade: 0.2 + 0.26 * (1 - lit) / 2 + 0.1 * (1 - facing), points: [put(...corners[a], up), put(...corners[b], up), put(...corners[b], 0), put(...corners[a], 0)].map(move) }];
    }) : [];
    return { d, depth: turn(d.week + 0.5 - weeks / 2, d.day - 3)[1], top: corners.map((c) => move(put(...c, up))), sides };
  }).sort((a, b) => a.depth - b.depth);
}

export function inside([x, y], points) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [points[i], points[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** The nearest day under a point, or null. */
export function pick(boxes, point) {
  for (let i = boxes.length - 1; i >= 0; i--) if ([boxes[i].top, ...boxes[i].sides.map((s) => s.points)].some((p) => inside(point, p))) return boxes[i].d;
  return null;
}
