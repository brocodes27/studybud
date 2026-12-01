import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import {
  locate,
  type Lesson,
} from "../../../supabase/functions/_shared/visual-lessons";
import { layoutCustomScene } from "./customSceneLayout";
import { LessonOpenUIWorkbench } from "./lessonOpenUILibrary";
import { CustomStudioStage } from "./CustomStudioViews";
import { StudioAudioEngine } from "./studioAudio";
import "./custom-scenes.css";

const NOTE_DISPLAY = [
  "C",
  "C♯",
  "D",
  "E♭",
  "E",
  "F",
  "F♯",
  "G",
  "A♭",
  "A",
  "B♭",
  "B",
];

const LETTER_PC: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

interface ExtractedPitch {
  pc: number;
  label: string;
}

function extractPitchClasses(text: string): ExtractedPitch[] {
  const found = new Map<number, ExtractedPitch>();
  const pattern =
    /\b([A-G])(?:(sharp|flat)|([#♯b♭])|\s+(sharp|flat))?(?=$|[\s,.;:!?()/\-–—])/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const letter = match[1];
    const wordAcc = (match[2] || match[4] || "").toLowerCase();
    const symAcc = match[3] || "";
    const hasAcc = Boolean(wordAcc || symAcc);
    if (letter === "A" && !hasAcc) {
      const start = Math.max(0, match.index - 14);
      const end = Math.min(text.length, match.index + match[0].length + 18);
      const around = text.slice(start, end);
      const looksLikeNote =
        /(?:,\s*A\b|\bA\s*,|[-–—/]\s*A\b|\bA\s*[-–—/]|\b(?:note|pitch|key|chord|scale|from|to|and)\s+A\b|\bA\s+(?:major|minor|natural|harmonic|melodic|diminished|augmented|seventh|7|m7|maj7|sus|note|to|and)\b)/.test(
          around,
        );
      if (!looksLikeNote) continue;
    }
    const base = LETTER_PC[letter];
    const delta =
      wordAcc === "sharp" || symAcc === "#" || symAcc === "♯"
        ? 1
        : wordAcc === "flat" || symAcc === "b" || symAcc === "♭"
          ? -1
          : 0;
    const pc = (base + delta + 12) % 12;
    const label =
      delta === 1
        ? `${letter}♯`
        : delta === -1
          ? `${letter}♭`
          : letter;
    if (!found.has(pc)) found.set(pc, { pc, label });
  }
  return Array.from(found.values());
}

function customMidiKeyCenterX(
  midi: number,
  startMidi: number,
  keyCount: number,
  viewWidth = 1000,
): number {
  const isBlack = (pc: number) => [1, 3, 6, 8, 10].includes(pc % 12);
  let totalWhite = 0;
  for (let i = 0; i < keyCount; i++) {
    if (!isBlack((startMidi + i) % 12)) totalWhite++;
  }
  let whiteSeen = 0;
  for (let i = 0; i < keyCount; i++) {
    const m = startMidi + i;
    const black = isBlack(m % 12);
    if (m === midi) {
      return black
        ? (whiteSeen / totalWhite) * viewWidth
        : ((whiteSeen + 0.5) / totalWhite) * viewWidth;
    }
    if (!black) whiteSeen++;
  }
  return viewWidth / 2;
}

export function CustomLessonScene({
  lesson,
  time,
  onAskFollowup,
}: {
  lesson: Lesson;
  time: number;
  onAskFollowup?: (prompt: string) => void;
}) {
  const at = locate(lesson, time);
  const scene = at.beat.scene;
  const marker = `custom-arrow-${useId().replace(/:/g, "")}`;
  const [selected, setSelected] = useState<{
    beat: string;
    node: string;
  } | null>(null);
  const audioRef = useRef<StudioAudioEngine | null>(null);

  useEffect(() => {
    return () => {
      void audioRef.current?.close();
      audioRef.current = null;
    };
  }, []);

  const playMidi = useCallback(async (midi: number, delaySec = 0) => {
    try {
      if (!audioRef.current) audioRef.current = new StudioAudioEngine();
      await audioRef.current.ensureReady();
      if (!audioRef.current.samplesReady) {
        await audioRef.current.preload();
      }
      audioRef.current.playPiano(
        midi,
        audioRef.current.currentTime + delaySec,
        0.86,
        1.8,
      );
    } catch {
      /* Browser audio permissions can block playback until gesture. */
    }
  }, []);

  const musicNotes = useMemo(() => {
    if (!scene || scene.studio) return [];
    const stepText = [
      at.beat.title,
      at.beat.narration,
      scene.caption,
      ...scene.nodes.map((n) => `${n.label} ${n.detail || ""}`),
    ].join(" ");
    const isMusic =
      /\b(music|musical|scales?|chords?|minor|major|pentatonic|intervals?|semitones?|half[- ]steps?|whole[- ]steps?|octaves?|triads?|harmony)\b/i.test(
        `${lesson.title} ${stepText}`,
      );
    if (!isMusic) return [];
    return extractPitchClasses(stepText);
  }, [lesson.title, at.beat.title, at.beat.narration, scene]);

  useEffect(() => {
    if (musicNotes.length > 0) StudioAudioEngine.warmCache();
  }, [musicNotes.length]);

  const layout = useMemo(
    () => (scene && !scene.studio && scene.nodes.length > 0 ? layoutCustomScene(scene) : null),
    [scene],
  );

  if (!scene)
    return <p>This step is available in the explanation.</p>;

  if (scene.studio) {
    return (
      <div className="custom-lesson-scene">
        <CustomStudioStage
          studio={scene.studio}
          beatId={at.beat.id}
          beatTitle={at.beat.title}
          beatIndex={at.index}
          totalBeats={lesson.beats.length}
          beatProgress={at.progress}
          caption={scene.caption}
          reference={lesson.photos.find((photo) => photo.beatId === at.beat.id)}
          onAskFollowup={onAskFollowup}
        />
      </div>
    );
  }

  if (!layout)
    return <p>This step is available in the explanation.</p>;

  const activeIndex = Math.min(
    layout.nodes.length - 1,
    Math.floor(at.progress * layout.nodes.length),
  );
  const activeNode = layout.nodes[activeIndex];
  const detail =
    selected?.beat === at.beat.id
      ? layout.nodes.find((n) => n.id === selected.node)
      : null;
  const activeId = detail?.id || activeNode?.id;
  const activePitchSet = new Set(musicNotes.map((n) => n.pc));
  const rootPc = musicNotes[0]?.pc;

  const playExtractedNotes = () => {
    if (!musicNotes.length) return;
    let lastMidi = 59 + musicNotes[0].pc;
    if (lastMidi < 60) lastMidi += 12;
    void playMidi(lastMidi, 0);
    musicNotes.slice(1).forEach((n, idx) => {
      let nextMidi = 60 + n.pc;
      while (nextMidi <= lastMidi) nextMidi += 12;
      lastMidi = nextMidi;
      void playMidi(nextMidi, (idx + 1) * 0.24);
    });
  };

  return (
    <div className="custom-lesson-scene">
      <div className="custom-scene-heading">
        <span>{at.beat.title}</span>
        <small>
          Step {at.index + 1} of {lesson.beats.length} · Select a part to
          explore
        </small>
      </div>
      <div className="custom-scene-board">
        <svg viewBox={layout.viewBox} role="group" aria-label={scene.caption}>
          <defs>
            <marker
              id={marker}
              viewBox="0 0 12 12"
              refX="11"
              refY="6"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path
                d="M1 1L11 6L1 11"
                fill="none"
                stroke="context-stroke"
                strokeWidth="1.6"
              />
            </marker>
          </defs>
          <g className="custom-scene-links">
            {layout.links.map((link) => {
              const linkActive =
                link.fromId === activeId || link.toId === activeId;
              return (
                <g
                  key={`link:${link.fromId}:${link.toId}:${link.index}`}
                  className={`custom-scene-link ${linkActive ? "is-active" : ""}`}
                >
                  <path
                    d={link.path}
                    fill="none"
                    markerEnd={`url(#${marker})`}
                  />
                </g>
              );
            })}
          </g>
          <g className="custom-scene-nodes">
            {layout.nodes.map((node, index) => {
              const isSelected = detail?.id === node.id;
              const isActive = index === activeIndex;
              const isVisited = index < activeIndex;
              const showPreview = Boolean(node.subtitle && node.height >= 100);
              const insetX = node.shape === "ellipse" ? node.width * 0.14 : 16;
              const insetY = node.shape === "ellipse" ? node.height * 0.14 : 12;
              return (
                <g
                  key={`${at.beat.id}:${node.id}`}
                  className={`custom-scene-node tone-${node.tone} ${isSelected ? "selected" : ""} ${isActive ? "is-active" : ""} ${isVisited ? "is-visited" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.label}. ${node.detail || "Select to focus"}`}
                  aria-pressed={isSelected}
                  onClick={() =>
                    setSelected({ beat: at.beat.id, node: node.id })
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelected({ beat: at.beat.id, node: node.id });
                    }
                  }}
                >
                  {node.shape === "ellipse" ? (
                    <ellipse
                      cx={node.cx}
                      cy={node.cy}
                      rx={node.width / 2}
                      ry={node.height / 2}
                    />
                  ) : (
                    <rect
                      x={node.x}
                      y={node.y}
                      width={node.width}
                      height={node.height}
                      rx="18"
                    />
                  )}
                  <foreignObject
                    x={node.x + insetX}
                    y={node.y + insetY}
                    width={Math.max(40, node.width - insetX * 2)}
                    height={Math.max(40, node.height - insetY * 2)}
                  >
                    <div className="custom-node-body">
                      <span className="custom-node-step">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div className="custom-node-label">{node.label}</div>
                      {showPreview && (
                        <div className="custom-node-sub">{node.subtitle}</div>
                      )}
                    </div>
                  </foreignObject>
                </g>
              );
            })}
          </g>
          <g className="custom-scene-link-labels">
            {layout.links.map((link) => {
              if (!link.label || !link.pillWidth) return null;
              const linkActive =
                link.fromId === activeId || link.toId === activeId;
              return (
                <g
                  key={`label:${link.fromId}:${link.toId}:${link.index}`}
                  className={`custom-scene-link-label ${linkActive ? "is-active" : ""}`}
                >
                  <rect
                    x={link.lx - link.pillWidth / 2}
                    y={link.ly - link.pillHeight / 2}
                    width={link.pillWidth}
                    height={link.pillHeight}
                    rx="14"
                    className="custom-link-pill"
                  />
                  <text
                    x={link.lx}
                    y={link.ly + 4.5}
                    textAnchor="middle"
                  >
                    {link.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      <p className="custom-scene-caption">{scene.caption}</p>
      <div className="custom-scene-pills" role="list" aria-label="Diagram parts">
        {layout.nodes.map((node, index) => {
          const active =
            detail?.id === node.id || (!detail && index === activeIndex);
          return (
            <button
              key={node.id}
              type="button"
              role="listitem"
              className={`custom-scene-pill tone-${node.tone} ${active ? "is-active" : ""}`}
              onClick={() => setSelected({ beat: at.beat.id, node: node.id })}
            >
              <span>{String(index + 1).padStart(2, "0")}</span>
              {node.label}
            </button>
          );
        })}
      </div>
      {detail && (
        <section className="custom-scene-detail" aria-live="polite">
          <div className="custom-detail-head">
            <strong>{detail.label}</strong>
            <button type="button" onClick={() => setSelected(null)}>
              Clear selection
            </button>
          </div>
          <p>{detail.detail || scene.caption}</p>
        </section>
      )}
      <LessonOpenUIWorkbench
        scene={scene}
        layout={layout}
        activeIndex={activeIndex}
        selectedNodeId={detail?.id || null}
        onFocusNode={(nodeId) =>
          setSelected((prev) =>
            prev?.beat === at.beat.id && prev?.node === nodeId
              ? null
              : { beat: at.beat.id, node: nodeId },
          )
        }
        onAskFollowup={onAskFollowup}
      />
      {musicNotes.length > 0 &&
        (() => {
          const scaleMidis: number[] = [];
          let lastMidi = 60 + musicNotes[0].pc;
          scaleMidis.push(lastMidi);
          musicNotes.slice(1).forEach((n) => {
            let nextMidi = 60 + n.pc;
            while (nextMidi <= lastMidi) nextMidi += 12;
            lastMidi = nextMidi;
            scaleMidis.push(nextMidi);
          });
          if (scaleMidis.length >= 2 && scaleMidis[0] + 12 <= 84) {
            scaleMidis.push(scaleMidis[0] + 12);
          }
          return (
            <section
              className="custom-music-strip"
              aria-label="Interactive piano and notes"
            >
              <div className="custom-music-head">
                <div className="custom-note-badges">
                  <span className="custom-kb-tag">KEYBOARD</span>
                  <span className="custom-kb-legend">
                    <em className="is-tone">T</em> tone ·{" "}
                    <em className="is-semi">S</em> semitone
                  </span>
                  {musicNotes.map((n, i) => (
                    <button
                      key={`${n.pc}:${i}`}
                      type="button"
                      className={i === 0 ? "is-root" : ""}
                      onClick={() => void playMidi(60 + n.pc)}
                    >
                      {n.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="custom-play-notes"
                  onClick={playExtractedNotes}
                >
                  <Volume2 size={14} />
                  Hear notes
                </button>
              </div>
              {scaleMidis.length >= 2 && (
                <svg
                  className="custom-interval-arcs"
                  viewBox="0 0 1000 34"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {scaleMidis.slice(0, -1).map((m, idx) => {
                    const mNext = scaleMidis[idx + 1];
                    if (m < 60 || mNext > 84) return null;
                    const diff = mNext - m;
                    if (diff < 1 || diff > 3) return null;
                    const x1 = customMidiKeyCenterX(m, 60, 25, 1000);
                    const x2 = customMidiKeyCenterX(mNext, 60, 25, 1000);
                    const semi = diff === 1;
                    const mx = (x1 + x2) / 2;
                    return (
                      <g
                        key={`${m}:${mNext}`}
                        className={semi ? "arc-semitone" : "arc-tone"}
                      >
                        <path
                          d={`M${x1.toFixed(1)} 32 Q${mx.toFixed(1)} 6 ${x2.toFixed(1)} 32`}
                          fill="none"
                        />
                        <circle cx={mx} cy="14" r="7.5" />
                        <text x={mx} y="17.5" textAnchor="middle">
                          {semi ? "S" : "T"}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
              <div
                className="custom-piano"
                role="group"
                aria-label="Piano strip"
              >
                {Array.from({ length: 25 }, (_, i) => {
                  const midi = 60 + i;
                  const pc = midi % 12;
                  const black = [1, 3, 6, 8, 10].includes(pc);
                  const lit = activePitchSet.has(pc);
                  const isRoot = pc === rootPc;
                  return (
                    <button
                      key={midi}
                      type="button"
                      className={`${black ? "black" : "white"} ${lit ? "lit" : ""} ${isRoot ? "root" : ""}`}
                      aria-label={`Play ${NOTE_DISPLAY[pc]} ${Math.floor(midi / 12) - 1}`}
                      onClick={() => void playMidi(midi)}
                    >
                      {(!black || lit) && NOTE_DISPLAY[pc]}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })()}
    </div>
  );
}
