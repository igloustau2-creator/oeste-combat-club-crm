import Link from 'next/link';
import { getLang, getRole } from '@/lib/server/session';
import { getWorld } from '@/lib/server/world';
import { fmtr } from '@/lib/crm/format';
import { ROLES } from '@/lib/roles';
import { AS_OF } from '@/lib/core';
import { undoAction } from '@/app/actions';
import { ActionButton, DownloadMenu, LangBar, SignOut } from './client';
import { NavLinks } from './NavLinks';
import { actionText, UNDOABLE } from './actionText';

export async function Strip() {
  const [role, lang] = await Promise.all([getRole(), getLang()]);
  if (!role) return null;
  const R = ROLES[role];
  const F = fmtr(lang);
  const w = await getWorld();
  const open = w.st.review.filter(x => x.status === 'open').length;
  const last = [...w.actions].reverse().find(a => UNDOABLE.has(a.kind) && !a.undone_at);
  return (
    <div className="strip">
      <div className="wrap">
        <span>{F.n(w.contacts.length)} {F.L('people', 'personas')}{R.decide && open > 0 && <> · <b>{open}</b> {F.L('to review', 'por revisar')}</>}</span>
        <span className="sright">
          {R.decide && last && <ActionButton action={undoAction.bind(null, last.action_id)} label={F.L('Undo last', 'Deshacer')} title={actionText(last, F)} />}
          <DownloadMenu label={F.L('Download', 'Descargar')} page={F.L('This page (Excel)', 'Esta página (Excel)')} db={R.export ? F.L('Whole database (Excel)', 'Base de datos completa (Excel)') : undefined}
            filename={`oeste-combat-club-${AS_OF}.xlsx`} empty={F.L('There is no table on this screen.', 'No hay ninguna tabla en esta pantalla.')} busy={F.L('Preparing the workbook…', 'Preparando el libro…')} failed={F.L('Could not build the workbook.', 'No se pudo generar el libro.')} />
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
  const names: Record<string, string> = { contacts: F.L('Contacts', 'Contactos'), segments: F.L('Segments', 'Segmentos'), quality: F.L('Data quality', 'Calidad del dato'), matching: F.L('Matching', 'Identidades'), insights: F.L('Insights', 'Análisis'), activity: F.L('Activity', 'Actividad'), rules: F.L('Rules', 'Reglas'), database: F.L('Database', 'Base de datos') };
  return (
    <nav className="crmnav" aria-label="CRM">
      <NavLinks links={ROLES[role].views.map(v => ({ href: '/' + v, label: names[v] }))} />
    </nav>
  );
}

export function NotAllowed({ F, role }: { F: ReturnType<typeof fmtr>; role: string }) {
  return <div className="empty"><h2>{F.L('Not available for your role', 'No disponible para tu perfil')}</h2><p className="muted" style={{ margin: 'auto' }}>{role}</p><p><Link href="/contacts">{F.L('Back to contacts', 'Volver a contactos')}</Link></p></div>;
}
