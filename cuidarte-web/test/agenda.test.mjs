import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaReducer, agendaSelection, categories, dayLabel, monthGrid, requestSequence, servicesByDate, shiftDay, shiftMonth } from '../lib/agenda.mjs';
import { coincideEstadoCobertura } from '../lib/coberturas.mjs';
import { coveragePriority } from '../lib/coberturas.mjs';
import { sortAdminRows } from '../lib/adminTable.mjs';

const nursing = { _id: 'a', nombre: 'Enfermería', color: '#14b8a6' };
const assistance = { _id: 'b', nombre: 'Acompañamiento', color: '#2563eb' };
const rows = [
  { _id: '1', tipoServicio: nursing, estado: 'activo', horaInicio: '08:00', cobertura: { estado: 'parcial' } },
  { _id: '2', tipoServicio: assistance, estado: 'pausado', horaInicio: '08:00', cobertura: { estado: 'impago' } },
  { _id: '3', tipoServicio: nursing, estado: 'activo', horaInicio: '10:00', cobertura: { estado: 'pago' } },
  { _id: '4', tipoServicio: assistance, estado: 'finalizado', horaInicio: '12:00' },
  { _id: '5', tipoServicio: nursing, estado: 'cancelado', horaInicio: '17:00' },
];
const period = { servicios: rows, dias: { '2026-12-08': ['1', '2', '3'], '2026-12-16': ['4'], '2026-12-22': ['2', '5'] } };

test('CAM-003: period survives consecutive category and day details, view changes, month changes and explicit filters', () => {
  let state = agendaSelection('2026-12-14');
  const act = (action) => { state = agendaReducer(state, action); };
  const day = (date = state.date, filters = state) => servicesByDate(period, date, filters).map((row) => row._id);
  assert.deepEqual(categories(servicesByDate(period, '2026-12-08')).map(({ _id, count }) => [_id, count]), [['b', 1], ['a', 2]]);
  for (const [type, expected] of [['a', ['1', '3']], ['b', ['2']], ['a', ['1', '3']]]) {
    act({ type: 'detail', date: '2026-12-08', tipo: type });
    assert.equal(state.view, 'mes');
    assert.deepEqual(day(state.panel.date, { tipo: state.panel.tipo }), expected);
    act({ type: 'close' });
    assert.equal(state.date, '2026-12-08');
    assert.equal(state.panel, null);
    assert.deepEqual(day(), ['1', '2', '3']);
    assert.deepEqual(day('2026-12-16'), ['4']);
    assert.deepEqual(day('2026-12-22'), ['2', '5']);
  }
  act({ type: 'detail', date: '2026-12-16' });
  assert.deepEqual(day(), ['4']);
  act({ type: 'close' }); act({ type: 'view', view: 'dia' });
  act({ type: 'date', date: '2026-12-08' });
  assert.equal(state.view, 'dia'); assert.deepEqual(day(), ['1', '2', '3']);
  act({ type: 'view', view: 'mes' }); assert.deepEqual(day(), ['1', '2', '3']);
  act({ type: 'date', date: shiftMonth(state.date, 1) }); assert.equal(state.month, '2027-01');
  act({ type: 'date', date: shiftMonth(state.date, -1) }); assert.equal(state.month, '2026-12'); assert.deepEqual(day(), ['1', '2', '3']);
  act({ type: 'filter', filter: 'estado', value: 'activo' }); assert.deepEqual(day(), ['1', '3']);
  act({ type: 'detail', date: '2026-12-08' }); act({ type: 'close' }); assert.equal(state.estado, 'activo');
  act({ type: 'filter', filter: 'estado', value: '' }); assert.deepEqual(day(), ['1', '2', '3']);
  act({ type: 'detail', date: '2026-11-30' }); act({ type: 'close' }); assert.equal(state.month, '2026-12');
});

test('CAM-003: ignoring slow or canceled requests and recovering after failure retains current month', async () => {
  const sequence = requestSequence();
  let visible;
  let release;
  const delayed = new Promise((resolve) => { release = resolve; });
  const first = sequence.begin();
  const stale = delayed.then((data) => { if (first.isCurrent()) visible = data; });
  const latest = sequence.begin();
  assert.ok(first.signal.aborted);
  if (latest.isCurrent()) visible = period;
  release({ servicios: [rows[0]], dias: { '2026-12-08': ['1'] } });
  await stale;
  assert.equal(visible.servicios.length, 5);
  const failure = sequence.begin();
  assert.ok(failure.isCurrent()); // hook retains visible current data on error
  const retry = sequence.begin();
  assert.ok(!failure.isCurrent());
  const changed = { ...period, dias: { ...period.dias, '2026-12-08': ['1', '2'], '2026-12-09': ['3'] } };
  if (retry.isCurrent()) visible = changed;
  assert.equal(servicesByDate(visible, '2026-12-08').length, 2);
  assert.equal(servicesByDate(visible, '2026-12-09').length, 1);
  assert.equal(servicesByDate(visible, '2026-12-22').length, 2);
  sequence.cancel(); assert.ok(!retry.isCurrent());
});

test('civil Argentina dates and month grids do not depend on local UTC offset', () => {
  assert.equal(shiftMonth('2024-01-31', 1), '2024-02-29');
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  const grid = monthGrid('2026-12');
  assert.equal(grid.start, '2026-11-30'); assert.equal(grid.end, '2027-01-03'); assert.equal(grid.days.length, 35);
  assert.match(dayLabel('2026-12-01'), /^Martes,? 1 de diciembre/);
});

test('financial priority filters use disjoint and exact states', () => {
  const today = '2026-12-14';
  const sample = [{ estado: 'impago', vencimiento: '2026-12-13' }, { estado: 'parcial', vencimiento: '2026-12-01' }, { estado: 'parcial', vencimiento: today }, { estado: 'impago' }, { estado: 'pago', vencimiento: '2026-12-01' }];
  const matching = (filter) => sample.filter((item) => coincideEstadoCobertura(item, filter, today)).length;
  assert.equal(matching('vencidas'), 2); assert.equal(matching('impago-no-vencido'), 1); assert.equal(matching('parcial-no-vencido'), 1); assert.equal(matching('por-cobrar'), 4);
});

test('CAM-007 sorting ascending and descending preserves overdue, pending, partial and paid groups', () => {
  const today = '2026-12-14';
  const rows = [
    { id: 'paid', estado: 'pago', client: 'Ana' },
    { id: 'partial', estado: 'parcial', client: 'Alba' },
    { id: 'due-b', estado: 'parcial', vencimiento: '2026-12-01', client: 'Zoe' },
    { id: 'pending', estado: 'impago', client: 'Ana' },
    { id: 'due-a', estado: 'impago', vencimiento: '2026-12-01', client: 'Álvaro' },
  ];
  const options = { client: { label: 'Cliente', value: (row) => row.client } };
  const sort = (order) => sortAdminRows(rows, (row) => coveragePriority(row, today), order, options).map((row) => row.id);
  assert.deepEqual(sort('client:asc'), ['due-a', 'due-b', 'pending', 'partial', 'paid']);
  assert.deepEqual(sort('client:desc'), ['due-b', 'due-a', 'pending', 'partial', 'paid']);
  assert.equal(rows[0].id, 'paid');
  rows[3] = { ...rows[3], estado: 'pago' };
  assert.deepEqual(sort('prioridad'), ['due-b', 'due-a', 'partial', 'paid', 'pending']);
});
