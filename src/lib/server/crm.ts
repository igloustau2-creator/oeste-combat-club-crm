import 'server-only';
import { redirect } from 'next/navigation';
import { fmtr } from '../crm/format';
import { ROLES, type ViewKey } from '../roles';
import { getLang, getRole } from './session';
import { getWorld } from './world';

/** Everything a CRM page needs: role (checked), language and the derived data. */
export async function crm(view: ViewKey) {
  console.log('[crm] ' + view + ' start');
  const [role, lang] = await Promise.all([getRole(), getLang()]);
  console.log('[crm] ' + view + ' role ' + role);
  if (!role) redirect('/staff');
  const R = ROLES[role];
  const F = fmtr(lang);
  const allowed = R.views.includes(view);
  const w = allowed ? await getWorld() : null;
  return { role, R, lang, F, allowed, w: w! };
}
