import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonthsIso, setTasksStatus, toggleTaskDone } from '../client/features/everyday/taskTypes.ts';

const now = new Date(2026, 11, 20, 9, 0); // 20 December 2026
const task = (over) => ({
  id: 'a',
  title: 'Plan the day',
  done: false,
  status: 'todo',
  priority: 'high',
  category: 'Personal',
  dueDate: '2026-12-20',
  repeat: 'none',
  notes: '',
  subtasks: [{ id: 's', text: 'step', done: true }],
  createdAt: '2026-11-01T00:00:00.000Z',
  ...over,
});
const nextDue = (over, at = now) => setTasksStatus([task(over)], ['a'], 'done', at)[0].dueDate;

test('finishing a repeating task adds the next one, after today', () => {
  const [next, finished] = toggleTaskDone([task({ repeat: 'daily' })], 'a', now);
  assert.equal(finished.done, true);
  assert.equal(finished.completedAt, now.toISOString());
  assert.deepEqual([next.done, next.status, next.dueDate], [false, 'todo', '2026-12-21']);
  assert.equal(next.subtasks[0].done, false);
  assert.notEqual(next.id, 'a');
});

test('an overdue repeating task does not come back overdue', () => {
  assert.equal(nextDue({ repeat: 'daily', dueDate: '2026-11-30' }), '2026-12-21');
  assert.equal(nextDue({ repeat: 'weekly', dueDate: '2026-11-30' }), '2026-12-21', 'still a Monday');
  assert.equal(nextDue({ repeat: 'monthly', dueDate: '2026-09-05' }), '2027-01-05');
  assert.equal(nextDue({ repeat: 'daily', dueDate: '' }), '2026-12-21');
  assert.equal(nextDue({ repeat: 'daily', dueDate: '2026-12-25' }), '2026-12-26', 'finished early');
});

test('monthly tasks never skip a short month and return to their own day', () => {
  assert.equal(addMonthsIso(1, '2027-01-31'), '2027-02-28');
  assert.equal(addMonthsIso(1, '2028-01-31'), '2028-02-29');
  assert.equal(addMonthsIso(1, '2026-12-15'), '2027-01-15');

  const january = task({ repeat: 'monthly', dueDate: '2027-01-31' });
  const february = setTasksStatus([january], ['a'], 'done', new Date(2027, 0, 31, 9))[0];
  assert.equal(february.dueDate, '2027-02-28');
  const march = setTasksStatus([february], [february.id], 'done', new Date(2027, 1, 28, 9))[0];
  assert.equal(march.dueDate, '2027-03-31');
  // Moved by the user, so the new day counts from now on
  const moved = setTasksStatus([{ ...february, dueDate: '2027-02-10' }], [february.id], 'done', new Date(2027, 1, 10, 9))[0];
  assert.equal(moved.dueDate, '2027-03-10');
});

test('unticking removes the added copy, unless it was changed', () => {
  const ticked = toggleTaskDone([task({ repeat: 'daily' })], 'a', now);
  const unticked = toggleTaskDone(ticked, 'a', now);
  assert.deepEqual(unticked.map((t) => [t.id, t.done]), [['a', false]]);

  const edited = ticked.map((t) => (t.id === 'a' ? t : { ...t, notes: 'bring the list' }));
  assert.equal(toggleTaskDone(edited, 'a', now).length, 2);
});

test('several tasks at once; finished and ordinary ones add nothing', () => {
  const list = [
    task({ id: 'a', repeat: 'daily' }),
    task({ id: 'b' }),
    task({ id: 'c', repeat: 'daily', done: true, status: 'done', completedAt: 'earlier' }),
    task({ id: 'd', repeat: 'daily' }),
  ];
  const after = setTasksStatus(list, ['a', 'b', 'c'], 'done', now);
  assert.equal(after.length, 5);
  assert.equal(after.find((t) => t.id === 'c').completedAt, 'earlier');
  assert.equal(after.find((t) => t.id === 'd').done, false);
  assert.equal(setTasksStatus(list, ['a'], 'doing', now).length, 4);
  assert.deepEqual(toggleTaskDone(list, 'missing', now), list);
});
