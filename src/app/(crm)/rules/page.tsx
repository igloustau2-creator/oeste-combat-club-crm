import { AS_OF } from '@/lib/core';
import { crm } from '@/lib/server/crm';
import { NotAllowed } from '@/components/crm/Shell';

export const metadata = { title: 'Rules · Oeste Combat Club CRM' };

export default async function Rules() {
  const { R, F, lang, allowed } = await crm('rules');
  if (!allowed) return <NotAllowed F={F} role={lang === 'es' ? R.es : R.en} />;
  const T: [string, string, string, string][] = [
    ['contact', 'one person', 'una persona', 'contact_id · merged_into'],
    ['contact_identifier', 'one email, phone or social account of a person', 'un email, teléfono o cuenta de redes', 'contact_id · kind · value_norm'],
    ['src_billing', 'one invoice, as exported', 'una factura, tal cual', 'invoice_no'],
    ['src_web_leads', 'one website booking', 'una reserva web', 'lead_id'],
    ['src_app_bookings', 'one class booking from the app: attended, no-show or cancelled (login by mobile, no email)', 'una reserva de clase en la app: asistida, no presentada o cancelada (acceso con móvil, sin email)', 'booking_id'],
    ['src_walk_ins', 'one visit noted at the front desk by someone who came in without booking (paper consent ticks)', 'una visita anotada en recepción de alguien que vino sin reservar (casillas de consentimiento en papel)', 'visit_id'],
    ['src_social_dms', 'one Instagram or Facebook message, as exported from the inbox (handle, sometimes a phone)', 'un mensaje de Instagram o Facebook, tal cual sale de la bandeja (usuario, a veces un teléfono)', 'message_id'],
    ['contact_source_link', 'one source row placed on one person', 'una fila de origen asignada', 'source_name · source_row_id'],
    ['merge_log', 'one merge, reversible', 'una fusión, reversible', 'merge_id'],
    ['review_item', 'one case for staff to decide', 'un caso para el staff', 'review_id'],
    ['interaction', 'one payment, trial request, walk-in, message or class', 'un pago, prueba, visita, mensaje o clase', 'interaction_id'],
    ['consent_event', 'one consent statement', 'una declaración de consentimiento', 'consent_event_id'],
    ['segment', 'one audience rule', 'una regla de audiencia', 'segment_id · criteria'],
    ['staff_action', 'one staff decision, with who, when and whether it was undone', 'una decisión del staff, con quién, cuándo y si se deshizo', 'action_id'],
  ];
  const D: [string, string, string, string][] = [
    ['Prospect', 'Interesado', 'Never paid.', 'Nunca ha pagado.'],
    ['Customer', 'Cliente', 'One payment.', 'Un pago.'],
    ['Repeat', 'Recurrente', 'Two or more payments.', 'Dos o más pagos.'],
    ['Lapsed', 'Inactivo', 'Paid before; no payment and no class for 60 days.', 'Pagó antes; ni pagos ni clases en 60 días.'],
    ['Consent', 'Consentimiento', 'Per channel (email, WhatsApp). The latest statement wins. An unticked box is no statement; no statement means no messages. A social-media message is never consent.', 'Por canal (email, WhatsApp). Manda la declaración más reciente. Una casilla sin marcar no es consentimiento; sin declaración no hay mensajes. Un mensaje en redes nunca es consentimiento.'],
    ['Minors', 'Menores', 'Never in a marketing audience, whatever consent sits on a family address.', 'Nunca en una audiencia comercial, aunque haya consentimiento en una dirección familiar.'],
    ['Duplicates', 'Duplicados', 'An identical submission with a new id is kept but counted once.', 'Un envío idéntico con otro id se guarda pero cuenta una vez.'],
    ['Gmail', 'Gmail', 'Dots and +tags are ignored for gmail.com only.', 'Puntos y +etiquetas se ignoran solo en gmail.com.'],
  ];
  return (
    <>
      <h2>{F.L('Rules and data model', 'Reglas y modelo de datos')}</h2>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div>
          <h3>{F.L('Definitions', 'Definiciones')}</h3>
          <dl className="kv">
            {D.map(d => [<dt key={d[0] + 't'}>{F.L(d[0], d[1])}</dt>, <dd key={d[0] + 'd'}>{F.L(d[2], d[3])}</dd>])}
            <dt>{F.L('Figures as of', 'Cifras a fecha de')}</dt><dd>{F.dt(AS_OF)}</dd>
          </dl>
        </div>
        <div>
          <h3>{F.L('What is stored', 'Qué se guarda')}</h3>
          <div className="scroll"><table className="stack">
            <thead><tr><th>{F.L('Table', 'Tabla')}</th><th>{F.L('One row is', 'Una fila es')}</th><th>{F.L('Key', 'Clave')}</th></tr></thead>
            <tbody>{T.map(t => <tr key={t[0]}><td><code>{t[0]}</code></td><td>{F.L(t[1], t[2])}</td><td>{t[3]}</td></tr>)}</tbody>
          </table></div>
          <p className="note">{F.L('Source rows never point at a person directly: they are joined only through contact_source_link, which records the rule that made the match. Source rows cannot be edited once loaded.', 'Las filas de origen nunca apuntan directamente a una persona: se unen solo a través de contact_source_link, que guarda la regla usada. Una vez cargadas, no se pueden modificar.')}</p>
        </div>
      </div>
    </>
  );
}
