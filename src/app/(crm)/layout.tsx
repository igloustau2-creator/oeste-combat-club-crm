import { Suspense } from 'react';
import { SiteTop } from '@/components/site/SiteTop';
import { Toast, StackLabels } from '@/components/crm/client';
import { Strip, Nav } from '@/components/crm/Shell';

// The staff CRM. Everything below the top bar depends on the role cookie and the database,
// so it is rendered per request; the bar itself is static.
export default function CrmLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <SiteTop crm />
      <div id="crm">
        <Suspense fallback={<div className="strip"><div className="wrap">…</div></div>}>
          <Strip />
          <Nav />
        </Suspense>
        <main className="crmmain">
          <div className="wrap" id="view">
            <Suspense fallback={<p className="muted">Loading…</p>}>{children}</Suspense>
          </div>
        </main>
      </div>
      <Toast />
      <Suspense><StackLabels /></Suspense>
    </>
  );
}
