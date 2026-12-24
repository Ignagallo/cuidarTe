const collator = new Intl.Collator('es-AR', { sensitivity: 'base', numeric: true });

export function sortAdminRows(rows, priority, order, sorters = {}) {
  if (!priority && order === 'prioridad') return rows;
  const [key, direction] = order.split(':');
  const sort = sorters[key]?.value;
  const compare = (a, b) => typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a ?? ''), String(b ?? ''));
  return [...rows].sort((first, second) => (priority ? priority(first) - priority(second) : 0) || (sort ? compare(sort(first), sort(second)) * (direction === 'desc' ? -1 : 1) : 0));
}
