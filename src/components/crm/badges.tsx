import type { Contact } from '@/lib/core';
import type { Fmt } from '@/lib/crm/format';

type C = Pick<Contact, 'consent' | 'email_usable' | 'wa_usable' | 'is_minor'>;

function state(c: C, ch: 'email' | 'whatsapp', F: Fmt): ['yes' | 'no' | 'wd', string] {
  const e = c.consent[ch];
  const usable = ch === 'email' ? c.email_usable : c.wa_usable;
  if (c.is_minor) return ['no', F.L('minor', 'menor')];
  if (!usable) return ['no', F.L('no address', 'sin dato')];
  if (!e) return ['no', F.L('no consent', 'sin consentimiento')];
  if (e.status === 'withdrawn') return ['wd', F.L('withdrawn', 'retirado')];
  return ['yes', F.L('yes', 'sí')];
}
/** Compact consent chip for tables: ✓ Email, ✕ WA, or greyed out. */
export function MiniConsent({ c, ch, F }: { c: C; ch: 'email' | 'whatsapp'; F: Fmt }) {
  const [cls, t] = state(c, ch, F);
  const N = ch === 'email' ? 'Email' : 'WA';
  return <span className={`b ${cls}`} title={`${N}: ${t}`}>{cls === 'yes' ? '✓ ' : cls === 'wd' ? '✕ ' : ''}{N}</span>;
}
/** Full consent badge for the profile. */
export function ConsentBadge({ c, ch, F }: { c: C; ch: 'email' | 'whatsapp'; F: Fmt }) {
  const [cls, t] = state(c, ch, F);
  return <span className={`b ${cls}`}>{ch === 'email' ? 'Email' : 'WhatsApp'}: {t}</span>;
}
export function LifecycleBadge({ l, F }: { l: string; F: Fmt }) {
  return <span className={`b ${l === 'lapsed' ? 'warn' : ''}`}>{F.LC()[l]}</span>;
}
export function SourceBadges({ sources, F }: { sources: string[]; F: Fmt }) {
  return <>{sources.map(s => <span key={s} className="b">{F.SRC()[s]}</span>)}</>;
}
export function Hidden({ F }: { F: Fmt }) {
  return <span className="muted">{F.L('hidden for your role', 'oculto para tu perfil')}</span>;
}
