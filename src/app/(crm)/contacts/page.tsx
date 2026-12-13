import Link from 'next/link';
import * as C from '@/lib/core';
import { crm } from '@/lib/server/crm';
import { FilterMenu } from '@/components/crm/Chips';
import { PageRows, SearchBox } from '@/components/crm/client';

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
  // "Download → This page" takes the whole filtered list, with the columns the role may see
  const rows = list.map(c => ({
    contact_id: c.contact_id, name: c.name,
    ...(pii ? { email: c.email, phone: c.phone, consent_email: c.reach_email, consent_whatsapp: c.reach_whatsapp, spend_eur: c.spend } : {}),
    discipline: c.top_discipline, lifecycle: c.lifecycle, classes_90d: c.classes_90d, sources: c.sources.join(' '), last_activity: c.last_activity,
  }));
  const reach = (c: C.Contact) => [c.reach_email && 'Email', c.reach_whatsapp && 'WhatsApp'].filter(Boolean).join(' · ') || '—';

  return (
    <>
      <PageRows rows={rows} sheet={F.L('Contacts', 'Contactos')} filename={`oeste-combat-club-contacts-${C.AS_OF}.xlsx`} />
      <h2>{F.L('Contacts', 'Contactos')}</h2>
      <div className="toolbar">
        <SearchBox label={pii ? F.L('Search name, email, phone or id', 'Buscar nombre, email, teléfono o id') : F.L('Search name or id', 'Buscar nombre o id')} initial={q} />
        <FilterMenu base="/contacts" params={params} name="lc" value={lc} label={F.L('Stage', 'Etapa')} options={[['', F.L('All stages', 'Todas')], ...Object.entries(F.LC())]} />
        {pii && <FilterMenu base="/contacts" params={params} name="cs" value={cs} label={F.L('Can message', 'Contactable')} options={[['', F.L('Anyone', 'Todos')], ['email', F.L('By email', 'Por email')], ['whatsapp', F.L('By WhatsApp', 'Por WhatsApp')], ['none', F.L('No channel', 'Sin canal')], ['withdrawn', F.L('Withdrew consent', 'Retiró el consentimiento')]]} />}
        <FilterMenu base="/contacts" params={params} name="src" value={src} label={F.L('Show', 'Mostrar')} options={[['', F.L('Everyone', 'Todos')], ...Object.entries(F.SRC()).map(([k, v]) => [k, F.L('From ', 'Desde ') + v.toLowerCase()] as [string, string]), ['review', F.L('Waiting for review', 'Pendientes de revisión')], ['minor', F.L('Minors', 'Menores')]]} />
        {Object.keys(params).length > 0 && <Link href="/contacts" className="clear">{F.L('Clear', 'Quitar filtros')}</Link>}
        <span className="muted count">{F.n(list.length)} {F.L('of', 'de')} {F.n(w.contacts.length)}</span>
      </div>
      <div className="scroll">
        <table className="stack">
          <colgroup>
            <col style={{ width: '7%' }} />
            <col style={{ width: '23%' }} />
            <col style={{ width: pii ? '24%' : '22%' }} />
            <col style={{ width: '12%' }} />
            {pii ? <col style={{ width: '14%' }} /> : <col style={{ width: '14%' }} />}
            <col style={{ width: '12%' }} />
            {pii && <col style={{ width: '8%' }} />}
          </colgroup>
          <thead><tr>
            <th>ID</th>
            <th>{F.L('Name', 'Nombre')}</th>
            <th>{pii ? F.L('Email or phone', 'Email o teléfono') : F.L('Discipline', 'Disciplina')}</th>
            <th>{F.L('Stage', 'Etapa')}</th>
            <th>{pii ? F.L('Can message', 'Contactable') : F.L('Classes, 90 days', 'Clases, 90 días')}</th>
            <th>{F.L('Last activity', 'Última actividad')}</th>
            {pii && <th className="num">{F.L('Spend', 'Gasto')}</th>}
          </tr></thead>
          <tbody>
            {shown.map(c => (
              <tr key={c.contact_id}>
                <td className="muted">{c.contact_id}</td>
                <td title={c.name || ''}><Link href={`/contacts/${c.contact_id}`}>{c.name || F.L('No usable name', 'Sin nombre válido')}</Link>{c.in_review && <span className="tag">{F.L('review', 'revisar')}</span>}{c.is_minor && <span className="tag">{F.L('minor', 'menor')}</span>}</td>
                <td title={pii ? c.email || c.phone || '' : ''}>{pii ? c.email || c.phone || '—' : c.top_discipline || '—'}</td>
                <td>{F.LC()[c.lifecycle]}</td>
                <td>{pii ? reach(c) : c.classes_90d}</td>
                <td>{F.dt((c.last_activity || '').slice(0, 10) || null)}</td>
                {pii && <td className="num">{c.spend ? F.eur(c.spend) : '—'}</td>}
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={7} className="empty">{F.L('No contact matches these filters.', 'Ningún contacto cumple estos filtros.')}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="pager">
        {page > 0 ? <Link href={pageHref(page - 1)} scroll={false}>← {F.L('Previous', 'Anterior')}</Link> : <span className="dis">← {F.L('Previous', 'Anterior')}</span>}
        <span className="muted">{F.L('Page', 'Página')} {page + 1} {F.L('of', 'de')} {pages}</span>
        {page < pages - 1 ? <Link href={pageHref(page + 1)} scroll={false}>{F.L('Next', 'Siguiente')} →</Link> : <span className="dis">{F.L('Next', 'Siguiente')} →</span>}
      </div>
    </>
  );
}
