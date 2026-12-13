// Segments: a rule stored as JSON, re-evaluated every time. Consent is applied last and is not optional.
import { AS_OF, days, isMobile } from './normalise';
import type { Contact, Lifecycle } from './build';

export type Channel = 'email' | 'whatsapp';
interface Range { min?: number | null; max?: number | null }
export interface Criteria {
  lifecycle?: Lifecycle[];
  days_since_activity?: Range; days_since_purchase?: Range; days_since_first_purchase?: Range; purchases?: Range;
  spend_12m_min?: number; top_decile?: boolean;
  trained?: string; not_trained?: string;
  source_has?: string; source_missing?: string;
  has_habit?: boolean; consent_older_than_days?: number; channel?: Channel;
  exclude_in_review?: boolean;
}

const inRange = (v: number | null, r?: Range) => !r || ((r.min == null || (v != null && v >= r.min)) && (r.max == null || (v != null && v <= r.max)));

export function matches(c: Contact, k: Criteria): boolean {
  if (k.lifecycle && k.lifecycle.length && !k.lifecycle.includes(c.lifecycle)) return false;
  if (!inRange(c.days_since_activity, k.days_since_activity)) return false;
  if (!inRange(c.days_since_purchase, k.days_since_purchase)) return false;
  if (!inRange(c.days_since_first_purchase, k.days_since_first_purchase)) return false;
  if (!inRange(c.n_purchases, k.purchases)) return false;
  if (k.spend_12m_min != null && c.spend_12m < k.spend_12m_min) return false;
  if (k.top_decile && c.value_decile !== 1) return false;
  if (k.trained && !c.disciplines.includes(k.trained)) return false;
  if (k.not_trained && c.disciplines.includes(k.not_trained)) return false;
  if (k.source_has && !(c.sources as string[]).includes(k.source_has)) return false;
  if (k.source_missing && (c.sources as string[]).includes(k.source_missing)) return false;
  if (k.has_habit && !c.habit) return false;
  if (k.consent_older_than_days != null) {
    const e = c.consent[k.channel || 'email'];
    if (!e || e.status !== 'granted' || days(e.at, AS_OF) < k.consent_older_than_days) return false;
  }
  if (k.exclude_in_review && c.in_review) return false;
  return true;
}

/**
 * The consent floor: not a criterion, not a toggle. Every audience passes through here.
 * A minor never enters a marketing audience, whatever consent sits on a shared family address.
 */
export const consentFloor = (c: Contact, channel: Channel) => !c.is_minor && (channel === 'whatsapp' ? c.reach_whatsapp : c.reach_email);

export interface Evaluation { channel: Channel; rule: number; audience: Contact[]; removed_by_consent: number; removed_minors: number; base: number }

export function evaluate(contacts: Contact[], criteria: Criteria): Evaluation {
  const ch: Channel = criteria.channel === 'whatsapp' ? 'whatsapp' : 'email';
  const rule = contacts.filter(c => matches(c, criteria));
  const audience = rule.filter(c => consentFloor(c, ch));
  return { channel: ch, rule: rule.length, audience, removed_by_consent: rule.length - audience.length, removed_minors: rule.filter(c => c.is_minor).length, base: contacts.length };
}

/** Deterministic holdout (FNV-1a): the same contact always lands in the same arm of a given journey. */
export function holdout(contactId: number, salt: string, pct: number): boolean {
  let h = 2166136261;
  const s = salt + ':' + contactId;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 100 < pct;
}

/**
 * Decision D8: the minimum a campaign tool needs. Contact id (to match results back), first name
 * (greeting), the one address for the channel, segment name. No surname, spend, town or history.
 */
export function exportCSV(aud: Contact[], channel: Channel, segName: string): string {
  const head = ['contact_id', 'first_name', channel === 'whatsapp' ? 'phone_e164' : 'email', 'segment'];
  const esc = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = aud.map(c => [c.contact_id, c.name ? c.name.split(' ')[0] : '', channel === 'whatsapp' ? c.phones.find(isMobile) : c.email, segName].map(esc).join(','));
  return [head.join(',')].concat(lines).join('\n') + '\n';
}
