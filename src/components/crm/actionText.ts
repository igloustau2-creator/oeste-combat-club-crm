import type { StaffAction } from '@/lib/server/world';
import type { Fmt } from '@/lib/crm/format';

export const UNDOABLE = new Set(['approve', 'reject', 'unmerge']);

export function actionText(a: StaffAction, F: Fmt): string {
  const d = a.detail as Record<string, unknown>;
  switch (a.kind) {
    case 'approve': return F.L(`review #${a.target_id} marked same person (merged)`, `revisión #${a.target_id} marcada como misma persona (fusionada)`);
    case 'reject': return F.L(`review #${a.target_id} marked different people`, `revisión #${a.target_id} marcada como personas distintas`);
    case 'unmerge': return F.L(`merge #${a.target_id} reversed`, `fusión #${a.target_id} deshecha`);
    case 'ingest': return F.L(`December batch imported (${d.rows} rows)`, `Lote de diciembre importado (${d.rows} filas)`);
    case 'rerun': return F.L('Matching run again', 'Emparejamiento ejecutado de nuevo');
    case 'lead': return F.L(`Website booking ${d.lead_id} (${d.name})`, `Reserva web ${d.lead_id} (${d.name})`);
    case 'reset': return F.L('Restored the initial load', 'Carga inicial restaurada');
    default: return a.kind;
  }
}
