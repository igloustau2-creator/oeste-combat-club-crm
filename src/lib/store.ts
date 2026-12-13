// The database side of the CRM: load the resolution state from Postgres, apply one operation with the
// pure core, and write back exactly what changed, all inside one transaction.
//
// Every write takes a row lock on crm_state first, so two staff acting at the same moment are applied
// one after the other instead of interleaving. Ids (contact, merge, review, run) are minted from the
// counters in crm_state under that lock.
import type postgres from 'postgres';
import * as C from './core';

type Sql = postgres.Sql | postgres.TransactionSql;
type Raw = Record<string, string>;
const TABLE: Record<C.SourceName, string> = { billing: 'src_billing', web_leads: 'src_web_leads', app_bookings: 'src_app_bookings', walk_ins: 'src_walk_ins', social: 'src_social_dms' };
const META = new Set(['batch', 'loaded_at']);

// ---------------- reading ----------------
export interface Loaded {
  rows: C.Row[];
  st: C.State;
  version: number;
}

/** Raw rows exactly as stored, normalised in memory. Columns a source never sent (null) are left out. */
async function loadRows(sql: Sql): Promise<C.Row[]> {
  const out: C.Row[] = [];
  for (const src of C.SOURCE_NAMES) {
    const res = await sql.unsafe(`select * from ${TABLE[src]} order by ${C.SOURCES[src].id}`);
    for (const r of res as unknown as Record<string, string | null>[]) {
      const raw: Raw = {};
      for (const [k, v] of Object.entries(r)) if (!META.has(k) && v !== null) raw[k] = v;
      out.push(C.normaliseRow(src, raw, String(r.batch)));
    }
  }
  return out;
}

export async function loadState(sql: Sql, lock = false): Promise<Loaded> {
  const [meta] = lock
    ? await sql`select * from crm_state where id for update`
    : await sql`select * from crm_state where id`;
  const rows = await loadRows(sql);
  const st = C.newState();
  st.nextId = Number(meta.next_contact_id);
  st.nextMerge = Number(meta.next_merge_id);
  st.nextReview = Number(meta.next_review_id);
  st.nextRun = Number(meta.next_run_id);
  for (const c of await sql`select contact_id, merged_into, created_pass, created_reason, created_run from contact`) {
    st.contacts[Number(c.contact_id)] = { contact_id: Number(c.contact_id), merged_into: c.merged_into == null ? null : Number(c.merged_into), created_pass: c.created_pass, created_reason: c.created_reason, created_run: Number(c.created_run) };
  }
  for (const l of await sql`select * from contact_source_link`) {
    st.links[l.source_name + ':' + l.source_row_id] = { contact_id: Number(l.contact_id), source_name: l.source_name, source_row_id: l.source_row_id, match_method: l.match_method, match_score: l.match_score == null ? null : Number(l.match_score), pass: l.pass, run: Number(l.run_id) };
  }
  for (const m of await sql`select * from merge_log order by merge_id`) {
    st.merges.push({ merge_id: Number(m.merge_id), survivor: Number(m.survivor_id), loser: Number(m.loser_id), method: m.method, score: Number(m.score), flagged: m.flagged, basis: m.basis, pass: m.pass === 'review' ? 'review' : Number(m.pass), run: m.run_id == null ? null : Number(m.run_id), reversed: m.reversed_at != null });
  }
  for (const r of await sql`select * from review_item order by review_id`) {
    st.review.push({ review_id: Number(r.review_id), sig: r.sig, reason: r.reason, contacts: (r.contact_ids as string[]).map(Number), basis: r.basis, pass: r.pass, score: Number(r.score), run: Number(r.run_id), status: r.status });
  }
  for (const r of await sql`select * from resolution_run order by run_id`) {
    st.runs.push({ run: Number(r.run_id), order: r.pass_order, label: r.label, counts: r.counts });
  }
  return { rows, st, version: Number(meta.version) };
}

// ---------------- writing: only what changed ----------------
function snapshot(st: C.State) {
  return {
    contacts: new Map(Object.values(st.contacts).map(c => [c.contact_id, c.merged_into])),
    links: new Set(Object.keys(st.links)),
    merges: new Map(st.merges.map(m => [m.merge_id, m.reversed])),
    review: new Map(st.review.map(r => [r.review_id, r.status])),
    runs: new Set(st.runs.map(r => r.run)),
  };
}
type Snap = ReturnType<typeof snapshot>;

/** Content signature for D7: same source, same content, different id. */
const contentSig = (r: C.Row) => r.src + '|' + JSON.stringify({ ...r.raw, [C.SOURCES[r.src].id]: null });

async function persist(sql: Sql, before: Snap, L: Loaded, actor: string) {
  const { st, rows } = L;
  const newContacts = Object.values(st.contacts).filter(c => !before.contacts.has(c.contact_id));
  // insert in id order with merged_into null first, then set merged_into, so the foreign key always holds
  const fresh = newContacts.sort((a, b) => a.contact_id - b.contact_id).map(c => ({ contact_id: c.contact_id, merged_into: null, created_pass: c.created_pass, created_reason: c.created_reason, created_run: c.created_run }));
  for (let i = 0; i < fresh.length; i += 1000) await sql`insert into contact ${sql(fresh.slice(i, i + 1000))}`;
  for (const c of Object.values(st.contacts)) {
    const was = before.contacts.has(c.contact_id) ? before.contacts.get(c.contact_id) : null;
    if (was !== c.merged_into) await sql`update contact set merged_into = ${c.merged_into} where contact_id = ${c.contact_id}`;
  }
  for (const r of st.runs) if (!before.runs.has(r.run)) {
    await sql`insert into resolution_run (run_id, label, pass_order, counts) values (${r.run}, ${r.label}, ${r.order}, ${sql.json(r.counts as never)})`;
  }

  // new links, plus the facts derived from their rows (identifiers, interactions, consent statements)
  const byKey = new Map(rows.map(r => [r.key, r]));
  const newKeys = Object.keys(st.links).filter(k => !before.links.has(k));
  if (newKeys.length) {
    const firstWithSig = new Map<string, string>();
    for (const r of rows.slice().sort(C.rowOrder)) { const s = contentSig(r); if (!firstWithSig.has(s)) firstWithSig.set(s, r.key); }
    const links = [], ids = [], inter = [], consent = [];
    for (const k of newKeys) {
      const l = st.links[k];
      const r = byKey.get(k)!;
      links.push({ source_name: l.source_name, source_row_id: l.source_row_id, contact_id: l.contact_id, match_method: l.match_method, match_score: l.match_score, pass: l.pass, run_id: l.run });
      if (r.email) ids.push({ source_name: r.src, source_row_id: r.id, kind: 'email', value_norm: r.email, contact_id: l.contact_id });
      if (r.phone) ids.push({ source_name: r.src, source_row_id: r.id, kind: 'phone', value_norm: r.phone, contact_id: l.contact_id });
      if (r.handle) ids.push({ source_name: r.src, source_row_id: r.id, kind: 'handle', value_norm: r.handle, contact_id: l.contact_id });
      const [it] = C.interactionsOf([r]);
      inter.push({ source_name: r.src, source_row_id: r.id, contact_id: l.contact_id, occurred_at: r.date, type: it.type, label: it.label, amount_eur: it.amount, discipline: it.discipline, channel: it.channel, duplicate_of_content: firstWithSig.get(contentSig(r)) !== k });
      for (const e of C.consentOf([r]).events) consent.push({ source_name: r.src, source_row_id: r.id, channel: e.channel, contact_id: l.contact_id, status: e.status, captured_at: e.at });
    }
    for (let i = 0; i < links.length; i += 1000) await sql`insert into contact_source_link ${sql(links.slice(i, i + 1000))}`;
    for (let i = 0; i < ids.length; i += 1000) await sql`insert into contact_identifier ${sql(ids.slice(i, i + 1000))}`;
    for (let i = 0; i < inter.length; i += 1000) await sql`insert into interaction ${sql(inter.slice(i, i + 1000))}`;
    for (let i = 0; i < consent.length; i += 1000) await sql`insert into consent_event ${sql(consent.slice(i, i + 1000))}`;
  }

  for (const m of st.merges) {
    if (!before.merges.has(m.merge_id)) {
      await sql`insert into merge_log (merge_id, survivor_id, loser_id, method, score, flagged, basis, pass, run_id, reversed_at, reversed_by)
        values (${m.merge_id}, ${m.survivor}, ${m.loser}, ${m.method}, ${m.score}, ${m.flagged}, ${m.basis}, ${String(m.pass)}, ${m.run}, ${m.reversed ? sql`now()` : null}, ${m.reversed ? actor : null})`;
    } else if (before.merges.get(m.merge_id) !== m.reversed) {
      await sql`update merge_log set reversed_at = ${m.reversed ? sql`now()` : null}, reversed_by = ${m.reversed ? actor : null} where merge_id = ${m.merge_id}`;
    }
  }
  for (const r of st.review) {
    if (!before.review.has(r.review_id)) {
      await sql`insert into review_item (review_id, sig, reason, contact_ids, basis, score, pass, run_id, status)
        values (${r.review_id}, ${r.sig}, ${r.reason}, ${r.contacts}, ${r.basis}, ${r.score}, ${r.pass}, ${r.run}, ${r.status})`;
    } else if (before.review.get(r.review_id) !== r.status) {
      const open = r.status === 'open';
      await sql`update review_item set status = ${r.status}, decided_by = ${open ? null : actor}, decided_at = ${open ? null : sql`now()`} where review_id = ${r.review_id}`;
    }
  }
  await sql`update crm_state set version = version + 1, next_contact_id = ${st.nextId}, next_merge_id = ${st.nextMerge},
    next_review_id = ${st.nextReview}, next_run_id = ${st.nextRun} where id`;
}

/** Run fn on the locked state and persist what it changed, in one transaction. */
export async function mutate<T>(db: postgres.Sql, actor: string, fn: (L: Loaded, tx: Sql) => Promise<T> | T): Promise<T> {
  return (await db.begin(async tx => {
    const L = await loadState(tx, true);
    const before = snapshot(L.st);
    const out = await fn(L, tx);
    await persist(tx, before, L, actor);
    return out;
  })) as T;
}

// ---------------- operations ----------------
export const PASS_ORDER: C.PassOrder = 'merge_first'; // D4

/** Insert raw rows exactly as received. Existing ids are skipped, so loading twice changes nothing. */
export async function insertRaw(sql: Sql, src: C.SourceName, raws: Raw[], batch: string): Promise<number> {
  if (!raws.length) return 0;
  const cols = Object.keys(raws[0]);
  let n = 0;
  for (let i = 0; i < raws.length; i += 1000) {
    const chunk = raws.slice(i, i + 1000).map(r => ({ ...r, batch }));
    const res = await sql`insert into ${sql(TABLE[src])} ${sql(chunk, [...cols, 'batch'])} on conflict do nothing returning 1`;
    n += res.length;
  }
  return n;
}

/** Resolve every row that has no link yet. Records a run only when there was something to do, unless forced. */
export async function resolvePending(L: Loaded, label: string, record = true): Promise<C.PassCounts | null> {
  const todo = L.rows.filter(r => !L.st.links[r.key]).length;
  if (!todo && !record) return null;
  return C.resolve(L.rows, L.st, { order: PASS_ORDER, label });
}

export type Role = 'manager' | 'desk' | 'coach' | 'website';

async function logAction(sql: Sql, kind: string, actor: Role, target: number | null, detail: object) {
  const [a] = await sql`insert into staff_action (kind, target_id, detail, actor) values (${kind}, ${target}, ${sql.json(detail as never)}, ${actor}) returning action_id`;
  return Number(a.action_id);
}

export async function approve(db: postgres.Sql, actor: Role, reviewId: number) {
  return mutate(db, actor, async (L, tx) => {
    const made = C.approveReview(L.st, reviewId);
    if (!made.length) return null;
    await logAction(tx, 'approve', actor, reviewId, { merges: made });
    return made;
  });
}
export async function reject(db: postgres.Sql, actor: Role, reviewId: number) {
  return mutate(db, actor, async (L, tx) => {
    if (!C.rejectReview(L.st, reviewId)) return false;
    await logAction(tx, 'reject', actor, reviewId, {});
    return true;
  });
}
export async function unmerge(db: postgres.Sql, actor: Role, mergeId: number) {
  return mutate(db, actor, async (L, tx) => {
    const r = C.unmerge(L.st, mergeId);
    if (!r) return false;
    await logAction(tx, 'unmerge', actor, mergeId, r);
    return true;
  });
}

/** Undo one staff decision. The action stays in the log, marked undone. */
export async function undo(db: postgres.Sql, actor: Role, actionId: number) {
  return mutate(db, actor, async (L, tx) => {
    const [a] = await tx`select * from staff_action where action_id = ${actionId} and undone_at is null`;
    if (!a) return false;
    const target = Number(a.target_id);
    if (a.kind === 'approve') C.undoApprove(L.st, target, (a.detail.merges as number[]) || []);
    else if (a.kind === 'reject') C.reopenReview(L.st, target);
    else if (a.kind === 'unmerge') C.remerge(L.st, target, a.detail.reopened ?? null);
    else return false;
    await tx`update staff_action set undone_at = now(), undone_by = ${actor} where action_id = ${actionId}`;
    return true;
  });
}

/** Run matching over anything unlinked. On already-linked rows it finds nothing to do and says so. */
export async function rerun(db: postgres.Sql, actor: Role) {
  return mutate(db, actor, async (L, tx) => {
    const c = await resolvePending(L, 'rerun');
    await logAction(tx, 'rerun', actor, null, { counts: c });
    return c!;
  });
}

/** Receive the late December export and resolve its rows. */
export async function ingestBatch(db: postgres.Sql, actor: Role, files: Record<C.SourceName, Raw[]>, batch: string) {
  return mutate(db, actor, async (L, tx) => {
    let n = 0;
    for (const src of C.SOURCE_NAMES) n += await insertRaw(tx, src, files[src], batch);
    if (!n) return null;
    L.rows = (await loadState(tx)).rows;
    const c = await resolvePending(L, batch);
    await logAction(tx, 'ingest', actor, null, { batch, rows: n, counts: c });
    return c;
  });
}

export interface LeadForm { name: string; email: string; phone: string; discipline: string; how_heard: string; city: string; optin: boolean; wa: boolean; minor: boolean; guardian: string }

/** The website's trial form: a new raw web_leads row, matched like any other row. */
export async function addLead(db: postgres.Sql, form: LeadForm, now: Date) {
  return mutate(db, 'website', async (L, tx) => {
    const [{ n }] = await tx`select coalesce(max(substring(lead_id from 4)::int), 5000) + 1 as n from src_web_leads where lead_id ~ '^WL-[0-9]+$'`;
    const p = (x: number) => String(x).padStart(2, '0');
    const local = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Madrid' }));
    const ts = `${local.getFullYear()}-${p(local.getMonth() + 1)}-${p(local.getDate())}T${p(local.getHours())}:${p(local.getMinutes())}:${p(local.getSeconds())}`;
    const raw: Raw = {
      lead_id: 'WL-' + n, submitted_at: ts, name: form.name, email: form.email, phone: form.phone,
      discipline_interest: form.discipline, how_heard: form.how_heard, city: form.city,
      marketing_optin: form.optin ? 'true' : 'false', whatsapp_optin: form.wa ? 'true' : 'false',
      is_minor: form.minor ? 'true' : 'false', guardian_name: form.guardian || '',
    };
    await insertRaw(tx, 'web_leads', [raw], 'website');
    const row = C.normaliseRow('web_leads', raw, 'website');
    L.rows.push(row);
    await resolvePending(L, 'web:' + raw.lead_id);
    const l = L.st.links[row.key];
    await logAction(tx, 'lead', 'website', null, { lead_id: raw.lead_id, name: form.name });
    return { lead_id: raw.lead_id, contact_id: C.rootOf(L.st, l.contact_id), method: l.match_method, pass: l.pass };
  });
}

/**
 * Manager only: back to the initial load. Late batches and website bookings are removed as whole
 * batches, every resolution table is emptied and the initial rows are resolved again. Because the
 * resolver is deterministic, the same ids, links and review items come back.
 */
export async function resetToInitial(db: postgres.Sql, actor: Role) {
  return db.begin(async tx => {
    await tx`select 1 from crm_state where id for update`;
    await tx`truncate consent_event, interaction, contact_identifier, contact_source_link, merge_log, review_item, resolution_run, staff_action, contact restart identity`;
    for (const t of Object.values(TABLE)) await tx.unsafe(`delete from ${t} where batch <> 'initial'`);
    await tx`update crm_state set version = version + 1, next_contact_id = 1001, next_merge_id = 1, next_review_id = 1, next_run_id = 1 where id`;
  }).then(() => mutate(db, actor, async (L, tx) => {
    const c = await resolvePending(L, 'initial');
    await logAction(tx, 'reset', actor, null, {});
    return c;
  }));
}
