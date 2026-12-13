'use client';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import * as C from '@/lib/core/segments';
import { parseCSV, AS_OF } from '@/lib/core/normalise';
import type { Contact } from '@/lib/core/build';
import { fmtr } from '@/lib/crm/format';
import type { Lang } from '@/lib/roles';
import { deleteSegment, saveSegment } from '@/app/actions';
import { saveText, toast } from './client';

export type SlimContact = Omit<Contact, 'interactions' | 'rows' | 'emails' | 'phone' | 'city' | 'name_key' | 'n_rows' | 'created_pass' | 'first_seen' | 'last_activity' | 'first_purchase' | 'last_purchase' | 'spend' | 'n_classes' | 'classes_90d' | 'n_no_shows' | 'n_cancelled' | 'no_show_rate' | 'top_discipline'>;
interface Seg { id: string; name: string; channel: C.Channel; criteria: C.Criteria; why: string | null; builtIn: boolean }

const DISCS = ['Muay Thai', 'BJJ', 'MMA', 'Boxeo', 'Kickboxing'];

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick}>{children}</button>;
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
      <p>{F.L("A segment is a saved rule, not a list: reopening it recounts it with today's data. Consent for the chosen channel is applied to every audience and cannot be switched off. Minors never enter an audience.", 'Un segmento es una regla guardada, no una lista: al reabrirlo se recalcula con los datos de hoy. El consentimiento del canal elegido se aplica a toda audiencia y no se puede desactivar. Los menores nunca entran.')}</p>
      <div className="tabs2">
        {segments.map(s => <button key={s.id} type="button" aria-pressed={s.id === selId} onClick={() => pick(s.id)}>{s.name.split(':')[0]}</button>)}
        <button type="button" aria-pressed={selId === 'new'} onClick={() => pick('new')}>{F.L('New segment', 'Nuevo segmento')}</button>
      </div>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card"><div className="grid" style={{ gap: 12 }}>
          <label>{F.L('Name', 'Nombre')}<input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
          {draft.why && <p className="note" style={{ margin: 0 }}>{draft.why}</p>}
          <div className="frow"><span className="flab">{F.L('Channel', 'Canal')}</span><div className="chips">
            <Chip on={draft.channel === 'email'} onClick={() => setDraft({ ...draft, channel: 'email' })}>Email</Chip>
            <Chip on={draft.channel === 'whatsapp'} onClick={() => setDraft({ ...draft, channel: 'whatsapp' })}>WhatsApp</Chip>
          </div></div>
          <div className="frow"><span className="flab">{F.L('Lifecycle', 'Etapa')}</span><div className="chips">{lcs.map(([v, l]) => <Chip key={v} on={(k.lifecycle || []).includes(v as never)} onClick={() => toggleLc(v)}>{l}</Chip>)}</div></div>
          <div className="frow"><span className="flab">{F.L('Trained', 'Ha entrenado')}</span><div className="chips">
            <Chip on={!k.trained} onClick={() => setK({ trained: undefined })}>{F.L('Any', 'Cualquiera')}</Chip>
            {DISCS.map(d => <Chip key={d} on={k.trained === d} onClick={() => setK({ trained: d })}>{d}</Chip>)}
          </div></div>
          <div className="frow"><span className="flab">{F.L('Never trained', 'Nunca ha entrenado')}</span><div className="chips">
            <Chip on={!k.not_trained} onClick={() => setK({ not_trained: undefined })}>{F.L('No filter', 'Sin filtro')}</Chip>
            {DISCS.map(d => <Chip key={d} on={k.not_trained === d} onClick={() => setK({ not_trained: d })}>{d}</Chip>)}
          </div></div>
          <div className="frow"><span className="flab">{F.L('Seen in', 'Visto en')}</span><div className="chips">
            <Chip on={!k.source_has} onClick={() => setK({ source_has: undefined })}>{F.L('Any', 'Cualquiera')}</Chip>
            {Object.entries(F.SRC()).map(([v, l]) => <Chip key={v} on={k.source_has === v} onClick={() => setK({ source_has: v })}>{l}</Chip>)}
          </div></div>
          <div className="frow"><span className="flab">{F.L('Also', 'Además')}</span><div className="chips">
            <Chip on={!!k.top_decile} onClick={() => setK({ top_decile: !k.top_decile })}>{F.L('Top 10% by value', '10% de más valor')}</Chip>
            <Chip on={!!k.exclude_in_review} onClick={() => setK({ exclude_in_review: !k.exclude_in_review })}>{F.L('Skip contacts in match review', 'Excluir pendientes de revisión')}</Chip>
          </div></div>
          <div className="ranges">
            <div><span className="flab">{F.L('Days since last activity', 'Días sin actividad')}</span><span className="mm">{range('days_since_activity', 'min')}<i>–</i>{range('days_since_activity', 'max')}</span></div>
            <div><span className="flab">{F.L('Payments', 'Pagos')}</span><span className="mm">{range('purchases', 'min')}<i>–</i>{range('purchases', 'max')}</span></div>
            <div><span className="flab">{F.L('Days since first payment', 'Días desde el primer pago')}</span><span className="mm">{range('days_since_first_purchase', 'min')}<i>–</i>{range('days_since_first_purchase', 'max')}</span></div>
            <div><span className="flab">{F.L('Spend last 12 months, from (€)', 'Gasto 12 meses, desde (€)')}</span><span className="mm"><input type="number" placeholder="min" value={k.spend_12m_min ?? ''} onChange={e => setK({ spend_12m_min: e.target.value === '' ? undefined : +e.target.value })} /></span></div>
          </div>
          <div className="row">
            {canSave && <button className="pri" type="button" disabled={pending} onClick={() => start(async () => {
              const res = await saveSegment({ id: draft.builtIn ? null : draft.id, name: draft.name, channel: draft.channel, criteria: k });
              toast(res.msg);
              if (res.ok) { router.refresh(); setSelId(String(res.data)); setDraft({ ...draft, id: String(res.data), builtIn: false, why: null }); }
            })}>{F.L('Save rule', 'Guardar regla')}</button>}
            <button type="button" onClick={() => saveText(`${slug}-${AS_OF}.csv`, csv)}>{F.L('Export CSV', 'Exportar CSV')}</button>
            <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(csv.replace(/,/g, '\t')); toast(F.L('Copied. Paste into cell A1 of a Google Sheet.', 'Copiado. Pégalo en la celda A1 de una hoja de Google.')); } catch { toast(F.L('Copy is blocked here: use Export CSV.', 'Copiar está bloqueado aquí: usa Exportar CSV.')); } }}>{F.L('Copy for Google Sheets', 'Copiar para Google Sheets')}</button>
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
