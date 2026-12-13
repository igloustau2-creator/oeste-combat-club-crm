'use server';
// Every write the site can make. Each action checks the role on the server first: hiding a button
// in the browser is never the only protection.
import fs from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import * as C from '@/lib/core';
import * as S from '@/lib/store';
import { db } from '@/lib/server/db';
import { getLang, getRole } from '@/lib/server/session';
import { makeL, ROLES, type Lang, type RoleKey } from '@/lib/roles';

export interface Result { ok: boolean; msg: string; data?: unknown }
const YEAR = 60 * 60 * 24 * 365;

async function deciding(): Promise<{ role: RoleKey; L: ReturnType<typeof makeL> } | Result> {
  const role = await getRole();
  const L = makeL(await getLang());
  if (!role || !ROLES[role].decide) return { ok: false, msg: L('Your role cannot take this decision.', 'Tu perfil no puede tomar esta decisión.') };
  return { role, L };
}
const done = (msg: string, data?: unknown): Result => { revalidatePath('/', 'layout'); return { ok: true, msg, data }; };

// ---------------- access and language ----------------
export async function chooseRole(role: RoleKey) {
  if (!(role in ROLES)) return;
  (await cookies()).set('occ_role', role, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: YEAR });
}
export async function signOut() { (await cookies()).delete('occ_role'); }
export async function setLang(lang: Lang) {
  (await cookies()).set('occ_lang', lang === 'es' ? 'es' : 'en', { sameSite: 'lax', path: '/', maxAge: YEAR });
  revalidatePath('/', 'layout');
}

// ---------------- matching review ----------------
export async function approveReview(reviewId: number): Promise<Result> {
  const a = await deciding(); if ('ok' in a) return a;
  const made = await S.approve(db(), a.role, reviewId);
  if (!made) return { ok: false, msg: a.L('This case was already decided.', 'Este caso ya estaba decidido.') };
  return done(a.L(`Review #${reviewId}: same person. ${made.length} contact(s) merged.`, `Revisión #${reviewId}: misma persona. ${made.length} contacto(s) fusionado(s).`));
}
export async function rejectReview(reviewId: number): Promise<Result> {
  const a = await deciding(); if ('ok' in a) return a;
  if (!(await S.reject(db(), a.role, reviewId))) return { ok: false, msg: a.L('This case was already decided.', 'Este caso ya estaba decidido.') };
  return done(a.L(`Review #${reviewId}: different people. They stay apart.`, `Revisión #${reviewId}: personas distintas. Se mantienen separadas.`));
}
export async function unmergeContacts(mergeId: number): Promise<Result> {
  const a = await deciding(); if ('ok' in a) return a;
  if (!(await S.unmerge(db(), a.role, mergeId))) return { ok: false, msg: a.L('Already reversed.', 'Ya estaba deshecha.') };
  return done(a.L('Merge reversed. Nothing was lost: links are never rewritten.', 'Fusión deshecha. No se pierde nada: los enlaces nunca se reescriben.'));
}
export async function undoAction(actionId: number): Promise<Result> {
  const a = await deciding(); if ('ok' in a) return a;
  if (!(await S.undo(db(), a.role, actionId))) return { ok: false, msg: a.L('Nothing to undo.', 'No hay nada que deshacer.') };
  return done(a.L('Undone.', 'Deshecho.'));
}

// ---------------- runs and imports ----------------
export async function rerunMatching(): Promise<Result> {
  const a = await deciding(); if ('ok' in a) return a;
  const c = await S.rerun(db(), a.role);
  return done(c.todo
    ? a.L(`Matched ${c.todo} new rows.`, `${c.todo} filas nuevas emparejadas.`)
    : a.L(`Run again: 0 unmatched rows, ${c.p3.merged} merges. Nothing changed.`, `Ejecutado: 0 filas sin enlazar, ${c.p3.merged} fusiones. Nada ha cambiado.`));
}
export async function importDecemberBatch(): Promise<Result> {
  const a = await deciding(); if ('ok' in a) return a;
  const read = (f: string) => C.parseCSV(fs.readFileSync(path.join(process.cwd(), 'data', f), 'utf8'));
  const c = await S.ingestBatch(db(), a.role, { billing: read('src_billing_batch2.csv'), web_leads: read('src_web_leads_batch2.csv'), app_bookings: read('src_app_bookings_batch2.csv'), walk_ins: read('src_walk_ins_batch2.csv'), social: read('src_social_dms_batch2.csv') }, 'dec-2026');
  if (!c) return { ok: false, msg: a.L('The December batch is already in.', 'El lote de diciembre ya está cargado.') };
  return done(a.L(`December batch: ${c.p1.rows} on email, ${c.p2.rows} on phone, ${c.p4.rows} to review, ${c.p5.rows} new.`, `Lote de diciembre: ${c.p1.rows} por email, ${c.p2.rows} por teléfono, ${c.p4.rows} a revisión, ${c.p5.rows} nuevos.`));
}
export async function restoreInitialLoad(): Promise<Result> {
  const role = await getRole();
  const L = makeL(await getLang());
  if (role !== 'manager') return { ok: false, msg: L('Only the manager can do this.', 'Solo dirección puede hacer esto.') };
  await S.resetToInitial(db(), role);
  return done(L('Back to the initial load.', 'De vuelta a la carga inicial.'));
}

// ---------------- segments: the rule is stored, never the rows ----------------
export async function saveSegment(def: { id: string | null; name: string; channel: C.Channel; criteria: C.Criteria }): Promise<Result> {
  const role = await getRole();
  const L = makeL(await getLang());
  if (role !== 'manager') return { ok: false, msg: L('Only the manager can save segments.', 'Solo dirección puede guardar segmentos.') };
  const name = def.name.trim().slice(0, 120) || L('New segment', 'Nuevo segmento');
  const channel = def.channel === 'whatsapp' ? 'whatsapp' : 'email';
  const sql = db();
  let id = def.id && def.id.startsWith('u-') ? def.id : null;
  if (id) await sql`update segment set name = ${name}, channel = ${channel}, criteria = ${sql.json(def.criteria as never)} where segment_id = ${id} and not built_in`;
  else {
    id = 'u-' + Date.now().toString(36);
    await sql`insert into segment (segment_id, name, channel, criteria, built_in, created_by) values (${id}, ${name}, ${channel}, ${sql.json(def.criteria as never)}, false, ${role})`;
  }
  await sql`update crm_state set version = version + 1 where id`;
  return done(L('Rule saved. It is recounted every time it is opened.', 'Regla guardada. Se recalcula cada vez que se abre.'), id);
}
export async function deleteSegment(id: string): Promise<Result> {
  const role = await getRole();
  const L = makeL(await getLang());
  if (role !== 'manager') return { ok: false, msg: L('Only the manager can delete segments.', 'Solo dirección puede borrar segmentos.') };
  const sql = db();
  await sql`delete from segment where segment_id = ${id} and not built_in`;
  await sql`update crm_state set version = version + 1 where id`;
  return done(L('Segment deleted.', 'Segmento borrado.'));
}

// ---------------- the public trial form ----------------
export interface TrialResult { ok: boolean; errors?: string[]; lead_id?: string; contact_id?: number; method?: string; pass?: number; staff?: boolean }

export async function submitTrial(form: S.LeadForm & { legal: boolean }): Promise<TrialResult> {
  const s = (v: unknown, n = 120) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const f: S.LeadForm = {
    name: s(form.name), email: s(form.email), phone: s(form.phone, 40), discipline: s(form.discipline, 40), how_heard: s(form.how_heard, 40),
    city: s(form.city, 80), optin: !!form.optin, wa: !!form.wa, minor: !!form.minor, guardian: s(form.guardian),
  };
  const errors: string[] = [];
  if (!C.normName(f.name)) errors.push('Escribe tu nombre (sin números).');
  if (f.email && !C.normEmail(f.email)) errors.push('Ese email no parece válido.');
  if (f.phone && !C.normPhone(f.phone)) errors.push('Ese móvil no parece válido. Prueba con 9 cifras.');
  if (!f.email && !f.phone) errors.push('Necesitamos un email o un móvil para confirmarte la clase.');
  if (f.minor && !f.guardian) errors.push('Indica el nombre del adulto responsable.');
  if (!form.legal) errors.push('Acepta la política de privacidad para enviar la reserva.');
  if (errors.length) return { ok: false, errors };
  const res = await S.addLead(db(), f, new Date());
  revalidatePath('/', 'layout');
  const role = await getRole();
  return { ok: true, ...res, staff: !!role && ROLES[role].pii };
}
