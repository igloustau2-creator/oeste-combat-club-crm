'use client';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import * as C from '@/lib/core/segments';
import { parseCSV, AS_OF } from '@/lib/core/normalise';
import type { Contact } from '@/lib/core/build';
import { fmtr } from '@/lib/crm/format';
import type { Lang } from '@/lib/roles';
import { deleteSegment, saveSegment } from '@/app/actions';
import { Menu, saveText, toast } from './client';

export type SlimContact = Omit<Contact, 'interactions' | 'rows' | 'emails' | 'phone' | 'city' | 'name_key' | 'n_rows' | 'created_pass' | 'first_seen' | 'last_activity' | 'first_purchase' | 'last_purchase' | 'spend' | 'n_classes' | 'classes_90d' | 'n_no_shows' | 'n_cancelled' | 'no_show_rate' | 'top_discipline'>;
interface Seg { id: string; name: string; channel: C.Channel; criteria: C.Criteria; why: string | null; builtIn: boolean }

const DISCS = ['Muay Thai', 'BJJ', 'MMA', 'Boxeo', 'Kickboxing'];

/** One option inside a dropdown. keep: leave the menu open (for multi-choice lists). */
function Opt({ on, onClick, children, keep }: { on: boolean; onClick: () => void; children: React.ReactNode; keep?: boolean }) {
  return <button type="button" data-keep={keep ? '' : undefined} aria-pressed={on} className={on ? 'sel' : ''} onClick={onClick}>{children}</button>;
}
/** A labelled dropdown that shows its current value on the button. */
function Pick({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return <div className="pickrow"><span className="flab">{label}</span><Menu active={!!value} label={<>{value || '—'} ▾</>}>{children}</Menu></div>;
}

export function SegmentBuilder({ contacts, segments, lang, canSave }: { contacts: SlimContact[]; segments: Seg[]; lang: Lang; canSave: boolean }) {
  const F = fmtr(lang);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [selId, setSelId] = useState(segments[0]?.id ?? 'new');
  const base = segments.find(s => s.id === selId);
  const [draft, setDraft] = useState<Seg>(() => structuredClone(base ?? { id: 'new', name: F.L('New segment', 'Nuevo segmento'), channel: 'email', criteria: {}, why: null, builtIn: false }));
  const pick = (id: string) => {
    setSelId(id);
    const s = segments.find(x => x.id === id);
    setDraft(structuredClone(s ?? { id: 'new', name: F.L('New segment', 'Nuevo segmento'), channel: 'email', criteria: {}, why: null, builtIn: false }));
  };
  const k = draft.criteria;
  const setK = (patch: Partial<C.Criteria>) => {
    const next = { ...k, ...patch };
    for (const key of Object.keys(next) as (keyof C.Criteria)[]) {
      const v = next[key];
      if (v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length) || (typeof v === 'object' && v && !Array.isArray(v) && Object.values(v).every(x => x == null))) delete next[key];
    }
    setDraft({ ...draft, criteria: next });
  };
  const range = (key: 'days_since_activity' | 'purchases' | 'days_since_first_purchase', sub: 'min' | 'max') => (
    <input type="number" inputMode="numeric" placeholder={sub} value={k[key]?.[sub] ?? ''}
      onChange={e => setK({ [key]: { ...k[key], [sub]: e.target.value === '' ? null : +e.target.value } })} />
  );

  const r = useMemo(() => C.evaluate(contacts as unknown as Contact[], { ...k, channel: draft.channel }), [contacts, k, draft.channel]);
  const csv = useMemo(() => C.exportCSV(r.audience, r.channel, draft.name), [r, draft.name]);
  const lines = useMemo(() => parseCSV(csv), [csv]);
  const wpc = (n: number) => Math.max(0.5, (n * 100) / r.base);
  const lcs = Object.entries(F.LC());
  const toggleLc = (v: string) => { const cur = k.lifecycle || []; setK({ lifecycle: (cur.includes(v as never) ? cur.filter(x => x !== v) : [...cur, v]) as C.Criteria['lifecycle'] }); };
  const slug = (draft.name.split(':')[0] || 'segment').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');

  let extra: string | null = null;
  if (k.trained && k.not_trained) {
    const A = contacts.filter(c => c.disciplines.includes(k.trained!) && c.n_purchases > 0);
    const both = A.filter(c => c.disciplines.includes(k.not_trained!));
    extra = F.L(`Of ${F.n(A.length)} paying ${k.trained} members, ${F.n(both.length)} (${F.pct(both.length, A.length)}) also train ${k.not_trained}.`, `De ${F.n(A.length)} socios de pago de ${k.trained}, ${F.n(both.length)} (${F.pct(both.length, A.length)}) también entrenan ${k.not_trained}.`);
  }

  return (
    <>
      <h2>{F.L('Segments', 'Segmentos')}</h2>
      <p className="note">{F.L("A saved rule, recounted with today's data each time. Only adults with consent on the channel are included.", 'Una regla guardada que se recalcula con los datos de hoy. Solo entran adultos con consentimiento en el canal.')}</p>
      <div className="toolbar">
        <Menu label={<>{F.L('Segment', 'Segmento')}: <b>{selId === 'new' ? F.L('New segment', 'Nuevo segmento') : (base?.name.split(':')[0] ?? '')}</b> ▾</>}>
          {segments.map(s => <Opt key={s.id} on={s.id === selId} onClick={() => pick(s.id)}>{s.name}</Opt>)}
          <Opt on={selId === 'new'} onClick={() => pick('new')}>+ {F.L('New segment', 'Nuevo segmento')}</Opt>
        </Menu>
      </div>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card"><div className="grid" style={{ gap: 12 }}>
          <label>{F.L('Name', 'Nombre')}<input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
          {draft.why && <p className="note" style={{ margin: 0 }}>{draft.why}</p>}
          <div className="picks">
            <Pick label={F.L('Channel', 'Canal')} value={draft.channel === 'email' ? 'Email' : 'WhatsApp'}>
              <Opt on={draft.channel === 'email'} onClick={() => setDraft({ ...draft, channel: 'email' })}>Email</Opt>
              <Opt on={draft.channel === 'whatsapp'} onClick={() => setDraft({ ...draft, channel: 'whatsapp' })}>WhatsApp</Opt>
            </Pick>
            <Pick label={F.L('Stage', 'Etapa')} value={(k.lifecycle || []).map(v => F.LC()[v]).join(', ') || F.L('Any', 'Cualquiera')}>
              {lcs.map(([v, l]) => <Opt key={v} keep on={(k.lifecycle || []).includes(v as never)} onClick={() => toggleLc(v)}>{l}</Opt>)}
            </Pick>
            <Pick label={F.L('Has trained', 'Ha entrenado')} value={k.trained || F.L('Any', 'Cualquiera')}>
              <Opt on={!k.trained} onClick={() => setK({ trained: undefined })}>{F.L('Any', 'Cualquiera')}</Opt>
              {DISCS.map(d => <Opt key={d} on={k.trained === d} onClick={() => setK({ trained: d })}>{d}</Opt>)}
            </Pick>
            <Pick label={F.L('Has never trained', 'Nunca ha entrenado')} value={k.not_trained || F.L('No filter', 'Sin filtro')}>
              <Opt on={!k.not_trained} onClick={() => setK({ not_trained: undefined })}>{F.L('No filter', 'Sin filtro')}</Opt>
              {DISCS.map(d => <Opt key={d} on={k.not_trained === d} onClick={() => setK({ not_trained: d })}>{d}</Opt>)}
            </Pick>
            <Pick label={F.L('Seen in', 'Visto en')} value={k.source_has ? F.SRC()[k.source_has] : F.L('Any', 'Cualquiera')}>
              <Opt on={!k.source_has} onClick={() => setK({ source_has: undefined })}>{F.L('Any', 'Cualquiera')}</Opt>
              {Object.entries(F.SRC()).map(([v, l]) => <Opt key={v} on={k.source_has === v} onClick={() => setK({ source_has: v })}>{l}</Opt>)}
            </Pick>
          </div>
          <details className="more">
            <summary>{F.L('More conditions', 'Más condiciones')}</summary>
            <div className="grid" style={{ gap: 12, marginTop: 10 }}>
              <label className="chk"><input type="checkbox" checked={!!k.top_decile} onChange={() => setK({ top_decile: !k.top_decile })} /> {F.L('Only the top 10% by value', 'Solo el 10% de más valor')}</label>
              <label className="chk"><input type="checkbox" checked={!!k.exclude_in_review} onChange={() => setK({ exclude_in_review: !k.exclude_in_review })} /> {F.L('Skip contacts waiting for match review', 'Excluir pendientes de revisión')}</label>
              <div className="ranges">
                <div><span className="flab">{F.L('Days since last activity', 'Días sin actividad')}</span><span className="mm">{range('days_since_activity', 'min')}<i>–</i>{range('days_since_activity', 'max')}</span></div>
                <div><span className="flab">{F.L('Payments', 'Pagos')}</span><span className="mm">{range('purchases', 'min')}<i>–</i>{range('purchases', 'max')}</span></div>
                <div><span className="flab">{F.L('Days since first payment', 'Días desde el primer pago')}</span><span className="mm">{range('days_since_first_purchase', 'min')}<i>–</i>{range('days_since_first_purchase', 'max')}</span></div>
                <div><span className="flab">{F.L('Spend last 12 months, from (€)', 'Gasto 12 meses, desde (€)')}</span><span className="mm"><input type="number" placeholder="min" value={k.spend_12m_min ?? ''} onChange={e => setK({ spend_12m_min: e.target.value === '' ? undefined : +e.target.value })} /></span></div>
              </div>
            </div>
          </details>
          <div className="row">
            {canSave && <button className="pri" type="button" disabled={pending} onClick={() => start(async () => {
              const res = await saveSegment({ id: draft.builtIn ? null : draft.id, name: draft.name, channel: draft.channel, criteria: k });
              toast(res.msg);
              if (res.ok) { router.refresh(); setSelId(String(res.data)); setDraft({ ...draft, id: String(res.data), builtIn: false, why: null }); }
            })}>{F.L('Save rule', 'Guardar regla')}</button>}
            <Menu label={<>{F.L('Export audience', 'Exportar audiencia')} ▾</>}>
              <button type="button" onClick={() => saveText(`${slug}-${AS_OF}.csv`, csv)}>{F.L('CSV file', 'Archivo CSV')}</button>
              <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(csv.replace(/,/g, '\t')); toast(F.L('Copied. Paste into cell A1 of a Google Sheet.', 'Copiado. Pégalo en la celda A1 de una hoja de Google.')); } catch { toast(F.L('Copy is blocked here: use the CSV file.', 'Copiar está bloqueado aquí: usa el archivo CSV.')); } }}>{F.L('Copy for Google Sheets', 'Copiar para Google Sheets')}</button>
            </Menu>
            {canSave && !draft.builtIn && draft.id.startsWith('u-') && <button type="button" onClick={() => start(async () => { const res = await deleteSegment(draft.id); toast(res.msg); router.refresh(); pick(segments[0].id); })}>{F.L('Delete', 'Borrar')}</button>}
          </div>
          <details><summary>{F.L('Stored rule (segment.criteria)', 'Regla guardada (segment.criteria)')}</summary><pre>{JSON.stringify({ name: draft.name, channel: draft.channel, criteria: k }, null, 2)}</pre></details>
        </div></div>
        <div>
          <div className="card">
            <h3>{F.L('Live count', 'Recuento en vivo')}</h3>
            <div className="funnel">
              <div><span>{F.L('Active contacts', 'Contactos activos')}</span><span className="f" style={{ width: '100%' }} /><b>{F.n(r.base)}</b></div>
              <div><span>{F.L('Match the rule', 'Cumplen la regla')}</span><span className="f" style={{ width: wpc(r.rule) + '%' }} /><b>{F.n(r.rule)}</b></div>
              <div><span>{F.L('Consented, reachable, adult', 'Con consentimiento, contactables, adultos')}</span><span className="f m" style={{ width: wpc(r.audience.length) + '%' }} /><b>{F.n(r.audience.length)}</b></div>
            </div>
            <p className="note">{F.L(
              `Audience ${F.n(r.audience.length)} = ${F.pct(r.audience.length, r.base)} of the base, ${F.pct(r.audience.length, r.rule)} of those matching. Consent and age removed ${F.n(r.removed_by_consent)}${r.removed_minors ? ` (${r.removed_minors} minors)` : ''}.`,
              `Audiencia ${F.n(r.audience.length)} = ${F.pct(r.audience.length, r.base)} de la base, ${F.pct(r.audience.length, r.rule)} de quienes cumplen la regla. El consentimiento y la edad excluyen a ${F.n(r.removed_by_consent)}${r.removed_minors ? ` (${r.removed_minors} menores)` : ''}.`)}</p>
            {extra && <p className="note">{extra}</p>}
          </div>
          <h3 style={{ marginTop: 16 }}>{F.L('Export preview', 'Vista previa')} <span className="muted" style={{ fontWeight: 400 }}>· {F.n(lines.length)} {F.L('rows, same as the live count', 'filas, igual que el recuento')}</span></h3>
          <div className="scroll"><table>
            <thead><tr>{['contact_id', 'first_name', r.channel === 'email' ? 'email' : 'phone_e164', 'segment'].map(h => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {lines.slice(0, 8).map((l, i) => <tr key={i}>{Object.values(l).map((x, j) => <td key={j}>{x}</td>)}</tr>)}
              {!lines.length && <tr><td colSpan={4} className="muted">{F.L('Nobody qualifies right now.', 'Nadie cumple la regla ahora mismo.')}</td></tr>}
            </tbody>
          </table></div>
          <p className="note">{F.L('Exported: contact id, first name, the one address for the channel, segment name. Nothing else leaves the CRM.', 'Se exporta: id, nombre de pila, la dirección del canal y el segmento. Nada más sale del CRM.')}</p>
        </div>
      </div>
    </>
  );
}
