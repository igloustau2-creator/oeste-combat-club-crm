import { Suspense } from 'react';
import Link from 'next/link';
import { getRole } from '@/lib/server/session';

export function Logo() {
  return (
    <Link className="logo" href="/" aria-label="Oeste Combat Club, inicio">
      <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true"><path d="M12 2h16l10 10v16L28 38H12L2 28V12z" fill="#d42a1e" /><path d="M14.5 7h11l7.5 7.5v11L25.5 33h-11L7 25.5v-11z" fill="none" stroke="#fff" strokeWidth="2.2" /><text x="20" y="25.5" textAnchor="middle" fontFamily="Anton,Impact,sans-serif" fontSize="13" fill="#fff">OCC</text></svg>
      <span>Oeste<br />Combat Club</span>
    </Link>
  );
}

/** Staff who picked a role see Web/CRM tabs; everyone else sees the discreet staff link. */
async function StaffSwitch({ crm }: { crm: boolean }) {
  const role = await getRole();
  if (!role) return <Link className="stafflink" href="/staff">Acceso staff</Link>;
  return (
    <div className="tabs" role="tablist" aria-label="Web o CRM">
      <Link href="/" aria-current={crm ? undefined : 'page'}>Web</Link>
      <Link href="/contacts" aria-current={crm ? 'page' : undefined}>CRM</Link>
    </div>
  );
}

export function SiteTop({ crm = false }: { crm?: boolean }) {
  return (
    <div className="top">
      <div className="wrap">
        <Logo />
        {!crm && (
          <nav className="links" aria-label="Secciones">
            <a href="#disciplinas">Disciplinas</a><a href="#horario">Horario</a><a href="#tarifas">Tarifas</a><a href="#equipo">Equipo</a><a href="#kids">Kids</a><a href="#faq">FAQ</a><a href="#contacto">Contacto</a>
          </nav>
        )}
        <Suspense fallback={<Link className="stafflink" href="/staff">Acceso staff</Link>}>
          <StaffSwitch crm={crm} />
        </Suspense>
      </div>
    </div>
  );
}
