import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, FileDown, ListTree, Plus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { LearningPageFrame } from '../LearningPageFrame';
import { LectureDraft } from './LectureDraft';
import { RevisionSprint } from './RevisionSprint';
import {
  createLectureSubject, downloadLectureSlides, listLectureLessons, listLectureSubjects, readLectureTranscript,
  type LectureLesson, type LectureSubject,
} from './lectureApi';
import { buildLectureRoadmap } from './lecturePlan';
import './lectureNotebook.css';

export default function LectureNotebook() {
  const { user } = useAuth();
  return <LearningPageFrame label="Lecture notebook" className="lecture-notebook">
    {user && <Notebook key={user.id} userId={user.id} />}
  </LearningPageFrame>;
}

function Notebook({ userId }: { userId: string }) {
  const [subjects, setSubjects] = useState<LectureSubject[] | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const [error, setError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const subject = subjects?.find(item => item.id === selectedId) ?? subjects?.[0];

  useEffect(() => {
    const controller = new AbortController();
    listLectureSubjects(userId, controller.signal).then(result => {
      if (!controller.signal.aborted) setSubjects(result);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Could not load your subjects.');
    });
    return () => controller.abort();
  }, [userId, loadAttempt]);

  async function addSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating || draftOpen || !name.trim()) return;
    setCreating(true);
    setError('');
    try {
      const created = await createLectureSubject(name.trim());
      setSubjects(previous => [...(previous || []), created]);
      setSelectedId(created.id);
      setName('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add the subject. Try again.');
    } finally {
      setCreating(false);
    }
  }

  return <>
    <div className="lecture-heading">
      <h1>Lecture notebook</h1>
      <p>Record classes, see what you’ve covered, and plan what to revise before your exam.</p>
    </div>
    {subjects === null ? (
      error ? <div className="lecture-card lecture-form">
        <p className="lecture-error" role="alert">{error}</p>
        <button className="learn-button subtle" onClick={() => { setError(''); setLoadAttempt(attempt => attempt + 1); }}>Retry</button>
      </div> : <p role="status">Loading subjects…</p>
    ) : <>
      <div className="lecture-card lecture-subject-controls">
        {subject && <label>Subject
          <select value={subject.id} disabled={draftOpen || creating} onChange={event => setSelectedId(event.target.value)}>
            {subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>}
        <form className="lecture-add-subject" onSubmit={event => void addSubject(event)}>
          <label>New subject
            <input value={name} required maxLength={100} placeholder="e.g. Cell biology"
              disabled={draftOpen || creating} onChange={event => setName(event.target.value)} />
          </label>
          <button className="learn-button dark" disabled={draftOpen || creating || !name.trim()}><Plus size={16} /> Add subject</button>
        </form>
        {error && <p role="alert" className="lecture-error">{error}</p>}
      </div>
      {subject && <SubjectNotebook
        key={subject.id} userId={userId} subject={subject} draftOpen={draftOpen} onDraftChange={setDraftOpen}
        onSprintSave={updated => setSubjects(previous => previous?.map(item => item.id === updated.id ? updated : item) ?? [updated])} />}
    </>}
  </>;
}

function SubjectNotebook({ userId, subject, draftOpen, onDraftChange, onSprintSave }: {
  userId: string;
  subject: LectureSubject;
  draftOpen: boolean;
  onDraftChange(open: boolean): void;
  onSprintSave(updated: LectureSubject): void;
}) {
  const [lessons, setLessons] = useState<LectureLesson[] | null>(null);
  const [selected, setSelected] = useState<LectureLesson | null>(null);
  const [error, setError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const roadmap = buildLectureRoadmap(lessons || []);

  useEffect(() => {
    const controller = new AbortController();
    listLectureLessons(userId, subject.id, controller.signal).then(result => {
      if (!controller.signal.aborted) setLessons(result);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Could not load lessons for this subject.');
    });
    return () => controller.abort();
  }, [userId, subject.id, loadAttempt]);

  return <div className="lecture-subject">
    <div className="lecture-column">
      {draftOpen && <LectureDraft subject={subject} userId={userId} onClose={() => onDraftChange(false)}
        onSave={lesson => {
          setLessons(previous => [...(previous || []).filter(item => item.id !== lesson.id), lesson]);
          onDraftChange(false);
          setSelected(lesson);
        }} />}
      {selected && <LessonReader key={selected.id} userId={userId} lesson={selected} onClose={() => setSelected(null)} />}
      <section className="lecture-card" aria-labelledby="lecture-list-heading">
        <div className="lecture-section-title">
          <BookOpen size={18} />
          <h2 id="lecture-list-heading">Lessons</h2>
          {!draftOpen && <button className="learn-button dark lecture-section-action" disabled={!lessons}
            onClick={() => onDraftChange(true)}><Plus size={16} /> New lecture</button>}
        </div>
        {error ? <div className="lecture-form">
          <p className="lecture-error" role="alert">{error}</p>
          <button className="learn-button subtle" onClick={() => { setError(''); setLoadAttempt(attempt => attempt + 1); }}>Retry</button>
        </div> : lessons === null ? <p role="status">Loading lessons…</p>
          : lessons.length === 0 ? <p className="lecture-muted">Add your first lecture to start this subject’s roadmap.</p>
          : <ul className="lecture-list">{[...lessons].reverse().map(lesson => <li key={lesson.id}>
            <button className="lecture-text-button" onClick={() => setSelected(lesson)}>{lesson.title}</button>
            <p className="lecture-muted">{new Date(lesson.created_at).toLocaleDateString()} · {lesson.topics.length} {lesson.topics.length === 1 ? 'topic' : 'topics'}</p>
          </li>)}</ul>}
      </section>
      <section className="lecture-card" aria-labelledby="lecture-roadmap-heading">
        <div className="lecture-section-title"><ListTree size={18} /><h2 id="lecture-roadmap-heading">Subject roadmap</h2></div>
        {roadmap.length === 0 ? <p className="lecture-muted">Topics appear here as you save lessons.</p> : (
          <ol className="lecture-list">{roadmap.map(topic => <li key={topic.title}>
            <h3>{topic.title}</h3>
            <div className="lecture-topic-links">{topic.lessons.map(lesson => (
              <button key={lesson.id} className="lecture-text-button" onClick={() => setSelected(lesson)}>{lesson.title}</button>
            ))}</div>
          </li>)}</ol>
        )}
      </section>
    </div>
    <RevisionSprint subject={subject} roadmap={roadmap.map(topic => topic.title)} onSave={onSprintSave} />
  </div>;
}

function LessonReader({ lesson, userId, onClose }: { lesson: LectureLesson; userId: string; onClose: () => void }) {
  const [transcript, setTranscript] = useState('');
  const [readError, setReadError] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    readLectureTranscript(lesson.id, controller.signal).then(text => {
      if (!controller.signal.aborted) setTranscript(text);
    }).catch(() => {
      if (!controller.signal.aborted) setReadError('Could not open the transcript.');
    });
    return () => controller.abort();
  }, [lesson.id, loadAttempt]);

  async function download() {
    setDownloading(true);
    setDownloadError('');
    try {
      await downloadLectureSlides(userId, lesson);
    } catch {
      setDownloadError('Could not download the slides. Try again.');
    } finally {
      setDownloading(false);
    }
  }

  return <article className="lecture-card" aria-labelledby="lecture-reader-heading">
    <div className="lecture-section-title">
      <h2 id="lecture-reader-heading" ref={heading} tabIndex={-1}>{lesson.title}</h2>
      <button className="learn-button subtle lecture-section-action" onClick={onClose}>Close lesson</button>
    </div>
    <p className="lecture-muted">{lesson.topics.join(' · ')}</p>
    {lesson.slide_name && <button className="learn-button subtle lecture-download" disabled={downloading}
      onClick={() => void download()}><FileDown size={16} /> Download slides</button>}
    {downloadError && <p className="lecture-error" role="alert">{downloadError}</p>}
    {readError ? <div className="lecture-form">
      <p className="lecture-error" role="alert">{readError}</p>
      <button className="learn-button subtle" onClick={() => { setReadError(''); setLoadAttempt(attempt => attempt + 1); }}>Retry</button>
    </div> : transcript ? <div className="lecture-transcript">{transcript}</div> : <p role="status">Opening transcript…</p>}
  </article>;
}
