// Database round trip, against a real Postgres. Runs only when TEST_DATABASE_URL points at a scratch
// database that db-setup has prepared (it resets that database to the initial load).
//   TEST_DATABASE_URL=postgres://... npm test
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import * as C from '@/lib/core';
import * as S from '@/lib/store';

const url = process.env.TEST_DATABASE_URL;
const sql = url ? postgres(url, { prepare: false, onnotice: () => {}, max: 1 }) : (null as unknown as postgres.Sql);
const dir = path.resolve(__dirname, '../data');
const csv = (f: string) => C.parseCSV(fs.readFileSync(path.join(dir, f), 'utf8'));

describe.skipIf(!url)('database round trip', () => {
  beforeAll(async () => { await S.resetToInitial(sql, 'manager'); });
  afterAll(async () => { await S.resetToInitial(sql, 'manager'); await sql.end(); });

  test('state loaded from Postgres builds the same contacts as resolving in memory', async () => {
    const L = await S.loadState(sql);
    const mem = C.newState();
    const rows = L.rows.slice();
    C.resolve(rows, mem, { order: 'merge_first' });
    const strip = (cs: C.Contact[]) => cs.map(({ rows: _r, ...c }) => JSON.stringify(c));
    expect(strip(C.build(L.rows, L.st))).toEqual(strip(C.build(rows, mem)));
  });

  test('the SQL views give the same data-quality figures as the app', async () => {
    const L = await S.loadState(sql);
    const contacts = C.build(L.rows, L.st);
    const app = C.quality(contacts, L.rows, L.st).map(q => [q.n, q.d]);
    const keys = ['usable_email', 'consented_reach', 'duplicates_merged', 'unresolved_rows', 'no_activity_24m', 'reachable_on_no_channel'];
    const db = await sql`select metric, n, d from data_quality_v`;
    expect(keys.map(k => { const r = db.find(x => x.metric === k)!; return [r.n, r.d]; })).toEqual(app);
  });

  test('approve, undo, unmerge and undo again leave the database as it was', async () => {
    const start = C.build((await S.loadState(sql)).rows, (await S.loadState(sql)).st).length;
    const [item] = await sql`select review_id from review_item where status = 'open' order by review_id limit 1`;
    const made = await S.approve(sql, 'desk', Number(item.review_id));
    expect(made!.length).toBeGreaterThan(0);
    let L = await S.loadState(sql);
    expect(C.build(L.rows, L.st).length).toBe(start - made!.length);
    const [a] = await sql`select action_id from staff_action where kind = 'approve' order by action_id desc limit 1`;
    expect(await S.undo(sql, 'desk', Number(a.action_id))).toBe(true);
    L = await S.loadState(sql);
    expect(C.build(L.rows, L.st).length).toBe(start);
    const [m] = await sql`select merge_id from merge_log where reversed_at is null order by merge_id limit 1`;
    expect(await S.unmerge(sql, 'manager', Number(m.merge_id))).toBe(true);
    const [u] = await sql`select action_id from staff_action where kind = 'unmerge' order by action_id desc limit 1`;
    expect(await S.undo(sql, 'manager', Number(u.action_id))).toBe(true);
    L = await S.loadState(sql);
    expect(C.build(L.rows, L.st).length).toBe(start);
  });

  test('raw source rows refuse updates', async () => {
    await expect(sql`update src_billing set email = 'x' where invoice_no = (select min(invoice_no) from src_billing)`).rejects.toThrow(/immutable/);
  });

  test('late batch: only new rows are matched, and importing twice changes nothing', async () => {
    const files = { billing: csv('src_billing_batch2.csv'), web_leads: csv('src_web_leads_batch2.csv'), app_bookings: csv('src_app_bookings_batch2.csv'), walk_ins: csv('src_walk_ins_batch2.csv'), social: csv('src_social_dms_batch2.csv') };
    const c = await S.ingestBatch(sql, 'manager', files, 'dec-2026');
    expect(c!.todo).toBe(30);
    expect(await S.ingestBatch(sql, 'manager', files, 'dec-2026')).toBeNull();
    const again = await S.rerun(sql, 'manager');
    expect(again.todo).toBe(0);
  });

  test('a website booking is matched to the existing person', async () => {
    const [p] = await sql`select b.nombre, i.value_norm from src_billing b join contact_identifier i on i.source_name = 'billing' and i.source_row_id = b.invoice_no and i.kind = 'email' order by b.invoice_no limit 1`;
    const res = await S.addLead(sql, { name: p.nombre, email: p.value_norm, phone: '', discipline: 'BJJ', how_heard: 'instagram', city: '', optin: true, wa: false, minor: false, guardian: '' }, new Date('2026-12-12T10:00:00Z'));
    expect(res.method).toBe('email_exact');
    expect(res.pass).toBe(1);
  });

  test('reset brings back exactly the initial load', async () => {
    await S.resetToInitial(sql, 'manager');
    const [{ n }] = await sql`select count(*)::int n from contact_source_link`;
    expect(n).toBe(3329);
    const [{ k }] = await sql`select count(*)::int k from contact where merged_into is null`;
    expect(k).toBe(351);
  });
});
