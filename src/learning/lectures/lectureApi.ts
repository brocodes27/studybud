import { supabase } from '../../lib/supabase';
import type { SprintSettings } from './lecturePlan';

const SUBJECTS = 'curve_lecture_subjects';
const LESSONS = 'curve_lecture_lessons';
const SLIDES = 'curve-lecture-slides';
const SUBJECT_FIELDS = 'id, name, sprint_start_on, exam_on, daily_minutes, exam_topics';
const LESSON_FIELDS = 'id, title, topics, slide_name, created_at';

export type LectureSubject = Pick<SprintSettings, 'daily_minutes' | 'exam_topics'> & {
  id: string;
  name: string;
  sprint_start_on: string | null;
  exam_on: string | null;
};

export interface LectureLesson {
  id: string;
  title: string;
  topics: string[];
  slide_name: string | null;
  created_at: string;
}

export async function listLectureSubjects(userId: string, signal: AbortSignal) {
  const { data, error } = await supabase.from(SUBJECTS).select(SUBJECT_FIELDS)
    .eq('user_id', userId).order('created_at').abortSignal(signal);
  if (error) throw error;
  return data as LectureSubject[];
}

export async function createLectureSubject(name: string) {
  const { data, error } = await supabase.from(SUBJECTS).insert({ name })
    .select(SUBJECT_FIELDS).single();
  if (error?.code === '23505') throw new Error('You already have a subject with that name.');
  if (error) throw error;
  return data as LectureSubject;
}

export async function listLectureLessons(userId: string, subjectId: string, signal: AbortSignal) {
  const { data, error } = await supabase.from(LESSONS).select(LESSON_FIELDS)
    .eq('user_id', userId).eq('subject_id', subjectId)
    .order('created_at').order('id').abortSignal(signal);
  if (error) throw error;
  return data as LectureLesson[];
}

export async function readLectureTranscript(id: string, signal: AbortSignal) {
  const { data, error } = await supabase.from(LESSONS).select('transcript')
    .eq('id', id).abortSignal(signal).single();
  if (error) throw error;
  return data.transcript as string;
}

export async function saveLectureLesson(input: {
  id: string; subject_id: string; title: string; transcript: string; topics: string[];
}, userId: string, slides: File | null) {
  if (slides) {
    const { error } = await supabase.storage.from(SLIDES).upload(`${userId}/${input.id}.pdf`, slides, {
      upsert: true,
      contentType: 'application/pdf',
    });
    if (error) throw error;
  }

  const { data, error } = await supabase.from(LESSONS)
    .upsert({ ...input, slide_name: slides?.name || null })
    .select(LESSON_FIELDS).single();
  if (error) throw error;
  return data as LectureLesson;
}

export async function downloadLectureSlides(userId: string, lesson: LectureLesson) {
  const { data, error } = await supabase.storage.from(SLIDES)
    .download(`${userId}/${lesson.id}.pdf`);
  if (error) throw error;
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = lesson.slide_name || 'Lecture slides.pdf';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveLectureSprint(id: string, settings: SprintSettings) {
  const { data, error } = await supabase.from(SUBJECTS).update(settings)
    .eq('id', id).select(SUBJECT_FIELDS).single();
  if (error) throw error;
  return data as LectureSubject;
}
