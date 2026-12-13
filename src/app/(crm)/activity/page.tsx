import { crm } from '@/lib/server/crm';
import { NotAllowed } from '@/components/crm/Shell';
import { ActionButton } from '@/components/crm/client';
import { actionText, UNDOABLE } from '@/components/crm/actionText';
import { restoreInitialLoad, undoAction } from '@/app/actions';
import { ROLES, type RoleKey } from '@/lib/roles';

export const metadata = { title: 'Activity · Oeste Combat Club CRM' };

export default async function Activity() {
  const { role, R, F, lang, allowed, w } = await crm('activity');
  if (!allowed) return <NotAllowed F={F} role={lang === 'es' ? R.es : R.en} />;
  const by = (k: string) => k === 'website' ? F.L('Website', 'Web') : k in ROLES ? (lang === 'es' ? ROLES[k as RoleKey].es : ROLES[k as RoleKey].en) : k;
  const list = [...w.actions].reverse();
  return (
    <>
      <h2>{F.L('Activity', 'Actividad')}</h2>
      <p>{F.L('Every staff decision, who took it and when. Decisions can be undone; imports and website bookings are source data and stay.', 'Cada decisión del staff, quién la tomó y cuándo. Las decisiones se pueden deshacer; las importaciones y reservas web son datos de origen y se quedan.')}</p>
      <div className="scroll"><table className="stack">
        <thead><tr><th>{F.L('When', 'Cuándo')}</th><th>{F.L('Who', 'Quién')}</th><th>{F.L('What', 'Qué')}</th><th></th></tr></thead>
        <tbody>{list.length ? list.map(a => (
          <tr key={a.action_id}>
            <td>{F.when(a.at)}</td><td>{by(a.actor)}</td>
            <td>{actionText(a, F)}{a.undone_at && <> <span className="b">{F.L('undone', 'deshecho')} · {F.when(a.undone_at)}</span></>}</td>
            <td>{UNDOABLE.has(a.kind) && !a.undone_at && R.decide && <ActionButton action={undoAction.bind(null, a.action_id)} label={F.L('Undo', 'Deshacer')} />}</td>
          </tr>
        )) : <tr><td colSpan={4} className="muted">{F.L('Nothing yet.', 'Nada todavía.')}</td></tr>}</tbody>
      </table></div>
      {role === 'manager' && <>
        <div className="row" style={{ marginTop: 20 }}><ActionButton action={restoreInitialLoad} label={F.L('Restore the initial load', 'Restaurar la carga inicial')} /></div>
        <p className="note">{F.L('Clears every decision, import and website booking made since the initial load. The log starts again with one line saying so.', 'Borra todas las decisiones, importaciones y reservas web desde la carga inicial. El registro empieza de nuevo con una línea que lo indica.')}</p>
      </>}
    </>
  );
}
