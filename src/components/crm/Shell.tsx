import Link from 'next/link';
import { getLang, getRole } from '@/lib/server/session';
import { getWorld } from '@/lib/server/world';
import { fmtr } from '@/lib/crm/format';
import { ROLES } from '@/lib/roles';
import { AS_OF } from '@/lib/core';
import { undoAction } from '@/app/actions';
import { ActionButton, DownloadDatabase, DownloadPage, LangBar, SignOut } from './client';
import { NavLinks } from './NavLinks';
import { actionText, UNDOABLE } from './actionText';

export async function Strip() {
  const [role, lang] = await Promise.all([getRole(), getLang()]);
  if (!role) return null;
  const R = ROLES[role];
  const F = fmtr(lang);
  const w = await getWorld();
  const open = w.st.review.filter(x => x.status === 'open').length;
  const web = w.rows.filter(r => r.batch === 'website').length;
  const last = [...w.actions].reverse().find(a => UNDOABLE.has(a.kind) && !a.undone_at);
  return (
    <div className="strip">
      <div className="wrap">
        <span><b>{F.n(w.rows.length)}</b> {F.L('source rows', 'filas de origen')}</span>
        <span>→ <b>{F.n(w.contacts.length)}</b> {F.L('people', 'personas')}</span>
        {R.decide && <span><b>{open}</b> {F.L('to review', 'por revisar')}</span>}
        {web > 0 && <span><b>{web}</b> {F.L('booked online', 'reservas web')}</span>}
        <span className="sright">
          {R.decide && last && <ActionButton action={undoAction.bind(null, last.action_id)} label={F.L('Undo last', 'Deshacer')} title={actionText(last, F)} />}
          <DownloadPage label={F.L('Download this page', 'Descargar esta página')} title={F.L('Every table on this screen, as an Excel file', 'Todas las tablas de esta pantalla, en Excel')}
            filename={`oeste-combat-club-${AS_OF}.xlsx`} empty={F.L('There is no table on this screen.', 'No hay ninguna tabla en esta pantalla.')} failed={F.L('Could not build the workbook.', 'No se pudo generar el libro.')} />
          {R.export && <DownloadDatabase label={F.L('Download database', 'Descargar base de datos')} filename={`oeste-combat-club-crm-${AS_OF}.xlsx`} busy={F.L('Preparing the workbook…', 'Preparando el libro…')} failed={F.L('Could not build the workbook.', 'No se pudo generar el libro.')} />}
          <LangBar lang={lang} />
          <span className="who">{lang === 'es' ? R.es : R.en}</span>
          <SignOut label={F.L('Sign out', 'Salir')} />
        </span>
      </div>
    </div>
  );
}

export async function Nav() {
  const [role, lang] = await Promise.all([getRole(), getLang()]);
  if (!role) return null;
  const F = fmtr(lang);
  const names: Record<string, string> = { contacts: F.L('Contacts', 'Contactos'), segments: F.L('Segments', 'Segmentos'), quality: F.L('Data quality', 'Calidad del dato'), matching: F.L('Matching', 'Identidades'), insights: F.L('Insights', 'Análisis'), activity: F.L('Activity', 'Actividad'), rules: F.L('Rules', 'Reglas') };
  return (
    <nav className="crmnav" aria-label="CRM">
      <NavLinks links={ROLES[role].views.map(v => ({ href: '/' + v, label: names[v] }))} />
    </nav>
  );
}

export function NotAllowed({ F, role }: { F: ReturnType<typeof fmtr>; role: string }) {
  return <div className="empty"><h2>{F.L('Not available for your role', 'No disponible para tu perfil')}</h2><p className="muted" style={{ margin: 'auto' }}>{role}</p><p><Link href="/contacts">{F.L('Back to contacts', 'Volver a contactos')}</Link></p></div>;
}
