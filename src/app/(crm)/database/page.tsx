import Link from 'next/link';
import { io } from 'next/cache';
import { crm } from '@/lib/server/crm';
import { withRetry } from '@/lib/server/db';
import { NotAllowed } from '@/components/crm/Shell';
import { FilterMenu } from '@/components/crm/Chips';
import { SearchBox } from '@/components/crm/client';

export const metadata = { title: 'Database · Oeste Combat Club CRM' };
const PER = 25;

// Every table, read straight from Postgres: the five raw sources exactly as received, then the tables
// the CRM builds from them. The name is a whitelist key, never text from the URL.
const TABLES: { t: string; en: string; es: string }[] = [
  { t: 'src_billing', en: 'Raw · billing invoices', es: 'Origen · facturas' },
  { t: 'src_web_leads', en: 'Raw · website trial form', es: 'Origen · formulario web' },
  { t: 'src_app_bookings', en: 'Raw · booking app', es: 'Origen · app de reservas' },
  { t: 'src_walk_ins', en: 'Raw · walk-in sheet', es: 'Origen · hoja de visitas' },
  { t: 'src_social_dms', en: 'Raw · Instagram and Facebook', es: 'Origen · Instagram y Facebook' },
  { t: 'contact', en: 'contact', es: 'contact' },
  { t: 'contact_source_link', en: 'contact_source_link', es: 'contact_source_link' },
  { t: 'contact_identifier', en: 'contact_identifier', es: 'contact_identifier' },
  { t: 'interaction', en: 'interaction', es: 'interaction' },
  { t: 'consent_event', en: 'consent_event', es: 'consent_event' },
  { t: 'merge_log', en: 'merge_log', es: 'merge_log' },
  { t: 'review_item', en: 'review_item', es: 'review_item' },
  { t: 'resolution_run', en: 'resolution_run', es: 'resolution_run' },
  { t: 'segment', en: 'segment', es: 'segment' },
  { t: 'staff_action', en: 'staff_action', es: 'staff_action' },
];
const HIDE = new Set(['loaded_at']);

const show = (v: unknown): string =>
  v == null ? '' : v instanceof Date ? v.toISOString().replace('T', ' ').slice(0, 19)
    : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v);

export default async function Database({ searchParams }: PageProps<'/database'>) {
  const { R, F, lang, allowed } = await crm('database');
  if (!allowed) return <NotAllowed F={F} role={lang === 'es' ? R.es : R.en} />;
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const def = TABLES.find(x => x.t === get('t')) || TABLES[0];
  const t = def.t;
  const q = get('q').trim();
  const params: Record<string, string> = Object.fromEntries(Object.entries({ t: get('t'), q }).filter(([, v]) => v));

  await io();
  const { counts, total, rows, cols } = await withRetry(async sql => {
    const counts: Record<string, number> = {};
    for (const x of await sql.unsafe(TABLES.map(x => `select '${x.t}' as t, count(*)::int as n from ${x.t}`).join(' union all '))) counts[x.t as string] = x.n as number;
    const where = q ? `where ${t}::text ilike $1` : '';
    const args = q ? ['%' + q + '%'] : [];
    const [{ n }] = await sql.unsafe(`select count(*)::int as n from ${t} ${where}`, args);
    const pages = Math.max(1, Math.ceil(n / PER));
    const page = Math.min(Math.max(0, parseInt(get('page') || '1', 10) - 1 || 0), pages - 1);
    const rows = await sql.unsafe(`select * from ${t} ${where} order by 1 limit ${PER} offset ${page * PER}`, args);
    const cols = (await sql.unsafe(`select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 order by ordinal_position`, [t])).map(c => String(c.column_name)).filter(c => !HIDE.has(c));
    return { counts, total: n as number, rows: rows as unknown as Record<string, unknown>[], cols };
  }, 8000);

  const pages = Math.max(1, Math.ceil(total / PER));
  const page = Math.min(Math.max(0, parseInt(get('page') || '1', 10) - 1 || 0), pages - 1);
  const pageHref = (n: number) => `/database?${new URLSearchParams({ ...params, page: String(n + 1) })}`;
  const raw = t.startsWith('src_');

  return (
    <>
      <h2>{F.L('Database', 'Base de datos')}</h2>
      <p className="note">{raw
        ? F.L('A raw source table, exactly as the system exported it. Rows here are never edited.', 'Una tabla de origen, tal cual la exportó el sistema. Estas filas nunca se modifican.')
        : F.L('A table the CRM builds from the raw rows. contact_id is the id minted for each person.', 'Una tabla que el CRM construye a partir de las filas de origen. contact_id es el id asignado a cada persona.')}</p>
      <div className="toolbar">
        <FilterMenu base="/database" params={params} name="t" value={def.t} label={F.L('Table', 'Tabla')}
          options={TABLES.map(x => [x.t, `${lang === 'es' ? x.es : x.en} (${F.n(counts[x.t] ?? 0)})`] as [string, string])} />
        <SearchBox label={F.L('Search any value in this table', 'Buscar cualquier valor en esta tabla')} initial={q} />
        {q && <Link href={`/database${get('t') ? '?t=' + get('t') : ''}`} className="clear">{F.L('Clear', 'Quitar filtros')}</Link>}
        <span className="muted count"><code>{t}</code> · {F.n(total)} {F.L('rows', 'filas')}</span>
      </div>
      <div className="scroll">
        <table className="stack dbtable" style={{ minWidth: Math.max(cols.length * 150, 600) }}>
          <thead><tr>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>{cols.map(c => {
                const v = show(r[c]);
                const link = (c === 'contact_id' || c === 'merged_into' || c === 'survivor_id' || c === 'loser_id') && v;
                return <td key={c} title={v}>{link ? <Link href={`/contacts/${v}`}>{v}</Link> : v}</td>;
              })}</tr>
            ))}
            {!rows.length && <tr><td colSpan={Math.max(1, cols.length)} className="empty">{F.L('No rows.', 'Sin filas.')}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="pager">
        {page > 0 ? <Link href={pageHref(page - 1)} scroll={false}>← {F.L('Previous', 'Anterior')}</Link> : <span className="dis">← {F.L('Previous', 'Anterior')}</span>}
        <span className="muted">{F.L('Page', 'Página')} {page + 1} {F.L('of', 'de')} {pages}</span>
        {page < pages - 1 ? <Link href={pageHref(page + 1)} scroll={false}>{F.L('Next', 'Siguiente')} →</Link> : <span className="dis">{F.L('Next', 'Siguiente')} →</span>}
      </div>
    </>
  );
}
