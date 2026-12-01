import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AudioLines, Mic, Square } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { suggestLectureTopics } from '../../curve/ai';
import { saveLectureLesson, type LectureLesson, type LectureSubject } from './lectureApi';
import { parseTopics } from './lecturePlan';
import { useLectureRecording } from './useLectureRecording';

const TRANSCRIPT_LIMIT = 200_000;

export function LectureDraft({ userId, subject, onSave, onClose }: {
  userId: string;
  subject: LectureSubject;
  onSave(lesson: LectureLesson): void;
  onClose: () => void;
}) {
  const { isPremium } = useAuth();
  const recording = useLectureRecording();
  const id = useRef(crypto.randomUUID());
  const [title, setTitle] = useState('');
  const [editedTranscript, setEditedTranscript] = useState<string | null>(null);
  const [topics, setTopics] = useState('');
  const [slides, setSlides] = useState<File | null>(null);
  const [usePartial, setUsePartial] = useState(false);
  const [busy, setBusy] = useState<'topics' | 'save' | null>(null);
  const [error, setError] = useState('');
  const transcript = editedTranscript ?? recording.liveTranscript;
  const capturing = recording.state !== 'idle';
  const needsRetry = recording.failed > 0 && !usePartial;
  const dirty = Boolean(title || transcript || topics || slides || capturing || needsRetry);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function generateTopics() {
    const suggested = await suggestLectureTopics(subject.name, title.trim(), transcript.trim());
    const parsed = parseTopics(suggested.join('\n')).filter(topic => topic.length <= 160).slice(0, 8);
    if (!parsed.length) throw new Error('No topics could be identified. Enter the topics covered in this lecture.');
    setTopics(parsed.join('\n'));
    return parsed;
  }

  async function suggest() {
    setError('');
    setBusy('topics');
    try {
      await generateTopics();
    } catch {
      setError('Curve couldn’t suggest topics. Try again or enter the topics yourself.');
    } finally {
      setBusy(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || capturing || needsRetry) return;
    setError('');
    const clean = transcript.trim();
    if (!title.trim() || !clean || clean.length > TRANSCRIPT_LIMIT) {
      setError('Enter a title and a transcript of up to 200,000 characters.');
      return;
    }
    let lessonTopics = parseTopics(topics);
    if (lessonTopics.length > 12 || lessonTopics.some(topic => topic.length > 160)) {
      setError('Enter up to 12 topics, each 160 characters or fewer.');
      return;
    }

    setBusy('save');
    try {
      if (!lessonTopics.length) {
        try {
          lessonTopics = await generateTopics();
        } catch {
          setError('Curve couldn’t suggest topics. Enter the topics to save your lesson.');
          return;
        }
      }
      const lesson = await saveLectureLesson({
        id: id.current, subject_id: subject.id, title: title.trim(), transcript: clean, topics: lessonTopics,
      }, userId, slides);
      onSave(lesson);
    } catch {
      setError('Could not save the lesson. Your draft is still here. Try again.');
    } finally {
      setBusy(null);
    }
  }

  return <form className="lecture-card lecture-form" onSubmit={event => void submit(event)}>
    <h2>New lecture</h2>
    <label>Lesson title
      <input required maxLength={160} value={title} readOnly={Boolean(busy)} onChange={event => setTitle(event.target.value)} placeholder="e.g. Cell membranes" />
    </label>
    <div className="lecture-record">
      {recording.state === 'recording' ? (
        <button type="button" className="learn-button dark" onClick={recording.stop}><Square size={15} /> Stop recording</button>
      ) : (
        <button type="button" className="learn-button subtle" disabled={!isPremium || capturing || Boolean(busy) || Boolean(transcript) || needsRetry}
          onClick={() => { setEditedTranscript(null); setUsePartial(false); void recording.start(); }}>
          <Mic size={16} /> Record lecture
        </button>
      )}
      <span role="status">
        {recording.state === 'starting' && 'Starting microphone…'}
        {recording.state === 'recording' && <><AudioLines size={17} /> Recording. Keep Curve open.</>}
        {recording.state === 'finishing' && 'Finishing transcription…'}
      </span>
    </div>
    {!isPremium && <p className="lecture-muted">Microphone recording requires a Curve plan with voice access. You can paste a transcript below.</p>}
    {recording.error && <p className="lecture-error" role="alert">{recording.error}</p>}
    {needsRetry && <div className="lecture-form">
      <p className="lecture-error" role="alert">Curve couldn’t transcribe {recording.failed} audio {recording.failed === 1 ? 'segment' : 'segments'}.</p>
      <div className="lecture-actions">
        <button type="button" className="learn-button subtle" disabled={capturing} onClick={recording.retry}>Retry transcription</button>
        <button type="button" className="learn-button subtle" disabled={capturing} onClick={() => setUsePartial(true)}>Continue with available text</button>
      </div>
    </div>}
    <label>Transcript
      <textarea required rows={8} maxLength={TRANSCRIPT_LIMIT} value={transcript} readOnly={capturing || needsRetry || Boolean(busy)}
        onChange={event => setEditedTranscript(event.target.value)} placeholder="Record above or paste a transcript here." />
    </label>
    <label>Slides (optional, PDF up to 6 MB)
      <input type="file" accept=".pdf,application/pdf" disabled={Boolean(busy)} onChange={event => {
        const file = event.currentTarget.files?.[0] || null;
        if (file && (!/\.pdf$/i.test(file.name) || file.size > 6_000_000 || !file.size || file.name.length > 255)) {
          event.currentTarget.value = '';
          setSlides(null);
          setError('Choose a PDF slide file up to 6 MB.');
          return;
        }
        setSlides(file);
        setError('');
      }} />
    </label>
    <label>Topics covered
      <textarea rows={3} maxLength={1932} value={topics} readOnly={Boolean(busy)}
        onChange={event => setTopics(event.target.value)} placeholder="One per line. Leave blank to suggest topics on save." />
    </label>
    <div className="lecture-actions">
      <button type="button" className="learn-button subtle"
        disabled={capturing || needsRetry || Boolean(busy) || !transcript.trim() || transcript.length > TRANSCRIPT_LIMIT}
        onClick={() => void suggest()}>{busy === 'topics' ? 'Finding topics…' : 'Suggest topics'}</button>
      <button type="submit" className="learn-button dark" disabled={capturing || needsRetry || Boolean(busy)}>
        {busy === 'save' ? 'Saving lesson…' : 'Save lesson'}
      </button>
      <button type="button" className="learn-button subtle" disabled={Boolean(busy)}
        onClick={() => { if (!dirty || window.confirm('Discard this unsaved lecture?')) onClose(); }}>Discard draft</button>
    </div>
    {error && <p className="lecture-error" role="alert">{error}</p>}
  </form>;
}
