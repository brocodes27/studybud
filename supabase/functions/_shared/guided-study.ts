import { topicConfirmed, type ResearchArtifact } from './learning-workflows.ts';
import { scopeLibrary, type SemesterScope } from './semester-scope.ts';

export interface StudyEvidence {
  id: string; material_id: string; topic: string; mode: string; created_at: string;
  completed_at: string | null; results?: { correct: boolean; assisted?: boolean }[] | null;
}
export interface StudySource {
  id: string; title: string;
  metadata: { course?: string; semester?: string | null; topics?: string[]; confirmed?: boolean; confirmed_topics?: string[]; exam_on?: string | null };
}
export interface StudyScope extends SemesterScope {
  exams?: { course: string; title: string; date: string; topics: string[]; isRecent?: boolean }[];
}
export interface HiddenSuggestion { materialId: string; topic: string; until: string }
export interface StudyAction {
  materialId: string; topic: string; kind: 'learn' | 'practice' | 'checkpoint';
  label: string; reason: string; minutes: number; sessionId?: string;
}
export const suggestionKey = (materialId: string, topic: string) => `${materialId}:${topic.trim().toLowerCase()}`;

/** No scores inferred from reading, self-report or assisted answers. */
export function studyAction(material: StudySource, topic: string, sessions: StudyEvidence[], now = new Date()): StudyAction {
  const recent = sessions.filter(s => s.material_id === material.id && s.topic === topic && Date.parse(s.created_at) <= now.getTime() && (!s.completed_at || Date.parse(s.completed_at) <= now.getTime()))
    .sort((a, b) => Date.parse(b.completed_at || b.created_at) - Date.parse(a.completed_at || a.created_at));
  const pending = recent.find(s => !s.completed_at);
  if (pending) return { materialId: material.id, topic, kind: pending.mode === 'checkpoint' ? 'checkpoint' : 'practice', label: 'Continue your session', reason: 'Your saved answers are waiting right where you stopped.', minutes: 10, sessionId: pending.id };
  const latest = recent.find(s => s.completed_at && s.mode === 'checkpoint' && s.results?.length);
  const results = latest?.results || [];
  const correct = results.filter(r => r.correct && !r.assisted).length;
  if (results.length && correct / results.length < .8) return { materialId: material.id, topic, kind: 'learn', label: 'Work through the gap', reason: `Your last independent check had ${correct} of ${results.length} answers correct without help.`, minutes: 10 };
  if (latest) return { materialId: material.id, topic, kind: 'checkpoint', label: 'Try recalling it', reason: `You answered ${correct} of ${results.length} correctly without help last time. A fresh check will show what stayed with you.`, minutes: 10 };
  const practice = recent.find(s => s.completed_at && s.mode === 'practice');
  return { materialId: material.id, topic, kind: practice ? 'checkpoint' : 'learn', label: practice ? 'Check what stayed with you' : 'Build your understanding', reason: practice ? 'You have practised this topic. Try a short check without hints.' : 'Start with a source-backed explanation, then try it yourself.', minutes: 10 };
}

/** Shared by background selection and the daily brief; only explicit library identities cross systems. */
export function rankedStudyTopics(materials: StudySource[], sessions: StudyEvidence[], plan?: StudyScope | null, hidden: HiddenSuggestion[] = [], now = new Date(), localDay = now.toISOString().slice(0, 10)) {
  const scoped = scopeLibrary(materials, plan);
  return scoped.flatMap(material => (material.metadata.topics || []).filter(topic => {
    const upcoming = plan?.exams?.filter(e=>!e.isRecent && e.date>=localDay && e.course.trim().toLowerCase()===material.metadata.course?.trim().toLowerCase()).sort((a,b)=>a.date.localeCompare(b.date))[0];
    return topicConfirmed(material.metadata,topic) && (!upcoming?.topics.length || upcoming.topics.includes(topic));
  }).map(topic => {
    const action = studyAction(material, topic, sessions, now);
    const exam = plan?.exams?.filter(e => !e.isRecent && e.date >= localDay && e.course.trim().toLowerCase() === material.metadata.course?.trim().toLowerCase() && (!e.topics.length || e.topics.includes(topic))).sort((a,b) => a.date.localeCompare(b.date))[0];
    const relevant = sessions.filter(s => s.material_id === material.id && s.topic === topic && s.mode === 'checkpoint' && s.completed_at && Date.parse(s.completed_at) <= now.getTime()).sort((a,b) => Date.parse(b.completed_at!) - Date.parse(a.completed_at!))[0];
    const results = relevant?.results || [];
    const accuracy = results.length ? results.filter(r => r.correct && !r.assisted).length / results.length : -1;
    const due = exam ? Math.max(0, (Date.parse(exam.date) - Date.parse(localDay)) / 86400000) : Infinity;
    const recentlyCovered = relevant && now.getTime() - Date.parse(relevant.completed_at!) < 3 * 86400000 && accuracy >= .8;
    const suppressed = hidden.some(h => suggestionKey(h.materialId,h.topic) === suggestionKey(material.id,topic) && Date.parse(h.until) > now.getTime());
    return { material, topic, action, exam, accuracy, suppressed, recentlyCovered, priority: (due <= 7 ? 20 - due : 0) + (accuracy < .8 ? 5 : 0) + (action.sessionId ? 10 : 0) };
  })).sort((a,b) => b.priority - a.priority || a.material.id.localeCompare(b.material.id) || a.topic.localeCompare(b.topic));
}

export function visibleSuggestions(artifacts: ResearchArtifact[], hidden: HiddenSuggestion[] = [], excluded: string[] = [], now = new Date()) {
  const seen = new Set<string>();
  return [...artifacts].sort((a,b) => b.createdAt.localeCompare(a.createdAt)).filter(a => {
    const key = suggestionKey(a.materialId,a.topic);
    if (!a.text.trim() || excluded.includes(a.id) || seen.has(key) || hidden.some(h => suggestionKey(h.materialId,h.topic) === key && Date.parse(h.until) > now.getTime())) return false;
    seen.add(key); return true;
  });
}
