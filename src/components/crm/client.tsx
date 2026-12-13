'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { Result } from '@/app/actions';
import { setLang, signOut } from '@/app/actions';
import type { Lang } from '@/lib/roles';

export function toast(msg: string) { window.dispatchEvent(new CustomEvent('occ-toast', { detail: msg })); }

export function Toast() {
  const [msg, setMsg] = useState('');
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const on = (e: Event) => { setMsg((e as CustomEvent).detail); clearTimeout(t.current); t.current = setTimeout(() => setMsg(''), 3600); };
    window.addEventListener('occ-toast', on);
    return () => window.removeEventListener('occ-toast', on);
  }, []);
  return <div className="toast" role="status" style={{ display: msg ? 'block' : 'none' }}>{msg}</div>;
}

/** A button that runs one server action, shows its message and refreshes the data on screen. */
export function ActionButton({ action, label, className, title }: { action: () => Promise<Result>; label: string; className?: string; title?: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button type="button" className={className} title={title} disabled={pending}
      onClick={() => start(async () => { const r = await action(); toast(r.msg); router.refresh(); })}>
      {pending ? '…' : label}
    </button>
  );
}

export function LangBar({ lang }: { lang: Lang }) {
  const [, start] = useTransition();
  const router = useRouter();
  const pick = (l: Lang) => { if (l !== lang) start(async () => { await setLang(l); router.refresh(); }); };
  return (
    <div className="seg" role="group" aria-label={lang === 'es' ? 'Idioma' : 'Language'}>
      <button type="button" aria-pressed={lang === 'en'} onClick={() => pick('en')}>English</button>
      <button type="button" aria-pressed={lang === 'es'} onClick={() => pick('es')}>Español</button>
    </div>
  );
}

export function SignOut({ label }: { label: string }) {
  const router = useRouter();
  return <button type="button" onClick={async () => { await signOut(); router.push('/'); router.refresh(); }}>{label}</button>;
}

/** Search box that updates the URL as you type, so the server filters and the list stays shareable. */
export function SearchBox({ label, initial }: { label: string; initial: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [v, setV] = useState(initial);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (
    <label className="search">
      <input type="search" placeholder={label} aria-label={label} value={v} onChange={e => {
        const q = e.target.value; setV(q); clearTimeout(t.current);
        t.current = setTimeout(() => { const p = new URLSearchParams(sp.toString()); if (q) p.set('q', q); else p.delete('q'); p.delete('page'); router.replace(`${path}?${p}`, { scroll: false }); }, 250);
      }} />
    </label>
  );
}

/** Mobile tables: each cell gets its column name as a label (CSS shows it on narrow screens). */
export function StackLabels() {
  const path = usePathname();
  const sp = useSearchParams();
  useEffect(() => {
    const label = () => document.querySelectorAll<HTMLTableCellElement>('.stack td:not([data-l])').forEach(c => {
      let i = 0, p: Element | null = c;
      while ((p = p.previousElementSibling)) i += (p as HTMLTableCellElement).colSpan;
      c.dataset.l = c.closest('table')?.rows[0]?.cells[i]?.textContent || '';
    });
    label();
    const mo = new MutationObserver(label);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [path, sp]);
  return null;
}

// SheetJS (0.18.5, write-only use) is vendored in public/vendor and loaded on first download only.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type XLSX = any;
export async function loadXLSX(): Promise<XLSX> {
  const w = window as unknown as { XLSX?: XLSX };
  if (!w.XLSX) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = '/vendor/xlsx.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
  return w.XLSX;
}

/** Save text as a file in the browser. */
export function saveText(filename: string, text: string, type = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** A small dropdown: a button that opens a panel. Closes on a click outside, on Escape, or after a choice. */
export function Menu({ label, children, right, active }: { label: React.ReactNode; children: React.ReactNode; right?: boolean; active?: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const d = ref.current;
      if (!d?.open) return;
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !d.contains(e.target as Node)) d.open = false;
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', close); };
  }, []);
  return (
    <details ref={ref} className={`menu${right ? ' right' : ''}${active ? ' on' : ''}`}>
      <summary>{label}</summary>
      <div className="pop" onClick={e => { if ((e.target as Element).closest('a,button:not([data-keep])')) ref.current!.open = false; }}>{children}</div>
    </details>
  );
}

/** A page can hand the download menu a full list (e.g. every filtered contact, not only the 25 on screen). */
type PageRows = { rows: Record<string, unknown>[]; sheet: string; filename: string };
const W = () => window as unknown as { __occRows?: PageRows };
export function PageRows(props: PageRows) {
  useEffect(() => { W().__occRows = props; return () => { if (W().__occRows === props) W().__occRows = undefined; }; }, [props]);
  return null;
}

/** The one download control: this page as Excel, and for the manager the whole database. */
export function DownloadMenu({ label, page, db, filename, empty, busy, failed }: { label: string; page: string; db?: string; filename: string; empty: string; busy: string; failed: string }) {
  const [pending, setPending] = useState(false);
  const run = (f: () => Promise<void>) => async () => { setPending(true); try { await f(); } catch { toast(failed); } finally { setPending(false); } };
  const thisPage = run(async () => {
    const X = await loadXLSX();
    const wb = X.utils.book_new();
    const pr = W().__occRows;
    if (pr) { X.utils.book_append_sheet(wb, X.utils.json_to_sheet(pr.rows.length ? pr.rows : [{}]), pr.sheet); X.writeFile(wb, pr.filename); return; }
    const tables = [...document.querySelectorAll<HTMLTableElement>('#view table')];
    if (!tables.length) { toast(empty); return; }
    const used = new Set<string>();
    const heads = [...document.querySelectorAll('#view h2,#view h3,#view summary')];
    tables.forEach((t, i) => {
      const c = t.cloneNode(true) as HTMLTableElement;
      c.querySelectorAll('button,input,select').forEach(x => x.remove());
      const hs = heads.filter(x => x.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING);
      let name = ((hs.length ? hs[hs.length - 1].textContent!.split('·')[0] : '') || 'Table ' + (i + 1)).replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 28) || 'Table';
      while (used.has(name)) name = name.slice(0, 26) + ' ' + (i + 1);
      used.add(name);
      X.utils.book_append_sheet(wb, X.utils.table_to_sheet(c, { raw: true }), name);
    });
    X.writeFile(wb, filename);
  });
  const whole = run(async () => {
    toast(busy);
    const [res, X] = await Promise.all([fetch('/api/export/database', { cache: 'no-store' }), loadXLSX()]);
    if (!res.ok) throw new Error(String(res.status));
    const data: Record<string, Record<string, unknown>[]> = await res.json();
    const wb = X.utils.book_new();
    for (const [name, rows] of Object.entries(data)) X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows.length ? rows : [{}]), name.slice(0, 31));
    X.writeFile(wb, filename.replace('.xlsx', '-database.xlsx'));
  });
  return (
    <Menu right label={pending ? '…' : label + ' ▾'}>
      <button type="button" onClick={thisPage}>{page}</button>
      {db && <button type="button" onClick={whole}>{db}</button>}
    </Menu>
  );
}
