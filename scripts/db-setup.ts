// Creates the schema and loads the source data into Postgres. Runs before every build on Vercel
// (npm run build) and can be run by hand: DATABASE_URL=... npm run db:setup
//
// Idempotent: tables are created if missing, raw rows already present are skipped, and resolution
// only touches rows that have no link yet. A second run changes nothing and reports zeros.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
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

  const files = { billing: 'src_billing', web_leads: 'src_web_leads', app_bookings: 'src_app_bookings', walk_ins: 'src_walk_ins', social: 'src_social_dms' } as const;

  // If the source exports changed since the last load (a corrected set of files, or a source that
  // was connected later), reload every raw table and match everything again from scratch, so the
  // database always holds exactly what a fresh load of these files gives (and what "restore" gives).
  const hash = createHash('sha256');
  for (const f of Object.values(files)) hash.update(fs.readFileSync(path.join(root, 'data', f + '.csv')));
  const dataHash = hash.digest('hex');
  const [meta] = await sql`select data_hash from load_meta where id`;
  const [{ n: had }] = await sql`select count(*)::int as n from contact`;
  if (had > 0 && meta?.data_hash !== dataHash) {
    await sql`truncate consent_event, interaction, contact_identifier, contact_source_link, merge_log, review_item, resolution_run, staff_action, audit_label, contact restart identity`;
    await sql.unsafe(`truncate ${Object.values(files).join(', ')}`);
    await sql`update crm_state set version = version + 1, next_contact_id = 1001, next_merge_id = 1, next_review_id = 1, next_run_id = 1 where id`;
    console.log('[db-setup] source files changed: reloading every raw table and matching again from scratch');
  }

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
  await sql`insert into load_meta (id, data_hash) values (true, ${dataHash}) on conflict (id) do update set data_hash = excluded.data_hash, loaded_at = now()`;
  console.log('[db-setup] resolution:', counts ? JSON.stringify(counts) : 'nothing new to match');
  const q = await sql`select metric, n, d from data_quality_v`;
  for (const r of q) console.log(`[db-setup] ${r.metric}: ${r.n} / ${r.d}`);
}

main().then(() => sql.end()).catch(async e => { console.error('[db-setup] failed:', e); await sql.end(); process.exit(1); });
