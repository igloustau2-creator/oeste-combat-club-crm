import { Suspense } from 'react';
import { SiteTop } from '@/components/site/SiteTop';
import { RolePicker } from '@/components/crm/RolePicker';
import { getLang } from '@/lib/server/session';

export const metadata = { title: 'Acceso staff · Oeste Combat Club' };

async function Picker() {
  return <RolePicker lang={await getLang()} />;
}

export default function StaffPage() {
  return (
    <>
      <SiteTop crm />
      <main className="crmmain"><div className="wrap"><Suspense><Picker /></Suspense></div></main>
    </>
  );
}
