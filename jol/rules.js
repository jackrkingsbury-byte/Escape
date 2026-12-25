/* Jol — the rules. No DOM, no storage, no network. All money is whole cents. */
(function (root) {
  'use strict';

  // Change a number here and the whole app follows.
  const CONFIG = {
    registerFee: 4900,        // R49 to register an event
    cutPercent: 10,           // Jol's share of ticket sales
    feeCountsTowardCut: true, // the R49 comes off the 10%, so hosts never pay twice
    cardPercent: 2.9,         // Paystack SA local cards, before VAT
    cardFlat: 100,            // R1, before VAT
    vatPercent: 15,
    houseCap: 40,
    eventCap: 300,
    minPrice: 2000,
    maxPrice: 100000,
  };

  const rand = (cents) => {
    const neg = cents < 0, abs = Math.abs(Math.round(cents));
    const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const c = abs % 100;
    return (neg ? '-R' : 'R') + whole + (c ? '.' + String(c).padStart(2, '0') : '');
  };

  const toCents = (text) => {
    const t = String(text).trim().replace(/^R/i, '').replace(/\s/g, '').replace(',', '.');
    return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(parseFloat(t) * 100) : NaN;
  };

  const cardCost = (charged) => charged <= 0 ? 0 :
    Math.round((charged * CONFIG.cardPercent / 100 + CONFIG.cardFlat) * (1 + CONFIG.vatPercent / 100));

  // What the buyer pays, so that the full ticket price is left after card costs.
  function checkout(price) {
    if (price <= 0) return { price: 0, bookingFee: 0, total: 0 };
    const vat = 1 + CONFIG.vatPercent / 100;
    let total = Math.ceil((price + CONFIG.cardFlat * vat) / (1 - CONFIG.cardPercent / 100 * vat));
    while (total - cardCost(total) < price) total++;
    return { price, bookingFee: total - price, total };
  }

  const live = (ev) => ev.guests.filter((g) => g.status === 'going' || g.status === 'in');

  function money(ev) {
    const sold = live(ev);
    const sales = sold.reduce((s, g) => s + g.paid, 0);
    const cut = Math.round(sales * CONFIG.cutPercent / 100);
    const fee = ev.type === 'event' && ev.feePaid ? CONFIG.registerFee : 0;
    const credit = CONFIG.feeCountsTowardCut ? Math.min(fee, cut) : 0;
    return {
      sold: sold.length, sales, cut, credit,
      fromSales: cut - credit,
      hostGets: sales - (cut - credit),
      jolGets: fee + cut - credit,
    };
  }

  // The working day after the event ends. Weekends are skipped; public holidays are not.
  function payoutDate(endsAt) {
    const d = new Date(endsAt);
    do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6);
    d.setHours(9, 0, 0, 0);
    return d;
  }

  function payoutStatus(ev, now) {
    if (ev.status === 'cancelled') return 'refunded';
    if (ev.status !== 'live' || money(ev).sales === 0) return 'none';
    return now >= payoutDate(ev.endsAt) ? 'due' : 'held';
  }

  // Everything wrong with a draft, keyed by field.
  function problems(d, now) {
    const e = {};
    const cap = d.type === 'house' ? CONFIG.houseCap : CONFIG.eventCap;
    if (!String(d.title || '').trim()) e.title = 'Give it a name.';
    if (!String(d.place || '').trim()) e.place = d.type === 'house' ? 'Add the address. Only guests you approve see it.' : 'Add the venue.';
    const s = new Date(d.startsAt).getTime(), f = new Date(d.endsAt).getTime();
    if (!(s > now)) e.startsAt = 'Pick a start time in the future.';
    if (!(f > s)) e.endsAt = 'The end has to be after the start.';
    else if (f - s > 24 * 3600e3) e.endsAt = 'Keep it under 24 hours.';
    if (!(Number.isInteger(d.capacity) && d.capacity >= 1 && d.capacity <= cap)) e.capacity = `Choose between 1 and ${cap} people.`;
    if (d.type === 'house') {
      if (d.price) e.price = 'House parties are free. Register it as an event to sell tickets.';
      if (!d.adultThere) e.adultThere = 'An adult has to be there.';
    } else if (d.price !== 0 && !(d.price >= CONFIG.minPrice && d.price <= CONFIG.maxPrice)) {
      e.price = `Make it free, or charge ${rand(CONFIG.minPrice)} to ${rand(CONFIG.maxPrice)}.`;
    }
    if (d.type === 'event' && !d.venueOk) e.venueOk = 'Get a yes from the venue first.';
    if (d.alcohol && d.ages !== '18') e.ages = 'Events with alcohol have to be 18+.';
    return e;
  }

  // What still stands between a valid draft and going live.
  function stepsToPublish(ev, host) {
    if (ev.type === 'house') return [];
    const steps = [];
    if (host.idCheck !== 'passed') steps.push('id');
    if (!ev.feePaid) steps.push('fee');
    return steps;
  }

  function canJoin(ev, now) {
    if (ev.status === 'cancelled') return { ok: false, why: 'This was cancelled.' };
    if (ev.status !== 'live') return { ok: false, why: 'This isn’t open yet.' };
    if (now >= new Date(ev.endsAt).getTime()) return { ok: false, why: 'This is over.' };
    if (live(ev).length >= ev.capacity) return { ok: false, why: ev.type === 'house' ? 'The guest list is full.' : 'Sold out.' };
    return { ok: true };
  }

  const placeFor = (ev, guest, isHost) =>
    ev.type !== 'house' || isHost || (guest && (guest.status === 'going' || guest.status === 'in')) ? ev.place : null;

  function checkIn(ev, code, now) {
    const want = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const g = ev.guests.find((x) => x.code === want);
    if (!g || g.status === 'asked' || g.status === 'refunded') return { ok: false, why: 'Not on the list.' };
    if (ev.status !== 'live') return { ok: false, why: 'This event isn’t running.' };
    if (g.status === 'in') return { ok: false, why: `${g.name} is already in.`, guest: g };
    g.status = 'in'; g.inAt = now;
    return { ok: true, guest: g };
  }

  // Host cancels: every buyer gets back all they paid, booking fee included.
  function cancel(ev) {
    let refunded = 0, count = 0;
    for (const g of ev.guests) {
      if (g.status === 'refunded') continue;
      if (g.total) { refunded += g.total; count++; }
      g.status = 'refunded';
    }
    ev.status = 'cancelled';
    return { refunded, count };
  }

  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
  function newCode(len, taken) {
    let c;
    do {
      const b = root.crypto.getRandomValues(new Uint8Array(len * 2));
      c = Array.from(b).filter((n) => n < ALPHABET.length * 8).slice(0, len).map((n) => ALPHABET[n % ALPHABET.length]).join('');
    } while (c.length < len || (taken && taken.has(c)));
    return c;
  }

  const api = { CONFIG, rand, toCents, cardCost, checkout, live, money, payoutDate, payoutStatus, problems, stepsToPublish, canJoin, placeFor, checkIn, cancel, newCode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.JolRules = api;
})(globalThis);
