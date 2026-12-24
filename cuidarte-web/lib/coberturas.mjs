export const filtrosCobertura = ['todos', 'impago', 'parcial', 'pago', 'vencidas', 'por-cobrar', 'impago-no-vencido', 'parcial-no-vencido'];

export function coincideEstadoCobertura(coverage, filter, today) {
  const pending = ['impago', 'parcial'].includes(coverage.estado);
  const overdue = pending && typeof coverage.vencimiento === 'string' && coverage.vencimiento < today;
  if (filter === 'vencidas') return overdue;
  if (filter === 'por-cobrar') return pending;
  if (filter === 'impago-no-vencido') return coverage.estado === 'impago' && !overdue;
  if (filter === 'parcial-no-vencido') return coverage.estado === 'parcial' && !overdue;
  return filter === 'todos' || coverage.estado === filter;
}

export function coveragePriority(coverage, today) {
  if (coincideEstadoCobertura(coverage, 'vencidas', today)) return 0;
  return { impago: 1, parcial: 2, pago: 3 }[coverage.estado] ?? 4;
}
