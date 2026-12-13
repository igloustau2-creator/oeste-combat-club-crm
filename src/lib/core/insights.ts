// Operational insights built on the same derived contacts. Each figure states its denominator.
import { AS_OF, days } from './normalise';
import { LEAD_TYPES, type Contact } from './build';

const median = (a: number[]) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export interface FunnelRow { channel: string; leads: number; attended: number; paid: number; days: number[]; median_days: number | null }
/** Trial request → came to a class within 30 days → paid within 60 days, by acquisition channel. */
export function trialFunnel(contacts: Contact[]) {
  const rows: Record<string, FunnelRow> = {};
  const all: FunnelRow = { channel: 'All channels', leads: 0, attended: 0, paid: 0, days: [], median_days: null };
  for (const c of contacts) {
    const ev = c.interactions.filter(i => i.occurred_at && !i.duplicate_of_content);
    const tr = ev.filter(i => LEAD_TYPES.includes(i.type)).sort((a, b) => a.occurred_at!.localeCompare(b.occurred_at!))[0];
    if (!tr) continue;
    if (ev.some(i => i.type === 'purchase' && i.occurred_at! < tr.occurred_at!)) continue;  // already a member: not a trial lead
    const t0 = tr.occurred_at!;
    const came = ev.some(i => i.type === 'class' && i.occurred_at! >= t0 && days(t0, i.occurred_at!) <= 30);
    const buy = ev.filter(i => i.type === 'purchase' && i.occurred_at! >= t0).sort((a, b) => a.occurred_at!.localeCompare(b.occurred_at!))[0];
    const paid = !!buy && days(t0, buy.occurred_at!) <= 60;
    if (days(t0, AS_OF) < 60 && !paid) continue;  // too recent to judge: left out of the denominator
    const ch = tr.channel || 'unknown';
    for (const o of [(rows[ch] ??= { channel: ch, leads: 0, attended: 0, paid: 0, days: [], median_days: null }), all]) {
      o.leads++;
      if (came) o.attended++;
      if (paid) { o.paid++; o.days.push(days(t0, buy.occurred_at!)); }
    }
  }
  const fin = (o: FunnelRow) => ({ ...o, median_days: median(o.days) });
  return { all: fin(all), byChannel: Object.values(rows).map(fin).sort((a, b) => b.leads - a.leads) };
}

/** Paying adults whose last 30 days of classes fell to 40% or less of their own previous rhythm. */
export function dropRisk(contacts: Contact[]) {
  const out = [];
  for (const c of contacts) {
    if (c.is_minor || !c.last_purchase || days(c.last_purchase, AS_OF) > 45) continue;
    const cls = c.interactions.filter(i => i.type === 'class' && i.occurred_at && !i.duplicate_of_content).map(i => days(i.occurred_at!, AS_OF));
    const recent = cls.filter(d => d >= 0 && d <= 30).length;
    const base = cls.filter(d => d > 30 && d <= 120).length / 3;  // per 30 days
    if (base < 2) continue;
    const ratio = recent / base;
    if (ratio <= 0.4) out.push({
      contact_id: c.contact_id, name: c.name, recent, baseline: Math.round(base * 10) / 10, score: Math.round((1 - ratio) * 100),
      last_class: c.interactions.find(i => i.type === 'class' && i.occurred_at)?.occurred_at || null, top_discipline: c.top_discipline,
      reach: c.reach_whatsapp ? 'whatsapp' : c.reach_email ? 'email' : 'staff only',
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Classes with no payment in the 45 days before them. The first class after a trial request is the free one. */
export function unpaidTraining(contacts: Contact[]) {
  const items = [];
  for (const c of contacts) {
    const ev = c.interactions.filter(i => i.occurred_at && !i.duplicate_of_content);
    const buys = ev.filter(i => i.type === 'purchase').map(i => i.occurred_at!);
    const trials = ev.filter(i => LEAD_TYPES.includes(i.type)).map(i => i.occurred_at!);
    const classes = ev.filter(i => i.type === 'class').sort((a, b) => a.occurred_at!.localeCompare(b.occurred_at!));
    let freeUsed = false, n = 0;
    let last: string | null = null;
    for (const k of classes) {
      const at = k.occurred_at!;
      if (buys.some(b => b <= at.slice(0, 10) + 'T99' && days(b, at) <= 45)) continue;
      if (!freeUsed && (trials.some(t => days(t, at) >= 0 && days(t, at) <= 30) || !buys.length)) { freeUsed = true; continue; }
      n++; last = at;
    }
    if (n) items.push({ contact_id: c.contact_id, name: c.name, classes: n, last, is_minor: c.is_minor, in_review: c.in_review, ever_paid: buys.length > 0 });
  }
  return items.sort((a, b) => b.classes - a.classes);
}

/** Booking app: missed and cancelled bookings in the last 180 days, and repeat no-shows in the last 90. */
export function noShows(contacts: Contact[]) {
  const t = { booked: 0, attended: 0, no_show: 0, cancelled: 0 };
  const byClass: Record<string, { label: string; booked: number; no_show: number; cancelled: number }> = {};
  const repeat = [];
  for (const c of contacts) {
    let ns90 = 0, at90 = 0;
    for (const i of c.interactions) {
      if (!['class', 'no_show', 'cancelled'].includes(i.type) || !i.occurred_at || i.duplicate_of_content) continue;
      const d = days(i.occurred_at, AS_OF);
      if (d < 0 || d > 180) continue;
      const k = i.type === 'class' ? 'attended' : (i.type as 'no_show' | 'cancelled');
      t.booked++; t[k]++;
      const b = (byClass[i.label] ??= { label: i.label, booked: 0, no_show: 0, cancelled: 0 });
      b.booked++;
      if (k !== 'attended') b[k]++;
      if (d <= 90) { if (k === 'no_show') ns90++; if (k === 'attended') at90++; }
    }
    if (ns90 >= 2) repeat.push({ contact_id: c.contact_id, name: c.name, no_shows: ns90, attended: at90, top_discipline: c.top_discipline, is_minor: c.is_minor });
  }
  const classes = Object.values(byClass).filter(b => b.booked >= 20).sort((a, b) => b.no_show / b.booked - a.no_show / a.booked);
  return { ...t, classes, repeat: repeat.sort((a, b) => b.no_shows - a.no_shows) };
}

/** Attended classes per weekday and start time over the last 26 weeks. */
export function slotDemand(contacts: Contact[]) {
  const m: Record<string, number> = {};
  let total = 0;
  for (const c of contacts) for (const i of c.interactions) {
    if (i.type !== 'class' || !i.occurred_at || i.occurred_at.length < 16 || days(i.occurred_at, AS_OF) > 182 || days(i.occurred_at, AS_OF) < 0) continue;
    const wd = new Date(i.occurred_at.slice(0, 10) + 'T00:00:00Z').getUTCDay();
    const k = wd + '|' + i.occurred_at.slice(11, 16);
    m[k] = (m[k] || 0) + 1; total++;
  }
  return { total, slots: Object.entries(m).map(([k, n]) => ({ weekday: +k.split('|')[0], time: k.split('|')[1], n })).sort((a, b) => b.n - a.n) };
}
