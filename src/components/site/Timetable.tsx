'use client';
import { useEffect, useState } from 'react';
import { COACH, DAYS, DISC_OF, LEVEL_OF, TT } from '@/lib/site/timetable';

export function Timetable() {
  const [disc, setDisc] = useState('');
  const [level, setLevel] = useState('');
  const show = (n: string) => (!disc || DISC_OF(n) === disc) && (!level || LEVEL_OF(n) === level);
  return (
    <>
      <div className="filters">
        <label>Disciplina<select value={disc} onChange={e => setDisc(e.target.value)}><option value="">Todas</option><option>MMA</option><option>Muay Thai</option><option value="BJJ">Jiu-jitsu brasileño</option><option>Boxeo</option><option>Kickboxing</option><option>Kids</option></select></label>
        <label>Nivel<select value={level} onChange={e => setLevel(e.target.value)}><option value="">Todos</option><option>Inicio</option><option value="Todos">Todos los niveles</option><option>Avanzado</option><option>Kids</option></select></label>
      </div>
      <div className="ttwrap">
        <table id="tt" aria-label="Horario de clases de lunes a sábado">
          <thead><tr><th>Hora</th>{DAYS.map(d => <th key={d}>{d}</th>)}</tr></thead>
          <tbody>
            {TT.map(([t, row]) => (
              <tr key={t}>
                <th scope="row">{t}</th>
                {[1, 2, 3, 4, 5, 6].map(d => {
                  const n = row[d];
                  return (
                    <td key={d}>
                      {n && (
                        <div className={`cls d-${DISC_OF(n).replace(/\s/g, '')} ${show(n) ? '' : 'dim'}`}>
                          <b>{n}</b>
                          <span>{COACH[DISC_OF(n)]} · {/Pro|Open Mat/.test(n) ? '90' : '60'} min</span>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The next three classes from now, in the visitor's own clock. */
export function NextClasses() {
  const [list, setList] = useState<{ k: number; d: number; t: string; n: string }[]>([]);
  useEffect(() => {
    const now = new Date();
    const wd = now.getDay();
    const hm = now.toTimeString().slice(0, 5);
    const out: { k: number; d: number; t: string; n: string }[] = [];
    for (let k = 0; k < 7 && out.length < 3; k++) {
      const d = (wd + k) % 7;
      if (d === 0) continue;
      for (const [t, row] of TT) if (row[d] && (k > 0 || t > hm)) out.push({ k, d, t, n: row[d] });
    }
    // The next classes depend on the visitor's clock, so they can only be worked out after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setList(out.slice(0, 3));
  }, []);
  const lab = (x: { k: number; d: number }) => (x.k === 0 ? 'Hoy' : x.k === 1 ? 'Mañana' : DAYS[x.d - 1]);
  return (
    <div className="nextcard">
      <h3>Próximas clases</h3>
      <ul>
        {list.map(x => (
          <li key={x.k + x.t}><span className="t">{lab(x)} {x.t}</span><b>{x.n}</b><span>{COACH[DISC_OF(x.n)]}</span></li>
        ))}
      </ul>
    </div>
  );
}
