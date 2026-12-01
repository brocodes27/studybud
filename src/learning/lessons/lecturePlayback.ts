import {
  locate,
  type Lesson,
} from "../../../supabase/functions/_shared/visual-lessons";

type PlaybackOptions = {
  lesson: Lesson;
  audio: Record<string, string>;
  element: HTMLAudioElement;
  position: number;
  onTime: (position: number) => void;
  onEnd: () => void;
  onBlocked: () => void;
  onMissingAudio: (missing: boolean) => void;
};

// Activate the same media element that will narrate after the asynchronous generation.
const silentWav =
  "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==";
export function prepareLectureAudio(element: HTMLAudioElement) {
  element.src = silentWav;
  void element.play().catch(() => {});
}

export function playLecture({
  lesson,
  audio,
  element,
  position,
  onTime,
  onEnd,
  onBlocked,
  onMissingAudio,
}: PlaybackOptions) {
  let active = true;
  let version = 0;
  let step = locate(lesson, position);
  let cursor = position;
  let lastTick = performance.now();
  let lastMovement = lastTick;
  let lastAudioTime = -1;
  let captions = false;
  let metadataReady = false;
  let preload: HTMLAudioElement | null = null;

  function captionsOnly() {
    captions = true;
    element.pause();
    lastTick = performance.now();
    onMissingAudio(Boolean(audio[step.beat.id]));
  }

  function start(at: number) {
    const turn = ++version;
    step = locate(lesson, at);
    cursor = at;
    onTime(at);
    lastMovement = lastTick = performance.now();
    lastAudioTime = -1;
    metadataReady = false;
    const src = audio[step.beat.id];
    captions = !src;
    element.pause();
    onMissingAudio(false);
    if (src) {
      element.src = src;
      const proportion = step.local / step.beat.durationMs;
      element.onloadedmetadata = () => {
        if (!active || turn !== version) return;
        if (Number.isFinite(element.duration) && proportion > 0)
          element.currentTime = element.duration * proportion;
        metadataReady = true;
      };
      element.onended = () => {
        if (active && turn === version && !captions) advance();
      };
      element.onerror = () => {
        if (active && turn === version) captionsOnly();
      };
      void element.play().catch((error: Error) => {
        if (!active || turn !== version || captions) return;
        if (error.name === "NotAllowedError") {
          active = false;
          clearInterval(timer);
          onBlocked();
        } else if (error.name !== "AbortError") captionsOnly();
      });
    }
    const next = lesson.beats[step.index + 1];
    const nextUrl = next && audio[next.id];
    if (nextUrl) {
      preload ??= new Audio();
      preload.preload = "auto";
      preload.src = nextUrl;
    }
  }

  function advance() {
    const end = step.start + step.beat.durationMs;
    if (end >= step.total) {
      active = false;
      clearInterval(timer);
      onTime(step.total);
      onEnd();
    } else start(end);
  }

  function tick() {
    if (!active) return;
    const now = performance.now();
    const elapsed = now - lastTick;
    lastTick = now;
    if (captions) {
      cursor += elapsed * element.playbackRate;
      if (cursor >= step.start + step.beat.durationMs) {
        advance();
        return;
      }
    } else {
      if (element.ended) {
        advance();
        return;
      }
      if (element.currentTime !== lastAudioTime) {
        lastAudioTime = element.currentTime;
        lastMovement = now;
      } else if (now - lastMovement >= 10000) {
        captionsOnly();
        return;
      }
      if (
        !metadataReady ||
        !Number.isFinite(element.duration) ||
        element.duration <= 0
      )
        return;
      // The authored duration and encoded clip duration can differ. Keep this scene
      // on screen until the narrator actually finishes its sentence.
      cursor =
        step.start +
        Math.min(
          step.beat.durationMs - 1,
          (element.currentTime / element.duration) * step.beat.durationMs,
        );
    }
    onTime(cursor);
  }

  const timer = setInterval(tick, 70);
  start(position);
  return {
    updateAudio(updated: Record<string, string>) {
      const id = step.beat.id;
      const retry =
        active && captions && updated[id] && updated[id] !== audio[id];
      audio = updated;
      if (retry) start(cursor);
    },
    jump(at: number) {
      if (!active) return;
      if (at >= step.total) {
        element.pause();
        active = false;
        clearInterval(timer);
        onTime(step.total);
        onEnd();
      } else if (
        at >= step.start &&
        at < step.start + step.beat.durationMs &&
        (captions || (metadataReady && Number.isFinite(element.duration)))
      ) {
        cursor = at;
        lastTick = lastMovement = performance.now();
        if (!captions)
          element.currentTime =
            ((at - step.start) / step.beat.durationMs) * element.duration;
        onTime(at);
      } else start(Math.max(0, at));
    },
    stop() {
      active = false;
      clearInterval(timer);
      element.onended = element.onerror = element.onloadedmetadata = null;
      element.pause();
      element.removeAttribute("src");
      element.load();
      if (preload) {
        preload.removeAttribute("src");
        preload.load();
      }
    },
  };
}
