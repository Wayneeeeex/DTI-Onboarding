export function learningProgressKey(userId, moduleId) {
  return userId && moduleId ? `dti_learning_v2:${encodeURIComponent(userId)}:${encodeURIComponent(moduleId)}` : null;
}

function fingerprint(lessons) {
  let hash = 2166136261;
  for (const character of JSON.stringify(lessons)) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return `${lessons.length}:${hash >>> 0}`;
}

function storageOrNull(storage) {
  try { return storage === undefined ? window.localStorage : storage; } catch { return null; }
}

export function readLearningProgress(userId, moduleId, lessons, storage) {
  const empty = { step: 0, furthest: 0 };
  const key = learningProgressKey(userId, moduleId);
  if (!key || lessons.length === 0) return empty;
  try {
    const record = JSON.parse(storageOrNull(storage)?.getItem(key) || 'null');
    if (!record || record.fingerprint !== fingerprint(lessons) ||
        !Number.isInteger(record.step) || !Number.isInteger(record.furthest) ||
        record.step < 0 || record.furthest < record.step || record.furthest > lessons.length) return empty;
    return { step: record.step, furthest: record.furthest };
  } catch { return empty; }
}

export function writeLearningProgress(userId, moduleId, lessons, position, storage) {
  const key = learningProgressKey(userId, moduleId);
  const target = storageOrNull(storage);
  if (!key || !target || lessons.length === 0) return false;
  const step = Math.max(0, Math.min(lessons.length, Math.trunc(position.step || 0)));
  const furthest = Math.max(step, Math.min(lessons.length, Math.trunc(position.furthest || 0)));
  try {
    target.setItem(key, JSON.stringify({ step, furthest, fingerprint: fingerprint(lessons) }));
    return true;
  } catch { return false; }
}
