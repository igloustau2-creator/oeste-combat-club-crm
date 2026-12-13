'use client';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { chooseRole } from '@/app/actions';
import { ROLES, type Lang, type RoleKey } from '@/lib/roles';
import { LangBar } from './client';

export function RolePicker({ lang }: { lang: Lang }) {
  const L = (en: string, es: string) => (lang === 'es' ? es : en);
  const router = useRouter();
  const [pending, start] = useTransition();
  const blurb: Record<RoleKey, string> = {
    manager: L('Everything, including segments, exports and the database download.', 'Todo, incluidos segmentos, exportaciones y descarga de la base de datos.'),
    desk: L('Contacts with email and phone, match review and data quality.', 'Contactos con email y teléfono, revisión de identidades y calidad del dato.'),
    coach: L('Members and attendance, drop-off alerts. No emails, phones or payments.', 'Socios y asistencia, alertas de abandono. Sin emails, teléfonos ni pagos.'),
  };
  return (
    <div className="signin">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}><h2>{L('Staff access', 'Acceso staff')}</h2><LangBar lang={lang} /></div>
      <p>{L("The CRM holds members' personal data and is for gym staff only. Choose your role: each one sees only what its job needs.", 'El CRM contiene datos personales de los socios y es solo para el personal del gimnasio. Elige tu perfil: cada uno ve solo lo que necesita para su trabajo.')}</p>
      <div className="roles">
        {(Object.keys(ROLES) as RoleKey[]).map(k => (
          <button key={k} className="rolecard" disabled={pending} onClick={() => start(async () => { await chooseRole(k); router.push('/contacts'); router.refresh(); })}>
            <b>{lang === 'es' ? ROLES[k].es : ROLES[k].en}</b><span>{blurb[k]}</span>
          </button>
        ))}
      </div>
      <p className="note">{L('Every decision is logged with the role and time, and can be undone.', 'Cada decisión queda registrada con el perfil y la hora, y se puede deshacer.')}</p>
    </div>
  );
}
