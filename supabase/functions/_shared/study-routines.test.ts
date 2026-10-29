import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultRoutine, nextRoutineAt, validateRoutine } from './study-routines.ts';

test('routine validates strict values and sorts weekdays without changing input', () => {
  const raw = { ...defaultRoutine(), days: [5, 1] };
  assert.deepEqual(validateRoutine(raw).days, [1, 5]);
  assert.deepEqual(raw.days, [5, 1]);
  for (const patch of [{ enabled: 'true' }, { timezone: 'Unknown/Place' }, { timezone: '+05:30' },
    { time: '24:00' }, { time: '9:00' }, { days: [] }, { days: [7] }, { days: [1.5] },
    { days: [1, 1] }, { days: ['1'] }, { kind: 'anything' }]) {
    assert.throws(() => validateRoutine({ ...raw, ...patch }));
  }
  assert.throws(() => validateRoutine(null));
});

test('uses local weekdays and half-hour timezone offsets, skipping past slots', () => {
  const routine = { ...defaultRoutine('Asia/Kolkata'), days: [1], time: '09:00' };
  assert.equal(nextRoutineAt(routine, new Date('2026-10-25T23:59:00Z')), '2026-10-26T03:30:00.000Z');
  assert.equal(nextRoutineAt(routine, new Date('2026-10-26T03:30:00Z')), '2026-11-02T03:30:00.000Z');
  assert.equal(nextRoutineAt({ ...routine, enabled: false }, new Date()), null);
});

test('uses timezone DST offset and skips nonexistent spring-forward time', () => {
  const routine = { ...defaultRoutine('America/New_York'), days: [0], time: '02:30' };
  assert.equal(nextRoutineAt(routine, new Date('2026-03-07T12:00:00Z')), '2026-03-15T06:30:00.000Z');
  assert.equal(nextRoutineAt({ ...routine, time: '09:00' }, new Date('2026-03-07T12:00:00Z')), '2026-03-08T13:00:00.000Z');
});

test('fall-back chooses earliest future matching instant and midnight stays on the right day', () => {
  assert.equal(nextRoutineAt({ ...defaultRoutine('America/New_York'), days: [0], time: '01:30' },
    new Date('2026-11-01T04:00:00Z')), '2026-11-01T05:30:00.000Z');
  assert.equal(nextRoutineAt({ ...defaultRoutine('Pacific/Auckland'), days: [1], time: '00:00' },
    new Date('2026-10-25T10:00:00Z')), '2026-10-25T11:00:00.000Z');
});
