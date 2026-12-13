import Link from 'next/link';

/** Clickable filter bar. Each chip is a link that sets one query parameter, so filters are shareable URLs. */
export function Chips({ base, params, name, options, value }: { base: string; params: Record<string, string>; name: string; options: [string, string][]; value: string }) {
  const href = (v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(name, v); else p.delete(name);
    p.delete('page');
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  return (
    <div className="chips" role="group">
      {options.map(([v, l]) => (
        <Link key={v} href={href(v)} scroll={false} role="button" aria-pressed={value === v} className="chip">{l}</Link>
      ))}
    </div>
  );
}
