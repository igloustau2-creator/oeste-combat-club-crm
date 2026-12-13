import Link from 'next/link';
import * as C from '@/lib/core';
import { crm } from '@/lib/server/crm';
import { Chips } from '@/components/crm/Chips';
import { SearchBox } from '@/components/crm/client';
import { LifecycleBadge, MiniConsent, SourceBadges } from '@/components/crm/badges';
import { ContactsDownload } from '@/components/crm/ContactsDownload';

export const metadata = { title: 'Contacts · Oeste Combat Club CRM' };
const PER = 25;

export default async function Contacts({ searchParams }: PageProps<'/contacts'>) {
  const { R, F, w } = await crm('contacts');
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const q = get('q'), lc = get('lc'), cs = R.pii ? get('cs') : '', src = get('src');
  const params: Record<string, string> = Object.fromEntries(Object.entries({ q, lc, cs, src }).filter(([, v]) => v));
  const pii = R.pii;

  const qn = C.normName(q)?.full || q.trim().toLowerCase();
  const qp = pii ? C.normPhone(q) : null;
  const qe = pii ? C.normEmail(q) : null;
  const list = w.contacts.filter(c => {
    if (lc && c.lifecycle !== lc) return false;
    if (cs === 'email' && !c.reach_email) return false;
    if (cs === 'whatsapp' && !c.reach_whatsapp) return false;
    if (cs === 'none' && c.reach_any) return false;
    if (cs === 'withdrawn' && ![c.consent.email, c.consent.whatsapp].some(e => e?.status === 'withdrawn')) return false;
    if (src === 'review') { if (!c.in_review) return false; }
    else if (src === 'minor') { if (!c.is_minor) return false; }
    else if (src && !(c.sources as string[]).includes(src)) return false;
    if (!q.trim()) return true;
    if (String(c.contact_id) === q.trim()) return true;
    if (qp && c.phones.includes(qp)) return true;
    if (qe && c.emails.includes(qe)) return true;
    return (c.name_key || '').includes(qn) || (pii && c.emails.some(e => e.includes(q.trim().toLowerCase())));
  });
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const page = Math.min(Math.max(0, parseInt(get('page') || '1', 10) - 1 || 0), pages - 1);
  const shown = list.slice(page * PER, page * PER + PER);
  const pageHref = (n: number) => { const p = new URLSearchParams({ ...params, page: String(n + 1) }); return `/contacts?${p}`; };
  // what the download contains depends on the role: the coach file has no email, phone, consent or spend
  const rows = list.map(c => ({
    contact_id: c.contact_id, name: c.name,
    ...(pii ? { email: c.email, phone: c.phone, consent_email: c.reach_email, consent_whatsapp: c.reach_whatsapp, spend_eur: c.spend } : {}),
    discipline: c.top_discipline, lifecycle: c.lifecycle, classes_90d: c.classes_90d, sources: c.sources.join(' '), last_activity: c.last_activity,
  }));

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>{F.L('Contacts', 'Contactos')}</h2>
        <span className="row" style={{ alignItems: 'center' }}>
          <span className="muted">{F.n(list.length)} {F.L('of', 'de')} {F.n(w.contacts.length)} {F.L('active contacts', 'contactos activos')} ({F.pct(list.length, w.contacts.length)})</span>
          <ContactsDownload rows={rows} label={F.L('Download this list', 'Descargar esta lista')} sheet={F.L('Contacts', 'Contactos')} />
        </span>
      </div>
      <div className="filters2">
        <SearchBox label={pii ? F.L('Search name, email, phone or id', 'Buscar nombre, email, teléfono o id') : F.L('Search name or id', 'Buscar nombre o id')} initial={q} />
        <div className="frow"><span className="flab">{F.L('Lifecycle', 'Etapa')}</span><Chips base="/contacts" params={params} name="lc" value={lc} options={[['', F.L('All', 'Todas')], ...Object.entries(F.LC())]} /></div>
        {pii && <div className="frow"><span className="flab">{F.L('Consent', 'Consentimiento')}</span><Chips base="/contacts" params={params} name="cs" value={cs} options={[['', F.L('All', 'Todos')], ['email', 'Email'], ['whatsapp', 'WhatsApp'], ['none', F.L('No channel', 'Sin canal')], ['withdrawn', F.L('Withdrawn', 'Retirado')]]} /></div>}
        <div className="frow"><span className="flab">{F.L('Show', 'Mostrar')}</span><Chips base="/contacts" params={params} name="src" value={src} options={[['', F.L('Everyone', 'Todos')], ...Object.entries(F.SRC()), ['review', F.L('To review', 'Por revisar')], ['minor', F.L('Minors', 'Menores')]]} /></div>
      </div>
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>ID</th><th>{F.L('Name', 'Nombre')}</th>{pii ? <th>{F.L('Email / phone', 'Email / teléfono')}</th> : <th>{F.L('Discipline', 'Disciplina')}</th>}<th>{F.L('Lifecycle', 'Etapa')}</th>{pii ? <th>{F.L('Consent', 'Consentimiento')}</th> : <th>{F.L('Classes, 90 days', 'Clases, 90 días')}</th>}<th>{F.L('Sources', 'Orígenes')}</th><th>{F.L('Last activity', 'Última actividad')}</th>{pii && <th className="num">{F.L('Spend', 'Gasto')}</th>}</tr></thead>
          <tbody>
            {shown.map(c => (
              <tr key={c.contact_id}>
                <td><Link href={`/contacts/${c.contact_id}`}>{c.contact_id}</Link></td>
                <td><Link href={`/contacts/${c.contact_id}`} style={{ textDecoration: 'none' }}>{c.name || F.L('No usable name', 'Sin nombre válido')}</Link>{c.in_review && <> <span className="b warn">{F.L('review', 'revisar')}</span></>}{c.is_minor && <> <span className="b">{F.L('minor', 'menor')}</span></>}</td>
                {pii ? <td>{c.email || c.phone || '—'}</td> : <td>{c.top_discipline || '—'}</td>}
                <td><LifecycleBadge l={c.lifecycle} F={F} /></td>
                {pii ? <td><span className="cs"><MiniConsent c={c} ch="email" F={F} /><MiniConsent c={c} ch="whatsapp" F={F} /></span></td> : <td className="num">{c.classes_90d}</td>}
                <td><SourceBadges sources={c.sources} F={F} /></td>
                <td>{F.dt(c.last_activity)}</td>
                {pii && <td className="num">{c.spend ? F.eur(c.spend) : '—'}</td>}
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={8} className="empty">{F.L('No contact matches these filters.', 'Ningún contacto cumple estos filtros.')}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="row pager" style={{ justifyContent: 'space-between', marginTop: 12, alignItems: 'center' }}>
        {page > 0 ? <Link href={pageHref(page - 1)} scroll={false}>{F.L('Previous', 'Anterior')}</Link> : <span className="dis">{F.L('Previous', 'Anterior')}</span>}
        <span className="muted" style={{ border: 0 }}>{F.L('Page', 'Página')} {page + 1} {F.L('of', 'de')} {pages}</span>
        {page < pages - 1 ? <Link href={pageHref(page + 1)} scroll={false}>{F.L('Next', 'Siguiente')}</Link> : <span className="dis">{F.L('Next', 'Siguiente')}</span>}
      </div>
    </>
  );
}
