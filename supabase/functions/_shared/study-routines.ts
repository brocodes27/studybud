export interface StudyRoutine {
  enabled: boolean;
  timezone: string;
  time: string;
  days: number[];
  kind: 'lecture' | 'retrieval' | 'gaps';
}

export function validateRoutine(raw: unknown): StudyRoutine {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Choose a valid study routine.');
  const value = raw as Record<string, unknown>;
  if (typeof value.enabled !== 'boolean') throw new Error('Choose whether the routine is enabled.');
  if (typeof value.timezone !== 'string' || !value.timezone || value.timezone.length > 100 || /^[+-]/.test(value.timezone)) {
    throw new Error('Choose a valid timezone.');
  }
  try { new Intl.DateTimeFormat('en-US', { timeZone: value.timezone }); }
  catch { throw new Error('Choose a valid timezone.'); }
  if (typeof value.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time)) throw new Error('Choose a time between 00:00 and 23:59.');
  if (!Array.isArray(value.days) || value.days.length < 1 || value.days.length > 7 ||
    value.days.some(day => !Number.isInteger(day) || day < 0 || day > 6) || new Set(value.days).size !== value.days.length) {
    throw new Error('Choose one or more distinct days of the week.');
  }
  if (value.kind !== 'lecture' && value.kind !== 'retrieval' && value.kind !== 'gaps') throw new Error('Choose a study routine preset.');
  return { enabled: value.enabled, timezone: value.timezone, time: value.time, days: [...value.days].sort(), kind: value.kind };
}

export function defaultRoutine(timezone = 'UTC'): StudyRoutine {
  return validateRoutine({ enabled: true, timezone, time: '18:00', days: [1, 2, 3, 4, 5], kind: 'lecture' });
}

export function nextRoutineAt(routine: StudyRoutine, now: Date): string | null {
  const value = validateRoutine(routine);
  if (!Number.isFinite(now.getTime())) throw new Error('Choose a valid current date.');
  if (!value.enabled) return null;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: value.timezone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const start = Math.floor(now.getTime() / 60_000) * 60_000 + 60_000;
  // Search instants so DST folds are real times; skip missing DST minutes and all past slots.
  for (let minute = 0; minute < 15 * 24 * 60; minute++) {
    const candidate = new Date(start + minute * 60_000);
    const parts = formatter.formatToParts(candidate);
    const get = (type: string) => parts.find(part => part.type === type)?.value;
    if (`${get('hour')}:${get('minute')}` === value.time && value.days.includes(weekdays.indexOf(get('weekday') ?? ''))) {
      return candidate.toISOString();
    }
  }
  return null;
}
