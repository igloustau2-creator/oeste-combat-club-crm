// The weekly timetable shown on the website. Weekday 1 = Monday ... 6 = Saturday.
export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const COACH: Record<string, string> = { 'Muay Thai': 'Kru Toni', Kickboxing: 'Kru Toni', BJJ: 'Prof. Iratxe', Kids: 'Prof. Iratxe', MMA: 'Coach Rai', Boxeo: 'Míster Paco' };
export const DISC_OF = (n: string) => (n.startsWith('Kids') ? 'Kids' : n.includes('Muay') ? 'Muay Thai' : n.includes('BJJ') ? 'BJJ' : n.includes('MMA') ? 'MMA' : n.startsWith('Kick') ? 'Kickboxing' : 'Boxeo');
export const LEVEL_OF = (n: string) => (/Inicio|Fundamentos|Técnica|Cardio/.test(n) ? 'Inicio' : /Avanzado|Sparring|Pro/.test(n) ? 'Avanzado' : /Kids/.test(n) ? 'Kids' : 'Todos');
export const TT: [string, Record<number, string>][] = [
  ['07:30', { 1: 'MMA Fundamentos', 2: 'Boxeo · Técnica', 3: 'MMA Fundamentos', 4: 'Boxeo · Técnica', 5: 'MMA Fundamentos' }],
  ['09:00', { 1: 'Muay Thai · Inicio', 2: 'BJJ Gi · Todos', 3: 'Muay Thai · Inicio', 4: 'BJJ Gi · Todos', 5: 'Muay Thai · Inicio' }],
  ['10:00', { 6: 'BJJ Open Mat' }],
  ['11:30', { 6: 'MMA Pro' }],
  ['13:30', { 1: 'Kickboxing Cardio', 2: 'BJJ No-Gi', 3: 'Kickboxing Cardio', 4: 'BJJ No-Gi', 5: 'Kickboxing Cardio' }],
  ['17:30', { 1: 'Kids BJJ', 2: 'Kids Kickboxing', 3: 'Kids BJJ', 4: 'Kids Kickboxing', 5: 'Kids BJJ' }],
  ['18:00', { 1: 'Boxeo · Técnica', 2: 'Kick · Inicio', 3: 'Boxeo · Técnica', 4: 'Kick · Inicio', 5: 'Boxeo · Técnica' }],
  ['19:00', { 1: 'Muay Thai · Inicio', 2: 'Muay Thai · Avanzado', 3: 'Muay Thai · Inicio', 4: 'Muay Thai · Avanzado', 5: 'Muay Thai Sparring' }],
  ['20:00', { 1: 'BJJ Gi · Todos', 2: 'MMA Fundamentos', 3: 'BJJ Gi · Todos', 4: 'MMA Fundamentos', 5: 'BJJ Gi · Todos' }],
  ['21:00', { 1: 'MMA Pro', 2: 'Boxeo Sparring', 3: 'MMA Pro', 4: 'Muay Thai · Avanzado', 5: 'BJJ Open Mat' }],
];
