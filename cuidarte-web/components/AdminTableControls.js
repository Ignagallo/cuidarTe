"use client";

import { useState } from 'react';
import { ChevronLeft, ChevronRight, ArrowDownUp } from 'lucide-react';
import Button from './Button';
import { sortAdminRows } from '@/lib/adminTable.mjs';

const pageSize = 20;

export function useAdminTable(rows, scope, config) {
  const [pageState, setPage] = useState({ scope, index: 0 });
  const [order, setOrder] = useState('prioridad');
  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const index = Math.min(last, pageState.scope === scope ? pageState.index : 0);
  const sorters = typeof config === 'function' ? { nombre: { label: 'Nombre', value: config } } : config?.sorters || {};
  const sorted = sortAdminRows(rows, config?.priority, order, sorters);
  return { items: sorted.slice(index * pageSize, (index + 1) * pageSize), index, last, total: rows.length, order,
    pageSize, sorters, sortable: Object.keys(sorters).length > 0, setIndex: (next) => setPage({ scope, index: next }),
    changeOrder: (next) => { setOrder(next); setPage({ scope, index: 0 }); } };
}

export default function AdminTableControls({ table, mode = 'both', totalCount }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700">
    {mode !== 'pagination' && table.sortable && <label className="flex items-center gap-2"><ArrowDownUp size={16} aria-hidden="true" /><span className="sr-only">Orden</span><select className="cu-control" value={table.order} onChange={(event) => table.changeOrder(event.target.value)}>
      <option value="prioridad">Prioridad operativa</option>{Object.entries(table.sorters).flatMap(([key, { label }]) => [<option key={`${key}:asc`} value={`${key}:asc`}>{label} ascendente</option>, <option key={`${key}:desc`} value={`${key}:desc`}>{label} descendente</option>])}
    </select></label>}
    {mode !== 'sort' && <span aria-live="polite">{table.total ? `${table.index * table.pageSize + 1}–${Math.min((table.index + 1) * table.pageSize, table.total)} de ${table.total}` : '0 resultados'}{totalCount != null && totalCount !== table.total ? ` · ${totalCount} registros en total` : ''}</span>}
    {mode !== 'sort' && table.last > 0 && <nav aria-label="Paginación de resultados" className="ml-auto flex flex-wrap items-center gap-2">
      <Button appearance="soft" size="sm" icon={ChevronLeft} disabled={table.index === 0} onClick={() => table.setIndex(table.index - 1)}>Anterior</Button>
      <span aria-live="polite">{table.index + 1} de {table.last + 1}</span>
      <Button appearance="soft" size="sm" icon={ChevronRight} disabled={table.index === table.last} onClick={() => table.setIndex(table.index + 1)}>Siguiente</Button>
    </nav>}
  </div>;
}
