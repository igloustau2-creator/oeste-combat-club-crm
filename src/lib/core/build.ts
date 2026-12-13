// Golden record: from the resolved source rows to one profile per active contact.
// Every attribute here is derived from source rows; nothing is typed by hand.
import { AS_OF, days, discipline, isMobile, isTick, normAmount, normYesNo } from './normalise';
import { SOURCES, rootOf, rowOrder, type Row, type SourceName, type State } from './resolve';

export type InteractionType = 'purchase' | 'trial_request' | 'class' | 'no_show' | 'cancelled' | 'walk_in' | 'social_message';
/** Ways a new person first gets in touch: each one starts the trial funnel. */
export const LEAD_TYPES: InteractionType[] = ['trial_request', 'walk_in', 'social_message'];
export interface Interaction {
  type: InteractionType; label: string; amount: number | null; discipline: string | null; channel: string | null;
  coach?: string; booked_at?: string; occurred_at: string | null; source_name: SourceName; source_row_id: string; duplicate_of_content: boolean;
}
export interface ConsentEvent { channel: 'email' | 'whatsapp'; status: 'granted' | 'withdrawn'; at: string; source: string }
export interface Consent { events: ConsentEvent[]; email: ConsentEvent | null; whatsapp: ConsentEvent | null }
export type Lifecycle = 'prospect' | 'customer' | 'repeat' | 'lapsed';

export interface Contact {
  contact_id: number; name: string | null; name_key: string | null;
  email: string | null; emails: string[]; phone: string | null; phones: string[]; city: string | null;
  sources: SourceName[]; n_rows: number; created_pass: number;
  first_seen: string | null; last_activity: string | null; days_since_activity: number | null;
  first_purchase: string | null; last_purchase: string | null; days_since_purchase: number | null; days_since_first_purchase: number | null;
  n_purchases: number; spend: number; spend_12m: number; n_classes: number; classes_90d: number;
  n_no_shows: number; n_cancelled: number; no_show_rate: number | null;
  disciplines: string[]; top_discipline: string | null;
  habit: { weekday: number; hour: string; share: number } | null;
  lifecycle: Lifecycle; consent: Consent;
  email_usable: boolean; wa_usable: boolean; is_minor: boolean;
  reach_email: boolean; reach_whatsapp: boolean; reach_any: boolean;
  value_decile: number | null;
  interactions: Interaction[]; rows: Row[]; in_review: boolean;
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase());
/** Display name from the raw value: "SURNAMES, FIRST" reordered, all-caps or all-lowercase title-cased. */
function displayName(r: Row): string | null {
  const raw = SOURCES[r.src].map(r.raw).name || '';
  if (!r.name) return null;
  let t = raw.trim().replace(/\s+/g, ' ');
  const p = t.split(',');
  if (p.length === 2) t = p[1].trim() + ' ' + p[0].trim();
  return /^[^a-záéíóúñü]*$/.test(t) || t === t.toLowerCase() ? titleCase(t) : t;
}

/** One interaction per source row, newest first. */
export function interactionsOf(rows: Row[]): Interaction[] {
  const out: Interaction[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const R = r.raw;
    let it: Omit<Interaction, 'occurred_at' | 'source_name' | 'source_row_id' | 'duplicate_of_content'>;
    if (r.src === 'billing') it = { type: 'purchase', label: R.plan, amount: normAmount(R.importe_eur), discipline: null, channel: R.metodo };
    else if (r.src === 'web_leads') it = { type: 'trial_request', label: 'Trial request · ' + R.discipline_interest, amount: null, discipline: R.discipline_interest, channel: R.how_heard };
    else if (r.src === 'walk_ins') it = { type: 'walk_in', label: 'Walk-in · ' + R.interes, amount: null, discipline: R.interes || null, channel: 'walk-in' };
    else if (r.src === 'social') it = { type: 'social_message', label: (R.platform === 'facebook' ? 'Facebook' : 'Instagram') + ' message', amount: null, discipline: null, channel: R.platform + ' DM' };
    else it = { type: R.status === 'no_show' ? 'no_show' : R.status === 'cancelled' ? 'cancelled' : 'class', label: R.class, amount: null, discipline: discipline(R.class), channel: 'booking app', coach: R.coach, booked_at: R.booked_at };
    // Decision D7: an exact duplicate submission (same source, same content, different id) is one event, not two.
    const sig = r.src + '|' + JSON.stringify({ ...R, [SOURCES[r.src].id]: null });
    const dup = seen.has(sig);
    seen.add(sig);
    out.push({ ...it, occurred_at: r.date, source_name: r.src, source_row_id: r.id, duplicate_of_content: dup });
  }
  return out.sort((a, b) => (b.occurred_at || '').localeCompare(a.occurred_at || ''));
}

/** Consent statements per channel; the latest one wins (D5). An unticked web box is no statement. DMs give none. */
export function consentOf(rows: Row[]): Consent {
  const ev: ConsentEvent[] = [];
  for (const r of rows) {
    if (!r.date) continue;
    if (r.src === 'billing') {
      const v = normYesNo(r.raw.acepta_newsletter);
      if (v !== null) ev.push({ channel: 'email', status: v ? 'granted' : 'withdrawn', at: r.date, source: r.key });
    }
    if (r.src === 'web_leads') {
      if (normYesNo(r.raw.marketing_optin) === true) ev.push({ channel: 'email', status: 'granted', at: r.date, source: r.key });
      if (normYesNo(r.raw.whatsapp_optin) === true) ev.push({ channel: 'whatsapp', status: 'granted', at: r.date, source: r.key });
    }
    // The walk-in sheet has paper tick boxes: a tick is consent, an empty box is no statement.
    if (r.src === 'walk_ins') {
      if (isTick(r.raw.acepta_email)) ev.push({ channel: 'email', status: 'granted', at: r.date, source: r.key });
      if (isTick(r.raw.acepta_whatsapp)) ev.push({ channel: 'whatsapp', status: 'granted', at: r.date, source: r.key });
    }
    // Decision (13 Dec): a social-media message is never consent to marketing, even when it shares a phone.
  }
  ev.sort((a, b) => a.at.localeCompare(b.at));
  const cur: Partial<Record<'email' | 'whatsapp', ConsentEvent>> = {};
  for (const e of ev) cur[e.channel] = e;
  return { events: ev, email: cur.email || null, whatsapp: cur.whatsapp || null };
}

/** Lifecycle (D6, confirmed: 60 days). Prospect never paid; lapsed = paid before, nothing for 60 days. */
export function lifecycleOf(nPurchases: number, daysSinceActivity: number | null): Lifecycle {
  if (nPurchases === 0) return 'prospect';
  if (daysSinceActivity !== null && daysSinceActivity > 60) return 'lapsed';
  return nPurchases === 1 ? 'customer' : 'repeat';
}

export function build(rows: Row[], st: State): Contact[] {
  const byKey = Object.fromEntries(rows.map(r => [r.key, r]));
  const members: Record<number, Row[]> = {};
  for (const [k, l] of Object.entries(st.links)) {
    const r = byKey[k];
    if (!r) continue;
    (members[rootOf(st, l.contact_id)] ??= []).push(r);
  }
  const openReview = st.review.filter(r => r.status === 'open').map(r => new Set(r.contacts.map(x => rootOf(st, x))));
  const out: Contact[] = [];
  for (const [cid, rs] of Object.entries(members)) {
    const id = +cid;
    if (st.contacts[id].merged_into) continue;
    rs.sort(rowOrder);
    const inter = interactionsOf(rs);
    // A cancelled or missed booking is shown in the history but is not activity (it does not stop someone lapsing)
    const all = inter.filter(i => !i.duplicate_of_content && i.occurred_at);
    const real = all.filter(i => i.type !== 'no_show' && i.type !== 'cancelled');
    const noShows = all.filter(i => i.type === 'no_show');
    const cancels = all.filter(i => i.type === 'cancelled');
    const buys = real.filter(i => i.type === 'purchase');
    const classes = real.filter(i => i.type === 'class');
    const pref: SourceName[] = ['billing', 'web_leads', 'walk_ins', 'app_bookings', 'social'];
    const accents = (r: Row) => (/[À-ſ]/.test(SOURCES[r.src].map(r.raw).name || '') ? 1 : 0);  // keep the spelling that carries more information
    const named = rs.filter(r => r.name).sort((a, b) => b.name!.tokens.length - a.name!.tokens.length || accents(b) - accents(a) || pref.indexOf(a.src) - pref.indexOf(b.src) || (b.date || '').localeCompare(a.date || ''));
    const emails = [...new Set(rs.slice().reverse().map(r => r.email).filter(Boolean) as string[])];
    const phones = [...new Set(rs.slice().reverse().map(r => r.phone).filter(Boolean) as string[])];
    const cityCount: Record<string, number> = {};
    rs.forEach(r => { if (r.city) cityCount[r.city] = (cityCount[r.city] || 0) + 1; });
    const city = Object.keys(cityCount).sort((a, b) => cityCount[b] - cityCount[a])[0] || null;
    const dates = (l: Interaction[]) => l.map(i => i.occurred_at!).sort();
    const last = real.length ? dates(real).pop()! : null;
    const first = real.length ? dates(real)[0] : null;
    const lastBuy = buys.length ? dates(buys).pop()! : null;
    const firstBuy = buys.length ? dates(buys)[0] : null;
    const spend = buys.reduce((a, i) => a + (i.amount || 0), 0);
    const spend12 = buys.filter(i => days(i.occurred_at!, AS_OF) <= 365).reduce((a, i) => a + (i.amount || 0), 0);
    const disc: Record<string, number> = {};
    classes.forEach(i => { if (i.discipline) disc[i.discipline] = (disc[i.discipline] || 0) + 1; });
    real.filter(i => LEAD_TYPES.includes(i.type)).forEach(i => { if (i.discipline) disc[i.discipline] = disc[i.discipline] || 0; });
    const wd: Record<string, number> = {};
    classes.forEach(i => { const k = new Date(i.occurred_at!.slice(0, 10) + 'T00:00:00Z').getUTCDay() + '|' + (i.occurred_at!.slice(11, 13) || ''); wd[k] = (wd[k] || 0) + 1; });
    const topSlot = Object.keys(wd).sort((a, b) => wd[b] - wd[a])[0];
    const consent = consentOf(rs);
    const dsl = last ? days(last, AS_OF) : null;
    const emailOK = emails.length > 0;
    const waOK = phones.some(isMobile);
    const reach_email = emailOK && consent.email?.status === 'granted';
    const reach_whatsapp = waOK && consent.whatsapp?.status === 'granted';
    out.push({
      contact_id: id, name: named[0] ? displayName(named[0]) : null, name_key: named[0] ? named[0].name!.full : null,
      email: emails[0] || null, emails, phone: phones[0] || null, phones, city,
      sources: [...new Set(rs.map(r => r.src))], n_rows: rs.length, created_pass: st.contacts[id].created_pass,
      first_seen: first, last_activity: last, days_since_activity: dsl, first_purchase: firstBuy, last_purchase: lastBuy,
      days_since_purchase: lastBuy ? days(lastBuy, AS_OF) : null, days_since_first_purchase: firstBuy ? days(firstBuy, AS_OF) : null,
      n_purchases: buys.length, spend, spend_12m: spend12, n_classes: classes.length,
      classes_90d: classes.filter(i => days(i.occurred_at!, AS_OF) <= 90).length,
      n_no_shows: noShows.length, n_cancelled: cancels.length,
      no_show_rate: classes.length + noShows.length ? noShows.length / (classes.length + noShows.length) : null,
      disciplines: Object.keys(disc), top_discipline: Object.keys(disc).sort((a, b) => disc[b] - disc[a])[0] || null,
      habit: topSlot && wd[topSlot] >= 3 && wd[topSlot] / classes.length >= 0.5 ? { weekday: +topSlot.split('|')[0], hour: topSlot.split('|')[1], share: wd[topSlot] / classes.length } : null,
      lifecycle: lifecycleOf(buys.length, dsl), consent,
      email_usable: emailOK, wa_usable: waOK,
      is_minor: classes.some(i => i.discipline === 'Kids') || rs.some(r => r.src === 'web_leads' && normYesNo(r.raw.is_minor || '') === true),
      reach_email, reach_whatsapp, reach_any: reach_email || reach_whatsapp, value_decile: null,
      interactions: inter, rows: rs,
      in_review: openReview.some(s => s.has(id)),
    });
  }
  // value decile among buyers (derived, never typed)
  const buyers = out.filter(c => c.spend > 0).sort((a, b) => b.spend - a.spend);
  buyers.forEach((c, i) => { c.value_decile = Math.floor((i * 10) / buyers.length) + 1; });
  return out.sort((a, b) => a.contact_id - b.contact_id);
}
