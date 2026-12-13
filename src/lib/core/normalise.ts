// Normalisation helpers. Pure functions: no I/O, no state.
// Each one returns null when the input cannot be read, instead of guessing.
// The raw value is never overwritten: callers keep it next to the normalised one.

/** Fixed "today" so every figure in the CRM is reproducible. */
export const AS_OF = '2026-12-12';

// ---------------- CSV ----------------
/** RFC 4180-style CSV: quoted fields, doubled quotes, CRLF. Returns one object per row, keyed by header. */
export function parseCSV(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { f += '"'; i++; } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift() || [];
  return rows
    .filter(r => r.length > 1 || r[0] !== '')
    .map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

// ---------------- helpers ----------------
export const deaccent = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '');

// ---------------- email ----------------
const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const GMAIL = new Set(['gmail.com', 'googlemail.com']);

/**
 * Trim and lowercase. Placeholders ("no tiene", "n/a") and broken shapes are null.
 * Decision D3: dots and +tags are stripped only for Gmail, where Google documents that they
 * reach the same inbox. Elsewhere they may be different mailboxes. Typos are not corrected.
 */
export function normEmail(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const e = v.trim().toLowerCase();
  if (!e || /\s/.test(e) || !EMAIL_RE.test(e)) return null;
  let [local, dom] = e.split('@');
  if (GMAIL.has(dom)) {
    local = local.split('+')[0].replace(/\./g, '');
    dom = 'gmail.com';
    if (!local) return null;
  }
  return local + '@' + dom;
}

// ---------------- phone ----------------
/** Spanish numbers to E.164 (+34 and 9 digits starting 6-9). Foreign numbers only with an explicit + or 00. */
export function normPhone(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  if (!t) return null;
  if (/[a-z]/i.test(t)) return null;
  let d = t.replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(d)) return null;
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (d.startsWith('+34')) d = d.slice(3);
  else if (d.startsWith('+')) return /^\+[1-9]\d{7,14}$/.test(d) ? d : null;
  else if (d.length === 11 && d.startsWith('34')) d = d.slice(2);
  return /^[6789]\d{8}$/.test(d) ? '+34' + d : null;
}

/** A number WhatsApp can reach: a Spanish mobile (6/7) or any foreign number. Landlines are not. */
export const isMobile = (p: string | null | undefined): boolean => !!p && (/^\+34[67]/.test(p) || !p.startsWith('+34'));

// ---------------- name ----------------
export interface NormName { full: string; first: string; tokens: string[] }

/**
 * A comparison key only; the display keeps the raw value.
 * "SURNAMES, FIRST" is reordered (a fixed export format, not a guess). Digits or @ mean
 * something else was typed in the name field: null.
 */
export function normName(v: unknown): NormName | null {
  if (typeof v !== 'string') return null;
  let t = v.trim();
  if (!t || /\d/.test(t) || /@/.test(t)) return null;
  const parts = t.split(',');
  if (parts.length === 2 && parts[0].trim() && parts[1].trim()) t = parts[1].trim() + ' ' + parts[0].trim();
  else if (parts.length > 2) return null;
  t = deaccent(t).toLowerCase().replace(/[^a-z\s.'-]/g, ' ').replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length < 2) return null;
  const tokens = t.split(' ');
  return { full: t, first: tokens[0], tokens };
}

const NICKS: Record<string, string> = {
  alex: 'alejandro', nico: 'nicolas', bea: 'beatriz', cris: 'cristina', patri: 'patricia',
  fer: 'fernando', rodri: 'rodrigo', gonza: 'gonzalo', pepe: 'jose', paco: 'francisco',
};
const canonFirst = (f: string) => NICKS[f] || f;

/** Two first names are compatible when equal or one is a 3+ letter prefix of the other (Javi/Javier). */
function prefixCompatible(a: string, b: string): boolean {
  if (!a || !b) return true;
  if (a === b) return true;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return s.length >= 3 && l.startsWith(s);
}
/** First-name guard used by every pass: nicknames first (Álex = Alejandro), then the prefix rule. */
export const firstCompatible = (a: string, b: string) => prefixCompatible(canonFirst(a), canonFirst(b));

// ---------------- social handle ----------------
/** "@Sara.MT" on Instagram → "instagram:sara.mt". Only ever compared with handles on the same platform. */
export function normHandle(platform: unknown, v: unknown): string | null {
  if (typeof v !== 'string' || typeof platform !== 'string') return null;
  const h = v.trim().replace(/^@+/, '').toLowerCase();
  const pl = platform.trim().toLowerCase();
  if (!h || !pl || !/^[a-z0-9._]{2,30}$/.test(h)) return null;
  return pl + ':' + h;
}

/** A tick on a paper form: X, ✓, sí. Blank means the box was left empty: no statement, not a no. */
export const isTick = (v: unknown) => typeof v === 'string' && /^(x|✓|✔|si|sí|s|yes)$/i.test(v.trim());

// ---------------- date ----------------
/**
 * dd/mm/yyyy (billing) or ISO with optional time (web, app). Returns "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM".
 * Impossible dates (31/02, month 13, 25:00) and any other format are null, never guessed.
 */
export function normDate(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  let y: number, m: number, d: number, hh = 0, mm = 0, ss = 0;
  let r: RegExpMatchArray | null;
  let hasTime = false;
  if ((r = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) { d = +r[1]; m = +r[2]; y = +r[3]; }
  else if ((r = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/))) {
    y = +r[1]; m = +r[2]; d = +r[3]; hh = +(r[4] || 0); mm = +(r[5] || 0); ss = +(r[6] || 0); hasTime = !!r[4];
  } else return null;
  if (m < 1 || m > 12 || d < 1 || hh > 23 || mm > 59 || ss > 59) return null;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d > dim) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${y}-${p(m)}-${p(d)}` + (hasTime ? `T${p(hh)}:${p(mm)}` : '');
}

// ---------------- city ----------------
const CITY_MAP: Record<string, string> = {
  pozuelo: 'pozuelo de alarcon', '28223': 'pozuelo de alarcon', '28224': 'pozuelo de alarcon',
  boadilla: 'boadilla del monte', 'las rozas de madrid': 'las rozas', '28220': 'majadahonda',
  '28231': 'las rozas', '28660': 'boadilla del monte', '28023': 'aravaca',
};
/** Accents, case, "(Madrid)" and known local postcodes folded. An unknown postcode is null. */
export function normCity(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = deaccent(v).toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (/^\d+$/.test(t)) return CITY_MAP[t] || null;
  return CITY_MAP[t] || t;
}

// ---------------- amount, yes/no, discipline ----------------
/** "69,00" or "69.00" (optional €) to a number. Anything else ("1.5.0", "gratis") is null. */
export function normAmount(v: unknown): number | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().replace(/\s|€/g, '');
  if (!/^-?\d+([.,]\d{1,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t.replace(',', '.')) * 100) / 100;
}

/** si / sí / yes / true / 1 → true; n / no / false / 0 → false; anything else (blank, "quizá") → null. */
export function normYesNo(v: unknown): boolean | null {
  if (typeof v !== 'string') return null;
  const t = deaccent(v).trim().toLowerCase();
  if (['s', 'si', 'yes', 'y', 'true', '1'].includes(t)) return true;
  if (['n', 'no', 'false', '0'].includes(t)) return false;
  return null;
}

export type Discipline = 'Kids' | 'Muay Thai' | 'BJJ' | 'MMA' | 'Kickboxing' | 'Boxeo';
/** Booking-app class name to discipline. Unknown class: null. */
export function discipline(cls: string | null | undefined): Discipline | null {
  if (!cls) return null;
  const c = deaccent(cls).toLowerCase();
  if (c.startsWith('kids')) return 'Kids';
  if (c.includes('muay')) return 'Muay Thai';
  if (c.includes('bjj')) return 'BJJ';
  if (c.includes('mma')) return 'MMA';
  if (c.includes('kick')) return 'Kickboxing';
  if (c.includes('boxeo')) return 'Boxeo';
  return null;
}

/** Whole days from a to b (date part only). */
export const days = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86400000);
