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

  // Walk-ins and social messages were connected on 13 Dec 2026. A database matched before that is
  // matched again from scratch once, so it holds the same result as a fresh load (and as "restore").
  const [{ n: had }] = await sql`select count(*)::int as n from contact`;
  const [{ n: walk }] = await sql`select count(*)::int as n from src_walk_ins`;
  if (had > 0 && walk === 0) {
    await sql`truncate consent_event, interaction, contact_identifier, contact_source_link, merge_log, review_item, resolution_run, staff_action, contact restart identity`;
    await sql`update crm_state set version = version + 1, next_contact_id = 1001, next_merge_id = 1, next_review_id = 1, next_run_id = 1 where id`;
    console.log('[db-setup] new sources connected: matching everything again from scratch');
  }

  const files = { billing: 'src_billing', web_leads: 'src_web_leads', app_bookings: 'src_app_bookings', walk_ins: 'src_walk_ins', social: 'src_social_dms' } as const;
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
