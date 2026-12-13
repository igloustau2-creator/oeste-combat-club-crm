// Creates the schema and loads the source data into Postgres. Runs before every build on Vercel
// (npm run build) and can be run by hand: DATABASE_URL=... npm run db:setup
//
// Idempotent: tables are created if missing, raw rows already present are skipped, and resolution
// only touches rows that have no link yet. A second run changes nothing and reports zeros.
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import * as C from '../src/lib/core';
import { insertRaw, mutate, resolvePending } from '../src/lib/store';
import { PRESETS } from '../src/lib/presets';

const url = process.env.DATABASE_URL;
if (!url) {
  console.log('[db-setup] DATABASE_URL not set: skipping database setup.');
  process.exit(0);
}
const root = path.resolve(__dirname, '..');
const sql = postgres(url, { prepare: false, onnotice: () => {}, max: 1 });

async function main() {
  await sql.unsafe(fs.readFileSync(path.join(root, 'supabase/schema.sql'), 'utf8'));
  console.log('[db-setup] schema applied');

  const files = { billing: 'src_billing', web_leads: 'src_web_leads', app_bookings: 'src_app_bookings' } as const;
  for (const [src, f] of Object.entries(files) as [C.SourceName, string][]) {
    const raws = C.parseCSV(fs.readFileSync(path.join(root, 'data', f + '.csv'), 'utf8'));
    const n = await insertRaw(sql, src, raws, 'initial');
    console.log(`[db-setup] ${f}: ${raws.length} rows in file, ${n} new`);
  }

  const truth: Record<string, string> = JSON.parse(fs.readFileSync(path.join(root, 'data/ground_truth.json'), 'utf8')).truth;
  const labels = Object.entries(truth).map(([k, person_key]) => { const i = k.indexOf(':'); return { source_name: k.slice(0, i), source_row_id: k.slice(i + 1), person_key }; });
  for (let i = 0; i < labels.length; i += 1000) await sql`insert into audit_label ${sql(labels.slice(i, i + 1000))} on conflict do nothing`;

  for (const p of PRESETS) {
    await sql`insert into segment (segment_id, name, channel, criteria, why, built_in) values (${p.id}, ${p.name.en}, ${p.channel}, ${sql.json(p.criteria as never)}, ${p.why.en}, true) on conflict (segment_id) do nothing`;
  }

  const counts = await mutate(sql, 'setup', async L => {
    const label = Object.keys(L.st.contacts).length ? 'deploy' : 'initial';
    return resolvePending(L, label, false);
  });
  console.log('[db-setup] resolution:', counts ? JSON.stringify(counts) : 'nothing new to match');
  const q = await sql`select metric, n, d from data_quality_v`;
  for (const r of q) console.log(`[db-setup] ${r.metric}: ${r.n} / ${r.d}`);
}

main().then(() => sql.end()).catch(async e => { console.error('[db-setup] failed:', e); await sql.end(); process.exit(1); });
