import 'server-only';
import { cookies } from 'next/headers';
import { ROLES, type RoleKey, type Lang } from '../roles';

// Staff access is a role picker, not a login (decision D11): the role is kept in a cookie and every
// page and action checks it on the server. Personal data is removed on the server before anything
// reaches the browser of a role that may not see it.
export async function getRole(): Promise<RoleKey | null> {
  const v = (await cookies()).get('occ_role')?.value;
  return v && v in ROLES ? (v as RoleKey) : null;
}
export async function getLang(): Promise<Lang> {
  return (await cookies()).get('occ_lang')?.value === 'es' ? 'es' : 'en';
}
