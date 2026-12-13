import Link from 'next/link';
import { Menu } from './client';

/**
 * One filter as a dropdown: the button shows the current choice, the options appear on click.
 * Each option is a link that sets one query parameter, so a filtered view is a shareable URL.
 */
export function FilterMenu({ base, params, name, label, options, value }: { base: string; params: Record<string, string>; name: string; label: string; options: [string, string][]; value: string }) {
  const href = (v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(name, v); else p.delete(name);
    p.delete('page');
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const cur = options.find(o => o[0] === value);
  return (
    <Menu active={!!value} label={<>{label}{value && cur ? <>: <b>{cur[1]}</b></> : ''} ▾</>}>
      {options.map(([v, l]) => (
        <Link key={v} href={href(v)} scroll={false} aria-current={value === v ? 'true' : undefined}>{l}</Link>
      ))}
    </Menu>
  );
}
