import { useEffect, useRef, useState } from "react";
import { Film } from "lucide-react";
import type { MotionStudio as MotionSetup } from "../../../supabase/functions/_shared/custom-scene";
import type { Lesson, Photo } from "../../../supabase/functions/_shared/visual-lessons";
import { drawMotion, loadMotionImage, MOTION_HEIGHT, MOTION_WIDTH, recordMotionVideo } from "./motionVideo";
import "./motion-studio.css";

export function MotionStudio({ studio, title, caption, progress, reference }: {
  studio: MotionSetup;
  title: string;
  caption: string;
  progress: number;
  reference?: Photo;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [brokenImage, setBrokenImage] = useState("");
  const [loadedImage, setLoadedImage] = useState<{ url: string; image: HTMLImageElement } | null>(null);
  const image = reference && loadedImage?.url === reference.url ? loadedImage.image : null;
  useEffect(() => {
    if (!studio.assetArea || !reference) return;
    const controller = new AbortController();
    void loadMotionImage(reference, controller.signal).then((asset) => {
      if (asset && !controller.signal.aborted) setLoadedImage({ url: reference.url, image: asset });
    });
    return () => controller.abort();
  }, [studio.assetArea, reference]);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context) drawMotion(context, studio, progress, image);
  }, [studio, progress, image]);

  return (
    <div className="ls-motion">
      <canvas ref={canvas} className="ls-motion-frame" width={MOTION_WIDTH} height={MOTION_HEIGHT}
        role="img" aria-label={`${title}. ${caption}`}>
        {caption}
      </canvas>
      {reference && (
        <details className="ls-motion-reference">
          <summary>See the reference image</summary>
          <figure>
            {brokenImage !== reference.url && (
              <img src={reference.url} alt={reference.title} loading="lazy"
                onError={() => setBrokenImage(reference.url)} />
            )}
            <figcaption>
              <a href={reference.page} target="_blank" rel="noreferrer">{reference.title}</a>
              <span>{reference.credit} · {reference.license}</span>
            </figcaption>
          </figure>
        </details>
      )}
    </div>
  );
}

export function MotionVideoDownload({ lesson, audio }: { lesson: Lesson; audio: Record<string, string> }) {
  const active = useRef<AbortController | null>(null);
  const [recording, setRecording] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  const download = async () => {
    const controller = new AbortController();
    active.current = controller;
    setRecording(true);
    setMessage("Rendering the video in real time. Keep this tab open.");
    try {
      const { blob, extension } = await recordMotionVideo(lesson, audio, controller.signal);
      controller.signal.throwIfAborted();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${lesson.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "curve-lesson"}.${extension}`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setMessage("Video downloaded.");
    } catch (error) {
      if (!controller.signal.aborted)
        setMessage(error instanceof Error ? error.message : "Could not export this video.");
    } finally {
      if (active.current === controller && !controller.signal.aborted) {
        active.current = null;
        setRecording(false);
      }
    }
  };

  return (
    <div className="ls-motion-download">
      <button className="ls-artifact-button" type="button" onClick={() => {
        if (recording) {
          active.current?.abort();
          active.current = null;
          setRecording(false);
          setMessage("Video export cancelled.");
        } else void download();
      }}>
        <Film size={16} aria-hidden="true" /> {recording ? "Cancel export" : "Download video"}
      </button>
      {message && <span role="status">{message}</span>}
    </div>
  );
}
