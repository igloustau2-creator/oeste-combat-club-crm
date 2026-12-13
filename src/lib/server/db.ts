import 'server-only';
import postgres from 'postgres';
import { attachDatabasePool } from '@vercel/functions';

// One pooled connection per server instance. DATABASE_URL is a server-only variable: it is never
// prefixed NEXT_PUBLIC_, so it is never bundled into code that runs in the browser.
// On Vercel use Supabase's transaction pooler (port 6543); prepared statements are off for it.
const g = globalThis as unknown as { __occSql?: postgres.Sql };

export function db(): postgres.Sql {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  if (!g.__occSql) {
    g.__occSql = postgres(process.env.DATABASE_URL, { prepare: false, max: 3, idle_timeout: 5, connect_timeout: 10, max_lifetime: 60, onnotice: () => {} });
    // On Vercel, keeps the function alive until idle connections close so none is frozen mid-use.
    attachDatabasePool(g.__occSql);
  }
  return g.__occSql;
}
