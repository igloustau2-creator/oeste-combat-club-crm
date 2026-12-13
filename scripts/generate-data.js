// Data generator for the Oeste Combat Club CRM. All people are fictional; no real person's data.
// Deterministic: same seed, same files. Writes five raw source CSVs (+ a late batch),
// a ground-truth file (row -> true person) and the injected-defect manifest.
// Usage: node scripts/generate-data.js data
const fs = require('fs');
const path = require('path');
const out = process.argv[2] || './data';
fs.mkdirSync(out, { recursive: true });

let s = 20261212;
const rnd = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const chance = p => rnd() < p;
const pad = (n, w = 2) => String(n).padStart(w, '0');
const deacc = x => x.normalize('NFD').replace(/[̀-ͯ]/g, '');

const AS_OF = new Date(Date.UTC(2026, 11, 12));
const BATCH2_FROM = new Date(Date.UTC(2026, 11, 1)); // rows on/after this date are held back as "batch 2"
const day = 86400000;
const addDays = (d, n) => new Date(d.getTime() + n * day);
const randDate = (a, b) => new Date(a.getTime() + Math.floor(rnd() * ((b.getTime() - a.getTime()) / day)) * day);
const iso = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const dmy = d => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;

const FM = ['Javier', 'Daniel', 'Alejandro', 'Pablo', 'Sergio', 'Adrián', 'Álvaro', 'Hugo', 'Diego', 'Iván', 'Rubén', 'Óscar', 'Marcos', 'Jorge', 'Raúl', 'Íñigo', 'Gonzalo', 'Mario', 'Víctor', 'Nicolás', 'Andrés', 'Rodrigo', 'Samuel', 'Ismael', 'Héctor', 'Joaquín', 'Borja', 'Fernando', 'Tomás', 'Ángel'];
const FF = ['María', 'Lucía', 'Paula', 'Laura', 'Marta', 'Sara', 'Andrea', 'Elena', 'Irene', 'Claudia', 'Nerea', 'Alba', 'Carmen', 'Beatriz', 'Noelia', 'Patricia', 'Cristina', 'Raquel', 'Inés', 'Sofía', 'Ainhoa', 'Leire', 'Rocío', 'Natalia', 'Julia'];
const NICK = { Javier: 'Javi', Alejandro: 'Álex', Daniel: 'Dani', Gonzalo: 'Gonza', Nicolás: 'Nico', Beatriz: 'Bea', Cristina: 'Cris', Patricia: 'Patri', Fernando: 'Fer', Rodrigo: 'Rodri' };
const KIDS = ['Lucas', 'Leo', 'Martina', 'Mateo', 'Vega', 'Bruno', 'Olivia', 'Thiago'];
const SUR = ['García', 'Fernández', 'González', 'Rodríguez', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Martín', 'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Serrano', 'Blanco', 'Molina', 'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Iglesias', 'Núñez', 'Medina', 'Garrido', 'Cortés', 'Lozano', 'Ibáñez', 'Otero', 'Arranz', 'Peñalver'];
const CITY = [['Pozuelo de Alarcón', 55], ['Majadahonda', 12], ['Boadilla del Monte', 10], ['Aravaca', 8], ['Las Rozas', 7], ['Madrid', 8]];
const CITY_VARIANTS = {
  'Pozuelo de Alarcón': ['Pozuelo de Alarcón', 'Pozuelo', 'pozuelo de alarcon', 'POZUELO DE ALARCÓN', 'Pozuelo de Alarcón (Madrid)', '28223', '28224', 'Pozuelo '],
  'Majadahonda': ['Majadahonda', 'majadahonda', 'MAJADAHONDA', '28220'],
  'Boadilla del Monte': ['Boadilla del Monte', 'Boadilla', 'boadilla del monte'],
  'Aravaca': ['Aravaca', 'aravaca', 'Aravaca (Madrid)'],
  'Las Rozas': ['Las Rozas', 'Las Rozas de Madrid', 'las rozas'],
  'Madrid': ['Madrid', 'madrid', 'MADRID'],
};
// The mix Spanish gyms see: Gmail first, then Hotmail/Outlook, iCloud, Yahoo and the old Telefónica addresses
const DOM = [['gmail.com', 40], ['hotmail.com', 15], ['hotmail.es', 6], ['outlook.es', 9], ['outlook.com', 4], ['icloud.com', 8], ['yahoo.es', 6], ['yahoo.com', 2], ['live.com', 3], ['telefonica.net', 3], ['movistar.es', 2], ['msn.com', 1], ['proton.me', 1]];
const wpick = arr => { const t = arr.reduce((a, x) => a + x[1], 0); let r = rnd() * t; for (const [v, w] of arr) { if ((r -= w) < 0) return v; } return arr[0][0]; };
const DISC = ['Muay Thai', 'BJJ', 'MMA', 'Boxeo', 'Kickboxing'];
const CLASSES = { 'Muay Thai': ['Muay Thai · Inicio', 'Muay Thai · Avanzado', 'Muay Thai Sparring'], 'BJJ': ['BJJ Gi · Todos', 'BJJ No-Gi', 'BJJ Open Mat'], 'MMA': ['MMA Fundamentos', 'MMA Pro'], 'Boxeo': ['Boxeo · Técnica', 'Boxeo Sparring'], 'Kickboxing': ['Kick · Inicio', 'Kickboxing Cardio'], 'Kids': ['Kids BJJ', 'Kids Kickboxing'] };
const COACH = { 'Muay Thai': 'Kru Toni', 'BJJ': 'Prof. Iratxe', 'MMA': 'Coach Rai', 'Boxeo': 'Míster Paco', 'Kickboxing': 'Kru Toni', 'Kids': 'Prof. Iratxe' };
const SLOTS = [[7, 30], [9, 0], [13, 30], [18, 0], [19, 0], [20, 0], [21, 0]];
const PLANS = { monthly: ['Mensual Ilimitado', 69], quarterly: ['Trimestral Ilimitado', 189], pass10: ['Bono 10 clases', 90], drop: ['Clase suelta', 15], kids: ['Mensual Kids', 45] };

let pseq = 0;
const usedLocal = new Set();
const persons = [];
const mkPhone = () => '6' + pad(int(0, 99999999), 8);
function mkPerson(opts = {}) {
  const fem = chance(0.38);
  const first = opts.first || (fem ? pick(FF) : pick(FM));
  const l1 = opts.l1 || pick(SUR); let l2 = pick(SUR); while (l2 === l1) l2 = pick(SUR);
  const city = opts.city || wpick(CITY);
  const dom = wpick(DOM);
  let local = deacc(`${first}.${l1}`).toLowerCase().replace(/\s+/g, '') + (chance(0.5) ? int(1, 99) : '');
  // one mailbox belongs to one person: re-roll on collision (the first version of this generator did not, see AI log)
  while (usedLocal.has(local.replace(/\./g, '') + '@' + dom)) local = local.replace(/\d+$/, '') + int(1, 99);
  usedLocal.add(local.replace(/\./g, '') + '@' + dom);
  const p = { pid: 'P' + pad(++pseq, 4), first, l1, l2, city, email: opts.noEmail ? null : `${local}@${dom}`, phone: opts.phone !== undefined ? opts.phone : mkPhone(), persona: opts.persona, disc: opts.disc || pick(DISC), ...opts.extra };
  persons.push(p); return p;
}

const billing = [], leads = [], checkins = [];
// Second stream for booking-app extras (no-shows, cancellations), so the base data stays the same as before
let s2 = 777; const rnd2 = () => { s2 |= 0; s2 = (s2 + 0x6D2B79F5) | 0; let t = Math.imul(s2 ^ (s2 >>> 15), 1 | s2); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const truth = {}; // source:row_id -> pid
const defects = {}; const D = (k, n = 1) => { defects[k] = (defects[k] || 0) + n; };
let inv = 24000, lead = 5100, chk = 880000;

// ---------- formatting helpers (where defects are injected) ----------
function fmtPhone(ph) {
  if (!ph) return '';
  if (ph.startsWith('+')) return ph; // foreign, already formatted
  const f = [
    () => ph, () => `${ph.slice(0, 3)} ${ph.slice(3, 6)} ${ph.slice(6)}`, () => `+34 ${ph.slice(0, 3)} ${ph.slice(3, 5)} ${ph.slice(5, 7)} ${ph.slice(7)}`,
    () => `0034${ph}`, () => `34${ph}`, () => `${ph.slice(0, 3)}-${ph.slice(3, 6)}-${ph.slice(6)}`, () => `(+34) ${ph}`, () => `+34${ph}`,
  ];
  const v = pick(f)(); if (v !== ph) D('phone_format_variants'); return v;
}
function fmtEmail(e) {
  if (!e) return '';
  let v = e;
  if (chance(0.18)) { v = v[0].toUpperCase() + v.slice(1); D('email_mixed_case'); }
  if (chance(0.05)) { v = v.toUpperCase(); D('email_mixed_case'); }
  if (chance(0.08)) { v = v + ' '; D('email_trailing_space'); }
  if (chance(0.03)) { v = ' ' + v; D('email_trailing_space'); }
  return v;
}
function billingName(p) {
  const r = rnd();
  if (r < 0.35) { D('name_surname_comma_upper'); return `${p.l1} ${p.l2}, ${p.first}`.toUpperCase(); }
  if (r < 0.5) { D('name_accents_dropped'); return deacc(`${p.first} ${p.l1} ${p.l2}`); }
  return `${p.first} ${p.l1} ${p.l2}`;
}
function leadName(p) {
  const r = rnd();
  if (r < 0.2) { D('name_lowercase'); return `${p.first} ${p.l1}`.toLowerCase(); }
  if (r < 0.3) { D('name_double_space'); return `${p.first}  ${p.l1} `; }
  return `${p.first} ${p.l1}`;
}
function checkinName(p) {
  const r = rnd();
  if (r < 0.2 && NICK[p.first]) { D('name_nickname'); return `${NICK[p.first]} ${p.l1[0]}.`; }
  if (r < 0.35) { D('name_first_only'); return p.first; }
  if (r < 0.5) { D('name_accents_dropped'); return deacc(`${p.first} ${p.l1}`).toUpperCase(); }
  return `${p.first} ${p.l1}`;
}
const consentFlag = () => pick(['S', 'S', 'N', '', '', 'si', 'No']);

function addBilling(p, d, planKey, o = {}) {
  const [plan, amt] = PLANS[planKey];
  const row = {
    invoice_no: 'FV-' + (++inv), fecha_pago: o.badDate || dmy(d), nombre: o.name || billingName(p),
    email: o.blankEmail ? '' : fmtEmail(o.email !== undefined ? o.email : p.email), telefono: fmtPhone(o.phone !== undefined ? o.phone : p.phone),
    localidad: pick(CITY_VARIANTS[p.city]), plan, importe_eur: (o.amt ?? amt).toFixed(2).replace('.', ','),
    metodo: pick(['tarjeta', 'tarjeta', 'domiciliación', 'efectivo', 'bizum']), acepta_newsletter: o.consent ?? (p.billConsent ??= consentFlag()),
  };
  billing.push([d, row]); truth['billing:' + row.invoice_no] = o.truth || p.pid; return row;
}
function addLead(p, d, o = {}) {
  const h = int(8, 23), m = int(0, 59);
  const row = {
    lead_id: 'WL-' + (++lead), submitted_at: `${iso(d)}T${pad(h)}:${pad(m)}:${pad(int(0, 59))}`, name: o.name || leadName(p),
    email: fmtEmail(o.email !== undefined ? o.email : p.email), phone: fmtPhone(o.phone !== undefined ? o.phone : p.phone),
    discipline_interest: o.disc || p.disc, how_heard: pick(['instagram', 'instagram', 'google', 'amigo/a', 'flyer', 'tiktok']),
    city: o.city !== undefined ? o.city : pick(CITY_VARIANTS[p.city]), marketing_optin: o.optin ?? (chance(0.62) ? 'true' : 'false'), whatsapp_optin: o.wa ?? (chance(0.45) ? 'true' : 'false'),
  };
  leads.push([d, row]); truth['web_leads:' + row.lead_id] = o.truth || p.pid; return row;
}
function addCheckin(p, d, disc, o = {}) {
  const [h, m] = pick(o.slots || SLOTS);
  const cls = pick(CLASSES[disc]);
  // The booking app: members book themselves (login = mobile number; kids are booked from a parent's account).
  const bookedAt = (dd, hh, mm) => { const back = 1 + Math.floor(rnd2() * 70); const t = new Date(Date.UTC(dd.getUTCFullYear(), dd.getUTCMonth(), dd.getUTCDate(), hh, mm) - back * 3600000); return `${iso(t)} ${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`; };
  const row = {
    booking_id: 'BK-' + (++chk), class_start: `${iso(d)} ${pad(h)}:${pad(m)}`, booked_at: bookedAt(d, h, m), member_name: o.name || checkinName(p),
    mobile: o.mobile !== undefined ? o.mobile : fmtPhone(p.phone), class: cls, coach: COACH[disc], status: 'attended',
  };
  checkins.push([d, row]); truth['app_bookings:' + row.booking_id] = o.truth || p.pid;
  // About 1 in 7 attended bookings sits next to one that was cancelled or not shown up for, a few days later
  if (rnd2() < 0.14) {
    let d2 = addDays(d, 1 + Math.floor(rnd2() * 6)); if (d2.getUTCDay() === 0) d2 = addDays(d2, 1);
    if (d2 <= AS_OF) {
      const st = rnd2() < 0.45 ? 'no_show' : 'cancelled';
      const r2 = { ...row, booking_id: 'BK-' + (++chk), class_start: `${iso(d2)} ${pad(h)}:${pad(m)}`, booked_at: bookedAt(d2, h, m), status: st };
      checkins.push([d2, r2]); truth['app_bookings:' + r2.booking_id] = o.truth || p.pid; D('app_' + st);
    }
  }
  return row;
}
function attend(p, from, to, n, disc, o = {}) {
  // members keep a habitual weekday/slot: the "always books the same hour" signal
  const slots = [pick(SLOTS)];
  const wd = int(1, 5);
  for (let i = 0; i < n; i++) {
    let d = randDate(from, to); const shift = (wd - d.getUTCDay() + 7) % 7; d = addDays(d, chance(0.7) ? shift : 0);
    if (d.getUTCDay() === 0) d = addDays(d, 1); // closed on Sundays
    if (d > AS_OF) continue;
    const dd = chance(0.15) && p.disc2 ? p.disc2 : disc;
    addCheckin(p, d, dd, { slots: chance(0.75) ? slots : SLOTS, ...o });
  }
}

// ---------- personas ----------
// 1) members: optional web lead first, then invoices, then attendance
function member(p, start, months, planKey = null) {
  const pk = planKey || wpick([['monthly', 55], ['pass10', 25], ['quarterly', 20]]);
  if (p.viaLead !== false && chance(0.55)) addLead(p, addDays(start, -int(1, 14)), {});
  let d = start; let paid = 0;
  while (paid < months && d <= AS_OF) {
    addBilling(p, d, pk);
    const step = pk === 'monthly' ? 30 : pk === 'quarterly' ? 91 : int(28, 60);
    attend(p, d, addDays(d, step), pk === 'pass10' ? int(2, 4) : int(1, 3), p.disc);
    d = addDays(d, step); paid += pk === 'quarterly' ? 3 : 1;
  }
  p.lastPaid = d;
}
const START0 = new Date(Date.UTC(2022, 8, 1));
for (let i = 0; i < 120; i++) {
  const p = mkPerson({ persona: 'member' });
  if (chance(0.35)) { p.disc2 = pick(DISC.filter(x => x !== p.disc)); }
  const start = randDate(START0, addDays(AS_OF, -20));
  member(p, start, int(1, 14));
}
// 1b) autumn intake: the September-November surge every gym sees; most have paid once so far
for (let i = 0; i < 22; i++) {
  const p = mkPerson({ persona: 'member' });
  const start = randDate(new Date(Date.UTC(2026, 8, 20)), new Date(Date.UTC(2026, 10, 25)));
  member(p, start, chance(0.3) ? 2 : 1, chance(0.7) ? 'monthly' : 'pass10');
}
// 2) trial-only prospects: a web lead, maybe one free class, never pay
for (let i = 0; i < 80; i++) {
  const p = mkPerson({ persona: 'prospect' });
  const d = randDate(new Date(Date.UTC(2023, 0, 1)), AS_OF);
  addLead(p, d, {});
  if (chance(0.55)) attend(p, addDays(d, 1), addDays(d, 9), 1, p.disc);
}
// 3) walk-in drop-ins: no email anywhere, pay cash per class
for (let i = 0; i < 18; i++) {
  const p = mkPerson({ persona: 'dropin', noEmail: true });
  const d0 = randDate(new Date(Date.UTC(2024, 0, 1)), AS_OF);
  const n = int(1, 4);
  for (let k = 0; k < n; k++) { const d = addDays(d0, k * int(5, 20)); if (d > AS_OF) break; addBilling(p, d, 'drop', { consent: '' }); D('billing_no_email_dropin'); addCheckin(p, d, p.disc); }
}

// ---------- injected defects (each recorded for the reconciliation) ----------
const members = persons.filter(p => p.persona === 'member');
const withPhone = members.filter(p => p.phone && p.email);
// A) Same person, second email, same phone (old hotmail on the web form, gmail at the desk)
const twoEmail = withPhone.filter(p => !p.email.startsWith('x')).slice(0, 12);
for (const p of twoEmail) {
  const alt = deacc(`${p.first[0]}${p.l1}${int(70, 99)}`).toLowerCase() + '@' + (p.email.endsWith('hotmail.com') ? 'gmail.com' : 'hotmail.com');
  p.altEmail = alt;
  addLead(p, addDays(p.lastPaid < AS_OF ? p.lastPaid : AS_OF, -int(40, 200)), { email: alt });
  D('two_emails_same_phone_people');
}
// B) Gmail dot / +tag variants of the same mailbox
const gm = members.filter(p => p.email && p.email.endsWith('@gmail.com') && p.email.includes('.') && !twoEmail.includes(p)).slice(0, 8);
gm.forEach((p, i) => {
  const [loc, dom] = p.email.split('@');
  const v = i % 2 ? loc.replace(/\./g, '') + '@' + dom : loc + '+' + deacc(p.disc).toLowerCase().replace(/\s/g, '') + '@' + dom;
  addLead(p, randDate(new Date(Date.UTC(2024, 0, 1)), AS_OF), { email: v, phone: chance(0.5) ? p.phone : '' });
  D('gmail_dot_or_plus_variant_people');
});
// C) Billing rows typed with blank email (cash at the desk) for known members
for (const p of members.slice(20, 35)) { const r = billing.filter(([, b]) => truth['billing:' + b.invoice_no] === p.pid); if (r.length) { r[r.length - 1][1].email = ''; D('billing_blank_email_known_member'); } }
// D) Households: parent pays Mensual Kids, child trains under parent's phone, trial form filled with child's name + parent's email
const parents = members.filter(p => p.email && p.phone).slice(40, 46);
parents.forEach((par, i) => {
  const kid = mkPerson({ persona: 'kid', first: KIDS[i], l1: par.l1, city: par.city, noEmail: true, phone: null, disc: 'Kids' });
  const d = randDate(new Date(Date.UTC(2025, 0, 1)), addDays(AS_OF, -60));
  addLead(par, addDays(d, -5), { name: `${kid.first} ${kid.l1}`, truth: kid.pid, disc: 'BJJ' });
  for (let k = 0; k < int(2, 5); k++) { if (addDays(d, 30 * k) <= AS_OF) addBilling(par, addDays(d, 30 * k), 'kids', { name: billingName(par) }); }
  for (let k = 0; k < int(4, 9); k++) { let kd = randDate(d, AS_OF); while ([0, 6].includes(kd.getUTCDay())) kd = addDays(kd, 1); if (kd > AS_OF) continue; addCheckin(kid, kd, 'Kids', { name: chance(0.6) ? kid.first : `${kid.first} ${kid.l1}`, mobile: fmtPhone(par.phone), truth: kid.pid, slots: [[17, 30]] }); }
  D('household_child_on_parent_identifiers');
});
// E) Namesakes: two different people, same full name, same town, nothing else in common (must NOT merge)
for (let i = 0; i < 3; i++) {
  const a = mkPerson({ persona: 'prospect', first: pick(FM), l1: 'García', city: 'Pozuelo de Alarcón' });
  const b = mkPerson({ persona: 'prospect', first: a.first, l1: 'García', city: 'Pozuelo de Alarcón' });
  const d = randDate(new Date(Date.UTC(2024, 0, 1)), AS_OF);
  addLead(a, d, { name: `${a.first} García` }); addLead(b, addDays(d, int(30, 300)) > AS_OF ? addDays(d, -int(30, 300)) : addDays(d, int(30, 300)), { name: `${b.first} García` });
  D('namesake_pairs_different_people');
}
// F) Same person re-registered with new email AND new phone (changed number); only name + city link them
for (const p of members.slice(60, 65)) {
  const ne = deacc(`${p.first}${p.l1}`).toLowerCase() + int(100, 999) + '@outlook.es'; const np = mkPhone();
  addLead(p, randDate(new Date(Date.UTC(2025, 0, 1)), AS_OF), { email: ne, phone: np, name: `${p.first} ${p.l1}`, city: pick(CITY_VARIANTS[p.city]) });
  D('same_person_new_email_and_phone');
}
// H) App profile whose display name is the phone number, mobile field left blank
for (let i = 0; i < 8; i++) {
  const p = pick(members); const d = randDate(new Date(Date.UTC(2025, 0, 1)), AS_OF);
  addCheckin(p, d, p.disc, { name: fmtPhone(p.phone), mobile: '' }); D('phone_typed_in_name_field');
}
// I) Invalid phones (8 digits) and impossible dates
for (let i = 0; i < 10; i++) { const [, r] = pick(leads); if (r.phone) { r.phone = r.phone.replace(/\d(?=\D*$)/, ''); D('phone_truncated_invalid'); } }
for (let i = 0; i < 5; i++) { const [, r] = pick(billing); r.fecha_pago = pick(['31/02/2025', '00/05/2024', '15/13/2025', '2025-31-01', '']); D('billing_unparseable_date'); }
// J) Foreign mobiles (UK fictional range 07700 900xxx)
for (let i = 0; i < 3; i++) { const p = mkPerson({ persona: 'prospect', phone: `+44 7700 900${pad(int(0, 999), 3)}` }); addLead(p, randDate(new Date(Date.UTC(2025, 0, 1)), AS_OF), {}); D('foreign_mobile_people'); }
// K) Consent conflict: ticked marketing on the web form, then said N at the desk later
for (const p of members.slice(70, 80)) {
  const ls = leads.filter(([, r]) => truth['web_leads:' + r.lead_id] === p.pid); const bs = billing.filter(([, r]) => truth['billing:' + r.invoice_no] === p.pid);
  if (ls.length && bs.length) { ls.forEach(([, r]) => r.marketing_optin = 'true'); bs.forEach(([, r]) => r.acepta_newsletter = 'N'); D('consent_conflict_optin_then_desk_no'); }
}
// L) Email garbage values typed at the desk
for (let i = 0; i < 6; i++) { const [, r] = pick(billing); if (r.email) { r.email = pick(['no tiene', 'n/a', 'pendiente', 'javi@', '@gmail.com', 'sin email']); D('email_placeholder_or_broken'); } }

// G) Exact duplicate web-form submissions (double click): identical content, new lead_id
for (let i = 0; i < 10; i++) {
  const [d, r] = leads[int(0, leads.length - 1)];
  const copy = { ...r, lead_id: 'WL-' + (++lead) }; leads.push([d, copy]); truth['web_leads:' + copy.lead_id] = truth['web_leads:' + r.lead_id]; D('exact_duplicate_web_submissions');
}


// ---------- walk-ins and social media (added 13 Dec) ----------
// Own random stream, generated after everything else, so every row above stays byte for byte the same.
let s3 = 4242; const rnd3 = () => { s3 |= 0; s3 = (s3 + 0x6D2B79F5) | 0; let t = Math.imul(s3 ^ (s3 >>> 15), 1 | s3); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick3 = a => a[Math.floor(rnd3() * a.length)];
const int3 = (a, b) => a + Math.floor(rnd3() * (b - a + 1));
const ch3 = p => rnd3() < p;
const date3 = (a, b) => new Date(a.getTime() + Math.floor(rnd3() * ((b.getTime() - a.getTime()) / day)) * day);
const phone3 = ph => { if (!ph) return ''; if (ph.startsWith('+')) return ph; return pick3([ph, `${ph.slice(0, 3)} ${ph.slice(3, 6)} ${ph.slice(6)}`, `${ph.slice(0, 3)}.${ph.slice(3, 6)}.${ph.slice(6)}`, `+34 ${ph}`, `${ph.slice(0, 3)} ${ph.slice(3, 5)} ${ph.slice(5, 7)} ${ph.slice(7)}`]); };
const walkins = [], dms = [];
let wid = 6000, mid = 30000;
const handwritten = p => { const r = rnd3(); if (r < 0.25) return deacc(`${p.first} ${p.l1}`).toLowerCase(); if (r < 0.4) return p.first; if (r < 0.55) return deacc(`${p.first} ${p.l1}`).toUpperCase(); return `${p.first} ${p.l1}`; };
const HEARD = ['pasaba por aquí', 'un amigo', 'instagram', 'google maps', 'vive cerca', 'flyer'];
function addWalkin(p, d, o = {}) {
  const em = o.email !== undefined ? o.email : (p.email && ch3(0.4) ? p.email : '');
  const row = {
    visit_id: 'WI-' + (++wid), fecha: dmy(d), nombre: o.name || handwritten(p), telefono: o.phone !== undefined ? o.phone : phone3(p.phone),
    email: em, interes: p.disc === 'Kids' ? 'Kids' : p.disc, como_nos_conocio: pick3(HEARD),
    acepta_whatsapp: ch3(0.5) ? 'X' : '', acepta_email: em && ch3(0.45) ? 'X' : '', atendido_por: pick3(['Lorena', 'Dani', 'Lorena', 'Marcos']),
  };
  walkins.push([d, row]); truth['walk_ins:' + row.visit_id] = p.pid; return row;
}
const MSGS = ['Hola! ¿Precio del muay thai?', '¿Hay clase de prueba gratis?', '¿Horarios de BJJ para adultos?', '¿Tenéis clases para niños?', 'Info de MMA porfa', '¿Se puede ir sin experiencia?', '¿Cuánto cuesta el mes?', 'Buenas, ¿abrís en agosto?', '¿Hacéis clases de boxeo para chicas?'];
const mkHandle = p => deacc(pick3([`${p.first}${p.l1}`, `${p.first}.${p.l1[0]}`, `${p.first}_${pick3(['fit', 'mt', 'bjj', 'box', 'fighter'])}`, `${p.first}${int3(80, 99)}`, `${p.first}.${p.l1}.${int3(1, 9)}`])).toLowerCase();
const displayName = p => { const r = rnd3(); if (r < 0.2) return `${p.first} 🥊`; if (r < 0.35) return p.first.toUpperCase(); if (r < 0.5) return `${p.first} ${p.l1[0]}.`; return `${p.first} ${p.l1}`; };
function addDms(p, d0, n, sharePhone, shareEmail) {
  const platform = ch3(0.8) ? 'instagram' : 'facebook';
  const handle = mkHandle(p) + (ch3(0.3) ? int3(1, 99) : '');
  const dn = displayName(p);
  const phoneAt = sharePhone ? int3(0, n - 1) : -1, emailAt = shareEmail ? int3(0, n - 1) : -1;
  for (let k = 0; k < n; k++) {
    const d = addDays(d0, k * int3(0, 6)); if (d > AS_OF) break;
    const row = {
      message_id: (platform === 'instagram' ? 'IG-' : 'FB-') + (++mid), received_at: `${iso(d)}T${pad(int3(8, 23))}:${pad(int3(0, 59))}:00`, platform,
      handle: (ch3(0.5) ? '@' : '') + handle, display_name: dn, message: pick3(MSGS),
      phone_shared: k === phoneAt ? phone3(p.phone) : '', email_shared: k === emailAt && p.email ? p.email : '',
    };
    dms.push([d, row]); truth['social:' + row.message_id] = p.pid;
  }
}
// W1) people already in the CRM who first came through the door without booking
const adults = persons.filter(p => ['member', 'prospect', 'dropin'].includes(p.persona) && p.phone && !p.phone.startsWith('+'));
// They walk in a few days before their first trial, class or payment: that visit is how they started.
const firstSeen = {};
for (const [src, arr, idk] of [['billing', billing, 'invoice_no'], ['web_leads', leads, 'lead_id'], ['app_bookings', checkins, 'booking_id']]) {
  for (const [d, r] of arr) { const pid = truth[src + ':' + r[idk]]; if (!firstSeen[pid] || d < firstSeen[pid]) firstSeen[pid] = d; }
}
const before = (p, a, b) => { const d = addDays(firstSeen[p.pid] || AS_OF, -int3(a, b)); return d.getUTCDay() === 0 ? addDays(d, -1) : d; };
const walked = new Set();
for (let i = 0; i < 40; i++) { let p = pick3(adults); while (walked.has(p.pid)) p = pick3(adults); walked.add(p.pid); addWalkin(p, before(p, 1, 10)); D('walkin_known_people'); }
// W2) walk-ins who never came back: only this visit, phone always, email sometimes
for (let i = 0; i < 25; i++) {
  const p = mkPerson({ persona: 'walkin', noEmail: rnd3() < 0.7 });
  const d = date3(new Date(Date.UTC(2023, 0, 1)), AS_OF);
  addWalkin(p, d);
  if (i < 5) { addWalkin(p, addDays(d, int3(3, 20)) > AS_OF ? addDays(d, -int3(3, 20)) : addDays(d, int3(3, 20))); D('walkin_second_visit_same_phone'); }
}
// W3) handwriting nobody can read: phone with a digit missing, no email (can only become its own contact)
for (let i = 0; i < 4; i++) {
  const p = mkPerson({ persona: 'walkin', noEmail: true });
  addWalkin(p, date3(new Date(Date.UTC(2024, 0, 1)), AS_OF), { phone: p.phone.slice(0, 8), email: '' }); D('walkin_phone_unreadable');
}
// S1) people who only ever wrote on Instagram or Facebook
for (let i = 0; i < 45; i++) {
  const p = mkPerson({ persona: 'social', noEmail: rnd3() < 0.8 });
  addDms(p, date3(new Date(Date.UTC(2024, 0, 1)), AS_OF), int3(1, 3), ch3(0.3), ch3(0.15));
}
// S2) people already in the CRM who also wrote a DM: most leave a phone, some only the handle
const known = persons.filter(p => ['member', 'prospect'].includes(p.persona) && p.phone && !p.phone.startsWith('+'));
for (let i = 0; i < 25; i++) {
  let p = pick3(known); while (walked.has(p.pid)) p = pick3(known); walked.add(p.pid); const share = ch3(0.6);
  addDms(p, before(p, 2, 20), int3(1, 2), share, false);
  D(share ? 'social_known_people_phone_shared' : 'social_known_people_handle_only');
}

// ---------- split batch 1 / batch 2, sort, write ----------
const byDate = a => a.sort((x, y) => x[0] - y[0]);
function write(name, rows, cols) {
  const esc = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const b1 = byDate(rows.filter(([d]) => d < BATCH2_FROM)).map(x => x[1]);
  const b2 = byDate(rows.filter(([d]) => d >= BATCH2_FROM)).map(x => x[1]);
  const csv = rs => [cols.join(',')].concat(rs.map(r => cols.map(c => esc(r[c])).join(','))).join('\n') + '\n';
  fs.writeFileSync(path.join(out, name + '.csv'), csv(b1));
  fs.writeFileSync(path.join(out, name + '_batch2.csv'), csv(b2));
  return [b1.length, b2.length];
}
const counts = {
  billing: write('src_billing', billing, ['invoice_no', 'fecha_pago', 'nombre', 'email', 'telefono', 'localidad', 'plan', 'importe_eur', 'metodo', 'acepta_newsletter']),
  web_leads: write('src_web_leads', leads, ['lead_id', 'submitted_at', 'name', 'email', 'phone', 'discipline_interest', 'how_heard', 'city', 'marketing_optin', 'whatsapp_optin']),
  app_bookings: write('src_app_bookings', checkins, ['booking_id', 'class_start', 'booked_at', 'member_name', 'mobile', 'class', 'coach', 'status']),
  walk_ins: write('src_walk_ins', walkins, ['visit_id', 'fecha', 'nombre', 'telefono', 'email', 'interes', 'como_nos_conocio', 'acepta_whatsapp', 'acepta_email', 'atendido_por']),
  social: write('src_social_dms', dms, ['message_id', 'received_at', 'platform', 'handle', 'display_name', 'message', 'phone_shared', 'email_shared']),
};
// Row-level formatting defects are recounted from the rows actually written (exact, not estimated at injection)
for (const k of ['email_trailing_space','phone_format_variants','name_first_only','name_accents_dropped','name_surname_comma_upper','name_nickname','email_mixed_case','name_double_space','name_lowercase']) delete defects[k];
const all = [...billing.map(x => ['billing', x[1]]), ...leads.map(x => ['web_leads', x[1]]), ...checkins.map(x => ['app_bookings', x[1]])];
const fmt = {};
const F = k => fmt[k] = (fmt[k] || 0) + 1;
for (const [src, r] of all) {
  const e = src === 'app_bookings' ? '' : r.email; const ph = src === 'billing' ? r.telefono : src === 'web_leads' ? r.phone : r.mobile;
  const nm = src === 'billing' ? r.nombre : src === 'web_leads' ? r.name : r.member_name;
  if (e && e !== e.trim()) F(src + ': email with leading/trailing space');
  if (e && /[A-Z]/.test(e)) F(src + ': email with capitals');
  if (ph && !/^6\d{8}$/.test(ph)) F(src + ': phone not in bare 9-digit form');
  if (nm && nm.includes(',')) F(src + ': name as "SURNAMES, FIRST"');
  if (nm && /  |^ | $/.test(nm)) F(src + ': name with double/edge spaces');
  if (nm && nm.trim().split(/\s+/).length === 1 && !/\d/.test(nm)) F(src + ': first name only');
}
const personaCount = persons.reduce((a, p) => (a[p.persona] = (a[p.persona] || 0) + 1, a), {});
fs.writeFileSync(path.join(out, 'ground_truth.json'), JSON.stringify({ persons: persons.length, personaCount, truth }));
fs.writeFileSync(path.join(out, 'defects.json'), JSON.stringify({ seed: 20261212, as_of: iso(AS_OF), rows: counts, persons: persons.length, personaCount, defects, formatting: fmt }, null, 1));
console.log(JSON.stringify({ counts, persons: persons.length, personaCount, defects }, null, 1));
