import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { authDestination } from '../../lib/authDestination';
import { encodeVoiceWav } from '../agent/voiceAudio';
import { buildLectureRoadmap, buildRevisionSprint, parseTopics } from './lecturePlan';

test('returns students to the lecture notebook after sign-in', () => {
  assert.equal(authDestination('/lecture-notebook'), '/lecture-notebook');
  assert.equal(authDestination('//example.com/lecture-notebook'), '/');
});

test('keeps the first topic spelling and links every relevant lecture in order', () => {
  const first = { id: 'first', topics: ['Cell  membrane', 'Transport', 'transport'] };
  const second = { id: 'second', topics: [' cell membrane ', 'Osmosis'] };
  assert.deepEqual(parseTopics(' Cell  membrane \r\n\nCELl membrane\nOsmosis'), ['Cell membrane', 'Osmosis']);
  assert.deepEqual(buildLectureRoadmap([first, second]), [
    { title: 'Cell membrane', lessons: [first, second] },
    { title: 'Transport', lessons: [first] },
    { title: 'Osmosis', lessons: [second] },
  ]);
});

test('fits the saved exam scope and minutes into the days before the exam', () => {
  const plan = buildRevisionSprint({
    sprint_start_on: '2026-12-01', exam_on: '2026-12-04', daily_minutes: 22,
    exam_topics: ['Transport', 'Osmosis', 'transport'],
  });
  assert.deepEqual(plan.days.map(day => [day.date, day.minutes]), [
    ['2026-12-01', 22], ['2026-12-02', 22], ['2026-12-03', 16],
  ]);
  const tasks = plan.days.flatMap(day => day.tasks);
  assert.deepEqual([...new Set(tasks.map(task => task.topic))], ['Transport', 'Osmosis']);
  assert.ok(tasks.some(task => task.activity === 'Practice'));
  assert.deepEqual(plan.unscheduled, []);
});

test('reports topics that cannot fit and excludes the exam date', () => {
  const settings = {
    sprint_start_on: '2026-12-03', exam_on: '2026-12-04', daily_minutes: 5,
    exam_topics: ['A', 'B', 'C', 'D', 'E', 'F'],
  };
  const plan = buildRevisionSprint(settings);
  assert.deepEqual(plan.days.map(day => [day.date, day.minutes]), [['2026-12-03', 5]]);
  assert.deepEqual(plan.unscheduled, ['F']);
  assert.deepEqual(buildRevisionSprint({ ...settings, exam_on: settings.sprint_start_on }),
    { days: [], unscheduled: settings.exam_topics });
});

test('flushes the last recording samples in order and fits the voice endpoint byte limit', () => {
  const messages: (Float32Array | null)[] = [];
  const port = {
    onmessage: () => {},
    postMessage: (message: Float32Array | null) => messages.push(message),
  };
  const source = readFileSync(new URL('./lectureCapture.worklet.js', import.meta.url), 'utf8');
  class AudioWorkletProcessor { port = port; }
  type Processor = { process(inputs: Float32Array[][]): boolean };
  let Processor: (new () => Processor) | undefined;
  runInNewContext(source, {
    Float32Array, sampleRate: 16000, AudioWorkletProcessor,
    registerProcessor: (_name: string, constructor: new () => Processor) => { Processor = constructor; },
  });
  assert.ok(Processor);
  const recorder = new Processor();
  const full = new Float32Array(16000 * 24 - 1).fill(0.5);
  recorder.process([[full]]);
  recorder.process([[Float32Array.from([0.25, 0.75])]]);
  port.onmessage();
  assert.equal(messages.length, 3);
  assert.equal(messages[0]?.length, 16000 * 24);
  assert.equal(messages[0]?.[16000 * 24 - 1], 0.25);
  assert.deepEqual(messages[1], Float32Array.from([0.75]));
  assert.equal(messages[2], null);
  assert.equal(recorder.process([]), false);
  assert.ok(encodeVoiceWav([messages[0]!]).byteLength < 1_000_000);
});
