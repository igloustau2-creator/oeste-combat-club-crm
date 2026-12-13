import 'server-only';
import { cache } from 'react';
import { io } from 'next/cache';
import * as C from '../core';
import { loadState } from '../store';
import { db, withRetry } from './db';

export interface StaffAction { action_id: number; kind: string; target_id: number | null; detail: Record<string, unknown>; actor: string; at: string; undone_at: string | null; undone_by: string | null }
export interface World {
  version: number;
  rows: C.Row[];
  st: C.State;
  contacts: C.Contact[];
  byId: Record<number, C.Contact>;
  actions: StaffAction[];
  labels: Record<string, string>;
  segments: { segment_id: string; name: string; channel: C.Channel; criteria: C.Criteria; why: string | null; built_in: boolean }[];
}

// Everything the CRM shows is derived from the database on the server. Building it takes a few
// hundred milliseconds, so each server instance keeps the last finished build and reuses it while
// crm_state.version is unchanged: every write bumps the version, so nobody sees stale data.
// Within one request the build is shared through React's cache(). It is never shared across
// requests while unfinished: on serverless hosts a request can end and freeze its pending queries,
// and a later request waiting on that promise would hang.
const g = globalThis as unknown as { __occWorld?: World };

export const getWorld = cache(async (): Promise<World> => {
  // Tell Next.js that database I/O follows: this keeps it out of any prerender, where opening a
  // connection (it draws random numbers) is not allowed and the read would never finish.
  await io();
  return withRetry(loadWorld);
});

async function loadWorld(sql: ReturnType<typeof db>): Promise<World> {
  const [{ version }] = await sql`select version from crm_state where id`;
  if (g.__occWorld && g.__occWorld.version === Number(version)) return g.__occWorld;
  const L = await loadState(sql);
  const contacts = C.build(L.rows, L.st);
  const actions = (await sql`select * from staff_action order by action_id`).map(a => ({
    action_id: Number(a.action_id), kind: a.kind, target_id: a.target_id == null ? null : Number(a.target_id), detail: a.detail, actor: a.actor,
    at: new Date(a.at).toISOString(), undone_at: a.undone_at ? new Date(a.undone_at).toISOString() : null, undone_by: a.undone_by,
  }));
  const labels: Record<string, string> = {};
  for (const r of await sql`select source_name, source_row_id, person_key from audit_label`) labels[r.source_name + ':' + r.source_row_id] = r.person_key;
  const segments = (await sql`select segment_id, name, channel, criteria, why, built_in from segment order by built_in desc, created_at`) as unknown as World['segments'];
  const w: World = { version: L.version, rows: L.rows, st: L.st, contacts, byId: Object.fromEntries(contacts.map(c => [c.contact_id, c])), actions, labels, segments };
  if (!g.__occWorld || w.version >= g.__occWorld.version) g.__occWorld = w;
  return w;
}
