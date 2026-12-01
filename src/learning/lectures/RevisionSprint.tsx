import { useState, type FormEvent } from 'react';
import { CalendarDays } from 'lucide-react';
import { localDate } from '../agent/semesterPlanner';
import { saveLectureSprint, type LectureSubject } from './lectureApi';
import { buildRevisionSprint, parseTopics } from './lecturePlan';

export function RevisionSprint({ subject, roadmap, onSave }: {
  subject: LectureSubject;
  roadmap: string[];
  onSave(subject: LectureSubject): void;
}) {
  const [examOn, setExamOn] = useState(subject.exam_on || '');
  const [dailyMinutes, setDailyMinutes] = useState(String(subject.daily_minutes));
  const [scope, setScope] = useState(subject.exam_topics.join('\n'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minExamDate = localDate(tomorrow);
  const plan = subject.exam_on && subject.sprint_start_on
    ? buildRevisionSprint({ ...subject, exam_on: subject.exam_on, sprint_start_on: subject.sprint_start_on })
    : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const examTopics = parseTopics(scope || roadmap.join('\n'));
    if (!examTopics.length || examTopics.length > 80 || examTopics.some(topic => topic.length > 160)) {
      setError('Enter between 1 and 80 exam topics, each 160 characters or fewer.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const updated = await saveLectureSprint(subject.id, {
        exam_on: examOn,
        sprint_start_on: localDate(),
        daily_minutes: Number(dailyMinutes),
        exam_topics: examTopics,
      });
      setScope(updated.exam_topics.join('\n'));
      onSave(updated);
    } catch {
      setError('Could not save the revision sprint. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="lecture-card" aria-labelledby="lecture-sprint-heading">
    <div className="lecture-section-title"><CalendarDays size={18} /><h2 id="lecture-sprint-heading">Revision sprint</h2></div>
    <form className="lecture-form" onSubmit={event => void submit(event)}>
      <div className="lecture-date-fields">
        <label>Exam date
          <input type="date" min={minExamDate} required readOnly={busy} value={examOn} onChange={event => setExamOn(event.target.value)} />
        </label>
        <label>Minutes per day
          <input type="number" min={5} max={240} required readOnly={busy} value={dailyMinutes} onChange={event => setDailyMinutes(event.target.value)} />
        </label>
      </div>
      <label>Exam topics
        <textarea rows={4} maxLength={12880} readOnly={busy} value={scope} onChange={event => setScope(event.target.value)}
          placeholder={roadmap.length ? 'One per line. Leave blank to use the subject roadmap.' : 'Enter the topics on your exam, one per line.'} />
      </label>
      <div className="lecture-actions">
        {roadmap.length > 0 && <button type="button" className="learn-button subtle" disabled={busy}
          onClick={() => setScope(roadmap.join('\n'))}>Use roadmap topics</button>}
        <button type="submit" className="learn-button dark" disabled={busy}>{busy ? 'Building sprint…' : plan ? 'Update sprint' : 'Build sprint'}</button>
      </div>
      {error && <p className="lecture-error" role="alert">{error}</p>}
    </form>
    {plan && subject.exam_on && <div className="lecture-sprint-result" role="region" aria-label="Saved revision schedule">
      <p className="lecture-muted">Exam on <time dateTime={subject.exam_on}>{displayDay(subject.exam_on)}</time> · {subject.daily_minutes} min per day</p>
      {plan.unscheduled.length > 0 && <p className="lecture-error">
        Time ran out before scheduling {plan.unscheduled.join(', ')}. Add study time or narrow the exam topics.
      </p>}
      <ol className="lecture-list">
        {plan.days.map(day => <li key={day.date}>
          <h3><time dateTime={day.date}>{displayDay(day.date)}</time> <span>{day.minutes} min</span></h3>
          <ul>{day.tasks.map(task => <li key={`${task.activity}-${task.topic}`}>{task.activity} {task.topic} · {task.minutes} min</li>)}</ul>
        </li>)}
      </ol>
    </div>}
  </section>;
}

function displayDay(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
