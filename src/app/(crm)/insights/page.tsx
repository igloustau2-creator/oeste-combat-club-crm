import Link from 'next/link';
import * as C from '@/lib/core';
import { crm } from '@/lib/server/crm';
import { NotAllowed } from '@/components/crm/Shell';

export const metadata = { title: 'Insights · Oeste Combat Club CRM' };

export default async function Insights() {
  const { R, F, lang, allowed, w } = await crm('insights');
  if (!allowed) return <NotAllowed F={F} role={lang === 'es' ? R.es : R.en} />;
  const pii = R.pii;
  const fun = C.trialFunnel(w.contacts), risk = C.dropRisk(w.contacts), un = C.unpaidTraining(w.contacts), sd = C.slotDemand(w.contacts), N = C.noShows(w.contacts);
  const members = w.contacts.filter(c => !c.is_minor && c.last_purchase && C.days(c.last_purchase, C.AS_OF) <= 45).length;
  const minors = w.contacts.filter(c => c.is_minor);
  const cls = (a: { classes: number }[]) => a.reduce((x, y) => x + y.classes, 0);
  const unA = un.filter(x => !x.is_minor), unM = un.filter(x => x.is_minor);
  const a = fun.all;
  const who = (id: number, name: string | null) => <><Link href={`/contacts/${id}`}>{name || id}</Link> <span className="muted">#{id}</span></>;
  const none = (cols: number) => <tr><td colSpan={cols} className="muted">{F.L('Nobody right now.', 'Nadie ahora mismo.')}</td></tr>;

  const riskT = (
    <section className="xcard">
      <h3>{F.L('Members who stopped coming', 'Socios que han dejado de venir')}</h3>
      <p><b>{F.n(risk.length)}</b> {F.L(`of ${F.n(members)} adults who paid in the last 45 days (${F.pct(risk.length, members)}) trained at 40% or less of their own usual rhythm over the last 30 days. People stop coming weeks before they stop paying; a message from their coach works best now.`, `de ${F.n(members)} adultos que pagaron en los últimos 45 días (${F.pct(risk.length, members)}) entrenaron un 40% o menos de su ritmo habitual en los últimos 30 días. La gente deja de venir semanas antes de darse de baja; ahora es cuando funciona un mensaje de su entrenador.`)}</p>
      <details className="more"><summary>{F.L('See the members', 'Ver los socios')} ({F.n(risk.length)})</summary><div className="scroll"><table className="stack">
        <thead><tr><th>{F.L('Member', 'Socio')}</th><th>{F.L('Discipline', 'Disciplina')}</th><th className="num">{F.L('Classes, last 30 days', 'Clases, últimos 30 días')}</th><th className="num">{F.L('Usual per 30 days', 'Habitual cada 30 días')}</th><th className="num">{F.L('Risk', 'Riesgo')}</th><th>{F.L('Last class', 'Última clase')}</th>{pii && <th>{F.L('Contact by', 'Contactar por')}</th>}</tr></thead>
        <tbody>{risk.length ? risk.map(r => (
          <tr key={r.contact_id}><td>{who(r.contact_id, r.name)}</td><td>{r.top_discipline || '—'}</td><td className="num">{r.recent}</td><td className="num">{F.n(r.baseline)}</td><td className="num"><b>{r.score}</b></td><td>{F.dt(r.last_class)}</td>
            {pii && <td>{r.reach === 'staff only' ? <span className="b no">{F.L('in person only', 'solo en persona')}</span> : r.reach}</td>}</tr>
        )) : none(7)}</tbody>
      </table></div></details>
      <p className="note">{F.L('Usual rhythm = classes in days 31–120 divided by 3, at least 2 a month. A list for coaches, not a marketing audience.', 'Ritmo habitual = clases de los días 31–120 entre 3, mínimo 2 al mes. Una lista para entrenadores, no una audiencia comercial.')}</p>
    </section>
  );

  const nsT = (
    <section className="xcard">
      <h3>{F.L('Bookings that did not turn into a class', 'Reservas que no acabaron en clase')}</h3>
      <p>{F.L(`Of ${F.n(N.booked)} bookings in the app over the last 180 days, `, `De ${F.n(N.booked)} reservas en la app en los últimos 180 días, `)}<b>{F.L(`${F.n(N.no_show)} were no-shows (${F.pct(N.no_show, N.booked)})`, `${F.n(N.no_show)} fueron no presentados (${F.pct(N.no_show, N.booked)})`)}</b>{F.L(` and ${F.n(N.cancelled)} were cancelled (${F.pct(N.cancelled, N.booked)}). A no-show holds a place someone else could have used.`, ` y ${F.n(N.cancelled)} se cancelaron (${F.pct(N.cancelled, N.booked)}). Un no presentado ocupa una plaza que otra persona podría haber usado.`)}</p>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div>
          <details className="more"><summary>{F.L('No-shows by class', 'No presentados por clase')}</summary><div className="scroll"><table className="stack">
            <thead><tr><th>{F.L('Class', 'Clase')}</th><th className="num">{F.L('Bookings', 'Reservas')}</th><th className="num">{F.L('No-show', 'No presentado')}</th><th className="num">{F.L('Cancelled', 'Canceladas')}</th></tr></thead>
            <tbody>{N.classes.slice(0, 8).map(b => <tr key={b.label}><td>{b.label}</td><td className="num">{F.n(b.booked)}</td><td className="num"><b>{F.pct(b.no_show, b.booked)}</b></td><td className="num">{F.pct(b.cancelled, b.booked)}</td></tr>)}</tbody>
          </table></div></details>
          <p className="note">{F.L('Classes with at least 20 bookings, highest no-show rate first.', 'Clases con al menos 20 reservas, de más a menos no presentados.')}</p>
        </div>
        <div>
          <details className="more"><summary>{F.L('People who missed two or more', 'Quienes faltaron dos o más veces')} ({F.n(N.repeat.length)})</summary><div className="scroll"><table className="stack">
            <thead><tr><th>{F.L('Two or more no-shows, last 90 days', 'Dos o más no presentados, últimos 90 días')}</th><th className="num">{F.L('No-shows', 'No presentado')}</th><th className="num">{F.L('Attended', 'Asistidas')}</th></tr></thead>
            <tbody>{N.repeat.length ? N.repeat.map(x => <tr key={x.contact_id}><td>{who(x.contact_id, x.name)}{x.is_minor && <> <span className="b">{F.L('minor', 'menor')}</span></>}</td><td className="num"><b>{x.no_shows}</b></td><td className="num">{x.attended}</td></tr>) : none(3)}</tbody>
          </table></div></details>
          <p className="note">{F.L('A friendly reminder from the desk the day before, not a penalty.', 'Un recordatorio amable de recepción el día antes, no una penalización.')}</p>
        </div>
      </div>
    </section>
  );

  if (!pii) return <><h2>{F.L('Insights', 'Análisis')}</h2>{riskT}{nsT}</>;

  return (
    <>
      <h2>{F.L('Insights', 'Análisis')}</h2>
      <section className="xcard">
        <h3>{F.L('From trial class to member', 'De clase de prueba a socio')}</h3>
        <p>{F.L(`${F.n(a.leads)} trial requests old enough to judge: ${F.n(a.attended)} came to a class within 30 days (${F.pct(a.attended, a.leads)}) and ${F.n(a.paid)} paid within 60 days (${F.pct(a.paid, a.leads)}). Median time from request to first payment: `, `${F.n(a.leads)} solicitudes de prueba con antigüedad suficiente: ${F.n(a.attended)} vinieron a una clase en 30 días (${F.pct(a.attended, a.leads)}) y ${F.n(a.paid)} pagaron en 60 días (${F.pct(a.paid, a.leads)}). Mediana de la solicitud al primer pago: `)}<b>{a.median_days ?? '—'} {F.L('days', 'días')}</b>. {F.L('Requests from the last 60 days are left out until they can be judged.', 'Las de los últimos 60 días quedan fuera hasta poder evaluarlas.')}</p>
        <details className="more"><summary>{F.L('By channel', 'Por canal')}</summary><div className="scroll"><table className="stack">
          <thead><tr><th>{F.L('Channel', 'Canal')}</th><th className="num">{F.L('Requests', 'Solicitudes')}</th><th className="num">{F.L('Came to a class', 'Vinieron a clase')}</th><th className="num">{F.L('Paid', 'Pagaron')}</th><th className="num">{F.L('Paid rate', 'Tasa de pago')}</th><th className="num">{F.L('Median days', 'Mediana de días')}</th></tr></thead>
          <tbody>{fun.byChannel.map(r => <tr key={r.channel}><td>{r.channel}</td><td className="num">{F.n(r.leads)}</td><td className="num">{F.n(r.attended)} <span className="muted">{F.pct(r.attended, r.leads)}</span></td><td className="num">{F.n(r.paid)}</td><td className="num"><b>{F.pct(r.paid, r.leads)}</b></td><td className="num">{r.median_days ?? '—'}</td></tr>)}</tbody>
        </table></div></details>
      </section>
      {riskT}
      {nsT}
      <section className="xcard">
        <h3>{F.L('Minors stay out of every audience', 'Los menores no entran en ninguna audiencia')}</h3>
        <p><b>{F.n(minors.length)}</b> {F.L(`of ${F.n(w.contacts.length)} contacts (${F.pct(minors.length, w.contacts.length)}) are minors: they attend Kids classes or were booked online as a minor. They often arrive on a parent's email and phone, so that consent belongs to the parent. Every segment removes them.`, `de ${F.n(w.contacts.length)} contactos (${F.pct(minors.length, w.contacts.length)}) son menores: van a clases Kids o se reservaron online como menores. Suelen llegar con el email y teléfono de un padre o madre, así que ese consentimiento es del adulto. Todos los segmentos los excluyen.`)}</p>
        <details className="more"><summary>{F.L('See them', 'Verlos')} ({F.n(minors.length)})</summary><p className="muted">{minors.map((c, i) => <span key={c.contact_id}>{i > 0 && ' · '}{who(c.contact_id, c.name)}</span>)}</p></details>
      </section>
      <section className="xcard">
        <h3>{F.L('Training without a paid plan', 'Entrenando sin cuota pagada')}</h3>
        <p>{F.L(`${F.n(cls(un))} classes by ${F.n(un.length)} people had no payment in the 45 days before them (the free trial class is not counted). At the €15 single-class price that is up to `, `${F.n(cls(un))} clases de ${F.n(un.length)} personas sin ningún pago en los 45 días anteriores (la clase de prueba no cuenta). A 15 € la clase suelta, hasta `)}<b>{F.eur(cls(un) * 15)}</b>{F.L(' not charged.', ' sin cobrar.')}</p>
        <div className="grid g2">
          <div className="card"><div className="muted">{F.L('Minors', 'Menores')} · {F.n(unM.length)} · {F.n(cls(unM))} {F.L('classes', 'clases')}</div><p style={{ marginTop: 6 }}>{F.L("Paid by a parent whose invoices sit on the parent's own record. Not a loss: a family link is missing.", 'Los paga un padre o madre cuyas facturas están en su propia ficha. No es una pérdida: falta el vínculo familiar.')}</p></div>
          <div className="card"><div className="muted">{F.L('Adults', 'Adultos')} · {F.n(unA.length)} · {F.n(cls(unA))} {F.L('classes', 'clases')}</div><p style={{ marginTop: 6 }}>{F.L('Expired pass or plan, or a payment taken without email or phone. Check at the desk before chasing anyone.', 'Bono o cuota caducados, o un pago sin email ni teléfono. Revisar en recepción antes de reclamar nada.')}</p></div>
        </div>
        <details className="more"><summary>{F.L('The people', 'Las personas')} ({F.n(un.length)})</summary><div className="scroll"><table className="stack">
          <thead><tr><th>{F.L('Contact', 'Contacto')}</th><th className="num">{F.L('Classes', 'Clases')}</th><th>{F.L('Last', 'Última')}</th><th></th></tr></thead>
          <tbody>{un.map(x => <tr key={x.contact_id}><td>{who(x.contact_id, x.name)}</td><td className="num">{x.classes}</td><td>{F.dt(x.last)}</td><td>{x.is_minor && <span className="b">{F.L('minor', 'menor')}</span>}{x.in_review && <span className="b warn">{F.L('in review', 'en revisión')}</span>}{!x.ever_paid && <span className="b">{F.L('never paid', 'nunca pagó')}</span>}</td></tr>)}</tbody>
        </table></div></details>
      </section>
      <section className="xcard">
        <h3>{F.L('Busiest class times, last 26 weeks', 'Horarios con más asistencia, últimas 26 semanas')}</h3>
        <div className="funnel">{sd.slots.slice(0, 10).map(x => <div key={x.weekday + x.time}><span>{F.WD()[x.weekday]} {x.time}</span><span className="f" style={{ width: (sd.slots[0].n ? Math.max(0.5, (x.n * 100) / sd.slots[0].n) : 0) + '%' }} /><b>{F.n(x.n)} · {F.pct(x.n, sd.total)}</b></div>)}</div>
        <p className="note">{F.L(`Share of ${F.n(sd.total)} classes attended. Use it to plan coaches and to time reminders to each member's habit.`, `Reparto de ${F.n(sd.total)} asistencias. Sirve para planificar entrenadores y ajustar recordatorios al hábito de cada socio.`)}</p>
      </section>
    </>
  );
}
