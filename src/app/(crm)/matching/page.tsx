import Link from 'next/link';
import * as C from '@/lib/core';
import { crm } from '@/lib/server/crm';
import { NotAllowed } from '@/components/crm/Shell';
import { ActionButton } from '@/components/crm/client';
import { approveReview, importDecemberBatch, rejectReview, rerunMatching, undoAction } from '@/app/actions';
import type { World } from '@/lib/server/world';
import type { Fmt } from '@/lib/crm/format';

export const metadata = { title: 'Matching · Oeste Combat Club CRM' };

/** Grade the result against the hand-labelled audit key. The resolver never reads it. */
function reconcile(w: World, F: Fmt) {
  const byP: Record<string, Record<number, C.Row[]>> = {};
  const byC: Record<number, Set<string>> = {};
  for (const r of w.rows) {
    const cid = C.rootOf(w.st, w.st.links[r.key].contact_id);
    const p = w.labels[r.key] || 'web:' + r.id;
    ((byP[p] ??= {})[cid] ??= []).push(r);
    (byC[cid] ??= new Set()).add(p);
  }
  const over = Object.values(byC).filter(s => [...s].filter(p => !p.startsWith('web:')).length > 1).length;
  const openSets = w.st.review.filter(r => r.status === 'open').map(r => new Set(r.contacts.map(x => C.rootOf(w.st, x))));
  const split = Object.entries(byP).filter(([p, cs]) => !p.startsWith('web:') && Object.keys(cs).length > 1).map(([pid, cs]) => {
    const ids = Object.keys(cs).map(Number);
    const inReview = ids.every(i => ids.some(j => j !== i && openSets.some(s => s.has(i) && s.has(j))));
    const rs = Object.values(cs).flat();
    let why = F.L('No identifier in common', 'Ningún identificador en común');
    if (rs.some(r => !r.name && r.present.name && !r.phone)) why = F.L('A phone number typed into the name field: no usable name or phone', 'Un teléfono escrito en el campo del nombre: sin nombre ni teléfono válidos');
    else if (inReview) why = F.L('New email and new phone; only name and town in common', 'Email y teléfono nuevos; solo coinciden nombre y localidad');
    else if (rs.some(r => r.present.phone && !r.phone)) why = F.L('The only shared value, the phone, was mistyped on one row', 'El único dato común, el teléfono, estaba mal escrito en una fila');
    return { pid, ids, inReview, why };
  });
  return { over, split, persons: Object.keys(byP).filter(p => !p.startsWith('web:')).length };
}

export default async function Matching() {
  const { R, F, lang, allowed, w } = await crm('matching');
  if (!allowed) return <NotAllowed F={F} role={lang === 'es' ? R.es : R.en} />;
  const first = w.st.runs[0];
  if (!first) return <p className="muted">{F.L('Matching has not run yet.', 'El emparejamiento aún no se ha ejecutado.')}</p>;
  const c0 = first.counts;
  const open = w.st.review.filter(x => x.status === 'open'), done = w.st.review.filter(x => x.status !== 'open');
  const rec = reconcile(w, F);
  const decision = (rid: number) => [...w.actions].reverse().find(a => (a.kind === 'approve' || a.kind === 'reject') && a.target_id === rid && !a.undone_at);
  const decIngested = w.rows.some(r => r.batch === 'dec-2026');
  const P: [number, string, string, number, string, string][] = [
    [1, F.L('Same email', 'Mismo email'), F.L('merged automatically', 'fusión automática'), c0.p1.rows, F.L('rows', 'filas'), F.L('A row whose first name clashes with the contact is held, not linked (families share emails).', 'Si el nombre no encaja con el contacto, la fila se retiene (las familias comparten email).')],
    [3, F.L('Same phone, different emails', 'Mismo teléfono, emails distintos'), F.L('merged and flagged', 'fusión marcada'), c0.p3.merged, F.L('contacts', 'contactos'), F.L('Runs before pass 2 so phone-only rows land on the merged person. Every merge can be undone from the contact.', 'Va antes del paso 2 para que las filas solo con teléfono caigan en la persona fusionada. Toda fusión se puede deshacer desde el contacto.')],
    [2, F.L('No email, same phone', 'Sin email, mismo teléfono'), F.L('merged automatically', 'fusión automática'), c0.p2.rows, F.L('rows', 'filas'), F.L("Same first-name check: a child on a parent's phone is held.", 'Misma comprobación de nombre: un menor con el teléfono de su padre o madre se retiene.')],
    [4, F.L('Same name and town, or held above', 'Mismo nombre y localidad, o retenidas'), F.L('never merged, reviewed by staff', 'nunca se fusiona, revisa el staff'), c0.p4.rows, F.L('rows', 'filas'), F.L(`${c0.p4.review} review items.`, `${c0.p4.review} casos para revisar.`)],
    [5, F.L('Nothing in common', 'Sin nada en común'), F.L('own contact', 'contacto propio'), c0.p5.rows, F.L('rows', 'filas'), F.L(`No usable email, phone or name and town. Messages from the same Instagram or Facebook account stay together (${c0.p5.handle || 0} rows), but a handle is never used to join anyone else.`, `Sin email, teléfono ni nombre y localidad válidos. Los mensajes de una misma cuenta de Instagram o Facebook van juntos (${c0.p5.handle || 0} filas), pero el usuario nunca se usa para unir a nadie más.`)],
  ];
  return (
    <>
      <h2>{F.L('How people are matched', 'Cómo se identifica a cada persona')}</h2>
      <h3 style={{ marginTop: 6 }}>{F.L('Review queue', 'Cola de revisión')} <span className="muted" style={{ fontWeight: 400 }}>· {open.length} {F.L('open', 'abiertos')}, {done.length} {F.L('decided', 'decididos')}</span></h3>
      <p className="note">{F.L('"Same" merges them into one person, "Different" keeps them apart. Both can be undone.', '"Misma" los fusiona en una persona, "Distintas" los mantiene separados. Ambas se pueden deshacer.')}</p>
      <div className="scroll"><table className="stack">
        <colgroup><col style={{ width: '38%' }} /><col style={{ width: '34%' }} /><col style={{ width: '28%' }} /></colgroup>
        <thead><tr><th>{F.L('Contacts', 'Contactos')}</th><th>{F.L('Why it needs a person', 'Por qué necesita revisión')}</th><th></th></tr></thead>
        <tbody>
          {open.concat(done).map(x => {
            const d = decision(x.review_id);
            const names = x.contacts.map(y => { const cc = w.byId[C.rootOf(w.st, y)]; return { y, name: cc?.name || String(y) }; });
            return (
              <tr key={x.review_id}>
                <td title={names.map(n => n.name + ' #' + n.y).join(' / ') + (R.pii && x.basis ? ' · ' + x.basis : '')}>{names.map((n, i) => <span key={n.y}>{i > 0 && <span className="muted"> / </span>}<Link href={`/contacts/${n.y}`}>{n.name}</Link> <span className="muted">#{n.y}</span></span>)}</td>
                <td title={F.REASON()[x.reason] || x.reason}>{F.REASON()[x.reason] || x.reason}</td>
                <td>{x.status === 'open'
                  ? R.decide && <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><ActionButton action={approveReview.bind(null, x.review_id)} label={F.L('Same', 'Misma')} title={F.L('Same person: merge', 'Misma persona: fusionar')} /><ActionButton action={rejectReview.bind(null, x.review_id)} label={F.L('Different', 'Distintas')} title={F.L('Different people: keep apart', 'Personas distintas: separar')} /></span>
                  : <><span className="b">{F.status(x.status)}</span> {R.decide && d && <ActionButton action={undoAction.bind(null, d.action_id)} label={F.L('Undo', 'Deshacer')} />}</>}
                </td>
              </tr>
            );
          })}
          {!w.st.review.length && <tr><td colSpan={3} className="muted">{F.L('Queue empty.', 'Cola vacía.')}</td></tr>}
        </tbody>
      </table></div>
      {R.decide && <>
        <div className="row" style={{ marginTop: 18 }}>
          {!decIngested && <ActionButton action={importDecemberBatch} label={F.L('Import December batch (30 rows)', 'Importar lote de diciembre (30 filas)')} />}
          <ActionButton action={rerunMatching} label={F.L('Run matching again', 'Volver a ejecutar')} />
        </div>
        <p className="note">{F.L('Running again over rows that already have a link finds nothing to do, so it never creates duplicates.', 'Volver a ejecutar sobre filas ya enlazadas no hace nada, así que nunca crea duplicados.')}</p>
      </>}
      <h3 style={{ marginTop: 30 }}>{F.L('The matching rules', 'Las reglas de emparejamiento')}</h3>

      <p><b>{F.L(
        `Of ${F.n(c0.input)} source rows in the first load, ${F.n(c0.p1.rows)} matched on email, ${F.n(c0.p2.rows)} on phone, ${F.n(c0.p3.merged)} contacts were merged on a shared phone, ${F.n(c0.p4.rows)} rows went to review and ${F.n(c0.p5.rows)} had nothing else in common (${F.n(c0.p5.handle || 0)} of them joined earlier messages from the same social account).`,
        `De ${F.n(c0.input)} filas de la primera carga, ${F.n(c0.p1.rows)} se unieron por email, ${F.n(c0.p2.rows)} por teléfono, ${F.n(c0.p3.merged)} contactos se fusionaron por teléfono compartido, ${F.n(c0.p4.rows)} filas fueron a revisión y ${F.n(c0.p5.rows)} no tenían nada más en común (${F.n(c0.p5.handle || 0)} se unieron a mensajes anteriores de la misma cuenta).`)}</b>{' '}
        {F.L('Rules run in this order; a row matched by one rule is never looked at again, and every row keeps a record of the rule that placed it.', 'Las reglas se aplican en este orden; una fila asignada no se vuelve a evaluar y cada fila guarda qué regla la asignó.')}</p>
      <div>{P.map(([n, rule, conf, k, unit, txt]) => (
        <div className="pass" key={n}><span className="n">{n}</span><div><b>{rule}</b> <span className="muted">· {conf}</span><div className="note">{txt}</div></div><span className="big" style={{ fontSize: 26, textAlign: 'right' }}>{F.n(k)}</span><span className="x muted" style={{ fontSize: 13 }}>{unit}</span></div>
      ))}</div>

      {w.st.runs.length > 1 && <>
        <h3 style={{ marginTop: 22 }}>{F.L('Every run', 'Todas las ejecuciones')}</h3>
        <div className="scroll"><table className="stack">
          <thead><tr><th>#</th><th>{F.L('Run', 'Ejecución')}</th><th className="num">{F.L('New rows', 'Filas nuevas')}</th><th className="num">{F.L('Email', 'Email')}</th><th className="num">{F.L('Shared phone merges', 'Fusiones por teléfono')}</th><th className="num">{F.L('Phone', 'Teléfono')}</th><th className="num">{F.L('To review', 'A revisión')}</th><th className="num">{F.L('Own contact', 'Propio')}</th></tr></thead>
          <tbody>{w.st.runs.map(r => <tr key={r.run}><td>{r.run}</td><td>{r.label}</td><td className="num">{r.counts.todo}</td><td className="num">{r.counts.p1.rows}</td><td className="num">{r.counts.p3.merged}</td><td className="num">{r.counts.p2.rows}</td><td className="num">{r.counts.p4.rows}</td><td className="num">{r.counts.p5.rows}</td></tr>)}</tbody>
        </table></div>
      </>}

      <details className="more"><summary>{F.L('Accuracy audit: how often the rules got it right', 'Auditoría: cuántas veces aciertan las reglas')}</summary>
      <p className="note">{F.L('Front-desk staff hand-labelled who wrote each source row. The rules never read that key; it only grades them.', 'Recepción etiquetó a mano quién escribió cada fila. Las reglas nunca leen esa clave; solo sirve para evaluarlas.')}</p>
      <div className="grid g3">
        <div className="card"><div className="muted">{F.L('Contacts mixing two people', 'Contactos que mezclan a dos personas')}</div><div className="big" style={{ marginTop: 6 }}>{rec.over}</div></div>
        <div className="card"><div className="muted">{F.L('People split across ids', 'Personas repartidas en varios ids')}</div><div className="big" style={{ marginTop: 6 }}>{rec.split.length} <span className="muted" style={{ fontSize: 16 }}>{F.L('of', 'de')} {rec.persons}</span></div><p className="note">{rec.split.filter(x => x.inReview).length} {F.L('already in the review queue', 'ya en la cola de revisión')}</p></div>
        <div className="card"><div className="muted">{F.L('Active contacts vs people', 'Contactos activos frente a personas')}</div><div className="big" style={{ marginTop: 6 }}>{F.n(w.contacts.length)} <span className="muted" style={{ fontSize: 16 }}>vs {rec.persons}</span></div><p className="note">{F.L("A missed match costs a duplicate email; a wrong one shows a person someone else's history.", 'Un emparejamiento perdido cuesta un email duplicado; uno erróneo muestra el historial de otra persona.')}</p></div>
      </div>
      <details><summary>{F.L('People still split, and why', 'Personas aún repartidas, y por qué')}</summary><div className="scroll"><table className="stack">
        <thead><tr><th>{F.L('Person (audit key)', 'Persona (clave)')}</th><th>Ids</th><th>{F.L('Status', 'Estado')}</th><th>{F.L('Why the rules could not join them', 'Por qué no se pudieron unir')}</th></tr></thead>
        <tbody>{rec.split.map(x => <tr key={x.pid}><td>{x.pid}</td><td>{x.ids.map((i, k) => <span key={i}>{k > 0 && ', '}<Link href={`/contacts/${i}`}>{i}</Link></span>)}</td><td>{x.inReview ? <span className="b warn">{F.L('in review', 'en revisión')}</span> : <span className="b">{F.L('missed', 'perdido')}</span>}</td><td>{x.why}</td></tr>)}</tbody>
      </table></div></details>

      </details>
    </>
  );
}
