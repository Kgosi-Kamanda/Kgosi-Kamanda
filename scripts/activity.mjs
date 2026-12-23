// Draws the activity panel, and saves the data for docs/, from GitHub's own contribution calendar.
// Run by .github/workflows/activity.yml. No dependencies.
import { readFileSync, writeFileSync } from 'node:fs';

const glyphs = JSON.parse(readFileSync(new URL('./glyphs.json', import.meta.url)));
const login = process.env.GITHUB_REPOSITORY_OWNER;
const THEMES = {
  dark: { card: '#0d0d10', line: '#34343b', floor: '#1f1f25', low: '#6b4a10', acc: '#ffae00', text: '#f1eee6', mut: '#c9c6be', shade: '#000000', glow: 0.2 },
  light: { card: '#f6f3ea', line: '#cdc7b8', floor: '#e2dccd', low: '#f2cd86', acc: '#e89400', text: '#191b1f', mut: '#4a4945', shade: '#000000', glow: 0.22 },
};

async function calendar() {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.GH_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      query: 'query($l:String!){user(login:$l){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}',
      variables: { l: login },
    }),
  });
  const json = await res.json();
  const cal = json.data?.user?.contributionsCollection?.contributionCalendar;
  // Fail loudly: the old panel then stays, which beats a panel of zeros.
  if (!cal?.weeks?.length || !cal.totalContributions) throw new Error('No calendar: ' + JSON.stringify(json.errors ?? res.status));
  return cal;
}

const width = (s, size, w) => [...s].reduce((sum, c) => sum + (glyphs[w][c] ?? glyphs[w]['-'])[0] * size, 0);

// Text is drawn as outlines so it looks the same on every machine.
function text(s, x, y, size, w, fill, end = false) {
  let at = end ? x - width(s, size, w) : x;
  let out = '';
  for (const c of s) {
    const [advance, d] = glyphs[w][c] ?? glyphs[w]['-'];
    if (d) out += `<path transform="translate(${at.toFixed(1)} ${y}) scale(${size / 100})" d="${d}"/>`;
    at += advance * size;
  }
  return `<g fill="${fill}">${out}</g>`;
}

const month = (date, style = 'short') => new Date(date + 'T00:00:00Z').toLocaleString('en-GB', { month: style, timeZone: 'UTC' });
const number = (n) => n.toLocaleString('en-GB');

/** Mixes two colours: 0 gives the first, 1 gives the second. */
function mix(a, b, k) {
  const at = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * k).toString(16).padStart(2, '0')).join('');
}

// One step along the weeks goes right and slightly up; one step through the
// days of a week comes towards the viewer.
const WEEK = [21, -4];
const DAY = [10, 9];
const ORIGIN = [58, 420];
const TALLEST = 190;
const spot = (week, day, up = 0) => [ORIGIN[0] + week * WEEK[0] + day * DAY[0], ORIGIN[1] + week * WEEK[1] + day * DAY[1] - up];
const shape = (points, fill) => `<path fill="${fill}" d="M${points.map((p) => p.map((n) => +n.toFixed(1)).join(' ')).join('L')}Z"/>`;

/** One day: a tile when nothing happened, a tower when something did. */
function tower(week, day, count, most, t) {
  const gap = 0.12;
  const [w0, w1, d0, d1] = [week + gap, week + 1 - gap, day + gap, day + 1 - gap];
  const up = count ? 5 + (TALLEST - 5) * (count / most) : 0;
  const top = count ? mix(t.low, t.acc, Math.sqrt(count / most)) : t.floor;
  const roof = shape([spot(w0, d0, up), spot(w1, d0, up), spot(w1, d1, up), spot(w0, d1, up)], top);
  if (!count) return roof;
  return shape([spot(w0, d0, up), spot(w0, d1, up), spot(w0, d1), spot(w0, d0)], mix(top, t.shade, 0.42))
    + shape([spot(w0, d1, up), spot(w1, d1, up), spot(w1, d1), spot(w0, d1)], mix(top, t.shade, 0.22)) + roof;
}

function draw(cal, t) {
  const days = cal.weeks.flatMap((w) => w.contributionDays);
  const active = days.filter((d) => d.contributionCount > 0).length;
  const last = days.at(-1).date;
  const best = days.reduce((a, b) => (b.contributionCount > a.contributionCount ? b : a));
  const say = (date, style) => `${Number(date.slice(8))} ${month(date, style)}`;
  const until = `${say(last)} ${last.slice(0, 4)}`;

  // Drawn from the far right to the near left, so nearer towers cover further ones.
  let city = '';
  for (let w = cal.weeks.length - 1; w >= 0; w--) {
    const row = cal.weeks[w].contributionDays.map((d) => [new Date(d.date + 'T00:00:00Z').getUTCDay(), d.contributionCount]);
    city += `<g class="w" style="animation-delay:${(w * 0.025).toFixed(2)}s">${row.map(([day, n]) => tower(w, day, n, best.contributionCount, t)).join('')}</g>`;
  }
  let labels = '', seen = cal.weeks[0].contributionDays[0].date.slice(0, 7), lastWeek = -9;
  cal.weeks.forEach((w, i) => {
    const m = w.contributionDays[0].date.slice(0, 7);
    if (m === seen) return;
    seen = m;
    if (i - lastWeek < 3 || i > cal.weeks.length - 2) return;
    lastWeek = i;
    const [x, y] = spot(i, 7);
    labels += text(month(w.contributionDays[0].date), x + 2, y + 24, 17, 400, t.mut);
  });

  const total = number(cal.totalContributions);
  const label = `${total} GitHub contributions in the 12 months to ${until}, on ${active} different days. Best day: ${best.contributionCount} contributions, on ${say(best.date, 'long')}.`;
  const css = '.w{animation:r .7s ease-out backwards}@keyframes r{from{opacity:.35;transform:translateY(10px)}}@media(prefers-reduced-motion:reduce){*{animation:none!important}}';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1300 540" width="1300" height="540" role="img" aria-label="${label}"><title>${label}</title><style>${css}</style>`
    + `<defs><radialGradient id="g" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(700 190) scale(960 430)"><stop offset=".5" stop-color="${t.acc}" stop-opacity="0"/><stop offset="1" stop-color="${t.acc}" stop-opacity="${t.glow}"/></radialGradient></defs>`
    + `<rect x="1.5" y="1.5" width="1297" height="537" rx="28" fill="${t.card}"/><rect x="1.5" y="1.5" width="1297" height="537" rx="28" fill="url(#g)" stroke="${t.line}" stroke-width="2"/>`
    + text(total, 36, 112, 84, 700, t.text)
    + text('contributions in 12 months', 38, 152, 24, 500, t.text)
    + text(`Active on ${active} days`, 1262, 440, 21, 400, t.mut, true)
    + text(`Best day: ${number(best.contributionCount)} on ${say(best.date)}`, 1262, 470, 21, 400, t.mut, true)
    + text(`Updated ${until}`, 1262, 506, 17, 400, t.mut, true)
    + city + labels + '</svg>\n';
}

const cal = process.env.SAMPLE ? JSON.parse(readFileSync(process.env.SAMPLE)) : await calendar();
for (const [name, theme] of Object.entries(THEMES)) writeFileSync(new URL(`../assets/activity-${name}.svg`, import.meta.url), draw(cal, theme));
// The same numbers for the interactive page in docs/.
const all = cal.weeks.flatMap((w) => w.contributionDays);
writeFileSync(new URL('../docs/activity.json', import.meta.url), JSON.stringify({ start: all[0].date, total: cal.totalContributions, counts: all.map((d) => d.contributionCount) }) + '\n');
console.log(`${cal.totalContributions} contributions drawn`);
