/* Orbit Tuesdays: the rules. No DOM, no storage, no network. Money is whole dollars and cents as numbers. */
(function (root) {
  'use strict';

  // Change a number here and the whole app follows.
  const CONFIG = {
    price: 25,        // dollars a venue would pay per Tuesday, after the free one
    minTeams: 2,
    maxTeams: 12,
    maxPeople: 8,     // most people at one table
    breakMinutes: 10,
  };

  // What each kind of question is worth and how long tables get. `awards` is [points, who gets them].
  const KINDS = {
    same: { name: 'Same brain', seconds: 45, how: 'Write down the answer you think most tables will write. Match the room to score.',
      awards: [[2, 'Wrote the most popular answer']] },
    fib: { name: 'Spot the fib', seconds: 30, how: 'Two of these are true. We made the other one up. Write down which.',
      awards: [[2, 'Spotted the fib']] },
    list: { name: 'Long list', seconds: 60, how: 'Write as many as you can before the chairs run out. Then swap sheets and count.',
      awards: [[3, 'Longest list'], [1, 'Second longest']] },
    close: { name: 'Closest wins', seconds: 30, how: 'Every answer is a number. No phones. Too high or too low, closest takes it.',
      awards: [[3, 'Closest number']] },
    dare: { name: 'Table dare', seconds: 90, how: 'Pens down, sleeves up. The whole table plays.',
      awards: [[3, 'Won the dare']] },
  };

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };

  // The next `n` Tuesdays. Today counts if it is a Tuesday and `time` has not passed yet.
  function tuesdays(now, n, time = '19:00') {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let ahead = (2 - d.getDay() + 7) % 7;
    if (ahead === 0 && `${pad(now.getHours())}:${pad(now.getMinutes())}` >= time) ahead = 7;
    return Array.from({ length: n }, (_, i) => addDays(iso(d), ahead + i * 7));
  }

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const day = (s) => { const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const clock = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`; };

  const later = (t, mins) => { const [h, m] = t.split(':').map(Number); const all = h * 60 + m + mins; return `${pad(Math.floor(all / 60) % 24)}:${pad(all % 60)}`; };

  // Every screen of the evening, in order. "Next" moves one along.
  function steps(night) {
    const out = [];
    night.rounds.forEach((round, r) => {
      out.push({ kind: 'round', r });
      round.questions.forEach((_, q) => out.push({ kind: 'ask', r, q }, { kind: 'reveal', r, q }));
      if (r === 1) out.push({ kind: 'break' });
    });
    out.push({ kind: 'tie' }, { kind: 'final' });
    return out;
  }

  // Scores live per question, so going back and changing one never double-counts.
  // scores = { "r.q": { teamId: points } }
  const total = (scores, id, skip) => Object.entries(scores).reduce((sum, [k, row]) => sum + (k === skip ? 0 : row[id] || 0), 0);

  // Give a table points on one question. Tap the same thing again to take them back.
  function award(scores, key, id, points) {
    const row = { ...scores[key] };
    if (row[id] === points) delete row[id]; else row[id] = points;
    return { ...scores, [key]: row };
  }

  // Highest first. Equal scores share a place: 1, 1, 3.
  function ranking(teams, scores, skip) {
    const rows = teams.map((t) => ({ ...t, points: total(scores, t.id, skip) })).sort((a, b) => b.points - a.points);
    rows.forEach((row, i) => { row.place = i && rows[i - 1].points === row.points ? rows[i - 1].place : i + 1; });
    return rows;
  }
  const leaders = (teams, scores, skip) => ranking(teams, scores, skip).filter((t) => t.place === 1);

  // Skip the tie-break unless the top tables really are level (ignoring points the tie-break itself gave).
  function move(list, pos, by, teams, scores) {
    let next = Math.min(list.length - 1, Math.max(0, pos + by));
    if (list[next].kind === 'tie' && leaders(teams, scores, 'tie').length < 2) next += by;
    return next;
  }

  const secondsLeft = (deadline, now) => Math.max(0, Math.ceil((deadline - now) / 1000));
  const people = (teams) => teams.reduce((sum, t) => sum + t.size, 0);
  const isOn = (plan, teams) => teams.length >= plan.need;

  function invite(plan, night) {
    return `Game night at ${plan.place || 'our place'}, Tuesday ${day(plan.date)}, ${clock(plan.time)}.\n`
      + `${night.pitch} Teams of 2 to 6. There’s a break in the middle, and it should be done by about ${clock(later(plan.time, 75))}.\n`
      + `It’s on when ${plan.need} tables say yes. Reply with a team name and how many of you.`;
  }

  // Did the night pay for itself? Extra takings, times what you keep of each dollar, minus the price.
  function payback({ normal, tonight, keep, price }) {
    const extra = tonight - normal;
    const kept = extra * keep / 100;
    return { extra, kept, after: Math.round((kept - price) * 100) / 100 };
  }
  // Extra people needed to cover the price. null when nobody could ever cover it.
  const breakEven = ({ spend, keep, price }) => (spend > 0 && keep > 0 ? Math.ceil(price / (spend * keep / 100) - 1e-9) : null);

  const dollars = (n) => `$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

  function report({ plan, night, teams, scores, back, money, pay, price }) {
    const top = leaders(teams, scores);
    const lines = [
      `${night.name}, Tuesday ${day(plan.date)}${plan.place ? ` at ${plan.place}` : ''}`,
      `${teams.length} tables, ${people(teams)} people`,
      `${top.length > 1 ? 'Winners' : 'Winner'}: ${top.map((t) => t.name).join(' and ')}, ${top[0].points} points`,
      `In for next Tuesday: ${back.length} of ${teams.length} tables`,
    ];
    if (money) {
      const p = payback({ ...money, price });
      lines.push(`Takings: ${dollars(p.extra)} ${p.extra < 0 ? 'less' : 'more'} than a normal Tuesday. At ${dollars(price)} a week that ${p.after < 0 ? `falls short by ${dollars(p.after)}` : `leaves ${dollars(p.after)}`}`);
    }
    if (pay) lines.push(`Would pay ${dollars(price)} for next Tuesday: ${pay === 'yes' ? 'yes' : pay === 'no' ? 'no' : `only at ${dollars(pay)}`}`);
    return lines.join('\n');
  }

  const api = { CONFIG, KINDS, tuesdays, addDays, day, clock, later, steps, total, award, ranking, leaders, move, secondsLeft, people, isOn, invite, payback, breakEven, dollars, report };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OrbitRules = api;
})(globalThis);
