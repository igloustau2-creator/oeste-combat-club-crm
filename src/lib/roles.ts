export type Lang = 'en' | 'es';
export type RoleKey = 'manager' | 'desk' | 'coach';
export type ViewKey = 'contacts' | 'segments' | 'quality' | 'matching' | 'insights' | 'activity' | 'rules' | 'database';

export interface RoleDef { en: string; es: string; views: ViewKey[]; pii: boolean; decide: boolean; export: boolean }

export const ROLES: Record<RoleKey, RoleDef> = {
  manager: { en: 'Manager', es: 'Dirección', views: ['contacts', 'segments', 'quality', 'matching', 'insights', 'activity', 'rules', 'database'], pii: true, decide: true, export: true },
  desk: { en: 'Front desk', es: 'Recepción', views: ['contacts', 'matching', 'quality', 'activity', 'rules', 'database'], pii: true, decide: true, export: false },
  coach: { en: 'Coach', es: 'Entrenador', views: ['contacts', 'insights', 'rules'], pii: false, decide: false, export: false },
};

/** Bilingual text helper: L('English', 'Español'). */
export const makeL = (lang: Lang) => (en: string, es: string) => (lang === 'es' ? es : en);
