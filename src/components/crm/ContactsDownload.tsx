'use client';
import { AS_OF } from '@/lib/core/normalise';
import { loadXLSX, toast } from './client';

/** The whole filtered list (not just the page on screen), with the columns the role may see. */
export function ContactsDownload({ rows, label, sheet }: { rows: Record<string, unknown>[]; label: string; sheet: string }) {
  return (
    <button type="button" onClick={async () => {
      try {
        const X = await loadXLSX();
        const wb = X.utils.book_new();
        X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows), sheet);
        X.writeFile(wb, `oeste-combat-club-contacts-${AS_OF}.xlsx`);
      } catch { toast('Error'); }
    }}>{label}</button>
  );
}
