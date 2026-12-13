// End-to-end check of identity resolution on the full source data, graded against audit labels
// (who really wrote each row). The resolver never reads the labels; they only grade it.
import { beforeAll, describe, expect, test } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as C from '@/lib/core';

const dir = path.resolve(__dirname, '../data');
const load = (suffix: string, batch: string) =>
  ([['billing', 'src_billing'], ['web_leads', 'src_web_leads'], ['app_bookings', 'src_app_bookings'], ['walk_ins', 'src_walk_ins'], ['social', 'src_social_dms']] as const)
    .flatMap(([s, f]) => C.parseCSV(fs.readFileSync(path.join(dir, f + suffix + '.csv'), 'utf8')).map(r => C.normaliseRow(s, r, batch)));
const b1 = load('', 'initial');
const b2 = load('_batch2', 'dec-2026');
const all = [...b1, ...b2];
const truth: Record<string, string> = JSON.parse(fs.readFileSync(path.join(dir, 'ground_truth.json'), 'utf8')).truth;

function grade(st: C.State) {
  const byContact: Record<number, Set<string>> = {};
  const byPerson: Record<string, Set<number>> = {};
  for (const r of all) {
    const cid = C.rootOf(st, st.links[r.key].contact_id);
    (byContact[cid] ??= new Set()).add(truth[r.key]);
    (byPerson[truth[r.key]] ??= new Set()).add(cid);
  }
  return {
    over: Object.entries(byContact).filter(([, s]) => s.size > 1).map(([c, s]) => c + ':' + [...s].join('+')),
    split: Object.values(byPerson).filter(s => s.size > 1).length,
    persons: Object.keys(byPerson).length,
  };
}

describe.each(['merge_first', 'guide'] as const)('resolution, pass order %s', order => {
  let st: C.State;
  let first: C.PassCounts, again: C.PassCounts;
  beforeAll(() => {
    st = C.newState();
    first = C.resolve(b1, st, { order });
    again = C.resolve(b1, st, { order });
    C.resolve(all, st, { order });
  });
  test('every input row is placed by exactly one pass', () => {
    expect(first.p1.rows + first.p2.rows + first.p4.rows + first.p5.rows).toBe(first.input);
  });
  test('a re-run over the same rows does nothing (idempotent)', () => {
    expect(again.todo).toBe(0);
    expect(again.p3.merged).toBe(0);
    expect(again.p4.review).toBe(0);
  });
  test('one link per source row after the late batch', () => expect(Object.keys(st.links).length).toBe(all.length));
  test('no contact mixes two real people', () => expect(grade(st).over).toEqual([]));
  test('ids are minted from 1001 and never reused', () => {
    const ids = Object.keys(st.contacts).map(Number).sort((a, b) => a - b);
    expect(ids[0]).toBe(1001);
    expect(ids[ids.length - 1]).toBe(1000 + ids.length);
  });
});

describe('pass counts on the first load (merge_first, D4)', () => {
  const st = C.newState();
  const c = C.resolve(b1, st, { order: 'merge_first' });
  test('matches the recorded counts', () => {
    expect(c.input).toBe(3329);
    expect(c.p1).toEqual({ rows: 981, minted: 252, held: 6 });
    expect(c.p2).toEqual({ rows: 2183, minted: 54, held: 43 });
    expect(c.p3).toEqual({ merged: 12, rows: 27, review: 0 });
    expect(c.p4).toEqual({ rows: 49, minted: 6, review: 15, pairs: 9 });
    expect(c.p5).toEqual({ rows: 116, minted: 51, handle: 65 });
  });
  test('the 12 shared-phone merges are the 12 injected "two emails, one phone" people', () => {
    const defects = JSON.parse(fs.readFileSync(path.join(dir, 'defects.json'), 'utf8')).defects;
    expect(c.p3.merged).toBe(defects.two_emails_same_phone_people);
  });
});

describe('merges are reversible', () => {
  const st = C.newState();
  C.resolve(b1, st);
  const rows = b1;
  const before = C.build(rows, st).length;
  const item = st.review.find(r => r.status === 'open')!;
  test('approve merges, undo restores the same contacts', () => {
    const made = C.approveReview(st, item.review_id);
    expect(made.length).toBeGreaterThan(0);
    expect(C.build(rows, st).length).toBe(before - made.length);
    C.undoApprove(st, item.review_id, made);
    expect(C.build(rows, st).length).toBe(before);
    expect(st.review.find(r => r.review_id === item.review_id)!.status).toBe('open');
  });
  test('a merged id still resolves to its survivor', () => {
    const m = st.merges.find(x => !x.reversed)!;
    expect(C.rootOf(st, m.loser)).toBe(m.survivor);
  });
  test('a rejected case is never queued again', () => {
    C.rejectReview(st, item.review_id);
    const n = st.review.length;
    C.resolve(rows, st);
    expect(st.review.length).toBe(n);
  });
});

describe('consent floor', () => {
  const st = C.newState();
  C.resolve(all, st);
  const contacts = C.build(all, st);
  test('no minor and nobody without consent ever reaches an audience', () => {
    for (const ch of ['email', 'whatsapp'] as const) {
      const r = C.evaluate(contacts, { channel: ch });
      expect(r.audience.every(c => !c.is_minor && (ch === 'email' ? c.reach_email : c.reach_whatsapp))).toBe(true);
    }
  });
  test('export rows equal the live count', () => {
    const r = C.evaluate(contacts, { lifecycle: ['lapsed'] });
    const csv = C.parseCSV(C.exportCSV(r.audience, 'email', 'Reactivation'));
    expect(csv.length).toBe(r.audience.length);
    expect(Object.keys(csv[0] ?? { contact_id: 1, first_name: 1, email: 1, segment: 1 })).toEqual(['contact_id', 'first_name', 'email', 'segment']);
  });
});

describe('walk-ins and social media', () => {
  const st = C.newState();
  C.resolve(b1, st);
  const contacts = C.build(b1, st);
  const of = (key: string) => contacts.find(c => c.rows.some(r => r.key === key))!;
  test('every message from one account lands on one contact', () => {
    const byHandle: Record<string, Set<number>> = {};
    for (const r of b1) if (r.handle) (byHandle[r.handle] ??= new Set()).add(C.rootOf(st, st.links[r.key].contact_id));
    expect(Object.values(byHandle).every(s => s.size === 1)).toBe(true);
  });
  test('a social message is never consent, even with a phone', () => {
    for (const c of contacts.filter(x => x.sources.every(s => s === 'social'))) {
      expect(c.consent.events.length).toBe(0);
      expect(c.reach_any).toBe(false);
    }
  });
  test('a ticked walk-in box is consent, an empty one is no statement', () => {
    const ticked = b1.find(r => r.src === 'walk_ins' && r.raw.acepta_whatsapp === 'X')!;
    expect(of(ticked.key).consent.events.some(e => e.source === ticked.key && e.channel === 'whatsapp' && e.status === 'granted')).toBe(true);
    const blank = b1.find(r => r.src === 'walk_ins' && !r.raw.acepta_whatsapp && !r.raw.acepta_email)!;
    expect(of(blank.key).consent.events.some(e => e.source === blank.key)).toBe(false);
  });
  test('a walk-in with an unreadable phone and no email becomes its own contact', () => {
    const bad = b1.filter(r => r.src === 'walk_ins' && !r.phone && !r.email);
    const defects = JSON.parse(fs.readFileSync(path.join(dir, 'defects.json'), 'utf8')).defects;
    expect(bad.length).toBe(defects.walkin_phone_unreadable);
    for (const r of bad) expect(st.links[r.key].match_method).toBe('unmatched_new');
  });
});
