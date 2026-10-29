import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTabSelectionQueue } from './tabSelectionQueue';

test('rapid switches stay responsive and only save the latest queued selection', async () => {
  let release!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  const saved: (string | null)[] = [];
  const queue = createTabSelectionQueue(async id => {
    saved.push(id);
    if (saved.length === 1) await delayed;
  }, () => assert.fail('save should succeed'));
  queue.select('research');
  queue.select('progress');
  queue.select(null);
  assert.deepEqual(saved, ['research']);
  assert.equal(queue.pending, true);
  let flushed = false;
  const flush = queue.flush().then(() => { flushed = true; });
  await Promise.resolve();
  assert.equal(flushed, false);
  release();
  await flush;
  assert.deepEqual(saved, ['research', null]);
  assert.equal(queue.pending, false);
});

test('a failed superseded save cannot revert a newer tab', async () => {
  let fail!: (error: Error) => void;
  const delayed = new Promise<void>((_, reject) => { fail = reject; });
  const failures: unknown[] = [];
  const queue = createTabSelectionQueue(id => id === 'old' ? delayed : Promise.resolve(), e => failures.push(e));
  queue.select('old');
  queue.select('new');
  fail(new Error('old save failed'));
  await queue.flush();
  assert.deepEqual(failures, []);
});

test('failed selection blocks dependent actions until a successful retry', async () => {
  const failures: unknown[] = [];
  const queue = createTabSelectionQueue(async id => { if (id === 'offline') throw new Error('offline'); }, e => failures.push(e));
  queue.select('offline');
  await assert.rejects(queue.flush(), /offline/);
  assert.equal(failures.length, 1);
  queue.select('retry');
  await queue.flush();
});


test('leaving the workspace discards queued selections', async () => {
  let release!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  const saved: (string | null)[] = [];
  const queue = createTabSelectionQueue(async id => { saved.push(id); await delayed; }, () => assert.fail());
  queue.select('first');
  queue.select('queued');
  queue.clearPending();
  release();
  await queue.flush();
  assert.deepEqual(saved, ['first']);
});
