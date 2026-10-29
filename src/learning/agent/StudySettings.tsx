import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { LearningMemory, LearningObservation } from '../../../supabase/functions/_shared/learning-memory';
import { defaultRoutine, validateRoutine, type StudyRoutine } from '../../../supabase/functions/_shared/study-routines';
import type { WorkspaceTool } from './contracts';

type SettingsAction = (tool: WorkspaceTool) => Promise<void>;

function MemoryItem({ observation, busy, onAction }: { observation: LearningObservation; busy: boolean; onAction: SettingsAction }) {
  const fieldId = useId();
  const [editing, setEditing] = useState(false);
  const [statement, setStatement] = useState(observation.statement);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => { setStatement(observation.statement); }, [observation.statement]);
  const latest = observation.evidence[observation.evidence.length - 1];
  const date = latest && new Date(latest.at);
  const confidence = observation.kind === 'preference' ? 'Stated preference' : observation.evidence.length > 1 ? 'Repeated observation' : 'Tentative observation';
  async function update(forget = false) {
    setError(''); setSaving(true);
    try {
      await onAction({ name: 'update_learning_memory', args: { key: observation.key, topic: observation.topic, ...(forget ? { forget: true } : { statement: statement.trim() }) } });
      setEditing(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this change. Please retry.'); }
    finally { setSaving(false); }
  }
  return <article className="study-memory-item">
    <p className="journey-small">{confidence}{observation.topic ? ` · ${observation.topic}` : ''}</p>
    <p>{observation.statement}</p>
    {latest && <details className="study-memory-evidence"><summary>Why Curve remembers this{date && Number.isFinite(date.getTime()) ? ` · ${date.toLocaleDateString()}` : ''}</summary><blockquote>{latest.quote}</blockquote></details>}
    {editing ? <form onSubmit={(event: FormEvent) => { event.preventDefault(); void update(); }}>
      <label htmlFor={fieldId}>Correct this memory</label>
      <textarea id={fieldId} rows={3} minLength={1} maxLength={240} required disabled={busy || saving} value={statement} onChange={event => setStatement(event.target.value)} />
      <div className="workflow-actions"><button className="learn-button dark small" disabled={busy || saving || !statement.trim()}>{saving ? 'Saving…' : 'Save correction'}</button><button type="button" className="learn-button subtle small" disabled={busy || saving} onClick={() => { setStatement(observation.statement); setEditing(false); setError(''); }}>Cancel</button></div>
    </form> : <div className="workflow-actions"><button type="button" className="learn-button subtle small" disabled={busy || saving} onClick={() => setEditing(true)}>Correct</button><button type="button" className="learn-button subtle small" disabled={busy || saving} onClick={() => void update(true)}>{saving ? 'Forgetting…' : 'Forget'}</button></div>}
    {error && <p className="learn-error" role="alert">{error}</p>}
  </article>;
}

export function MemoryPanel({ memory, busy, onAction }: { memory?: LearningMemory; busy: boolean; onAction: SettingsAction }) {
  return <section className="study-settings study-memory-panel" aria-label="What Curve knows about your learning">
    <h3>What Curve knows about your learning</h3>
    <p>Your preferences and observations help shape your sessions. You can correct or forget them at any time.</p>
    {memory?.observations.length ? memory.observations.map(observation => <MemoryItem key={`${observation.key}:${observation.topic || ''}`} observation={observation} busy={busy} onAction={onAction} />) : <p className="journey-small">No learning preferences are saved yet. Tell Curve what helps you study when you have something to share.</p>}
  </section>;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function routinePreset(routine: StudyRoutine, kind: StudyRoutine['kind']): StudyRoutine {
  return { ...routine, kind, days: kind === 'retrieval' ? [0] : [1, 2, 3, 4, 5] };
}

export function RoutinePanel({ routine, busy, onAction }: { routine?: StudyRoutine; busy: boolean; onAction: SettingsAction }) {
  const formId = useId();
  const [draft, setDraft] = useState<StudyRoutine>(() => routine || defaultRoutine(Intl.DateTimeFormat().resolvedOptions().timeZone));
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  // Polling returns fresh objects. Only an actual saved-value change replaces the form.
  const lastSaved = useRef(JSON.stringify(routine));
  useEffect(() => {
    const signature = JSON.stringify(routine);
    if (lastSaved.current === signature) return;
    lastSaved.current = signature;
    if (routine) setDraft(routine);
    setSaved(false);
  }, [routine]);
  function change(patch: Partial<StudyRoutine>) { setDraft(current => ({ ...current, ...patch })); setSaved(false); }
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setSaved(false); setSaving(true);
    try {
      const valid = validateRoutine(draft);
      await onAction({ name: 'set_study_routine', args: { routine: valid } });
      setSaved(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your routine. Your choices are still here.'); }
    finally { setSaving(false); }
  }
  return <section className="study-settings study-routine-panel" aria-label="Study routine">
    <h3>Your study routine</h3>
    <p>Choose when Curve prepares your next learning action. Prepared work stays in your workspace until you are ready.</p>
    <form onSubmit={submit}>
      <fieldset disabled={busy || saving}>
        <legend className="sr-only">Routine preferences</legend>
        <label className="research-toggle"><input type="checkbox" checked={draft.enabled} onChange={event => change({ enabled: event.target.checked })} /> Prepare work on a schedule</label>
        <label htmlFor={`${formId}-kind`}>What should Curve prepare?</label>
        <select id={`${formId}-kind`} value={draft.kind} onChange={event => { setDraft(current => routinePreset(current, event.target.value as StudyRoutine['kind'])); setSaved(false); }}>
          <option value="lecture">Lecture preparation · weekdays</option>
          <option value="retrieval">Weekly recall · Sunday</option>
          <option value="gaps">Review learning gaps · weekdays</option>
        </select>
        <label htmlFor={`${formId}-time`}>Prepare at</label>
        <input id={`${formId}-time`} type="time" required value={draft.time} onChange={event => change({ time: event.target.value })} />
        <label htmlFor={`${formId}-zone`}>Time zone</label>
        <input id={`${formId}-zone`} required maxLength={100} value={draft.timezone} placeholder="e.g. Asia/Kolkata" onChange={event => change({ timezone: event.target.value })} />
        <fieldset className="study-routine-days"><legend>On these days</legend>{WEEKDAYS.map((day, index) => <label key={day}><input type="checkbox" checked={draft.days.includes(index)} onChange={event => change({ days: event.target.checked ? [...draft.days, index].sort() : draft.days.filter(value => value !== index) })} /><span>{day}</span></label>)}</fieldset>
        <button className="learn-button dark small">{saving ? 'Saving routine…' : 'Save routine'}</button>
      </fieldset>
    </form>
    {error && <p className="learn-error" role="alert">{error}</p>}
    {saved && <p role="status">{draft.enabled ? 'Your routine is saved.' : 'Your routine is paused. Saved work is still available.'}</p>}
  </section>;
}
