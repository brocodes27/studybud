const DAY_MS = 86_400_000;

function topicKey(topic: string) {
  return topic.normalize('NFKC').toLowerCase();
}

export function parseTopics(text: string): string[] {
  const unique = new Map<string, string>();
  for (const line of text.split(/\n/)) {
    const topic = line.trim().replace(/\s+/g, ' ');
    const key = topicKey(topic);
    if (topic && !unique.has(key)) unique.set(key, topic);
  }
  return [...unique.values()];
}

export function buildLectureRoadmap<T extends { topics: string[] }>(lessons: T[]) {
  const roadmap = new Map<string, { title: string; lessons: T[] }>();
  for (const lesson of lessons) {
    for (const title of parseTopics(lesson.topics.join('\n'))) {
      const key = topicKey(title);
      const topic = roadmap.get(key);
      if (topic) topic.lessons.push(lesson);
      else roadmap.set(key, { title, lessons: [lesson] });
    }
  }
  return [...roadmap.values()];
}

export interface SprintSettings {
  sprint_start_on: string;
  exam_on: string;
  daily_minutes: number;
  exam_topics: string[];
}

type RevisionTask = { topic: string; minutes: number; activity: 'Review' | 'Practice' };
type SprintDay = { date: string; minutes: number; tasks: RevisionTask[] };

export function buildRevisionSprint(settings: SprintSettings) {
  const start = Date.parse(settings.sprint_start_on);
  const exam = Date.parse(settings.exam_on);
  const studyDays = Math.round((exam - start) / DAY_MS);
  const topics = parseTopics(settings.exam_topics.join('\n'));
  const dailyMinutes = settings.daily_minutes;
  if (!Number.isFinite(studyDays) || studyDays < 1 || !Number.isInteger(dailyMinutes) || dailyMinutes < 1) {
    return { days: [], unscheduled: topics };
  }

  const availableMinutes = studyDays * dailyMinutes;
  const scheduled = topics.slice(0, availableMinutes);
  if (!scheduled.length) return { days: [], unscheduled: [] };

  const total = Math.min(scheduled.length * 30, availableMinutes);
  const base = Math.floor(total / scheduled.length);
  const sessions = scheduled.map((topic, index) => {
    const minutes = base + Number(index < total % scheduled.length);
    const practice = minutes >= 10 ? Math.floor(minutes / 3) : 0;
    return { topic, review: minutes - practice, practice };
  });
  const tasks: RevisionTask[] = [
    ...sessions.map(({ topic, review }) => ({ topic, minutes: review, activity: 'Review' as const })),
    ...sessions.filter(({ practice }) => practice > 0)
      .map(({ topic, practice }) => ({ topic, minutes: practice, activity: 'Practice' as const })),
  ];
  const firstDay = exam - Math.ceil(total / dailyMinutes) * DAY_MS;
  const days: SprintDay[] = [];
  for (const task of tasks) {
    let remaining = task.minutes;
    while (remaining > 0) {
    let day = days[days.length - 1];
      if (!day || day.minutes === dailyMinutes) {
        const date = new Date(firstDay + days.length * DAY_MS).toISOString().slice(0, 10);
        day = { date, minutes: 0, tasks: [] };
        days.push(day);
      }
      const minutes = Math.min(remaining, dailyMinutes - day.minutes);
      day.tasks.push({ ...task, minutes });
      day.minutes += minutes;
      remaining -= minutes;
    }
  }
  return { days, unscheduled: topics.slice(scheduled.length) };
}
