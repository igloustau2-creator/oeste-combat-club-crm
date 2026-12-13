import type { Lang } from '../roles';

// Formatting shared by server and client components. Every figure goes through these so English
// and Spanish read naturally (1,234 / 1.234; 12.5% / 12,5 %).
export function fmtr(lang: Lang) {
  const loc = lang === 'es' ? 'es-ES' : 'en-GB';
  const L = (en: string, es: string) => (lang === 'es' ? es : en);
  return {
    L, loc,
    n: (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString(loc)),
    eur: (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString(loc, { maximumFractionDigits: 2 }) + ' €'),
    pct: (n: number, d: number) => (d ? ((n * 100) / d).toLocaleString(loc, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '%' : '—'),
    dt: (s: string | null | undefined) => (s ? new Date(s.slice(0, 10) + 'T12:00:00Z').toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) + (s.length > 10 ? ' ' + s.slice(11, 16) : '') : '—'),
    when: (iso: string) => new Date(iso).toLocaleString(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }),
    WD: () => L('Sunday Monday Tuesday Wednesday Thursday Friday Saturday', 'domingo lunes martes miércoles jueves viernes sábado').split(' '),
    SRC: (): Record<string, string> => ({ billing: L('Billing', 'Facturación'), web_leads: L('Web form', 'Formulario web'), app_bookings: L('Booking app', 'App de reservas'), walk_ins: L('Walk-in sheet', 'Hoja de visitas'), social: L('Social media', 'Redes sociales') }),
    LC: (): Record<string, string> => ({ prospect: L('Prospect', 'Interesado'), customer: L('Customer', 'Cliente'), repeat: L('Repeat', 'Recurrente'), lapsed: L('Lapsed', 'Inactivo') }),
    TYPE: (): Record<string, string> => ({ purchase: L('Purchase', 'Pago'), trial_request: L('Trial request', 'Solicitud de prueba'), class: L('Class attended', 'Clase asistida'), no_show: L('Booked, did not come', 'Reservó y no vino'), cancelled: L('Booking cancelled', 'Reserva cancelada'), walk_in: L('Walked in', 'Visita sin cita'), social_message: L('Social media message', 'Mensaje en redes') }),
    REASON: (): Record<string, string> => ({
      name_city: L('Same name and town, nothing else shared', 'Mismo nombre y localidad, nada más en común'),
      shared_email: L('Shared email, different first name', 'Email compartido, nombre distinto'),
      shared_phone: L('Shared phone, different first name', 'Teléfono compartido, nombre distinto'),
      shared_email_and_phone: L("Uses another person's email and phone (family?)", 'Usa el email y teléfono de otra persona (¿familia?)'),
      ambiguous_phone: L('Phone matches more than one contact', 'El teléfono coincide con varios contactos'),
      ambiguous_email: L('Email matches more than one contact', 'El email coincide con varios contactos'),
      household_phone: L('Two contacts share a phone, names differ', 'Dos contactos comparten teléfono con nombres distintos'),
    }),
    status: (s: string) => ({ open: L('open', 'abierta'), approved: L('same person', 'misma persona'), rejected: L('different people', 'personas distintas') }[s] || s),
  };
}
export type Fmt = ReturnType<typeof fmtr>;
