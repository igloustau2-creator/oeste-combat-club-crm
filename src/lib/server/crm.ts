import 'server-only';
import { redirect } from 'next/navigation';
import { fmtr } from '../crm/format';
import { ROLES, type ViewKey } from '../roles';
import { getLang, getRole } from './session';
import { getWorld } from './world';

/** Everything a CRM page needs: role (checked), language and the derived data. */
export async function crm(view: ViewKey) {
  const [role, lang] = await Promise.all([getRole(), getLang()]);
  if (!role) redirect('/staff');
  const R = ROLES[role];
  const F = fmtr(lang);
  const allowed = R.views.includes(view);
  const w = allowed ? await getWorld() : null;
  return { role, R, lang, F, allowed, w: w! };
}
