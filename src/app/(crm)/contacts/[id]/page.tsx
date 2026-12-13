import Link from 'next/link';
import * as C from '@/lib/core';
import { crm } from '@/lib/server/crm';
import { unmergeContacts, undoAction } from '@/app/actions';
import { ActionButton } from '@/components/crm/client';
import { ConsentBadge, Hidden, LifecycleBadge, SourceBadges } from '@/components/crm/badges';
import { ShowMore } from '@/components/crm/ShowMore';

export const metadata = { title: 'Contact · Oeste Combat Club CRM' };

// One person: fields, consent, everything derived, the timeline from every source, and the
// source rows that were resolved into them with the rule that placed each one.
export default async function Profile({ params }: PageProps<'/contacts/[id]'>) {
  const { R, F, w } = await crm('contacts');
  const raw = (await params).id;
  const id = /^\d+$/.test(raw) ? Number(raw) : NaN;
  const pii = R.pii;
  const meta = w.st.contacts[id];

  if (!meta) {
    return (
      <div className="empty">
        <h2>{F.L('No contact', 'No existe el contacto')} {raw}</h2>
        <p className="muted" style={{ margin: 'auto' }}>{F.L('Ids start at 1001 and are never reused.', 'Los ids empiezan en 1001 y nunca se reutilizan.')}</p>
        <p><Link href="/contacts">{F.L('Back to contacts', 'Volver a contactos')}</Link></p>
      </div>
    );
  }
  if (meta.merged_into) {
    const root = C.rootOf(w.st, id);
    const m = w.st.merges.filter(x => x.loser === id && !x.reversed).at(-1);
    return (
      <div className="card" style={{ maxWidth: 640 }}>
        <h2>{F.L('Contact', 'El contacto')} {id} {F.L('was merged', 'se fusionó')}</h2>
        <p>{F.L('It now resolves to', 'Ahora apunta a')} <Link href={`/contacts/${root}`}>{F.L('contact', 'contacto')} {root}</Link>{m && <> (<code>{m.method}</code>)</>}. {F.L('The id is kept so anything that still points at it keeps working.', 'El id se conserva para que todo lo que apunta a él siga funcionando.')}</p>
        <p><Link className="btn" href={`/contacts/${root}`}>{F.L('Open contact', 'Abrir contacto')} {root}</Link></p>
      </div>
    );
  }
  const c = w.byId[id];
  if (!c) return <p>{F.L('Not found.', 'No encontrado.')}</p>;
  const merges = w.st.merges.filter(m => m.survivor === id || m.loser === id);
  const reviews = w.st.review.filter(x => x.contacts.some(y => C.rootOf(w.st, y) === id));
  const tl = pii ? c.interactions : c.interactions.filter(i => i.type !== 'purchase');
  const unmergeAction = (mid: number) => [...w.actions].reverse().find(a => a.kind === 'unmerge' && a.target_id === mid && !a.undone_at);

  return (
    <>
      <p><Link href="/contacts">← {F.L('Contacts', 'Contactos')}</Link></p>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div>
          <div className="row" style={{ gap: 8, marginBottom: 6 }}>
            <span className="muted">{F.L('Contact ID', 'ID de contacto')} <b>{id}</b></span><LifecycleBadge l={c.lifecycle} F={F} />
            {c.in_review && <span className="b warn">{F.L('waiting for review', 'pendiente de revisión')}</span>}
            {c.is_minor && <span className="b">{F.L('minor', 'menor')}</span>}
          </div>
          <h2 style={{ fontSize: 'clamp(28px,3vw,38px)' }}>{c.name || F.L('No usable name on any source row', 'Sin nombre válido en ninguna fila')}</h2>
          {pii ? <div style={{ margin: '8px 0 14px' }}><ConsentBadge c={c} ch="email" F={F} /><ConsentBadge c={c} ch="whatsapp" F={F} /></div> : <div style={{ height: 12 }} />}
          <dl className="kv">
            <dt>Emails</dt><dd>{pii ? (c.emails.length ? c.emails.map(e => <div key={e}>{e}</div>) : '—') : <Hidden F={F} />}</dd>
            <dt>{F.L('Phones', 'Teléfonos')}</dt><dd>{pii ? (c.phones.length ? c.phones.map(p => <div key={p}>{p}</div>) : '—') : <Hidden F={F} />}</dd>
            <dt>{F.L('Town', 'Localidad')}</dt><dd>{c.city || '—'}</dd>
            <dt>{F.L('Seen in', 'Visto en')}</dt><dd><SourceBadges sources={c.sources} F={F} /> <span className="muted">{c.n_rows} {F.L('source rows', 'filas de origen')}</span></dd>
            {pii && <>
              <dt>{F.L('Consent history', 'Historial de consentimiento')}</dt>
              <dd>
                {c.consent.events.length ? c.consent.events.map((e, i) => <div key={i}>{e.channel} {e.status === 'granted' ? F.L('granted', 'concedido') : F.L('withdrawn', 'retirado')} · {F.dt(e.at)} · <span className="muted">{e.source}</span></div>)
                  : <span className="muted">{F.L('No statement on any row: not reachable', 'Ninguna declaración: no contactable')}</span>}
                {c.is_minor && <div className="muted">{F.L('Minor: never in a marketing audience.', 'Menor: nunca entra en una audiencia comercial.')}</div>}
              </dd>
            </>}
          </dl>
        </div>
        <div className="card">
          <h3>{F.L('Calculated from activity', 'Calculado a partir de la actividad')}</h3>
          <dl className="kv">
            <dt>{F.L('First seen', 'Primera vez')}</dt><dd>{F.dt(c.first_seen)}</dd>
            <dt>{F.L('Last activity', 'Última actividad')}</dt><dd>{F.dt(c.last_activity)}{c.days_since_activity != null && <span className="muted"> ({c.days_since_activity} {F.L('days ago', 'días')})</span>}</dd>
            {pii && <>
              <dt>{F.L('Payments', 'Pagos')}</dt><dd>{c.n_purchases}{c.last_purchase && <> · {F.L('last', 'último')} {F.dt(c.last_purchase)}</>}</dd>
              <dt>{F.L('Spend', 'Gasto')}</dt><dd>{F.eur(c.spend)} {F.L('lifetime', 'total')} · {F.eur(c.spend_12m)} {F.L('last 12 months', 'últimos 12 meses')}{c.value_decile && <> · {F.L('value decile', 'decil de valor')} {c.value_decile}/10</>}</dd>
            </>}
            <dt>{F.L('Classes', 'Clases')}</dt><dd>{c.n_classes} {F.L('total', 'en total')} · {c.classes_90d} {F.L('in the last 90 days', 'en los últimos 90 días')}</dd>
            <dt>{F.L('Missed bookings', 'Reservas perdidas')}</dt><dd>{c.n_no_shows} {F.L('no-shows', 'sin presentarse')} · {c.n_cancelled} {F.L('cancelled', 'canceladas')}{c.no_show_rate != null && <span className="muted"> ({F.pct(c.n_no_shows, c.n_no_shows + c.n_classes)} {F.L('of bookings kept or missed', 'de las reservas no canceladas')})</span>}</dd>
            <dt>{F.L('Disciplines', 'Disciplinas')}</dt><dd>{c.disciplines.join(', ') || '—'}</dd>
            <dt>{F.L('Training habit', 'Hábito')}</dt><dd>{c.habit ? <>{F.WD()[c.habit.weekday]} {F.L('around', 'hacia las')} {c.habit.hour}:00 <span className="muted">({Math.round(c.habit.share * 100)}% {F.L('of classes', 'de sus clases')})</span></> : <span className="muted">{F.L('No stable pattern', 'Sin patrón estable')}</span>}</dd>
          </dl>
        </div>
      </div>

      <h3 style={{ marginTop: 26 }}>{F.L('Timeline, newest first', 'Historial, lo más reciente primero')} <span className="muted" style={{ fontWeight: 400 }}>· {tl.length} {F.L('events', 'eventos')}</span></h3>
      <ShowMore total={tl.length} first={40} more={F.L(`Show all ${tl.length}`, `Ver los ${tl.length}`)} less={F.L('Show the latest 40', 'Ver los 40 últimos')}>
        <table className="stack">
          <thead><tr><th>{F.L('Date', 'Fecha')}</th><th>{F.L('Type', 'Tipo')}</th><th>{F.L('What', 'Qué')}</th>{pii && <th className="num">{F.L('Amount', 'Importe')}</th>}<th>{F.L('Source row', 'Fila de origen')}</th></tr></thead>
          <tbody>
            {tl.map(i => (
              <tr key={i.source_name + i.source_row_id}>
                <td>{i.occurred_at ? F.dt(i.occurred_at) : <span className="b bad">{F.L('date unreadable', 'fecha ilegible')}</span>}</td>
                <td>{F.TYPE()[i.type]}</td>
                <td>{i.label}{i.duplicate_of_content && <> <span className="b warn">{F.L('exact duplicate, not counted', 'duplicado exacto, no cuenta')}</span></>}</td>
                {pii && <td className="num">{i.amount != null ? F.eur(i.amount) : ''}</td>}
                <td><span className="muted">{F.SRC()[i.source_name]}</span> {i.source_row_id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ShowMore>

      {pii && <>
        <details className="more" style={{ marginTop: 26 }}><summary>{F.L('Source rows behind this contact', 'Filas de origen de este contacto')} ({c.rows.length})</summary>
        <p className="note">{F.L('Each row is stored exactly as it arrived. The link says which rule attached it.', 'Cada fila se guarda tal como llegó. El enlace indica qué regla la asoció.')}</p>
        <ShowMore total={c.rows.length} first={30} more={F.L(`Show all ${c.rows.length}`, `Ver las ${c.rows.length}`)} less={F.L('Show 30', 'Ver 30')}>
          <table className="stack">
            <thead><tr><th>{F.L('Source', 'Origen')}</th><th>{F.L('Row id', 'Id de fila')}</th><th>{F.L('Match method', 'Método')}</th><th>{F.L('Score', 'Confianza')}</th><th>{F.L('Linked to', 'Enlazada a')}</th><th>{F.L('As received', 'Tal como llegó')}</th></tr></thead>
            <tbody>
              {c.rows.map(x => {
                const l = w.st.links[x.key];
                return (
                  <tr key={x.key}>
                    <td>{F.SRC()[x.src]}</td><td>{x.id}</td><td><code>{l.match_method}</code></td><td>{l.match_score ?? '—'}</td>
                    <td>{l.contact_id === id ? id : <><Link href={`/contacts/${l.contact_id}`}>{l.contact_id}</Link> → {id}</>}</td>
                    <td><code className="muted">{Object.entries(x.raw).filter(([k, v]) => k !== C.SOURCES[x.src].id && v !== '').map(([k, v]) => k + '=' + JSON.stringify(v)).join('  ')}</code></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ShowMore>
        </details>
      </>}

      {(merges.length > 0 || reviews.length > 0) && R.decide && <>
        <h3 style={{ marginTop: 26 }}>{F.L('Merges and review', 'Fusiones y revisión')}</h3>
        <div className="scroll"><table className="stack">
          <thead><tr><th>{F.L('What', 'Qué')}</th><th>{F.L('Contacts', 'Contactos')}</th><th>{F.L('Status', 'Estado')}</th><th></th></tr></thead>
          <tbody>
            {merges.map(m => {
              const ua = unmergeAction(m.merge_id);
              return (
                <tr key={'m' + m.merge_id}>
                  <td>{F.L('Merge', 'Fusión')} #{m.merge_id} · <code>{m.method}</code></td><td>{m.loser} → {m.survivor}</td>
                  <td>{m.reversed ? F.L('Reversed', 'Deshecha') : F.L('Active', 'Activa')}</td>
                  <td>{m.reversed ? (ua && <ActionButton action={undoAction.bind(null, ua.action_id)} label={F.L('Undo the unmerge', 'Deshacer la separación')} />) : <ActionButton action={unmergeContacts.bind(null, m.merge_id)} label={F.L('Unmerge', 'Separar')} />}</td>
                </tr>
              );
            })}
            {reviews.map(x => (
              <tr key={'r' + x.review_id}>
                <td>{F.L('Review', 'Revisión')} #{x.review_id} · {F.REASON()[x.reason] || x.reason}</td>
                <td>{x.contacts.map((y, i) => <span key={y}>{i > 0 && ', '}<Link href={`/contacts/${y}`}>{y}</Link></span>)}</td>
                <td>{F.status(x.status)}</td><td><Link href="/matching">{F.L('Open queue', 'Ir a la cola')}</Link></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </>}
    </>
  );
}
