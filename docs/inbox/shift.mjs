// One shift at an invented shop's front desk. No page attached, so it can be tested.
export const TEAMS = ['Orders', 'Payments', 'Deliveries', 'Manager'];
export const LIMIT = 15; // seconds to reach the right team
export const PENALTY = 4; // seconds lost when a team sends a message back
const GAP = 3.6; // seconds between messages
const AUTO = 0.7; // seconds a rule takes

export const MESSAGES = [
  ['WhatsApp', 'Achieng', 'Do you have the blue kettle in stock?', 0],
  ['Email', 'Brian', 'Can I change my order from two chairs to three?', 0],
  ['Instagram', 'Wanjiru', 'How much is the reading lamp?', 0],
  ['Facebook', 'Otieno', 'Is the grey sofa still available?', 0],
  ['WhatsApp', 'Halima', 'I paid, but the app still says pending.', 1],
  ['Email', 'Kevin', 'Please send me a receipt for yesterday.', 1],
  ['X', 'Naliaka', 'I was charged twice for one lamp.', 1],
  ['WhatsApp', 'Mutua', 'Nimelipa mara mbili, tafadhali nisaidie.', 1, 'I have paid twice, please help me.'],
  ['Facebook', 'Zainab', 'Where is my parcel? It was due on Monday.', 2],
  ['WhatsApp', 'Kiprono', 'Can the driver come after five?', 2],
  ['Instagram', 'Moraa', 'The rider went to the wrong gate.', 2],
  ['WhatsApp', 'Juma', 'Mzigo wangu uko wapi?', 2, 'Where is my parcel?'],
  ['X', 'Atieno', 'Someone asked for my PIN and said they work for you.', 3],
  ['Facebook', 'Karanja', 'This is my third message. Nobody answers.', 3],
  ['Email', 'Nduta', 'The shelf broke and my son was nearly hurt.', 3],
  ['Email', 'Omar', 'I am a reporter. Who can I speak to?', 3],
].map(([channel, name, text, team, english], id) => ({ id, channel, name, text, team, english }));

const RULES = [/\b(in stock|order|how much|available)\b/i, /\b(paid|receipt|charged)\b/i, /\b(parcel|driver|rider)\b/i, /\bPIN\b/];

/** The team a message clearly belongs to, or null when the rules are unsure. */
export function sort(text) {
  const hits = RULES.flatMap((rule, team) => (rule.test(text) ? [team] : []));
  return hits.length === 1 ? hits[0] : null;
}

export function begin({ rules = false, clock = true, random = Math.random } = {}) {
  const order = [...MESSAGES];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { rules, clock, now: 0, coming: order.map((m, i) => ({ ...m, at: 0.4 + i * GAP })), open: [], done: [], over: false };
}

const finish = (s, m, how) => {
  s.open.splice(s.open.indexOf(m), 1);
  s.done.push({ ...m, how, waited: s.now - m.at });
  s.over = !s.open.length && !s.coming.length;
  return { type: how, message: m };
};

/** Moves time on and returns what happened. */
export function tick(s, seconds) {
  const events = [];
  if (s.over) return events;
  s.now += seconds;
  // With the clock off, the next message comes when the desk is clear.
  if (!s.clock && !s.open.length && s.coming.length) s.coming.forEach((m, i) => { m.at = s.now + i * GAP; });
  while (s.coming.length && s.coming[0].at <= s.now && (s.clock || !s.open.length)) {
    const m = { ...s.coming.shift(), sentBack: 0 };
    m.due = m.at + LIMIT;
    m.rule = s.rules ? sort(m.text) : null;
    s.open.push(m);
    events.push({ type: 'new', message: m });
  }
  for (const m of [...s.open]) {
    if (m.rule !== null) { if (s.now - m.at >= AUTO) events.push(finish(s, m, 'rule')); } else if (s.clock && s.now >= m.due) events.push(finish(s, m, 'late'));
  }
  return events;
}

/** Sends a message to a team. The wrong team sends it back and time is lost. */
export function send(s, id, team) {
  const m = s.open.find((x) => x.id === id && x.rule === null);
  if (!m || s.over) return null;
  if (m.team === team) return finish(s, m, 'you');
  m.sentBack++;
  m.due -= PENALTY;
  return { type: 'back', message: m, team };
}

export function score(s) {
  const met = s.done.filter((m) => m.how !== 'late');
  return {
    total: MESSAGES.length,
    met: met.length,
    late: s.done.length - met.length,
    byRule: s.done.filter((m) => m.how === 'rule').length,
    byYou: s.done.filter((m) => m.how === 'you').length,
    sentBack: s.done.reduce((n, m) => n + m.sentBack, 0),
    wait: s.done.reduce((n, m) => n + m.waited, 0) / (s.done.length || 1),
  };
}
