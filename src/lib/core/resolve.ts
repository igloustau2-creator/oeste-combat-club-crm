// Identity resolution: which source rows are the same person.
// Pure logic on an in-memory state that mirrors the tables contact, contact_source_link,
// merge_log, review_item and resolution_run. src/lib/server/store.ts loads it from Postgres
// and writes back what changed.
import { normEmail, normPhone, normName, normCity, normDate, normHandle, firstCompatible, type NormName } from './normalise';

// ---------------- source adapters: raw row -> comparable values (raw kept untouched) ----------------
export type SourceName = 'billing' | 'web_leads' | 'app_bookings' | 'walk_ins' | 'social';
type Raw = Record<string, string>;
interface Mapped { email: string | null; phone: string | null; name: string | null; city: string | null; date: string | null; handle?: string | null }

export const SOURCES: Record<SourceName, { label: string; id: string; table: string; map: (r: Raw) => Mapped }> = {
  billing: { label: 'Front-desk billing', id: 'invoice_no', table: 'src_billing', map: r => ({ email: r.email, phone: r.telefono, name: r.nombre, city: r.localidad, date: r.fecha_pago }) },
  web_leads: { label: 'Web & Instagram trial form', id: 'lead_id', table: 'src_web_leads', map: r => ({ email: r.email, phone: r.phone, name: r.name, city: r.city, date: r.submitted_at }) },
  app_bookings: { label: 'Class booking app', id: 'booking_id', table: 'src_app_bookings', map: r => ({ email: null, phone: r.mobile, name: r.member_name, city: null, date: r.class_start }) },
  walk_ins: { label: 'Front-desk walk-in sheet', id: 'visit_id', table: 'src_walk_ins', map: r => ({ email: r.email, phone: r.telefono, name: r.nombre, city: null, date: r.fecha }) },
  social: { label: 'Instagram and Facebook messages', id: 'message_id', table: 'src_social_dms', map: r => ({ email: r.email_shared, phone: r.phone_shared, name: r.display_name, city: null, date: r.received_at, handle: normHandle(r.platform, r.handle) }) },
};
export const SOURCE_NAMES = Object.keys(SOURCES) as SourceName[];

/** One source row with its normalised values. `raw` is exactly what the source sent. */
export interface Row {
  key: string; src: SourceName; id: string; batch: string; raw: Raw;
  email: string | null; phone: string | null; name: NormName | null; city: string | null; date: string | null;
  handle: string | null;  // social only: platform + account, links messages from the same account
  present: { email: boolean; phone: boolean; name: boolean; city: boolean; date: boolean };
}

export function normaliseRow(src: SourceName, raw: Raw, batch: string): Row {
  const m = SOURCES[src].map(raw);
  const has = (x: string | null) => !!(x && x.trim());
  return {
    key: src + ':' + raw[SOURCES[src].id], src, id: raw[SOURCES[src].id], batch, raw,
    email: normEmail(m.email), phone: normPhone(m.phone), name: normName(m.name), city: normCity(m.city), date: normDate(m.date), handle: m.handle ?? null,
    present: { email: has(m.email), phone: has(m.phone), name: has(m.name), city: has(m.city), date: has(m.date) },
  };
}

// ---------------- state ----------------
export interface ContactMeta { contact_id: number; merged_into: number | null; created_pass: number; created_reason: string; created_run: number }
export interface Link { contact_id: number; source_name: SourceName; source_row_id: string; match_method: string; match_score: number | null; pass: number; run: number }
export interface Merge { merge_id: number; survivor: number; loser: number; method: string; score: number; flagged: boolean; basis: string | null; pass: number | 'review'; run: number | null; reversed: boolean }
export interface ReviewItem { review_id: number; sig: string; reason: string; contacts: number[]; basis: string | null; pass: number; score: number; run: number; status: 'open' | 'approved' | 'rejected' }
export interface PassCounts {
  input: number; todo: number;
  p1: { rows: number; minted: number; held: number };
  p2: { rows: number; minted: number; held: number };
  p3: { merged: number; rows: number; review: number };
  p4: { rows: number; minted: number; review: number; pairs: number };
  p5: { rows: number; minted: number; handle?: number };
}
export interface Run { run: number; order: PassOrder; label: string; counts: PassCounts }
export type PassOrder = 'guide' | 'merge_first';

export interface State {
  contacts: Record<number, ContactMeta>;
  links: Record<string, Link>;      // by row key "source:id"
  merges: Merge[];
  review: ReviewItem[];
  runs: Run[];
  nextId: number; nextMerge: number; nextReview: number; nextRun: number;
}

export function newState(): State {
  return { contacts: {}, links: {}, merges: [], review: [], runs: [], nextId: 1001, nextMerge: 1, nextReview: 1, nextRun: 1 };
}

/** Follow merged_into to the surviving contact. Old ids keep resolving. */
export function rootOf(st: State, id: number): number {
  let c = st.contacts[id];
  const seen = new Set<number>();
  while (c && c.merged_into && !seen.has(c.contact_id)) { seen.add(c.contact_id); c = st.contacts[c.merged_into]; }
  return c ? c.contact_id : id;
}

function mint(st: State, pass: number, why: string, run: number): number {
  const id = st.nextId++;
  st.contacts[id] = { contact_id: id, merged_into: null, created_pass: pass, created_reason: why, created_run: run };
  return id;
}
function link(st: State, row: Row, cid: number, method: string, score: number | null, pass: number, run: number) {
  st.links[row.key] = { contact_id: cid, source_name: row.src, source_row_id: row.id, match_method: method, match_score: score, pass, run };
}

interface Indexes {
  email: Record<string, Set<number>>; phone: Record<string, Set<number>>;
  names: Record<number, Set<string>>; full: Record<number, Set<string>>; city: Record<number, Set<string>>; emails: Record<number, Set<string>>;
}
function indexes(st: State, rowsByKey: Record<string, Row>): Indexes {
  const ix: Indexes = { email: {}, phone: {}, names: {}, full: {}, city: {}, emails: {} };
  for (const [k, l] of Object.entries(st.links)) {
    const r = rowsByKey[k];
    if (!r) continue;
    const c = rootOf(st, l.contact_id);
    if (r.email) { (ix.email[r.email] ??= new Set()).add(c); (ix.emails[c] ??= new Set()).add(r.email); }
    if (r.phone) (ix.phone[r.phone] ??= new Set()).add(c);
    if (r.name) {
      (ix.names[c] ??= new Set()).add(r.name.first);
      if (r.name.tokens.length > 1) (ix.full[c] ??= new Set()).add(r.name.tokens.slice(0, 2).join(' '));
    }
    if (r.city) (ix.city[c] ??= new Set()).add(r.city);
  }
  return ix;
}
const namesCompatible = (fn: string | undefined, set: Set<string> | undefined) => !fn || !set || set.size === 0 || [...set].some(x => firstCompatible(fn, x));
const setsCompatible = (a: Set<string> | undefined, b: Set<string> | undefined) => !a || !b || a.size === 0 || b.size === 0 || [...a].some(x => namesCompatible(x, b));
export const rowOrder = (a: Row, b: Row) => (a.date || '9999').localeCompare(b.date || '9999') || a.key.localeCompare(b.key);

function addReview(st: State, item: Omit<ReviewItem, 'review_id' | 'sig' | 'status'>): boolean {
  const sig = item.reason + '|' + [...item.contacts].sort((x, y) => x - y).join(',') + '|' + (item.basis || '');
  if (st.review.some(r => r.sig === sig)) return false;  // a decided case is never re-queued
  st.review.push({ review_id: st.nextReview++, sig, status: 'open', ...item });
  return true;
}

/**
 * Run the five passes over every row that has no link yet. Rows already linked are never looked at
 * again, so a re-run over the same rows does nothing (idempotent) and reports zeros.
 *
 *   1  exact normalised email                     → link (name guard: families share emails)
 *   3  same phone, different emails               → merge contacts and flag (name guard)
 *   2  no email, exact normalised phone           → link (name guard: households share a phone)
 *   4  held rows, and same name + town            → own contact + review item, never merged
 *   5  nothing in common                          → own contact; a social message from an account
 *                                                    already on a contact joins it (same handle)
 *
 * Decision D4: pass 3 runs before pass 2 ('merge_first'), so a no-email row whose phone belongs to
 * two contacts that are about to be merged lands on the merged contact instead of being held as
 * ambiguous. 'guide' keeps the course order 1-2-3 for comparison.
 */
export function resolve(rows: Row[], st: State, opts: { order?: PassOrder; label?: string } = {}): PassCounts {
  const order = opts.order || 'merge_first';
  const runNo = st.nextRun++;
  const byKey = Object.fromEntries(rows.map(r => [r.key, r]));
  const todo = rows.filter(r => !st.links[r.key]).sort(rowOrder);
  const c: PassCounts = {
    input: rows.length, todo: todo.length,
    p1: { rows: 0, minted: 0, held: 0 }, p2: { rows: 0, minted: 0, held: 0 },
    p3: { merged: 0, rows: 0, review: 0 }, p4: { rows: 0, minted: 0, review: 0, pairs: 0 }, p5: { rows: 0, minted: 0 },
  };
  interface Held { rows: Row[]; reason: string; candidates: number[]; basis: string }
  const held: Held[] = [];
  const heldKeys = new Set<string>();
  const isDone = (r: Row) => !!st.links[r.key] || heldKeys.has(r.key);

  // Shared by passes 1 and 2: rows that share an identifier are split by first name, and each name
  // group goes to the one existing contact it is compatible with. Zero compatible → held (shared
  // identifier, different person). Several → held as ambiguous. Nothing is picked by guesswork.
  function assign(group: Row[], cand: number[], ix: Indexes, pass: 1 | 2, method: string, scoreHit: number, scoreNew: number, heldReason: string, basis: string) {
    const P = pass === 1 ? c.p1 : c.p2;
    const grp: { names: Set<string>; rows: Row[] }[] = [];
    const unnamed: Row[] = [];
    for (const r of group.slice().sort(rowOrder)) {
      const fn = r.name?.first;
      if (!fn) { unnamed.push(r); continue; }
      const g = grp.find(x => namesCompatible(fn, x.names));
      if (g) { g.rows.push(r); g.names.add(fn); } else grp.push({ names: new Set([fn]), rows: [r] });
    }
    const hold = (rs: Row[], reason: string, cs: number[]) => { rs.forEach(r => heldKeys.add(r.key)); held.push({ rows: rs, reason, candidates: cs, basis }); P.held += rs.length; };
    const put = (rs: Row[], cid: number, sc: number) => rs.forEach(r => { link(st, r, cid, method, sc, pass, runNo); P.rows++; });
    const firstWith = 'first row with this ' + (pass === 1 ? 'email' : 'phone');
    if (!cand.length) {
      if (!grp.length) { const cid = mint(st, pass, firstWith, runNo); P.minted++; put(unnamed, cid, scoreNew); return; }
      grp.sort((a, b) => b.rows.length - a.rows.length);  // largest name group owns the new contact (ties: earliest)
      const cid = mint(st, pass, firstWith, runNo); P.minted++;
      put(grp[0].rows.concat(unnamed), cid, scoreNew);
      grp.slice(1).forEach(g => hold(g.rows, heldReason, [cid]));
      return;
    }
    const amb = 'ambiguous_' + (pass === 1 ? 'email' : 'phone');
    for (const g of grp) {
      const ok = cand.filter(x => setsCompatible(g.names, ix.names[x]));
      if (ok.length === 1) put(g.rows, ok[0], scoreHit);
      else if (ok.length === 0) hold(g.rows, heldReason, cand);
      else hold(g.rows, amb, ok);
    }
    if (unnamed.length) { if (cand.length === 1) put(unnamed, cand[0], scoreHit); else hold(unnamed, amb, cand); }
  }

  function pass1() {
    const ix = indexes(st, byKey);
    const g: Record<string, Row[]> = {};
    for (const r of todo) if (r.email && !isDone(r)) (g[r.email] ??= []).push(r);
    for (const em of Object.keys(g).sort()) {
      const cand = [...new Set([...(ix.email[em] || [])].map(x => rootOf(st, x)))].sort((a, b) => a - b);
      assign(g[em], cand, ix, 1, 'email_exact', 1.0, 1.0, 'shared_email', em);
    }
  }
  function pass2() {
    const ix = indexes(st, byKey);
    const g: Record<string, Row[]> = {};
    for (const r of todo) if (!r.email && r.phone && !isDone(r)) (g[r.phone] ??= []).push(r);
    for (const ph of Object.keys(g).sort()) {
      const cand = [...new Set([...(ix.phone[ph] || [])].map(x => rootOf(st, x)))].sort((a, b) => a - b);
      assign(g[ph], cand, ix, 2, 'phone_exact', 0.95, 0.9, 'shared_phone', ph);
    }
  }
  function pass3() {
    const ix = indexes(st, byKey);
    for (const ph of Object.keys(ix.phone).sort()) {
      // only contacts that carry an email take part: the rule is "same phone, different emails"
      const roots = [...new Set([...ix.phone[ph]].map(x => rootOf(st, x)))].filter(x => ix.emails[x]).sort((a, b) => a - b);
      if (roots.length < 2) continue;
      const survivor = roots[0];
      for (const other of roots.slice(1)) {
        const s = rootOf(st, survivor), o = rootOf(st, other);
        if (s === o) continue;
        if ([...ix.emails[s]].some(e => ix.emails[o].has(e))) continue;  // same email already: not this rule's case
        if (setsCompatible(ix.names[s], ix.names[o])) {
          st.contacts[o].merged_into = s;
          st.merges.push({ merge_id: st.nextMerge++, survivor: s, loser: o, method: 'phone_shared_diff_email', score: 0.8, flagged: true, basis: ph, run: runNo, pass: 3, reversed: false });
          c.p3.merged++;
          c.p3.rows += Object.values(st.links).filter(l => l.contact_id === o).length;
        } else if (addReview(st, { reason: 'household_phone', contacts: [s, o], basis: ph, pass: 3, score: 0.5, run: runNo })) c.p3.review++;
      }
    }
  }
  function pass4() {
    // Held groups that share an email or phone AND a compatible first name are one person (a child
    // on a parent's email in one source and on the parent's phone in another). Joined before minting.
    const ids = (h: Held) => new Set(h.rows.flatMap(r => [r.email, r.phone]).filter(Boolean) as string[]);
    const fn = (h: Held) => new Set(h.rows.map(r => r.name?.first).filter(Boolean) as string[]);
    for (let i = 0; i < held.length; i++) for (let j = held.length - 1; j > i; j--) {
      const a = held[i], b = held[j];
      const ia = ids(a);
      if ([...ids(b)].some(x => ia.has(x)) && fn(a).size && fn(b).size && setsCompatible(fn(a), fn(b))) {
        a.rows.push(...b.rows);
        a.candidates = [...new Set([...a.candidates, ...b.candidates])];
        a.reason = a.reason === b.reason ? a.reason : 'shared_email_and_phone';
        held.splice(j, 1);
      }
    }
    for (const h of held) {
      const cid = mint(st, 4, 'held: ' + h.reason, runNo);
      h.rows.forEach(r => { link(st, r, cid, 'held_' + h.reason, null, 4, runNo); c.p4.rows++; heldKeys.delete(r.key); });
      c.p4.minted++;
      if (addReview(st, { reason: h.reason, contacts: [...h.candidates.map(x => rootOf(st, x)), cid], basis: h.basis, pass: 4, score: h.reason === 'ambiguous_phone' ? 0.7 : 0.4, run: runNo })) c.p4.review++;
    }
    const ix = indexes(st, byKey);
    const fullKey = (r: Row) => (r.name && r.name.tokens.length > 1 ? r.name.tokens.slice(0, 2).join(' ') : null);
    const byNC: Record<string, Set<number>> = {};
    for (const cid of Object.keys(ix.full).map(Number)) {
      if (st.contacts[cid].merged_into) continue;
      for (const f of ix.full[cid]) for (const ci of ix.city[cid] || []) (byNC[f + '|' + ci] ??= new Set()).add(cid);
    }
    for (const r of todo.filter(x => !st.links[x.key])) {
      const f = fullKey(r);
      if (!f || !r.city) continue;
      const cand = [...(byNC[f + '|' + r.city] || [])];
      if (!cand.length) continue;
      const cid = mint(st, 4, 'name + city match pending review', runNo);
      link(st, r, cid, 'name_city_pending', 0.3, 4, runNo);
      c.p4.rows++; c.p4.minted++;
      if (addReview(st, { reason: 'name_city', contacts: [...cand, cid], basis: f + ' · ' + r.city, pass: 4, score: 0.3, run: runNo })) c.p4.review++;
    }
    // contact vs contact: same first name + first surname and town, no identifier in common
    for (const [k, set] of Object.entries(byNC)) {
      const roots = [...new Set([...set].map(x => rootOf(st, x)))].sort((a, b) => a - b);
      if (roots.length < 2) continue;
      for (let i = 0; i < roots.length; i++) for (let j = i + 1; j < roots.length; j++) {
        if (addReview(st, { reason: 'name_city', contacts: [roots[i], roots[j]], basis: k.replace('|', ' · '), pass: 4, score: 0.3, run: runNo })) { c.p4.review++; c.p4.pairs++; }
      }
    }
  }
  function pass5() {
    // Messages from one Instagram/Facebook account are one person. A handle never joins anything
    // else: it only follows the contact its other messages were already placed on.
    const byHandle: Record<string, number> = {};
    for (const [k, l] of Object.entries(st.links)) { const r = byKey[k]; if (r?.handle) byHandle[r.handle] ??= rootOf(st, l.contact_id); }
    for (const r of todo) if (!st.links[r.key]) {
      if (r.handle && byHandle[r.handle]) {
        link(st, r, rootOf(st, byHandle[r.handle]), 'handle_exact', 0.9, 5, runNo);
        c.p5.rows++; c.p5.handle = (c.p5.handle || 0) + 1;
        continue;
      }
      const cid = mint(st, 5, 'unmatched', runNo);
      link(st, r, cid, 'unmatched_new', null, 5, runNo);
      if (r.handle) byHandle[r.handle] = cid;
      c.p5.rows++; c.p5.minted++;
    }
  }

  pass1();
  if (order === 'guide') { pass2(); pass3(); } else { pass3(); pass2(); pass3(); }
  pass4();
  pass5();
  st.runs.push({ run: runNo, order, label: opts.label || 'run ' + runNo, counts: c });
  return c;
}

// ---------------- manual review: merges are reversible because links are never rewritten ----------------
/** "Same person": merge every contact in the item into the oldest. Returns the merge ids created. */
export function approveReview(st: State, rid: number): number[] {
  const it = st.review.find(r => r.review_id === rid);
  if (!it || it.status !== 'open') return [];
  const roots = [...new Set(it.contacts.map(x => rootOf(st, x)))].sort((a, b) => a - b);
  const s = roots[0];
  const made: number[] = [];
  for (const o of roots.slice(1)) {
    st.contacts[o].merged_into = s;
    const id = st.nextMerge++;
    st.merges.push({ merge_id: id, survivor: s, loser: o, method: 'manual_review:' + it.reason, score: 1, flagged: false, basis: it.basis, pass: 'review', run: null, reversed: false });
    made.push(id);
  }
  it.status = 'approved';
  return made;
}
/** "Different people": kept apart for good (the signature stops the case from being queued again). */
export function rejectReview(st: State, rid: number): boolean {
  const it = st.review.find(r => r.review_id === rid);
  if (!it || it.status !== 'open') return false;
  it.status = 'rejected';
  return true;
}
/** Reverse a merge: the loser becomes active again with all its links. Reopens the review it came from. */
export function unmerge(st: State, mergeId: number): { reopened: number | null } | null {
  const m = st.merges.find(x => x.merge_id === mergeId);
  if (!m || m.reversed) return null;
  st.contacts[m.loser].merged_into = null;
  m.reversed = true;
  const it = st.review.find(r => r.status === 'approved' && r.contacts.includes(m.loser));
  if (it) it.status = 'open';
  return { reopened: it ? it.review_id : null };
}
/** Undo an unmerge: the merge applies again (and its review is approved again). */
export function remerge(st: State, mergeId: number, reviewId: number | null): boolean {
  const m = st.merges.find(x => x.merge_id === mergeId);
  if (!m || !m.reversed) return false;
  st.contacts[m.loser].merged_into = m.survivor;
  m.reversed = false;
  if (reviewId != null) { const it = st.review.find(r => r.review_id === reviewId); if (it && it.status === 'open') it.status = 'approved'; }
  return true;
}
/** Undo an approve: reverse the merges it made and put the case back in the queue. */
export function undoApprove(st: State, rid: number, mergeIds: number[]): void {
  for (const id of mergeIds) { const m = st.merges.find(x => x.merge_id === id); if (m && !m.reversed) { st.contacts[m.loser].merged_into = null; m.reversed = true; } }
  const it = st.review.find(r => r.review_id === rid);
  if (it) it.status = 'open';
}
/** Undo a reject: the case goes back in the queue. */
export function reopenReview(st: State, rid: number): void {
  const it = st.review.find(r => r.review_id === rid);
  if (it) it.status = 'open';
}
