import { holdout, type Contact } from '@/lib/core';
import type { Fmt } from '@/lib/crm/format';

/** The journey trigger: second payment. Start event, entry, exclusions and a fixed control group. */
export const JOURNEY = { salt: 'onb-2nd-payment-v1', pct: 10 };

export function Journey({ contacts, F }: { contacts: Contact[]; F: Fmt }) {
  const J = JOURNEY;
  const start = contacts.filter(c => c.n_purchases >= 1 && c.days_since_first_purchase != null && c.days_since_first_purchase >= 21 && c.days_since_first_purchase <= 45);
  const ex1 = start.filter(c => c.n_purchases > 1), r1 = start.filter(c => c.n_purchases === 1);
  const ex2 = r1.filter(c => c.in_review), r2 = r1.filter(c => !c.in_review);
  const ex3 = r2.filter(c => !c.reach_email || c.is_minor), entered = r2.filter(c => c.reach_email && !c.is_minor);
  const ctl = entered.filter(c => holdout(c.contact_id, J.salt, J.pct)), trt = entered.filter(c => !holdout(c.contact_id, J.salt, J.pct));
  const rows: [string, number, 0 | 1 | 2][] = [
    [F.L('First payment 21–45 days ago', 'Primer pago hace 21–45 días'), start.length, 0],
    [F.L('Already paid twice', 'Ya ha pagado dos veces'), ex1.length, 1],
    [F.L('Waiting for match review', 'Pendiente de revisión'), ex2.length, 1],
    [F.L('No email consent, or minor', 'Sin consentimiento de email, o menor'), ex3.length, 1],
    [F.L('Enter the journey', 'Entran en el recorrido'), entered.length, 2],
    [F.L('Get the messages', 'Reciben los mensajes'), trt.length, 2],
    [F.L('Control group (held out)', 'Grupo de control'), ctl.length, 2],
  ];
  return (
    <>
      <h2 style={{ marginTop: 34 }}>{F.L('Journey: the second payment', 'Recorrido: el segundo pago')}</h2>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div><dl className="kv">
          <dt>{F.L('Starts with', 'Empieza con')}</dt><dd>{F.L("A contact's first payment. Checked daily; eligible from day 21.", 'El primer pago de un contacto. Se revisa a diario; entra desde el día 21.')}</dd>
          <dt>{F.L('Who enters', 'Quién entra')}</dt><dd>{F.L('Exactly one payment, 21–45 days ago, adult, email with consent.', 'Un solo pago, hace 21–45 días, adulto, email con consentimiento.')}</dd>
          <dt>{F.L('Excluded', 'Excluidos')}</dt><dd>{F.L('Already paid a second time; waiting for match review; no consent; minors.', 'Ya pagó una segunda vez; pendiente de revisión; sin consentimiento; menores.')}</dd>
          <dt>{F.L('Messages', 'Mensajes')}</dt><dd>{F.L("Day 21: their coach's name and usual class time. Day 30: the plan that fits how often they came. No discount.", 'Día 21: el nombre de su entrenador y su horario habitual. Día 30: la tarifa que encaja con su frecuencia. Sin descuento.')}</dd>
          <dt>{F.L('Control group', 'Grupo de control')}</dt><dd>{F.L(`${J.pct}% held out by a hash of the contact id: the same person always lands in the same group.`, `${J.pct}% apartado por un hash del id: la misma persona cae siempre en el mismo grupo.`)}</dd>
          <dt>{F.L('Success', 'Éxito')}</dt><dd>{F.L('Second payment within 45 days: message group rate minus control rate, read once both groups reach 100 people.', 'Segundo pago en 45 días: tasa del grupo con mensajes menos la del control, cuando ambos lleguen a 100 personas.')}</dd>
        </dl></div>
        <div className="card"><h3>{F.L('Who would enter today', 'Quién entraría hoy')}</h3><div className="funnel">
          {rows.map(([l, n, kind]) => (
            <div key={l}><span>{l}</span><span className={`f ${kind === 2 ? 'm' : ''}`} style={{ width: Math.max(0.5, (n * 100) / Math.max(1, start.length)) + '%', ...(kind === 1 ? { background: 'var(--line)' } : {}) }} /><b>{kind === 1 && n ? '−' : ''}{F.n(n)}</b></div>
          ))}
        </div></div>
      </div>
    </>
  );
}
