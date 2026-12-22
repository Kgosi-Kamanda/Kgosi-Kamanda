// Draws the activity panel from GitHub's own contribution calendar.
// Run by .github/workflows/activity.yml. No dependencies.
import { readFileSync, writeFileSync } from 'node:fs';

const glyphs = JSON.parse(readFileSync(new URL('./glyphs.json', import.meta.url)));
const login = process.env.GITHUB_REPOSITORY_OWNER;
const THEMES = {
  dark: { card: '#24262b', line: '#3b3d44', bar: '#6d6a5f', acc: '#ffae00', text: '#edeae2', mut: '#a9a69f' },
  light: { card: '#ece8dd', line: '#cdc7b8', bar: '#a39d8d', acc: '#b00505', text: '#191b1f', mut: '#5c5b58' },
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

function draw(cal, t) {
  const days = cal.weeks.flatMap((w) => w.contributionDays);
  const weeks = cal.weeks.map((w) => ({ from: w.contributionDays[0].date, n: w.contributionDays.reduce((s, d) => s + d.contributionCount, 0) }));
  const active = days.filter((d) => d.contributionCount > 0).length;
  const last = days.at(-1).date;
  const best = weeks.reduce((a, b) => (b.n > a.n ? b : a));
  const until = `${Number(last.slice(8))} ${month(last)} ${last.slice(0, 4)}`;

  const x0 = 500, x1 = 1262, base = 268, top = 84, step = (x1 - x0) / weeks.length;
  let bars = '', labels = '', seen = weeks[0].from.slice(0, 7), lastLabel = 0;
  weeks.forEach((w, i) => {
    const x = x0 + i * step, h = w.n ? Math.max(4, ((base - top) * w.n) / best.n) : 2;
    bars += `<rect class="b" style="animation-delay:${(i * 0.02).toFixed(2)}s" x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${(step - 4).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${w === best ? t.acc : t.bar}"/>`;
    const m = w.from.slice(0, 7);
    if (m !== seen) {
      seen = m;
      if (x - lastLabel > 50 && x < x1 - 34) { labels += text(month(w.from), x, 298, 17, 400, t.mut); lastLabel = x; }
    }
  });
  const label = `${number(cal.totalContributions)} GitHub contributions in the 12 months to ${until}, on ${active} different days. Busiest week: ${best.n} contributions, from ${Number(best.from.slice(8))} ${month(best.from, 'long')}.`;
  const css = '.b{transform-box:fill-box;transform-origin:bottom;animation:g .7s ease-out backwards}@keyframes g{from{transform:scaleY(.4)}}@media(prefers-reduced-motion:reduce){*{animation:none!important}}';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1300 330" width="1300" height="330" role="img" aria-label="${label}"><title>${label}</title><style>${css}</style>`
    + `<rect x="1.5" y="1.5" width="1297" height="327" rx="25" fill="${t.card}" stroke="${t.line}" stroke-width="2"/>`
    + text(number(cal.totalContributions), 36, 112, 84, 700, t.text)
    + text('contributions in 12 months', 38, 150, 24, 500, t.text)
    + text(`Active on ${active} days`, 38, 216, 21, 400, t.mut)
    + text(`Best week: ${number(best.n)} contributions`, 38, 248, 21, 400, t.mut)
    + text(`Updated ${until}`, 38, 298, 17, 400, t.mut)
    + text('Contributions per week', x0, 52, 19, 500, t.acc)
    + `<path d="M${x0} ${base + 1}H${x1}" stroke="${t.line}" stroke-width="2"/>` + bars + labels + '</svg>\n';
}

const cal = process.env.SAMPLE ? JSON.parse(readFileSync(process.env.SAMPLE)) : await calendar();
for (const [name, theme] of Object.entries(THEMES)) writeFileSync(new URL(`../assets/activity-${name}.svg`, import.meta.url), draw(cal, theme));
console.log(`${cal.totalContributions} contributions drawn`);
