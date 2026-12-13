import 'server-only';
import { cache } from 'react';
import postgres from 'postgres';
import { attachDatabasePool } from '@vercel/functions';

// DATABASE_URL is a server-only variable: it is never prefixed NEXT_PUBLIC_, so it is never bundled
// into code that runs in the browser. On Vercel it is Supabase's transaction pooler (port 6543), so
// prepared statements are off and opening a connection is cheap.
//
// Each request gets its own small client (React cache() shares it within one render). A client kept
// in a global and reused across requests could be left with a half-open connection when Vercel froze
// the instance between requests, and the next page would wait on it forever.
function open() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 2, idle_timeout: 2, connect_timeout: 10, onnotice: () => {} });
  // On Vercel, keeps the function alive until the idle connections have closed.
  attachDatabasePool(sql);
  return sql;
}

const perRequest = cache(open);

export function db(): postgres.Sql {
  try { return perRequest(); } catch { return open(); }
}

/** Run fn; if it takes longer than ms, try once more on a brand-new client instead of hanging the page. */
export async function withRetry<T>(fn: (sql: postgres.Sql) => Promise<T>, ms = 6000): Promise<T> {
  const once = (sql: postgres.Sql) => new Promise<T>((ok, ko) => {
    const t = setTimeout(() => ko(new Error('db timeout')), ms);
    fn(sql).then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); ko(e); });
  });
  const first = db();
  try { return await once(first); }
  catch (e) {
    console.warn('[db] retrying on a new client:', (e as Error).message);
    first.end({ timeout: 0 }).catch(() => {});
    return once(open());
  }
}
