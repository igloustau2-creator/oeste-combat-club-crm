// Data quality: every figure comes with its denominator and the SQL that computes it in Postgres.
import { AS_OF } from './normalise';
import type { Contact } from './build';
import type { Row, State } from './resolve';

export interface Metric { key: 'email' | 'consent' | 'merged' | 'unresolved' | 'stale' | 'noreach'; n: number; d: number; dl: 'active contacts' | 'contact ids ever minted' | 'source rows'; extra?: { a: number; b: number }; sql: string }

export function quality(contacts: Contact[], rows: Row[], st: State): Metric[] {
  const N = contacts.length, R = rows.length;
  const minted = Object.keys(st.contacts).length;
  const merged = Object.values(st.contacts).filter(c => c.merged_into).length;
  const openRows = new Set<string>();
  const openIds = new Set(st.review.filter(r => r.status === 'open').flatMap(r => r.contacts));
  for (const [k, l] of Object.entries(st.links)) if (openIds.has(l.contact_id) && /^held_|name_city/.test(l.match_method)) openRows.add(k);
  const noId = rows.filter(r => !r.email && !r.phone && !r.handle && st.links[r.key] && st.links[r.key].pass === 5).length;
  const q = (m: string) => `select n, d from data_quality_v where metric = '${m}';`;
  return [
    { key: 'email', n: contacts.filter(c => c.email_usable).length, d: N, dl: 'active contacts', sql: q('usable_email') + "\n-- = active contacts with at least one normalised email (contact_reach_v.email_usable)" },
    { key: 'consent', n: contacts.filter(c => c.reach_any).length, d: N, dl: 'active contacts', sql: q('consented_reach') + "\n-- = usable address AND latest consent statement on that channel is 'granted'" },
    { key: 'merged', n: merged, d: minted, dl: 'contact ids ever minted', extra: { a: R, b: N }, sql: 'select count(*) filter (where merged_into is not null), count(*) from contact;' },
    { key: 'unresolved', n: openRows.size + noId, d: R, dl: 'source rows', extra: { a: openRows.size, b: noId }, sql: q('unresolved_rows') + "\n-- = rows held or name+town-pending on an open review item, plus pass-5 rows with no usable email or phone" },
    { key: 'stale', n: contacts.filter(c => c.days_since_activity == null || c.days_since_activity > 730).length, d: N, dl: 'active contacts', sql: q('no_activity_24m') + `\n-- = no payment, trial request or attended class since ${AS_OF} minus 730 days` },
    { key: 'noreach', n: contacts.filter(c => !c.reach_any).length, d: N, dl: 'active contacts', extra: { a: contacts.filter(c => !c.email_usable && !c.wa_usable).length, b: 0 }, sql: q('reachable_on_no_channel') },
  ];
}

export type FieldReport = Record<string, Record<string, number>>;
/** Per source and field: usable, rejected (typed but unreadable) and blank. */
export function nullReport(rows: Row[]): FieldReport {
  const out: FieldReport = {};
  for (const r of rows) {
    const o = (out[r.src] ??= { rows: 0 });
    o.rows++;
    for (const f of ['email', 'phone', 'name', 'city', 'date'] as const) {
      const val = r[f];
      const k = f + (r.present[f] ? (val ? '_ok' : '_rejected') : '_blank');
      o[k] = (o[k] || 0) + 1;
    }
  }
  return out;
}
