import * as C from '@/lib/core';
import { crm } from '@/lib/server/crm';
import { NotAllowed } from '@/components/crm/Shell';

export const metadata = { title: 'Data quality · Oeste Combat Club CRM' };

export default async function Quality() {
  const { R, F, lang, allowed, w } = await crm('quality');
  if (!allowed) return <NotAllowed F={F} role={lang === 'es' ? R.es : R.en} />;
  const Q = C.quality(w.contacts, w.rows, w.st);
  const NR = C.nullReport(w.rows);
  const N = w.contacts.length;
  const lc: Record<string, number> = {};
  w.contacts.forEach(c => { lc[c.lifecycle] = (lc[c.lifecycle] || 0) + 1; });
  const T: Record<string, [string, string]> = {
    email: [F.L('Contacts with a usable email', 'Contactos con email válido'), F.L('Caps every email audience', 'Techo de cualquier audiencia por email')],
    consent: [F.L('Contacts with consent on a channel they can be reached on', 'Contactos con consentimiento en un canal disponible'), F.L('The legal ceiling of any campaign', 'El techo legal de cualquier campaña')],
    merged: [F.L('Duplicate contacts found and merged', 'Duplicados encontrados y fusionados'), F.L('What unifying the data recovered', 'Lo que ha recuperado unificar los datos')],
    unresolved: [F.L('Source rows left unresolved', 'Filas de origen sin resolver'), F.L('What cannot yet be attributed with confidence', 'Lo que aún no se puede atribuir con seguridad')],
    stale: [F.L('Contacts with no activity in 24 months', 'Contactos sin actividad en 24 meses'), F.L('The stale base', 'La base dormida')],
    noreach: [F.L('Contacts reachable on no channel', 'Contactos sin ningún canal disponible'), F.L('Stored but unusable', 'Guardados pero inutilizables')],
  };
  const DL: Record<string, string> = { 'active contacts': F.L('active contacts', 'contactos activos'), 'contact ids ever minted': F.L('ids ever created', 'ids creados'), 'source rows': F.L('source rows', 'filas de origen') };
  const extra = (q: C.Metric) => {
    if (!q.extra) return null;
    if (q.key === 'merged') return F.L(`${F.n(q.extra.a)} source rows resolve into ${F.n(q.extra.b)} people`, `${F.n(q.extra.a)} filas de origen se resuelven en ${F.n(q.extra.b)} personas`);
    if (q.key === 'unresolved') return F.L(`${q.extra.a} waiting in the review queue, ${q.extra.b} with no email or phone at all`, `${q.extra.a} en la cola de revisión, ${q.extra.b} sin email ni teléfono`);
    if (q.key === 'noreach') return F.L(`${q.extra.a} have no usable address at all; the rest have an address but no consent`, `${q.extra.a} no tienen ninguna dirección válida; el resto tiene dirección pero no consentimiento`);
    return null;
  };
  return (
    <>
      <h2>{F.L('Data quality', 'Calidad del dato')}</h2>
      <p>{F.L('Each figure with its denominator and the query behind it. People are counted over active contacts (merged ids excluded):', 'Cada cifra con su denominador y la consulta que la calcula. Las personas se cuentan sobre contactos activos (sin ids fusionados):')} <b>{F.n(N)}</b>.</p>
      <div className="grid g3">
        {Q.map(q => (
          <div className="card" key={q.key}>
            <div className="muted" style={{ fontSize: 14 }}>{T[q.key][0]}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 8, flexWrap: 'wrap' }}><span className="big">{F.n(q.n)}</span><span className="muted">{F.L('of', 'de')} {F.n(q.d)} {DL[q.dl]}</span></div>
            <div className="bar"><i style={{ width: (q.d ? (q.n * 100) / q.d : 0) + '%' }} /></div>
            <b>{F.pct(q.n, q.d)}</b> <span className="muted">· {T[q.key][1]}</span>
            {extra(q) && <p className="note" style={{ marginTop: 6 }}>{extra(q)}</p>}
            <details><summary>{F.L('Query', 'Consulta')}</summary><pre>{q.sql}</pre></details>
          </div>
        ))}
      </div>
      <div className="grid g2" style={{ marginTop: 28, alignItems: 'start' }}>
        <div>
          <h3>{F.L('Lifecycle stages', 'Etapas')}</h3>
          <div className="funnel">{Object.keys(F.LC()).map(k => <div key={k}><span>{F.LC()[k]}</span><span className="f" style={{ width: ((lc[k] || 0) * 100) / N + '%' }} /><b>{F.n(lc[k] || 0)} · {F.pct(lc[k] || 0, N)}</b></div>)}</div>
          <p className="note">{F.L('Prospect: never paid. Customer: one payment. Repeat: two or more. Lapsed: paid before, nothing for 60 days.', 'Interesado: nunca pagó. Cliente: un pago. Recurrente: dos o más. Inactivo: pagó antes, nada en 60 días.')}</p>
        </div>
        <div>
          <h3>{F.L('Field checks by source', 'Revisión de campos por origen')}</h3>
          <p className="note">{F.L('Rejected: typed but unreadable, so left empty instead of guessed.', 'Rechazado: escrito pero ilegible, así que se deja vacío en vez de adivinar.')}</p>
          <div className="scroll"><table className="stack">
            <thead><tr><th>{F.L('Source', 'Origen')}</th><th>{F.L('Field', 'Campo')}</th><th className="num">{F.L('Usable', 'Válidos')}</th><th className="num">{F.L('Rejected', 'Rechazados')}</th><th className="num">{F.L('Blank', 'Vacíos')}</th></tr></thead>
            <tbody>
              {Object.entries(NR).flatMap(([s, o]) => ['email', 'phone', 'name', 'city', 'date'].filter(f => s === 'billing' || s === 'web_leads' || (f !== 'city' && (s !== 'app_bookings' || f !== 'email'))).map(f => (
                <tr key={s + f}><td>{F.SRC()[s]}</td><td>{f}</td><td className="num">{F.n(o[f + '_ok'] || 0)} <span className="muted">/ {F.n(o.rows)}</span></td><td className="num">{o[f + '_rejected'] ? <span className="b bad">{F.n(o[f + '_rejected'])}</span> : '0'}</td><td className="num">{F.n(o[f + '_blank'] || 0)}</td></tr>
              )))}
            </tbody>
          </table></div>
        </div>
      </div>
    </>
  );
}
