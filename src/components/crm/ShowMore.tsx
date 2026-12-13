'use client';
import { useState } from 'react';

/** Shows the first N rows of the table inside, with a toggle for the rest. */
export function ShowMore({ total, first, more, less, children }: { total: number; first: number; more: string; less: string; children: React.ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <div className={`scroll ${all ? '' : 'clip-' + first}`} data-first={first}>{children}</div>
      {total > first && <button type="button" style={{ marginTop: 8 }} onClick={() => setAll(!all)}>{all ? less : more}</button>}
    </>
  );
}
