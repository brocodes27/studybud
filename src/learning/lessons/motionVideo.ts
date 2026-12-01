import type { MotionLayer, MotionStudio, SceneTone } from "../../../supabase/functions/_shared/custom-scene";
import { locate, type Lesson, type Photo } from "../../../supabase/functions/_shared/visual-lessons";

export const MOTION_WIDTH = 960;
export const MOTION_HEIGHT = 540;
const COLORS: Record<SceneTone, string> = {
  mint: "#6ee7be", blue: "#8cc9fa", purple: "#c5adff", amber: "#ffd27b", rose: "#ff9cae", neutral: "#ecf3f2",
};
const BACKGROUND = "#101a20";
const paths = new WeakMap<MotionLayer, Path2D>();

export function motionPosition(layer: MotionLayer, progress: number) {
  let previous = { at: 0, x: layer.x, y: layer.y, opacity: layer.opacity };
  for (const next of layer.frames) {
    if (progress <= next.at) {
      const mix = Math.max(0, (progress - previous.at) / (next.at - previous.at));
      return {
        x: previous.x + (next.x - previous.x) * mix,
        y: previous.y + (next.y - previous.y) * mix,
        opacity: previous.opacity + (next.opacity - previous.opacity) * mix,
      };
    }
    previous = next;
  }
  return previous;
}

export function loadMotionImage(photo: Photo, signal: AbortSignal): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (signal.aborted) { resolve(null); return; }
    const image = new Image();
    const done = (result: HTMLImageElement | null) => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      image.onload = image.onerror = null;
      resolve(result);
    };
    const abort = () => {
      done(null);
      image.removeAttribute("src");
    };
    const timer = window.setTimeout(abort, 5000);
    signal.addEventListener("abort", abort, { once: true });
    image.crossOrigin = "anonymous";
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = photo.url;
  });
}

export function drawMotion(ctx: CanvasRenderingContext2D, studio: MotionStudio, progress: number, image?: HTMLImageElement | null) {
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, MOTION_WIDTH, MOTION_HEIGHT);
  for (const layer of studio.layers) {
    const { x, y, opacity } = motionPosition(layer, progress);
    if (opacity <= 0) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = ctx.strokeStyle = COLORS[layer.tone];
    switch (layer.shape) {
      case "text":
        ctx.font = `600 ${layer.size}px system-ui, sans-serif`;
        ctx.fillText(layer.label, 0, 0, Math.max(1, MOTION_WIDTH - x - 20));
        break;
      case "circle":
        ctx.beginPath();
        ctx.arc(0, 0, layer.radius, 0, Math.PI * 2);
        ctx.fill();
        break;
      case "rect":
        ctx.fillRect(0, 0, layer.width, layer.height);
        break;
      case "path": {
        let path = paths.get(layer);
        if (!path) {
          path = new Path2D(layer.path);
          paths.set(layer, path);
        }
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke(path);
        break;
      }
    }
    ctx.restore();
  }
  if (image && studio.assetArea) {
    const { x, y, width, height } = studio.assetArea;
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
  }
}

export function isMotionLesson(lesson: Lesson) {
  return lesson.beats.every((beat) => beat.scene?.studio?.kind === "motion");
}

const CAPTION_HEIGHT = 120;
function paintVideoFrame(ctx: CanvasRenderingContext2D, lesson: Lesson, time: number, images: Record<string, HTMLImageElement | null>) {
  const { beat, progress } = locate(lesson, time);
  const studio = beat.scene?.studio;
  if (studio?.kind !== "motion") return;
  const image = images[beat.id];
  drawMotion(ctx, studio, progress, image);
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, MOTION_HEIGHT, MOTION_WIDTH, CAPTION_HEIGHT);
  ctx.fillStyle = COLORS.mint;
  ctx.font = "600 22px system-ui, sans-serif";
  ctx.fillText(beat.title, 36, MOTION_HEIGHT + 26, MOTION_WIDTH - 72);
  ctx.fillStyle = COLORS.neutral;
  ctx.font = "17px system-ui, sans-serif";
  let row = "";
  let y = MOTION_HEIGHT + 52;
  for (const word of (beat.scene?.caption ?? "").split(/\s+/)) {
    const next = row ? `${row} ${word}` : word;
    if (row && ctx.measureText(next).width > MOTION_WIDTH - 72) {
      ctx.fillText(row, 36, y);
      y += 22;
      row = word;
    } else row = next;
  }
  if (row) ctx.fillText(row, 36, y, MOTION_WIDTH - 72);
  const credit = image && lesson.photos.find((photo) => photo.beatId === beat.id);
  if (credit) {
    ctx.font = "13px system-ui, sans-serif";
    ctx.fillText(`${credit.title} · ${credit.credit} · ${credit.license}`, 36, MOTION_HEIGHT + 109, MOTION_WIDTH - 72);
  }
}

export async function recordMotionVideo(lesson: Lesson, audio: Record<string, string>, signal: AbortSignal) {
  if (!isMotionLesson(lesson) || typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream)
    throw new Error("Video download is not available in this browser.");
  const canvas = document.createElement("canvas");
  canvas.width = MOTION_WIDTH;
  canvas.height = MOTION_HEIGHT + CAPTION_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not start the video renderer.");
  const sound = lesson.beats.some((beat) => !!audio[beat.id]) ? new AudioContext() : null;
  let stream: MediaStream | undefined;
  try {
    if (sound) await sound.resume();
    const clipsPromise = Promise.all(lesson.beats.map(async (beat) => {
      if (!sound || !audio[beat.id]) return null;
      const response = await fetch(audio[beat.id], { signal });
      if (!response.ok) throw new Error("Narration expired. Reopen the lesson and try again.");
      return sound.decodeAudioData(await response.arrayBuffer());
    }));
    const imagesPromise = Promise.all(lesson.photos.flatMap((photo) => {
      const beatId = photo.beatId;
      if (!beatId) return [];
      const studio = lesson.beats.find((beat) => beat.id === beatId)?.scene?.studio;
      if (studio?.kind !== "motion" || !studio.assetArea) return [];
      return [loadMotionImage(photo, signal).then((image) => [beatId, image] as const)];
    }));
    const [clips, imageEntries] = await Promise.all([clipsPromise, imagesPromise]);
    const images = Object.fromEntries(imageEntries);
    signal.throwIfAborted();
    paintVideoFrame(ctx, lesson, 0, images);
    stream = canvas.captureStream(30);
    const mix = sound?.createMediaStreamDestination();
    mix?.stream.getAudioTracks().forEach((track) => stream!.addTrack(track));
    const mimeType = ["video/webm;codecs=vp9,opus", "video/webm", "video/mp4"]
      .find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const total = locate(lesson, 0).total;
    const blob = await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      let frame = 0;
      const cleanup = () => {
        cancelAnimationFrame(frame);
        signal.removeEventListener("abort", abort);
      };
      const abort = () => {
        cleanup();
        if (recorder.state !== "inactive") recorder.stop();
        reject(signal.reason);
      };
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = () => {
        cleanup();
        reject(new Error("The video encoder stopped unexpectedly."));
      };
      recorder.onstop = () => {
        cleanup();
        const file = new Blob(chunks, { type: recorder.mimeType });
        if (file.size) resolve(file);
        else reject(new Error("No video frames were recorded."));
      };
      signal.addEventListener("abort", abort, { once: true });
      recorder.start(1000);
      const start = performance.now();
      if (sound && mix) {
        let at = sound.currentTime;
        lesson.beats.forEach((beat, index) => {
          const clip = clips[index];
          if (clip) {
            const source = sound.createBufferSource();
            source.buffer = clip;
            source.connect(mix);
            source.start(at, 0, Math.min(clip.duration, beat.durationMs / 1000));
          }
          at += beat.durationMs / 1000;
        });
      }
      const tick = (now: number) => {
        const elapsed = Math.min(total, now - start);
        paintVideoFrame(ctx, lesson, elapsed, images);
        if (elapsed < total) frame = requestAnimationFrame(tick);
        else recorder.stop();
      };
      frame = requestAnimationFrame(tick);
    });
    return { blob, extension: blob.type.includes("mp4") ? "mp4" : "webm" };
  } finally {
    stream?.getTracks().forEach((track) => track.stop());
    if (sound) await sound.close().catch(() => {});
  }
}
