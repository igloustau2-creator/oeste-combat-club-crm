import { crm } from '@/lib/server/crm';
import { NotAllowed } from '@/components/crm/Shell';
import { SegmentBuilder, type SlimContact } from '@/components/crm/SegmentBuilder';
import { Journey } from '@/components/crm/Journey';
import { PRESETS } from '@/lib/presets';
import { isMobile } from '@/lib/core';

export const metadata = { title: 'Segments · Oeste Combat Club CRM' };

export default async function Segments() {
  const { R, F, lang, allowed, w, role } = await crm('segments');
  if (!allowed) return <NotAllowed F={F} role={lang === 'es' ? R.es : R.en} />;
  // Only what the rules and the four export fields need leaves the server.
  const slim: SlimContact[] = w.contacts.map(c => ({
    contact_id: c.contact_id, name: c.name, email: c.email, phones: c.phones.filter(isMobile).slice(0, 1),
    lifecycle: c.lifecycle, days_since_activity: c.days_since_activity, days_since_purchase: c.days_since_purchase,
    days_since_first_purchase: c.days_since_first_purchase, n_purchases: c.n_purchases, spend_12m: c.spend_12m, value_decile: c.value_decile,
    disciplines: c.disciplines, sources: c.sources, habit: c.habit, consent: { email: c.consent.email, whatsapp: c.consent.whatsapp, events: [] },
    in_review: c.in_review, is_minor: c.is_minor, reach_email: c.reach_email, reach_whatsapp: c.reach_whatsapp,
    email_usable: c.email_usable, wa_usable: c.wa_usable, reach_any: c.reach_any,
  }));
  const segs = w.segments.map(s => {
    const p = PRESETS.find(x => x.id === s.segment_id);
    return { id: s.segment_id, name: p ? p.name[lang] : s.name, channel: s.channel, criteria: s.criteria, why: p ? p.why[lang] : s.why, builtIn: s.built_in };
  });
  return (
    <>
      <SegmentBuilder contacts={slim} segments={segs} lang={lang} canSave={role === 'manager'} />
      <Journey contacts={w.contacts} F={F} />
    </>
  );
}
