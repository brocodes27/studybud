import React, { useEffect, useMemo, useRef, useState } from "react";
import { Film, Pause, Play, RotateCcw } from "lucide-react";
import type { MotionStudio as MotionSetup } from "../../../supabase/functions/_shared/custom-scene";
import type { Lesson, Photo } from "../../../supabase/functions/_shared/visual-lessons";
import {
  analyzeMotionScene,
  drawMotion,
  hitTestMotionLayer,
  loadMotionImage,
  MOTION_HEIGHT,
  MOTION_PALETTE,
  MOTION_WIDTH,
  motionKeyframes,
  motionPosition,
  recordMotionVideo,
} from "./motionVideo";

const DISPLAY_SCALE = 2;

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
  const [manualProgress, setManualProgress] = useState<number | null>(null);
  const [scrubPlaying, setScrubPlaying] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const image = reference && loadedImage?.url === reference.url ? loadedImage.image : null;
  const keyframes = useMemo(() => motionKeyframes(studio), [studio]);
  const analysis = useMemo(() => analyzeMotionScene(studio), [studio]);

  const activeProgress = Math.max(0, Math.min(1, manualProgress ?? progress));

  useEffect(() => {
    setManualProgress(null);
    setScrubPlaying(false);
    setSelectedIndex(null);
  }, [studio]);

  useEffect(() => {
    if (!studio.assetArea || !reference) return;
    const controller = new AbortController();
    void loadMotionImage(reference, controller.signal).then((asset) => {
      if (asset && !controller.signal.aborted) setLoadedImage({ url: reference.url, image: asset });
    });
    return () => controller.abort();
  }, [studio.assetArea, reference]);

  useEffect(() => {
    if (!scrubPlaying) return;
    let frameId = 0;
    const startVal = activeProgress >= 0.99 ? 0 : activeProgress;
    const startedAt = performance.now() - startVal * 5000;
    const tick = (now: number) => {
      const next = Math.min(1, (now - startedAt) / 5000);
      setManualProgress(next);
      if (next < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        setScrubPlaying(false);
      }
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [scrubPlaying]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = canvas.current;
    const context = el?.getContext?.("2d");
    if (!el || !context) return;
    context.save();
    context.setTransform(DISPLAY_SCALE, 0, 0, DISPLAY_SCALE, 0, 0);
    drawMotion(context, studio, activeProgress, image, {
      highlightIndex: selectedIndex,
      title,
      caption,
    });
    context.restore();
  }, [studio, activeProgress, image, selectedIndex, title, caption]);

  const selectedLayer = selectedIndex !== null ? studio.layers[selectedIndex] : null;
  const selectedMeta = selectedIndex !== null ? analysis.inspectables.find((item) => item.index === selectedIndex) : null;
  const selectedPos = selectedLayer ? motionPosition(selectedLayer, activeProgress) : null;

  const handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const el = canvas.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = ((event.clientX - rect.left) / rect.width) * MOTION_WIDTH;
    const py = ((event.clientY - rect.top) / rect.height) * MOTION_HEIGHT;
    const hit = hitTestMotionLayer(studio, activeProgress, px, py);
    setSelectedIndex((prev) => (prev === hit ? null : hit));
  };

  return (
    <div className="ls-motion">
      <div className="ls-motion-stage">
        <canvas
          ref={canvas}
          className="ls-motion-frame"
          width={MOTION_WIDTH * DISPLAY_SCALE}
          height={MOTION_HEIGHT * DISPLAY_SCALE}
          onClick={handleCanvasClick}
          role="img"
          aria-label={`${title}. ${caption}`}
        >
          {caption}
        </canvas>
      </div>

      <div className="ls-motion-hud" aria-label="Motion timeline controls">
        <div className="ls-motion-controls">
          <button
            type="button"
            className="ls-motion-btn"
            aria-label={scrubPlaying ? "Pause step animation" : "Play step animation"}
            onClick={() => {
              if (!scrubPlaying && activeProgress >= 0.99) setManualProgress(0);
              setScrubPlaying((v) => !v);
            }}
          >
            {scrubPlaying ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
            <span>{scrubPlaying ? "Pause" : "Play phase"}</span>
          </button>
          <input
            type="range"
            className="ls-motion-range"
            aria-label="Animation progress"
            min={0}
            max={100}
            step={1}
            value={Math.round(activeProgress * 100)}
            onChange={(e) => {
              setScrubPlaying(false);
              setManualProgress(Number(e.target.value) / 100);
            }}
          />
          <span className="ls-motion-pct">{Math.round(activeProgress * 100)}%</span>
          {manualProgress !== null && (
            <button
              type="button"
              className="ls-motion-btn is-sync"
              aria-label="Sync to narration"
              onClick={() => {
                setScrubPlaying(false);
                setManualProgress(null);
              }}
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>Sync</span>
            </button>
          )}
        </div>

        <div className="ls-motion-meta-row">
          <div className="ls-motion-stops" role="group" aria-label="Keyframe stops">
            {keyframes.map((stop, idx) => {
              const isNear = Math.abs(activeProgress - stop) < 0.04;
              return (
                <button
                  key={stop}
                  type="button"
                  className={`ls-motion-stop ${isNear ? "is-active" : ""}`}
                  onClick={() => {
                    setScrubPlaying(false);
                    setManualProgress(stop);
                  }}
                >
                  {idx === 0 ? "Start" : idx === keyframes.length - 1 ? "End" : `${Math.round(stop * 100)}%`}
                </button>
              );
            })}
          </div>

          {analysis.inspectables.length > 0 && (
            <div className="ls-motion-entities" role="group" aria-label="Inspect elements">
              {analysis.inspectables.map((item) => {
                const isSelected = selectedIndex === item.index;
                const stroke = MOTION_PALETTE[item.tone]?.stroke ?? "#61e4be";
                return (
                  <button
                    key={item.index}
                    type="button"
                    className={`ls-motion-entity ${isSelected ? "is-selected" : ""}`}
                    onClick={() => setSelectedIndex((prev) => (prev === item.index ? null : item.index))}
                  >
                    <i style={{ background: stroke }} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selectedMeta && selectedPos && (
          <div className="ls-motion-inspector" role="status">
            <strong>{selectedMeta.label}</strong>
            <span>
              x: {Math.round(selectedPos.x)}px · y: {Math.round(selectedPos.y)}px · visibility: {Math.round(selectedPos.opacity * 100)}%
            </span>
          </div>
        )}
      </div>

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
