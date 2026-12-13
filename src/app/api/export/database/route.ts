import { getRole } from '@/lib/server/session';
import { db } from '@/lib/server/db';

// The whole database, one entry per table, for the manager's "Download database" button.
// The browser turns it into an Excel workbook (one sheet per table). Other roles get 403.
const TABLES = [
  'contact', 'contact_identifier', 'contact_source_link', 'interaction', 'consent_event',
  'merge_log', 'review_item', 'resolution_run', 'segment', 'staff_action',
  'src_billing', 'src_web_leads', 'src_app_bookings', 'src_walk_ins', 'src_social_dms',
] as const;

export async function GET() {
  if ((await getRole()) !== 'manager') return Response.json({ error: 'forbidden' }, { status: 403 });
  const sql = db();
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    const rows = await sql.unsafe(`select * from ${t} order by 1`);
    out[t] = rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k,
      v instanceof Date ? v.toISOString() : Array.isArray(v) ? v.join(' ') : v !== null && typeof v === 'object' ? JSON.stringify(v) : typeof v === 'bigint' ? Number(v) : v])));
  }
  return Response.json(out, { headers: { 'cache-control': 'no-store' } });
}
