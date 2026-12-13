// Built-in segments: the rule is stored in the segment table; names and notes are translated here.
import type { Channel, Criteria } from './core';

export interface Preset { id: string; channel: Channel; criteria: Criteria; name: { en: string; es: string }; why: { en: string; es: string } }

export const PRESETS: Preset[] = [
  {
    id: 'p-react', channel: 'email', criteria: { lifecycle: ['lapsed'], days_since_activity: { min: 270 }, purchases: { min: 1 } },
    name: { en: 'Reactivation: lapsed members, 9+ months quiet', es: 'Reactivación: socios inactivos 9+ meses' },
    why: { en: 'Bought before, no activity in nine months. Stop after 2 sends; suppress whoever ignores both.', es: 'Pagaron antes, sin actividad en nueve meses. Máximo 2 envíos; se excluye a quien ignore ambos.' },
  },
  {
    id: 'p-conv', channel: 'whatsapp', criteria: { lifecycle: ['prospect'], source_has: 'web_leads', days_since_activity: { max: 365 } },
    name: { en: 'Conversion: trial leads who never paid', es: 'Conversión: pruebas que no se apuntaron' },
    why: { en: 'Asked for a trial and never bought. The only audience where a first-month discount is justified.', es: 'Pidieron clase de prueba y nunca pagaron. La única audiencia donde se justifica un descuento del primer mes.' },
  },
  {
    id: 'p-top', channel: 'email', criteria: { top_decile: true, lifecycle: ['repeat', 'customer'] },
    name: { en: 'Top 10%: priority booking, no discount', es: 'Top 10%: reserva prioritaria, sin descuento' },
    why: { en: 'Top 10% by lifetime spend. Early access to seminars and camps; protects margin.', es: 'El 10% con más gasto. Acceso anticipado a seminarios y campus; protege el margen.' },
  },
  {
    id: 'p-cross', channel: 'email', criteria: { trained: 'Muay Thai', not_trained: 'BJJ', lifecycle: ['customer', 'repeat'] },
    name: { en: 'Cross-sell: Muay Thai members who never tried BJJ', es: 'Venta cruzada: Muay Thai sin BJJ' },
    why: { en: 'Trains Muay Thai, never been to BJJ.', es: 'Entrena Muay Thai y nunca ha probado BJJ.' },
  },
  {
    id: 'p-onb', channel: 'email', criteria: { purchases: { min: 1, max: 1 }, days_since_first_purchase: { min: 21, max: 45 } },
    name: { en: 'Onboarding: first plan 21–45 days ago, no second', es: 'Bienvenida: primer pago hace 21–45 días, sin segundo' },
    why: { en: 'The second payment is where the membership really starts.', es: 'El segundo pago es donde empieza de verdad la relación.' },
  },
];
