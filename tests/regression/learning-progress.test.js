import test from 'node:test';
import assert from 'node:assert/strict';
import { learningProgressKey, readLearningProgress, writeLearningProgress } from '../../src/lib/learningProgress.js';

const lessons = [{ title: 'Introduction' }, { title: 'Our services' }, { title: 'Next steps' }];
function memoryStorage() {
  const records = new Map();
  return { getItem: key => records.get(key) || null, setItem: (key, value) => records.set(key, value) };
}

test('saved positions belong to one employee and module', () => {
  const storage = memoryStorage();
  assert.equal(writeLearningProgress('employee-a', 'module-1', lessons, { step: 2, furthest: 3 }, storage), true);
  assert.deepEqual(readLearningProgress('employee-a', 'module-1', lessons, storage), { step: 2, furthest: 3 });
  assert.deepEqual(readLearningProgress('employee-b', 'module-1', lessons, storage), { step: 0, furthest: 0 });
  assert.deepEqual(readLearningProgress('employee-a', 'module-2', lessons, storage), { step: 0, furthest: 0 });
});

test('anonymous legacy progress is never inherited by a signed-in employee', () => {
  const storage = memoryStorage();
  storage.setItem('dti_step_progress_module-1', '3');
  assert.deepEqual(readLearningProgress('employee-a', 'module-1', lessons, storage), { step: 0, furthest: 0 });
});

test('changed or reordered lessons invalidate an outdated saved position', () => {
  const storage = memoryStorage();
  writeLearningProgress('employee-a', 'module-1', lessons, { step: 2, furthest: 2 }, storage);
  assert.deepEqual(readLearningProgress('employee-a', 'module-1', [...lessons].reverse(), storage), { step: 0, furthest: 0 });
  assert.deepEqual(readLearningProgress('employee-a', 'module-1', lessons.slice(0, 1), storage), { step: 0, furthest: 0 });
});

test('corrupt positions and unavailable browser storage do not break learning', () => {
  const storage = memoryStorage();
  storage.setItem(learningProgressKey('employee-a', 'module-1'), '{invalid');
  assert.deepEqual(readLearningProgress('employee-a', 'module-1', lessons, storage), { step: 0, furthest: 0 });
  const blocked = { getItem() { throw new Error('Storage blocked'); }, setItem() { throw new Error('Quota exceeded'); } };
  assert.equal(writeLearningProgress('employee-a', 'module-1', lessons, { step: 1, furthest: 1 }, blocked), false);
  assert.deepEqual(readLearningProgress('employee-a', 'module-1', lessons, blocked), { step: 0, furthest: 0 });
  assert.equal(writeLearningProgress(null, 'module-1', lessons, { step: 1, furthest: 1 }, storage), false);
});

test('visiting the last lesson stores a position, not a completion claim', () => {
  const storage = memoryStorage();
  writeLearningProgress('employee-a', 'module-1', lessons, { step: 3, furthest: 3 }, storage);
  const stored = JSON.parse(storage.getItem(learningProgressKey('employee-a', 'module-1')));
  assert.equal(stored.step, 3);
  assert.equal(stored.status, undefined);
  assert.equal(stored.completed, undefined);
});
