import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Code2,
  Crosshair,
  ExternalLink,
  Grid2x2,
  Image as ImageIcon,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Sliders,
  Tag,
  Volume2,
} from "lucide-react";
import {
  PYTHON,
  breadboardNet,
  locate,
  projectile,
  sortTrace,
  type Config,
  type Lesson,
} from "../../../supabase/functions/_shared/visual-lessons";
import "./scenes.css";
import { CustomLessonScene } from "./CustomLessonScene";
import { StudioAudioEngine, voicingForChordBar } from "./studioAudio";

type Props = {
  lesson: Lesson;
  time: number;
  onConfigChange: (config: Config) => void;
  onAskFollowup?: (prompt: string) => void;
  playing?: boolean;
  speed?: number;
  muted?: boolean;
  fetchPronunciationAudio?: (
    word: string,
    language: string,
    signal: AbortSignal,
  ) => Promise<ArrayBuffer>;
};
const fmt = (n: number, places = 1) => n.toFixed(places).replace(/\.0$/, "");
function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  unit = "",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  unit?: string;
}) {
  return (
    <label className="ls-slider">
      <span>
        {label}
        <strong>
          {fmt(value, step < 1 ? 1 : 0)}
          {unit}
        </strong>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
function Stats({ items }: { items: [string, string][] }) {
  return (
    <dl className="ls-stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
const ALGO_PRESETS: { label: string; values: number[] }[] = [
  { label: "Reversed 4", values: [4, 3, 2, 1] },
  { label: "Reversed 8", values: [8, 7, 6, 5, 4, 3, 2, 1] },
  { label: "Already sorted", values: [1, 2, 3, 4, 5, 6] },
  { label: "Mixed 5", values: [5, 1, 4, 2, 8] },
];

function Algorithm({ lesson, time, onConfigChange }: Props) {
  const trace = useMemo(
    () => sortTrace(lesson.config.values),
    [lesson.config.values],
  );
  const at = locate(lesson, time);
  const next = lesson.beats[at.index + 1]?.event ?? trace.length - 1;
  const eventFloat = Math.min(
    trace.length - 1,
    at.beat.event + (next - at.beat.event) * at.progress,
  );
  const eventIndex = Math.floor(eventFloat);
  const [manualStep, setManualStep] = useState<number | null>(null);
  const [stepPlaying, setStepPlaying] = useState(false);

  useEffect(() => {
    setManualStep(null);
    setStepPlaying(false);
  }, [time, lesson.config.values]);

  useEffect(() => {
    if (!stepPlaying) return;
    const timer = window.setInterval(() => {
      setManualStep((prev) => {
        const cur = prev ?? eventIndex;
        if (cur >= trace.length - 1) {
          setStepPlaying(false);
          return trace.length - 1;
        }
        return cur + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [stepPlaying, eventIndex, trace.length]);

  const shownIndex = Math.max(
    0,
    Math.min(trace.length - 1, manualStep ?? eventIndex),
  );
  const event = trace[shownIndex] ?? trace[trace.length - 1];
  const max = Math.max(...lesson.config.values);
  const width = 500 / event.values.length;
  const [showCode, setShowCode] = useState(true);
  const [draft, setDraft] = useState(lesson.config.values.join(", "));
  const [error, setError] = useState("");
  useEffect(
    () => setDraft(lesson.config.values.join(", ")),
    [lesson.config.values],
  );
  function apply() {
    const values = draft
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (
      values.length < 2 ||
      values.length > 12 ||
      values.some((n) => !Number.isFinite(n) || n < 1 || n > 100)
    ) {
      setError("Enter 2–12 numbers between 1 and 100.");
      return;
    }
    setError("");
    onConfigChange({ ...lesson.config, values });
  }

  const comparePair =
    event.compare.length === 2
      ? [
          Math.min(event.compare[0], event.compare[1]),
          Math.max(event.compare[0], event.compare[1]),
        ]
      : null;

  return (
    <div className={`ls-algorithm ${showCode ? "show-code" : ""}`}>
      <div className="ls-algo-visual">
        <div className="ls-caption">
          {event.swapped
            ? "Swap the highlighted neighbors"
            : event.compare.length
              ? "Compare neighboring values"
              : "Follow the array from left to right"}
        </div>
        <svg
          viewBox="0 0 580 310"
          role="img"
          aria-label={`Array ${event.values.join(", ")}. ${event.comparisons} comparisons and ${event.swaps} swaps.`}
        >
          <defs>
            <linearGradient id="sort-bar-muted" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--bar)" />
              <stop offset="1" stopColor="var(--bar)" stopOpacity=".5" />
            </linearGradient>
            <linearGradient id="sort-bar-complete" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--sorted)" />
              <stop offset="1" stopColor="var(--sorted)" stopOpacity=".75" />
            </linearGradient>
          </defs>
          <line x1="35" y1="266" x2="550" y2="266" className="ls-axis" />
          {comparePair &&
            (() => {
              const [c0, c1] = comparePair;
              const h0 = 60 + (event.values[c0] / max) * 150;
              const h1 = 60 + (event.values[c1] / max) * 150;
              const topY = 266 - Math.max(h0, h1) - 10;
              const leftX = c0 * width + 39;
              const boxW = (c1 - c0 + 1) * width;
              return (
                <rect
                  x={leftX}
                  y={topY}
                  width={Math.max(24, boxW)}
                  height={Math.max(h0, h1) + 16}
                  rx="7"
                  fill="none"
                  stroke="var(--mint)"
                  strokeWidth="1.6"
                  opacity="0.7"
                />
              );
            })()}
          {event.values.map((v, i) => {
            const active = event.compare.includes(i);
            let x = i * width + 45;
            const p = Math.min(1, (eventFloat - eventIndex) * 3);
            if (
              manualStep === null &&
              event.swapped &&
              p < 1 &&
              event.compare.length === 2
            ) {
              if (i === event.compare[0]) x += width * (1 - p);
              if (i === event.compare[1]) x -= width * (1 - p);
            }
            const height = 60 + (v / max) * 150;
            return (
              <g key={i} transform={`translate(${x},0)`}>
                <rect
                  y={266 - height}
                  width={Math.max(8, width - 12)}
                  height={height}
                  rx="4"
                  className={active ? "comparison-bar" : ""}
                  fill={
                    active
                      ? "var(--comparison)"
                      : i >= event.values.length - event.sorted
                        ? "url(#sort-bar-complete)"
                        : "url(#sort-bar-muted)"
                  }
                />
                <text
                  x={(width - 12) / 2}
                  y={250 - height}
                  textAnchor="middle"
                  className="ls-number"
                >
                  {v}
                </text>
                <text
                  x={(width - 12) / 2}
                  y="291"
                  textAnchor="middle"
                  className="ls-small"
                >
                  {v}
                </text>
              </g>
            );
          })}
        </svg>
        <Stats
          items={[
            [
              "This step",
              event.compare.length
                ? `${event.values[event.compare[0]]} ${event.swapped ? "> " : "≤ "}${event.values[event.compare[1]]}: ${event.swapped ? "swap" : "keep"}`
                : event.sorted >= event.values.length - 1
                  ? `Sorted: ${event.comparisons} comparisons, ${event.swaps} swaps`
                  : "Ready to compare",
            ],
            ["Comparisons", String(event.comparisons)],
            ["Swaps", String(event.swaps)],
            ["Worst case", "O(n²)"],
          ]}
        />
        <div className="ls-step-transport" aria-label="Algorithm step controls">
          <button
            type="button"
            className="ls-step-btn"
            aria-label="First algorithm step"
            onClick={() => {
              setStepPlaying(false);
              setManualStep(0);
            }}
          >
            <SkipBack size={13} />
          </button>
          <button
            type="button"
            className="ls-step-btn"
            aria-label="Previous comparison step"
            onClick={() => {
              setStepPlaying(false);
              setManualStep(Math.max(0, shownIndex - 1));
            }}
          >
            ‹
          </button>
          <button
            type="button"
            className="ls-step-play"
            aria-label={stepPlaying ? "Pause step trace" : "Play step trace"}
            onClick={() => {
              if (shownIndex >= trace.length - 1) setManualStep(0);
              setStepPlaying((v) => !v);
            }}
          >
            {stepPlaying ? <Pause size={13} /> : <Play size={13} />}
          </button>
          <button
            type="button"
            className="ls-step-btn"
            aria-label="Next comparison step"
            onClick={() => {
              setStepPlaying(false);
              setManualStep(Math.min(trace.length - 1, shownIndex + 1));
            }}
          >
            ›
          </button>
          <button
            type="button"
            className="ls-step-btn"
            aria-label="Final algorithm step"
            onClick={() => {
              setStepPlaying(false);
              setManualStep(trace.length - 1);
            }}
          >
            <SkipForward size={13} />
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(0, trace.length - 1)}
            value={shownIndex}
            aria-label="Algorithm step scrubber"
            onChange={(e) => {
              setStepPlaying(false);
              setManualStep(Number(e.target.value));
            }}
          />
          <span className="ls-step-counter">
            Step {shownIndex + 1} of {trace.length}
          </span>
        </div>
      </div>
      <div className="ls-code">
        <div className="ls-ide-bar">
          <button
            type="button"
            className="ls-code-heading"
            onClick={() => setShowCode((v) => !v)}
            aria-expanded={showCode}
          >
            <Code2 size={13} />
            {"‹ ›"} main.py <span>{showCode ? "Hide" : "Show"}</span>
          </button>
          <span className="ls-ide-line">Line {event.line}</span>
        </div>
        <pre>
          {PYTHON.map((line, i) => (
            <div key={i} className={event.line === i + 1 ? "active" : ""}>
              <span>{i + 1}</span>
              {line}
            </div>
          ))}
        </pre>
        <div className="ls-ide-watch" aria-label="Live runtime variables">
          <span>
            <em>a</em> = [{event.values.join(", ")}]
          </span>
          <span>
            <em>sorted</em> = {event.sorted}
          </span>
          <span>
            <em>swapped</em> = {event.swapped ? "True" : "False"}
          </span>
        </div>
        <div className="ls-ide-presets" role="group" aria-label="Sample inputs">
          {ALGO_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                onConfigChange({ ...lesson.config, values: preset.values })
              }
            >
              {preset.label}
            </button>
          ))}
        </div>
        <details className="array-editor">
          <summary>Change the array</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
            className="ls-array-form"
          >
            <label htmlFor="lesson-array">Your array</label>
            <input
              id="lesson-array"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={80}
            />
            <button type="submit">Try these values</button>
            {error && <p role="alert">{error}</p>}
          </form>
        </details>
      </div>
    </div>
  );
}
function Geometry({ lesson, time, onConfigChange }: Props) {
  const { a, b } = lesson.config;
  const c = Math.hypot(a, b);
  const at = locate(lesson, time);
  const s = 180 / Math.max(a, b);
  const A = { x: 260, y: 330 },
    B = { x: 260 + b * s, y: 330 },
    C = { x: 260, y: 330 - a * s };
  const hA = [A, B, { x: B.x, y: B.y + b * s }, { x: A.x, y: A.y + b * s }];
  const hB = [A, C, { x: C.x - a * s, y: C.y }, { x: A.x - a * s, y: A.y }];
  const dx = C.x - B.x,
    dy = C.y - B.y;
  const hC = [B, C, { x: C.x - dy, y: C.y + dx }, { x: B.x - dy, y: B.y + dx }];
  const points = (ps: { x: number; y: number }[]) =>
    ps.map((p) => `${p.x},${p.y}`).join(" ");
  return (
    <div className="ls-lab">
      <div>
        <svg
          viewBox="0 0 700 550"
          role="img"
          aria-label={`Right triangle with legs ${a} and ${b}; hypotenuse ${fmt(c, 2)}. Squares have areas ${a * a}, ${b * b}, ${a * a + b * b}.`}
        >
          {at.index >= 1 && (
            <>
              <polygon
                points={points(hA)}
                fill="var(--geometry-green)"
                stroke="#629b85"
              />
              <polygon
                points={points(hB)}
                fill="var(--geometry-purple)"
                stroke="#9c83cd"
              />
              <polygon
                points={points(hC)}
                fill="var(--geometry-blue)"
                stroke="#729fc2"
              />
            </>
          )}
          <polygon
            points={points([A, B, C])}
            fill="var(--canvas)"
            stroke="var(--ink)"
            strokeWidth="2.5"
          />
          <path
            d={`M${A.x} ${A.y - 16}h16v16`}
            fill="none"
            stroke="var(--ink)"
            strokeWidth="2"
          />
          <text
            x={A.x - 16}
            y={(A.y + C.y) / 2}
            textAnchor="end"
            className="ls-number"
          >
            a = {a}
          </text>
          <text
            x={(A.x + B.x) / 2}
            y={A.y + 24}
            textAnchor="middle"
            className="ls-number"
          >
            b = {b}
          </text>
          <text
            x={(B.x + C.x) / 2 + 10}
            y={(B.y + C.y) / 2 - 12}
            className="ls-number"
          >
            c = {fmt(c, 2)}
          </text>
          {at.index >= 1 && (
            <>
              <text
                x={A.x - (a * s) / 2}
                y={(A.y + C.y) / 2}
                textAnchor="middle"
                className="ls-formula-label"
              >
                {a * a}
              </text>
              <text
                x={(A.x + B.x) / 2}
                y={A.y + (b * s) / 2 + 24}
                textAnchor="middle"
                className="ls-formula-label"
              >
                {b * b}
              </text>
              <text
                x={(B.x + C.x - dy) / 2}
                y={(B.y + C.y + dx) / 2}
                textAnchor="middle"
                className="ls-formula-label"
              >
                {a * a + b * b}
              </text>
            </>
          )}
        </svg>
        {at.index >= 4 && (
          <div className="ls-area-proof">
            <h3>A general proof by area</h3>
            <svg
              viewBox="0 0 360 350"
              role="img"
              aria-label="Four congruent right triangles surround a central square of side c inside a larger square of side a plus b"
            >
              <g transform="translate(30,20)">
                {(() => {
                  const S = 280,
                    k = S / (a + b),
                    ak = a * k,
                    bk = b * k;
                  const polys = [
                    `0,0 ${ak},0 0,${bk}`,
                    `${ak},0 ${S},0 ${S},${ak}`,
                    `${S},${ak} ${S},${S} ${bk},${S}`,
                    `${bk},${S} 0,${S} 0,${bk}`,
                  ];
                  return (
                    <>
                      <rect
                        width={S}
                        height={S}
                        fill="var(--geometry-blue)"
                        stroke="var(--ink)"
                      />
                      {polys.map((points, i) => (
                        <polygon
                          key={i}
                          points={points}
                          fill={
                            i % 2
                              ? "var(--geometry-purple)"
                              : "var(--geometry-green)"
                          }
                          stroke="var(--line)"
                        />
                      ))}
                      <text
                        x={S / 2}
                        y={S / 2}
                        textAnchor="middle"
                        className="ls-number"
                      >
                        c²
                      </text>
                      <text
                        x={S / 2}
                        y={S + 27}
                        textAnchor="middle"
                        className="ls-small"
                      >
                        a + b
                      </text>
                    </>
                  );
                })()}
              </g>
            </svg>
            <p className="ls-equation">(a + b)² − 4(ab / 2) = c²</p>
            <p className="ls-equation">a² + b² = c²</p>
            <p className="ls-footnote">
              Each triangle has area ab/2. Adjacent acute angles add to 90°, so
              the remaining central quadrilateral is a square. Expanding (a+b)²
              cancels the 2ab term.
            </p>
          </div>
        )}
        <p className="ls-equation">
          {a}² <span>+</span> {b}² <span>=</span> {fmt(a * a + b * b, 2)}{" "}
          <span>= c²</span>
        </p>
        <p className="ls-footnote">
          Numerical illustration · right triangle · area in square units
        </p>
      </div>
      <aside className="ls-controls">
        <h3>Explore the relationship</h3>
        <Slider
          label="Side a"
          value={a}
          min={1}
          max={12}
          onChange={(a) => onConfigChange({ ...lesson.config, a })}
        />
        <Slider
          label="Side b"
          value={b}
          min={1}
          max={12}
          onChange={(b) => onConfigChange({ ...lesson.config, b })}
        />
        <Stats
          items={[
            ["a²", String(a * a)],
            ["b²", String(b * b)],
            ["c²", String(a * a + b * b)],
          ]}
        />
        <p>
          The two smaller square areas add to the larger square area. The
          controls preserve the right angle.
        </p>
      </aside>
    </div>
  );
}
function Projectile({ lesson, time, onConfigChange }: Props) {
  const c = lesson.config;
  const duration = lesson.beats.reduce((n, b) => n + b.durationMs, 0);
  const fraction = Math.max(0, Math.min(1, time / duration));
  const full = projectile(c, 1e6);
  const state = projectile(c, full.flight * fraction);
  const other = { ...c, angle: c.angle === 15 ? 30 : 15 };
  const otherFull = projectile(other, 1e6);
  const xScale = 480 / Math.max(full.range, otherFull.range, 1),
    yScale = 190 / Math.max(full.apex, otherFull.apex, 1);
  const X = (x: number) => 60 + x * xScale,
    Y = (y: number) => 250 - y * yScale;
  const path = (config: Config) => {
    const f = projectile(config, 1e6);
    return Array.from({ length: 81 }, (_, i) => {
      const p = projectile(config, (f.flight * i) / 80);
      return `${i ? "L" : "M"}${X(p.x)},${Y(p.y)}`;
    }).join(" ");
  };
  return (
    <div className="ls-lab">
      <div>
        <svg
          viewBox="0 0 600 330"
          role="img"
          aria-label={`Projectile at ${fmt(state.x)} meters horizontally and ${fmt(state.y)} meters high. Horizontal velocity ${fmt(state.vx)}, vertical velocity ${fmt(state.vy)} meters per second.`}
        >
          <defs>
            <marker
              id="ls-arrow"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto-start-reverse"
            >
              <path d="M0 0L6 3L0 6Z" fill="context-stroke" />
            </marker>
          </defs>
          {[0, 1, 2, 3, 4].map((i) => (
            <line
              key={i}
              x1="60"
              x2="550"
              y1={250 - i * 45}
              y2={250 - i * 45}
              stroke="var(--line)"
            />
          ))}
          <line x1="60" y1="250" x2="560" y2="250" className="ls-axis" />
          <line x1="60" y1="250" x2="60" y2="35" className="ls-axis" />
          <path
            d={path(other)}
            fill="none"
            stroke="#c4cad7"
            strokeWidth="2"
            strokeDasharray="5 6"
          />
          <path d={path(c)} fill="none" stroke="var(--mint)" strokeWidth="3" />
          <circle cx={X(state.x)} cy={Y(state.y)} r="8" fill="var(--mint)" />
          <line
            x1={X(state.x)}
            y1={Y(state.y)}
            x2={X(state.x) + state.vx * 2}
            y2={Y(state.y)}
            stroke="#7c6cbe"
            strokeWidth="2"
            markerEnd="url(#ls-arrow)"
          />
          <line
            x1={X(state.x)}
            y1={Y(state.y)}
            x2={X(state.x)}
            y2={Y(state.y) - state.vy * 2}
            stroke="#c4864d"
            strokeWidth="2"
            markerEnd="url(#ls-arrow)"
          />
          <text x="282" y="310" className="ls-small">
            Horizontal distance (m)
          </text>
          <text x="70" y="24" className="ls-small">
            Height (m)
          </text>
          <text x="350" y="28" className="ls-small">
            Dashed: {other.angle}° comparison
          </text>
        </svg>
        <Stats
          items={[
            ["vₓ", `${fmt(state.vx)} m/s`],
            ["vᵧ", `${fmt(state.vy)} m/s`],
            ["Flight time", `${fmt(full.flight, 2)} s`],
            ["Range", `${fmt(full.range)} m`],
          ]}
        />
      </div>
      <aside className="ls-controls">
        <h3>Launch controls</h3>
        <Slider
          label="Initial speed"
          value={c.speed}
          min={1}
          max={50}
          unit=" m/s"
          onChange={(speed) => onConfigChange({ ...c, speed })}
        />
        <Slider
          label="Launch angle"
          value={c.angle}
          min={5}
          max={85}
          unit="°"
          onChange={(angle) => onConfigChange({ ...c, angle })}
        />
        <Slider
          label="Gravity"
          value={c.gravity}
          min={1}
          max={20}
          step={0.01}
          unit=" m/s²"
          onChange={(gravity) => onConfigChange({ ...c, gravity })}
        />
        <p>
          Ideal model: no air resistance, flat ground, equal launch and landing
          height. Scrub the lesson to inspect the velocity vectors.
        </p>
      </aside>
    </div>
  );
}
const NOTE_NAMES = [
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
const FIFTHS = [
  "C",
  "G",
  "D",
  "A",
  "E",
  "B",
  "F♯",
  "D♭",
  "A♭",
  "E♭",
  "B♭",
  "F",
];
const TRACKS = ["Piano", "Kick", "Snare", "Hi-hat"];
/** Pure scheduling window: a cursor is consumed only once, and seeks reset it to null. */
export function musicWindow(
  seconds: number,
  bpm: number,
  rate: number,
  cursor: number | null,
) {
  const interval = 60 / bpm / 4;
  const fractional = seconds / interval;
  let next =
    cursor ??
    (fractional - Math.floor(fractional) < 0.1
      ? Math.floor(fractional)
      : Math.ceil(fractional));
  if (next * interval < seconds - 0.12 * rate) next = Math.ceil(fractional);
  const events: { step: number; delay: number }[] = [];
  while (next * interval <= seconds + 0.09 * rate) {
    events.push({
      step: next % 16,
      delay: Math.max(0, (next * interval - seconds) / rate),
    });
    next++;
  }
  return { events, next, step: Math.floor(fractional) % 16 };
}
export function musicStaff(root: number, mode: "major" | "minor" = "major") {
  const triad = [root, root + (mode === "minor" ? 3 : 4), root + 7];
  const letters = ["C", "D", "E", "F", "G", "A", "B"];
  const naturals = [0, 2, 4, 5, 7, 9, 11];
  const rootLetter = letters.indexOf(NOTE_NAMES[root % 12][0]);
  const rootOctave = Math.floor(root / 12) - 1;
  return triad.map((midi, i) => {
    const degree = rootLetter + i * 2;
    const letterIndex = degree % 7;
    const octave = rootOctave + Math.floor(degree / 7);
    const accidental = midi - ((octave + 1) * 12 + naturals[letterIndex]);
    return {
      midi,
      octave,
      y: 73 - ((octave - 4) * 7 + letterIndex - 2) * 6,
      label:
        letters[letterIndex] +
        (accidental === 1
          ? "♯"
          : accidental === -1
            ? "♭"
            : accidental === 2
              ? "𝄪"
              : ""),
      accidental,
    };
  });
}
const STUDIO_TABS = [
  "Arrangement",
  "Piano roll",
  "Drum grid",
  "Chord strip",
  "Score",
  "Mixer",
] as const;

type StudioTab = (typeof STUDIO_TABS)[number];

const STUDIO_PROGRESSIONS: {
  name: string;
  tag: string;
  bars: { semitones: number; minor?: boolean; roman: string }[];
}[] = [
  {
    name: "i–VI–III–VII",
    tag: "Minor",
    bars: [
      { semitones: 0, minor: true, roman: "i" },
      { semitones: 8, minor: false, roman: "VI" },
      { semitones: 3, minor: false, roman: "III" },
      { semitones: 10, minor: false, roman: "VII" },
    ],
  },
  {
    name: "Pop",
    tag: "I–V–vi–IV",
    bars: [
      { semitones: 0, minor: false, roman: "I" },
      { semitones: 7, minor: false, roman: "V" },
      { semitones: 9, minor: true, roman: "vi" },
      { semitones: 5, minor: false, roman: "IV" },
    ],
  },
  {
    name: "50s",
    tag: "I–vi–IV–V",
    bars: [
      { semitones: 0, minor: false, roman: "I" },
      { semitones: 9, minor: true, roman: "vi" },
      { semitones: 5, minor: false, roman: "IV" },
      { semitones: 7, minor: false, roman: "V" },
    ],
  },
  {
    name: "Jazz",
    tag: "ii–V–I–vi",
    bars: [
      { semitones: 2, minor: true, roman: "ii" },
      { semitones: 7, minor: false, roman: "V" },
      { semitones: 0, minor: false, roman: "I" },
      { semitones: 9, minor: true, roman: "vi" },
    ],
  },
  {
    name: "Andalusian",
    tag: "i–VII–VI–V",
    bars: [
      { semitones: 0, minor: true, roman: "i" },
      { semitones: 10, minor: false, roman: "VII" },
      { semitones: 8, minor: false, roman: "VI" },
      { semitones: 7, minor: false, roman: "V" },
    ],
  },
];

function midiKeyCenterX(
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

function Music({
  lesson,
  time,
  onConfigChange,
  playing = false,
  speed = 1,
  muted = false,
}: Props) {
  const c = lesson.config;
  const patterns = c.patterns;
  const gains = c.trackGains;
  const [armed, setArmed] = useState(false);
  const [samplesLoaded, setSamplesLoaded] = useState(false);
  const [audition, setAudition] = useState(false);
  const [step, setStep] = useState(-1);
  const [error, setError] = useState("");
  const [studioTab, setStudioTab] = useState<StudioTab>("Arrangement");
  const inferredMode: "minor" | "major" =
    c.scaleMode === "minor" || /minor/i.test(lesson.title) ? "minor" : "major";
  const [scaleMode, setScaleMode] = useState<"minor" | "major">(inferredMode);
  const [progressionIdx, setProgressionIdx] = useState(
    inferredMode === "minor" ? 0 : 1,
  );
  useEffect(() => {
    const nextMode: "minor" | "major" =
      c.scaleMode === "minor" || /minor/i.test(lesson.title) ? "minor" : "major";
    setScaleMode(nextMode);
    setProgressionIdx(nextMode === "minor" ? 0 : 1);
  }, [lesson.id, c.scaleMode, lesson.title]);
  const [showKeys, setShowKeys] = useState(true);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const engineRef = useRef<StudioAudioEngine | null>(null);
  const getEngine = () => {
    if (!engineRef.current) engineRef.current = new StudioAudioEngine();
    return engineRef.current;
  };
  const nextTick = useRef<number | null>(null);
  const clock = useRef({ time, wall: 0, playing, speed });
  const live = useRef({
    patterns,
    gains,
    c,
    muted,
    scaleMode,
    progressionIdx,
  });
  live.current = { patterns, gains, c, muted, scaleMode, progressionIdx };
  const clearNotes = () => {
    engineRef.current?.stopAll();
    nextTick.current = null;
  };
  useEffect(() => {
    const now = performance.now();
    const previous = clock.current;
    const expected =
      previous.time +
      (previous.playing ? (now - previous.wall) * previous.speed : 0);
    if (previous.wall && Math.abs(time - expected) > 80) {
      clearNotes();
      if (!playing) setAudition(false);
    }
    clock.current = { time, wall: now, playing, speed };
  }, [time, playing, speed]);
  useEffect(() => {
    StudioAudioEngine.warmCache();
  }, []);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        clearNotes();
        setAudition(false);
        setArmed(false);
        setStep(-1);
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      clearNotes();
      void engineRef.current?.close();
    };
  }, []);
  async function enable(preview = false): Promise<StudioAudioEngine | null> {
    try {
      const engine = getEngine();
      await engine.ensureReady();
      if (!engine.samplesReady) {
        await engine.preload();
      }
      setSamplesLoaded(engine.samplesReady);
      setError("");
      setArmed(true);
      setAudition(preview && !playing);
      return engine;
    } catch {
      setError("Audio could not start. Check browser sound permissions.");
      setArmed(false);
      return null;
    }
  }
  useEffect(() => {
    clearNotes();
    if (playing) setAudition(false);
    const engine = engineRef.current;
    if (!armed || (!playing && !audition) || !engine || document.hidden) {
      setStep(-1);
      return;
    }
    const auditionStart = engine.currentTime;
    const rate = playing ? Math.max(0.25, Math.min(3, speed)) : 1;
    const lessonSeconds = () => {
      if (!playing) return engine.currentTime - auditionStart;
      const sample = clock.current;
      // Extrapolate only one frame horizon: a buffering media clock must freeze the instruments too.
      return (
        sample.time / 1000 +
        Math.min(0.05, Math.max(0, (performance.now() - sample.wall) / 1000)) *
          rate
      );
    };
    function schedule() {
      const curEngine = engineRef.current;
      if (!curEngine) return;
      const {
        patterns,
        gains,
        c,
        muted: isMuted,
        progressionIdx: progIdx,
      } = live.current;
      const window = musicWindow(
        lessonSeconds(),
        c.bpm,
        rate,
        nextTick.current,
      );
      nextTick.current = window.next;
      setStep(window.step);
      if (isMuted) return;
      const stepDur = 60 / c.bpm / 4 / rate;
      const prog = STUDIO_PROGRESSIONS[progIdx] || STUDIO_PROGRESSIONS[0];
      for (const event of window.events) {
        const cursor = event.step;
        const when = curEngine.currentTime + event.delay;
        const duck = playing ? 0.36 : 1;
        const bar = prog.bars[Math.floor(cursor / 4) % 4];
        patterns.forEach((pattern, track) => {
          if (!pattern[cursor] || gains[track] <= 0) return;
          if (track === 0) {
            const { bass, tones } = voicingForChordBar(
              Math.round(c.root),
              bar.semitones,
              Boolean(bar.minor),
            );
            curEngine.playPianoChord(
              [bass, ...tones],
              when,
              Math.min(1, gains[0] * 1.85) * duck,
              Math.max(0.55, stepDur * 4.2),
              0.012,
            );
          } else if (track === 1) {
            curEngine.playKick(when, Math.min(1, gains[1] * 1.25) * duck);
          } else if (track === 2) {
            curEngine.playSnare(when, Math.min(1, gains[2] * 1.3) * duck);
          } else {
            curEngine.playHiHat(
              when,
              Math.min(1, gains[3] * 1.45) * duck,
              cursor % 16 === 14,
            );
          }
        });
      }
    }
    schedule();
    const timer = setInterval(schedule, 25);
    return () => {
      clearInterval(timer);
      clearNotes();
    };
  }, [armed, playing, audition, speed, muted, c.bpm, c.root]);
  const root = Math.round(c.root);
  const scaleOffsets =
    scaleMode === "minor"
      ? [0, 2, 3, 5, 7, 8, 10, 12]
      : [0, 2, 4, 5, 7, 9, 11, 12];
  const scaleDegrees =
    scaleMode === "minor"
      ? ["1", "2", "♭3", "4", "5", "♭6", "♭7", "1"]
      : ["1", "2", "3", "4", "5", "6", "7", "1"];
  const scaleMidis = scaleOffsets.map((o) => root + o);
  const triad = [root, root + (scaleMode === "minor" ? 3 : 4), root + 7];
  const written = musicStaff(root, scaleMode);
  const upper = Math.min(...written.map((n) => n.y)),
    lower = Math.max(...written.map((n) => n.y));
  const stemDown = upper < 40;
  const active = armed && (playing || audition);
  const progression =
    STUDIO_PROGRESSIONS[progressionIdx] || STUDIO_PROGRESSIONS[0];
  const currentBar = Math.max(0, Math.floor(Math.max(0, step) / 4)) % 4;
  const currentBeat = Math.max(0, step) % 4;

  const toggleStudioPlay = () => {
    if (playing) {
      if (armed) {
        setArmed(false);
        clearNotes();
      } else void enable();
    } else if (audition) {
      setAudition(false);
      clearNotes();
    } else void enable(true);
  };

  const playScalePreview = async () => {
    const engine = await enable();
    if (!engine || live.current.muted) return;
    const base = engine.currentTime;
    scaleMidis.forEach((m, idx) =>
      engine.playPiano(m, base + idx * 0.27, 0.86, 1.6),
    );
  };

  const playChordBar = async (semitones: number, isMinor?: boolean) => {
    const engine = await enable();
    if (!engine || live.current.muted) return;
    const { bass, tones } = voicingForChordBar(
      root,
      semitones,
      Boolean(isMinor),
    );
    engine.playPianoChord([bass, ...tones], engine.currentTime, 0.84, 1.9, 0.014);
  };

  return (
    <div className="ls-music ls-daw">
      <div className="ls-daw-transport" aria-label="Studio transport">
        <div className="ls-daw-left">
          <button
            type="button"
            className="ls-daw-icon"
            aria-label="Restart transport"
            onClick={() => {
              clearNotes();
              setStep(0);
            }}
          >
            <SkipBack size={13} />
          </button>
          <button
            type="button"
            className="ls-daw-play"
            onClick={toggleStudioPlay}
          >
            {active ? <Pause size={13} /> : <Play size={13} />}
            {active ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            className={`ls-daw-icon ${loopEnabled ? "is-on" : ""}`}
            aria-label="Toggle loop"
            aria-pressed={loopEnabled}
            onClick={() => setLoopEnabled((v) => !v)}
          >
            <Repeat size={13} />
          </button>
        </div>
        <div className="ls-daw-lcd">
          <div>
            <small>BAR · BEAT</small>
            <strong>
              {currentBar + 1}.{currentBeat + 1}.1
            </strong>
          </div>
          <div>
            <small>TEMPO</small>
            <strong>{c.bpm} BPM</strong>
          </div>
          <div>
            <small>KEY</small>
            <button
              type="button"
              className="ls-daw-key-btn"
              onClick={() => {
                const nextMode = scaleMode === "minor" ? "major" : "minor";
                setScaleMode(nextMode);
                setProgressionIdx(nextMode === "minor" ? 0 : 1);
                onConfigChange({ ...c, scaleMode: nextMode });
              }}
            >
              {NOTE_NAMES[root % 12]} {scaleMode} ▾
            </button>
          </div>
          <div>
            <small>TIME</small>
            <strong>4/4</strong>
          </div>
          <div className="ls-daw-subdiv" aria-hidden="true">
            <small>2+2</small>
            <span>
              {[0, 1, 2, 3].map((d) => (
                <i
                  key={d}
                  className={active && currentBeat === d ? "on" : ""}
                />
              ))}
            </span>
          </div>
        </div>
        <div className="ls-daw-right">
          <span className="ls-daw-count">1234</span>
          <button
            type="button"
            className={`ls-daw-badge ${showKeys ? "is-on" : ""}`}
            onClick={() => setShowKeys((v) => !v)}
          >
            Keys
          </button>
          <span className="ls-daw-learn">
            {armed && !samplesLoaded ? "Loading kit…" : "Grand Piano"}
          </span>
        </div>
      </div>

      {showKeys && (
        <section
          className="ls-daw-keyboard-panel"
          aria-label="Scale intervals and studio keyboard"
        >
          <div className="ls-daw-kb-head">
            <div className="ls-daw-kb-title">
              <span className="ls-kb-tag">KEYBOARD</span>
              <strong>
                {NOTE_NAMES[root % 12]} {scaleMode}
              </strong>
              <span className="ls-kb-legend">
                <em className="is-tone">T</em> tone ·{" "}
                <em className="is-semi">S</em> semitone
              </span>
            </div>
            <button
              type="button"
              className="ls-daw-mini-play"
              onClick={() => void playScalePreview()}
            >
              <Play size={11} />
              Hear scale
            </button>
          </div>
          <div className="ls-keyboard-wrap">
            <svg
              className="ls-interval-arcs"
              viewBox="0 0 1000 38"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {scaleMidis.slice(0, -1).map((m, idx) => {
                const mNext = scaleMidis[idx + 1];
                if (m < 48 || mNext > 84) return null;
                const x1 = midiKeyCenterX(m, 48, 37, 1000);
                const x2 = midiKeyCenterX(mNext, 48, 37, 1000);
                const semi = mNext - m === 1;
                const mx = (x1 + x2) / 2;
                return (
                  <g
                    key={m}
                    className={semi ? "arc-semitone" : "arc-tone"}
                  >
                    <path
                      d={`M${x1.toFixed(1)} 35 Q${mx.toFixed(1)} 6 ${x2.toFixed(1)} 35`}
                      fill="none"
                    />
                    <circle cx={mx} cy="15" r="8" />
                    <text x={mx} y="18.5" textAnchor="middle">
                      {semi ? "S" : "T"}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div className="ls-keyboard" role="group" aria-label="Piano keyboard">
              {Array.from({ length: 37 }, (_, i) => {
                const midi = 48 + i;
                const black = [1, 3, 6, 8, 10].includes(midi % 12);
                const inScale = scaleMidis.includes(midi);
                const isRoot = midi === root || midi === root + 12;
                return (
                  <button
                    key={midi}
                    className={`${black ? "black" : "white"} ${inScale ? "lit" : ""} ${isRoot ? "root-key" : ""}`}
                    aria-label={`Play ${NOTE_NAMES[midi % 12]} ${Math.floor(midi / 12) - 1}`}
                    onClick={async () => {
                      const engine = await enable();
                      if (engine && !playing && !live.current.muted) {
                        engine.playPiano(midi, engine.currentTime, 0.88, 2.0);
                      }
                    }}
                  >
                    {!black && NOTE_NAMES[midi % 12]}
                  </button>
                );
              })}
            </div>
            <div className="ls-degree-track" aria-hidden="true">
              {scaleMidis.map((m, idx) => {
                if (m < 48 || m > 84) return null;
                const leftPct = (midiKeyCenterX(m, 48, 37, 100) / 100) * 100;
                return (
                  <span key={`${m}:${idx}`} style={{ left: `${leftPct}%` }}>
                    {scaleDegrees[idx]}
                  </span>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <div className="ls-daw-tabs" role="tablist" aria-label="Studio views">
        {STUDIO_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={studioTab === tab}
            className={studioTab === tab ? "is-active" : ""}
            onClick={() => setStudioTab(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      {(studioTab === "Arrangement" || studioTab === "Piano roll") && (
        <div className="ls-daw-arrangement" aria-label="Four-bar arrangement">
          <div className="ls-arr-sidebar">
            <div className="ls-arr-bars-head">4 bars · 16 steps</div>
            <div className="ls-arr-track-meta">
              <span className="dot-blue" />
              <div>
                <strong>Melody</strong>
                <small>
                  {NOTE_NAMES[root % 12]} {scaleMode} · Piano
                </small>
              </div>
            </div>
            <div className="ls-arr-track-meta">
              <span className="dot-mint" />
              <div>
                <strong>Chords</strong>
                <small>{progression.name} · Keys</small>
              </div>
            </div>
            <div className="ls-arr-track-meta">
              <span className="dot-rose" />
              <div>
                <strong>Drums</strong>
                <small>Kick · Snare · Hats</small>
              </div>
            </div>
          </div>
          <div className="ls-arr-lanes">
            <div className="ls-arr-ruler">
              {[1, 2, 3, 4].map((bar) => (
                <span key={bar} className={currentBar === bar - 1 ? "on" : ""}>
                  Bar {bar}
                </span>
              ))}
            </div>
            {active && (
              <div
                className="ls-arr-playhead"
                style={{ left: `${((Math.max(0, step) + 0.5) / 16) * 100}%` }}
              />
            )}
            <div className="ls-arr-lane lane-melody">
              {scaleMidis.map((m, idx) => (
                <button
                  key={m}
                  type="button"
                  className="ls-arr-note"
                  style={{
                    left: `${idx * 11.5 + 2}%`,
                    bottom: `${idx * 9 + 12}%`,
                    width: "10%",
                  }}
                  aria-label={`Audition scale note ${NOTE_NAMES[m % 12]}`}
                  onClick={async () => {
                    const engine = await enable();
                    if (engine && !live.current.muted) {
                      engine.playPiano(m, engine.currentTime, 0.88, 1.85);
                    }
                  }}
                />
              ))}
            </div>
            <div className="ls-arr-lane lane-chords">
              {progression.bars.map((bar, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`ls-arr-chord ${currentBar === idx ? "is-playing" : ""}`}
                  onClick={() => void playChordBar(bar.semitones, bar.minor)}
                >
                  <strong>
                    {NOTE_NAMES[(root + bar.semitones) % 12]}
                    {bar.minor ? "m" : ""}
                  </strong>
                  <span>{bar.roman}</span>
                </button>
              ))}
            </div>
            <div className="ls-arr-lane lane-drums">
              {Array.from({ length: 16 }, (_, idx) => {
                const hit =
                  patterns[1][idx] || patterns[2][idx] || patterns[3][idx];
                return (
                  <span
                    key={idx}
                    className={`ls-arr-hit ${hit ? "on" : ""} ${active && step === idx ? "playing" : ""}`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      {studioTab === "Chord strip" && (
        <div className="ls-daw-chords" aria-label="Chord progression strip">
          <div className="ls-chord-bars">
            {progression.bars.map((bar, idx) => (
              <button
                key={idx}
                type="button"
                className={`ls-chord-card ${currentBar === idx ? "is-playing" : ""}`}
                onClick={() => void playChordBar(bar.semitones, bar.minor)}
              >
                <small>Bar {idx + 1}</small>
                <strong>
                  {NOTE_NAMES[(root + bar.semitones) % 12]}
                  {bar.minor ? "m" : ""}
                </strong>
                <span>{bar.roman} chord</span>
              </button>
            ))}
          </div>
          <div className="ls-prog-presets" role="group" aria-label="Progression presets">
            <span>Progressions</span>
            {STUDIO_PROGRESSIONS.map((p, idx) => (
              <button
                key={p.name}
                type="button"
                className={progressionIdx === idx ? "is-active" : ""}
                onClick={() => setProgressionIdx(idx)}
              >
                {p.name} <small>{p.tag}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={`ls-music-top ${studioTab === "Score" ? "is-focused" : ""}`}>
        <div>
          <h3>Hear the staff & triad</h3>
          <svg
            viewBox="0 -25 430 185"
            role="img"
            aria-label={`Treble staff showing ${written.map((n) => n.label).join(", ")} ${scaleMode} triad`}
          >
            {[25, 37, 49, 61, 73].map((y) => (
              <line
                key={y}
                x1="30"
                x2="400"
                y1={y}
                y2={y}
                stroke="var(--line)"
              />
            ))}
            <text x="35" y="77" fontSize="70" fill="var(--muted)">
              𝄞
            </text>
            {Array.from(
              { length: Math.max(0, Math.floor((lower - 73) / 12)) },
              (_, i) => (
                <line
                  key={`below${i}`}
                  x1="202"
                  x2="238"
                  y1={85 + i * 12}
                  y2={85 + i * 12}
                  stroke="var(--muted)"
                />
              ),
            )}
            {Array.from(
              { length: Math.max(0, Math.floor((25 - upper) / 12)) },
              (_, i) => (
                <line
                  key={`above${i}`}
                  x1="202"
                  x2="238"
                  y1={13 - i * 12}
                  y2={13 - i * 12}
                  stroke="var(--muted)"
                />
              ),
            )}
            {written.map((note, i) => (
              <g key={i}>
                <ellipse
                  cx="220"
                  cy={note.y}
                  rx="10"
                  ry="7"
                  transform={`rotate(-18 220 ${note.y})`}
                  fill="var(--scene-purple)"
                />
                {note.accidental !== 0 && (
                  <text
                    x="188"
                    y={note.y + 5}
                    fontSize="19"
                    fill="var(--scene-purple)"
                  >
                    {note.accidental === 1
                      ? "♯"
                      : note.accidental === -1
                        ? "♭"
                        : "𝄪"}
                  </text>
                )}
              </g>
            ))}
            <line
              x1={stemDown ? 211 : 229}
              x2={stemDown ? 211 : 229}
              y1={stemDown ? upper : lower}
              y2={stemDown ? lower + 35 : upper - 35}
              stroke="var(--scene-purple)"
              strokeWidth="2"
            />
          </svg>
          <p className="ls-footnote">
            {written.map((n) => n.label).join(" · ")} — notation, highlighted
            keys and sound share your selected root.
          </p>
          <div className="ls-daw-sliders">
            <Slider
              label="Chord root"
              value={root}
              min={48}
              max={72}
              onChange={(root) => onConfigChange({ ...c, root })}
            />
            <Slider
              label="Tempo"
              value={c.bpm}
              min={40}
              max={200}
              unit=" BPM"
              onChange={(bpm) => onConfigChange({ ...c, bpm })}
            />
          </div>
        </div>
        <div className="ls-fifths">
          <svg viewBox="0 0 220 220" role="img" aria-label="Circle of fifths">
            <circle
              cx="110"
              cy="110"
              r="77"
              fill="none"
              stroke="var(--line)"
              strokeWidth="28"
            />
            {FIFTHS.map((note, i) => {
              const angle = (i * Math.PI) / 6 - Math.PI / 2;
              return (
                <text
                  key={note}
                  x={110 + 77 * Math.cos(angle)}
                  y={116 + 77 * Math.sin(angle)}
                  textAnchor="middle"
                  className={
                    [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5][i] === root % 12
                      ? "ls-root-note"
                      : "ls-small"
                  }
                >
                  {note}
                </text>
              );
            })}
            <text x="110" y="108" textAnchor="middle" className="ls-small">
              Circle of
            </text>
            <text x="110" y="126" textAnchor="middle" className="ls-small">
              fifths
            </text>
          </svg>
        </div>
      </div>

      <div
        className={`ls-sequencer-section ${studioTab === "Drum grid" || studioTab === "Mixer" ? "is-focused" : ""}`}
      >
        <div className="ls-sequencer-head">
          <div>
            <h3>Four-track step sequencer &amp; mixer</h3>
            <p>
              {playing
                ? "Following the lesson timeline"
                : "16 sixteenth notes · edit any step or fader"}
            </p>
          </div>
          <button type="button" onClick={toggleStudioPlay}>
            {playing
              ? armed
                ? "Disable instruments"
                : "Enable instruments"
              : audition
                ? "Stop preview"
                : "Preview loop"}
          </button>
        </div>
        <div className="ls-sequencer">
          {TRACKS.map((name, track) => (
            <div className="ls-track" key={name}>
              <span>{name}</span>
              <div className="ls-steps">
                {patterns[track].map((on, i) => (
                  <button
                    key={i}
                    aria-label={`${name} step ${i + 1}`}
                    aria-pressed={on}
                    className={`${on ? "on" : ""} ${active && step === i ? "playing" : ""} ${i % 4 === 0 ? "downbeat" : ""}`}
                    onClick={() =>
                      onConfigChange({
                        ...c,
                        patterns: patterns.map((pattern, j) =>
                          j === track
                            ? pattern.map((value, k) =>
                                k === i ? !value : value,
                              )
                            : pattern,
                        ),
                      })
                    }
                  />
                ))}
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={gains[track]}
                aria-label={`${name} volume`}
                onChange={(e) =>
                  onConfigChange({
                    ...c,
                    trackGains: gains.map((gain, i) =>
                      i === track ? Number(e.target.value) : gain,
                    ),
                  })
                }
              />
            </div>
          ))}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <p className="ls-footnote">
        Enable instruments once to unlock browser audio. During lessons, notes
        follow playback, speed, seeking and mute, with lower volume under
        narration. Preview a loop while paused.
      </p>
    </div>
  );
}
function Breadboard({ lesson, time, onConfigChange }: Props) {
  const c = lesson.config;
  const at = locate(lesson, time);
  const current =
    c.reversed || at.index < 2
      ? 0
      : Math.max(0, ((c.voltage - 2) / c.resistance) * 1000);
  const [selected, setSelected] = useState("E12");
  const x = (letter: string) =>
    90 +
    "ABCDEFGHIJ".indexOf(letter) * 32 +
    ("ABCDEFGHIJ".indexOf(letter) > 4 ? 30 : 0);
  const y = (row: number) => 48 + (row - 11) * 32;
  const rows = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
  return (
    <div className="ls-lab">
      <div>
        <svg
          viewBox="0 0 530 400"
          role="img"
          aria-label="Breadboard with ten columns A through J, center gap and numbered rows. Resistor D13 to D17, LED row17 to18."
        >
          <rect
            x="50"
            y="10"
            width="430"
            height="370"
            rx="14"
            fill="var(--board-surface)"
            stroke="#535a68"
          />
          {["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"].map((letter) => (
            <text
              key={letter}
              x={x(letter)}
              y="30"
              textAnchor="middle"
              className="ls-small"
            >
              {letter}
            </text>
          ))}
          {rows.map((row) => (
            <g key={row}>
              <text x="65" y={y(row) + 4} className="ls-small">
                {row}
              </text>
              <line
                x1={x("A")}
                x2={x("E")}
                y1={y(row)}
                y2={y(row)}
                stroke="#505868"
                strokeWidth="6"
              />
              <line
                x1={x("F")}
                x2={x("J")}
                y1={y(row)}
                y2={y(row)}
                stroke="#505868"
                strokeWidth="6"
              />
              {"ABCDEFGHIJ".split("").map((letter) => (
                <circle
                  key={letter}
                  cx={x(letter)}
                  cy={y(row)}
                  r="5"
                  fill={
                    breadboardNet(`${letter}${row}`) === breadboardNet(selected)
                      ? "#cfdae5"
                      : "#171e27"
                  }
                />
              ))}
            </g>
          ))}
          <path
            d={`M${x("A")} ${y(13)}H30V${y(11)}H50`}
            stroke="#b76053"
            strokeWidth="3"
            fill="none"
          />
          <text x="11" y={y(11) - 8} fill="#a24f43">
            + {c.voltage}V
          </text>
          <path
            d={`M${x("A")} ${y(18)}H30V${y(20)}H50`}
            stroke="#566473"
            strokeWidth="3"
            fill="none"
          />
          <text x="5" y={y(20) + 23} className="ls-small">
            GND
          </text>
          {at.index >= 1 && (
            <g>
              <line
                x1={x("D")}
                x2={x("D")}
                y1={y(13)}
                y2={y(17)}
                stroke="#7e796b"
                strokeWidth="3"
              />
              <rect
                x={x("D") - 9}
                y={y(14)}
                width="18"
                height="64"
                rx="5"
                fill="#d0ac76"
                stroke="#987c51"
              />
              <path
                d={`M${x("D") - 8} ${y(14) + 15}h16m-16 12h16m-16 14h16`}
                stroke="#936035"
                strokeWidth="4"
              />
            </g>
          )}
          {at.index >= 2 && (
            <g>
              <line
                x1={x("E")}
                x2={x("E")}
                y1={y(17)}
                y2={y(18)}
                stroke="#7e796b"
                strokeWidth="3"
              />
              <circle
                cx={x("E")}
                cy={(y(17) + y(18)) / 2}
                r="13"
                fill={current > 0 ? "#ed746a" : "#d1cec9"}
                stroke="var(--mint)"
              />
              <text
                x={x("E") + 20}
                y={(y(17) + y(18)) / 2 + 4}
                className="ls-small"
              >
                LED {c.reversed ? "− / +" : "+ / −"}
              </text>
            </g>
          )}
        </svg>
        <Stats
          items={[
            ["LED current", `${fmt(current, 2)} mA`],
            ["Forward drop", "2 V"],
            ["Polarity", c.reversed ? "Reversed" : "Forward"],
          ]}
        />
      </div>
      <aside className="ls-controls">
        <h3>Trace a connection</h3>
        <label className="ls-field">
          Selected hole
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            {rows.flatMap((row) =>
              "ABCDEFGHIJ".split("").map((l) => (
                <option key={`${l}${row}`}>
                  {l}
                  {row}
                </option>
              )),
            )}
          </select>
        </label>
        <p>
          Highlighted holes share net <strong>{breadboardNet(selected)}</strong>
          . The center gap separates the left and right groups.
        </p>
        <Slider
          label="Supply"
          value={c.voltage}
          min={1}
          max={12}
          unit=" V"
          onChange={(voltage) => onConfigChange({ ...c, voltage })}
        />
        <Slider
          label="Resistance"
          value={c.resistance}
          min={100}
          max={1000}
          step={10}
          unit=" Ω"
          onChange={(resistance) => onConfigChange({ ...c, resistance })}
        />
        <label className="ls-checkbox">
          <input
            type="checkbox"
            checked={c.reversed}
            onChange={(e) =>
              onConfigChange({ ...c, reversed: e.target.checked })
            }
          />{" "}
          Reverse LED polarity
        </label>
        {current > 20 && (
          <p className="ls-warning">
            Current exceeds 20 mA. Increase resistance before trying this
            circuit physically.
          </p>
        )}
        <p>
          Bounded DC illustration. Assumes an ideal supply and fixed 2 V LED
          drop; reverse breakdown and heat are not simulated.
        </p>
      </aside>
    </div>
  );
}
function Language({
  lesson,
  playing,
  muted = false,
  fetchPronunciationAudio,
}: Props) {
  const [speaking, setSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState("");
  const speech = useRef<{
    controller: AbortController;
    context: AudioContext | null;
    source: AudioBufferSourceNode | null;
  } | null>(null);
  const stopSpeech = useCallback(() => {
    const active = speech.current;
    if (!active) return;
    speech.current = null;
    active.controller.abort();
    if (active.source) {
      active.source.onended = null;
      try {
        active.source.stop();
      } catch {}
      active.source.disconnect();
    }
    if (active.context) void active.context.close().catch(() => {});
  }, []);
  useEffect(() => {
    setSpeaking(false);
    setSpeechError("");
    return stopSpeech;
  }, [lesson.id, stopSpeech]);
  useEffect(() => {
    if (playing || muted) {
      stopSpeech();
      setSpeaking(false);
    }
  }, [playing, muted, stopSpeech]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) {
        stopSpeech();
        setSpeaking(false);
      }
    };
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, [stopSpeech]);
  async function pronounce(word: string) {
    if (!fetchPronunciationAudio) return;
    stopSpeech();
    setSpeechError("");
    setSpeaking(true);
    const active = {
      controller: new AbortController(),
      context: null as AudioContext | null,
      source: null as AudioBufferSourceNode | null,
    };
    speech.current = active;
    try {
      // Unlock audio in the original click gesture, before the network request.
      active.context = new AudioContext();
      await active.context.resume();
      const bytes = await fetchPronunciationAudio(
        word,
        lesson.config.language,
        active.controller.signal,
      );
      if (active.controller.signal.aborted) return;
      const buffer = await active.context.decodeAudioData(bytes);
      if (active.controller.signal.aborted) return;
      active.source = active.context.createBufferSource();
      active.source.buffer = buffer;
      active.source.connect(active.context.destination);
      active.source.onended = () => {
        if (speech.current === active) {
          stopSpeech();
          setSpeaking(false);
        }
      };
      active.source.start();
    } catch (error) {
      if (speech.current === active) {
        stopSpeech();
        setSpeaking(false);
        setSpeechError(
          error instanceof Error
            ? error.message
            : "Pronunciation is unavailable. Please try again.",
        );
      }
    }
  }
  const words = lesson.config.words;
  const [hidden, setHidden] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => {
    setMatched([]);
    setSelected(null);
    setStatus("");
  }, [words]);
  const order = useMemo(() => words.map((_, i) => i).reverse(), [words]);
  return (
    <div className="ls-language">
      <div className="ls-section-heading">
        <h3>Read it. Recall it. Connect it.</h3>
        <button onClick={() => setHidden((v) => !v)}>
          {hidden ? "Reveal meanings" : "Hide meanings"}
        </button>
      </div>
      <div className="ls-word-cards">
        {words.map((word, i) => (
          <article key={i}>
            <span className="ls-small">WORD {i + 1}</span>
            <h4>{word.word}</h4>
            <p className="ls-pronunciation">{word.stress}</p>
            <button
              disabled={
                speaking || playing || muted || !fetchPronunciationAudio
              }
              aria-label={`Hear ${word.word}`}
              onClick={() => pronounce(word.word)}
            >
              Hear pronunciation
            </button>
            <p className={hidden ? "ls-concealed" : ""}>
              {hidden ? "Try recalling the meaning" : word.meaning}
            </p>
          </article>
        ))}
      </div>
      <h3>Match the pairs</h3>
      <p>Choose a word, then its meaning.</p>
      <div className="ls-matching">
        <div>
          {words.map((word, i) => (
            <button
              key={i}
              disabled={matched.includes(i)}
              aria-pressed={selected === i}
              onClick={() => setSelected(i)}
              className={
                matched.includes(i)
                  ? "matched"
                  : selected === i
                    ? "selected"
                    : ""
              }
            >
              {word.word}
              {matched.includes(i) ? " ✓" : ""}
            </button>
          ))}
        </div>
        <div>
          {order.map((i) => (
            <button
              key={i}
              disabled={matched.includes(i)}
              onClick={() => {
                if (selected === null) {
                  setStatus("Select a word first.");
                  return;
                }
                if (selected === i) {
                  setMatched((m) => [...m, i]);
                  setSelected(null);
                  setStatus("Correct match.");
                } else setStatus("Not that meaning. Try again.");
              }}
              className={matched.includes(i) ? "matched" : ""}
            >
              {words[i].meaning}
              {matched.includes(i) ? " ✓" : ""}
            </button>
          ))}
        </div>
      </div>
      <p role="status">
        {matched.length === words.length
          ? "All pairs connected. Well done."
          : status || `${matched.length} of ${words.length} matched`}
      </p>
      {speechError && <p role="alert">{speechError}</p>}
      <p className="ls-footnote">
        Syllable guides are text aids. Pronunciation uses ElevenLabs in{" "}
        {lesson.config.language}. Sign in to hear each word.
      </p>
    </div>
  );
}
function Images({ lesson, time }: Props) {
  const [selected, setSelected] = useState(0);
  const [manualNav, setManualNav] = useState(false);
  const [viewMode, setViewMode] = useState<"showcase" | "grid">("showcase");
  const [showLabels, setShowLabels] = useState(true);
  const [activePart, setActivePart] = useState(0);
  const [slideshowPlaying, setSlideshowPlaying] = useState(false);
  const [marking, setMarking] = useState(false);
  const [userBox, setUserBox] = useState<{ x: number; y: number } | null>(null);
  const [imageError, setImageError] = useState(false);

  const photos = lesson.photos;
  const totalPhotos = photos.length;
  const at = locate(lesson, time);

  useEffect(() => {
    setSelected(0);
    setManualNav(false);
    setViewMode("showcase");
    setShowLabels(true);
    setActivePart(0);
    setSlideshowPlaying(false);
    setMarking(false);
    setUserBox(null);
    setImageError(false);
  }, [lesson.id, lesson.photos]);

  useEffect(() => {
    if (manualNav || totalPhotos <= 1 || lesson.beats.length <= 1) return;
    const mapped = Math.min(
      totalPhotos - 1,
      Math.floor((at.index / lesson.beats.length) * totalPhotos),
    );
    setSelected(mapped);
    setActivePart(0);
    setImageError(false);
  }, [at.index, lesson.beats.length, manualNav, totalPhotos]);

  useEffect(() => {
    if (!slideshowPlaying || totalPhotos <= 1) return;
    const timer = window.setInterval(() => {
      setManualNav(true);
      setSelected((prev) => (prev + 1) % totalPhotos);
      setActivePart(0);
      setUserBox(null);
      setImageError(false);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [slideshowPlaying, totalPhotos]);

  const photo = photos[selected] ?? photos[0];
  const visibleParts = useMemo(() => {
    if (!photo) return [];
    if (photo.parts?.length) return photo.parts;
    if (photo.box) {
      return [
        {
          ...photo.box,
          detail: photo.observation,
        },
      ];
    }
    return [];
  }, [photo]);

  if (!photo)
    return (
      <div className="ls-image-empty">
        <h3>No photograph available yet</h3>
        <p>
          This lesson needs licensed image results from Wikimedia Commons. Try a
          more specific subject; no substitute image has been invented.
        </p>
      </div>
    );

  const activePartObj = visibleParts[activePart] ?? visibleParts[0] ?? null;
  const displayTitle = photo.title.replace(/^File:/, "");

  const selectSlide = (index: number) => {
    const safeIdx = ((index % totalPhotos) + totalPhotos) % totalPhotos;
    setManualNav(true);
    setSelected(safeIdx);
    setActivePart(0);
    setUserBox(null);
    setMarking(false);
    setImageError(false);
  };

  return (
    <div className="ls-images">
      {totalPhotos > 1 && (
        <div
          className="ls-photo-rail"
          role="tablist"
          aria-label="Photograph sequence"
        >
          <div className="ls-photo-rail-track" aria-hidden="true" />
          {photos.map((p, i) => {
            const label = p.marker || String(i + 1).padStart(2, "0");
            const active = selected === i;
            return (
              <button
                key={`${p.url}:${i}`}
                type="button"
                role="tab"
                aria-selected={active}
                className={`ls-rail-stop ${active ? "is-active" : ""}`}
                onClick={() => {
                  selectSlide(i);
                  setViewMode("showcase");
                }}
              >
                <span className="ls-rail-dot" aria-hidden="true" />
                <span className="ls-rail-label">{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {viewMode === "grid" ? (
        <div className="ls-photo-grid-view">
          <div className="ls-photo-grid">
            {photos.map((p, i) => {
              const cardTitle = p.title.replace(/^File:/, "");
              const partsCount = p.parts?.length || (p.box ? 1 : 0);
              return (
                <button
                  key={`${p.url}:${i}`}
                  type="button"
                  className={`ls-photo-card ${selected === i ? "is-active" : ""}`}
                  onClick={() => {
                    selectSlide(i);
                    setViewMode("showcase");
                  }}
                >
                  <div className="ls-photo-card-media">
                    <img
                      src={p.url}
                      alt={cardTitle}
                      referrerPolicy="no-referrer"
                    />
                    {partsCount > 0 && (
                      <span className="ls-card-badge">
                        {partsCount} {partsCount === 1 ? "part" : "parts"}
                      </span>
                    )}
                  </div>
                  <div className="ls-photo-card-body">
                    {p.marker && (
                      <span className="ls-photo-card-marker">{p.marker}</span>
                    )}
                    <strong>{cardTitle}</strong>
                    {p.subtitle && <small>{p.subtitle}</small>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="ls-photo-showcase">
          <div className="ls-photo-stage">
            {imageError ? (
              <p role="alert" className="ls-photo-error">
                This photograph could not load. Open its source below or choose
                another image.
              </p>
            ) : (
              <div
                className={`ls-photo-wrap ${marking ? "is-marking" : ""}`}
                onClick={(e) => {
                  if (!marking) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  setUserBox({
                    x: Math.max(
                      0,
                      Math.min(0.8, (e.clientX - r.left) / r.width - 0.1),
                    ),
                    y: Math.max(
                      0,
                      Math.min(0.8, (e.clientY - r.top) / r.height - 0.1),
                    ),
                  });
                }}
              >
                <img
                  src={photo.url}
                  alt={displayTitle}
                  onError={() => setImageError(true)}
                  referrerPolicy="no-referrer"
                />
                {showLabels &&
                  !userBox &&
                  visibleParts.map((part, idx) => {
                    const tone = idx % 5;
                    const focused = idx === activePart;
                    const insideTop = part.y < 0.14;
                    return (
                      <button
                        key={`${part.label}:${idx}`}
                        type="button"
                        data-tone={tone}
                        className={`ls-part-box tone-${tone} ${focused ? "is-active" : ""}`}
                        style={{
                          left: `${part.x * 100}%`,
                          top: `${part.y * 100}%`,
                          width: `${part.width * 100}%`,
                          height: `${part.height * 100}%`,
                        }}
                        aria-label={`Inspect part ${idx + 1}: ${part.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActivePart(idx);
                        }}
                      >
                        <span
                          className={`ls-part-pill ${insideTop ? "is-inside-top" : ""}`}
                        >
                          <i>{idx + 1}</i>
                          {part.label}
                        </span>
                      </button>
                    );
                  })}
                {userBox && (
                  <div
                    className="ls-photo-box"
                    style={{
                      left: `${userBox.x * 100}%`,
                      top: `${userBox.y * 100}%`,
                      width: "20%",
                      height: "20%",
                    }}
                  >
                    <span>Your observation</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <aside className="ls-photo-editorial">
            <div className="ls-photo-marker">
              {photo.marker ||
                `${String(selected + 1).padStart(2, "0")} / ${String(totalPhotos).padStart(2, "0")}`}
            </div>
            <h3>{displayTitle}</h3>
            <p className="ls-photo-summary">
              {photo.subtitle ||
                photo.observation ||
                `${photo.credit} · ${photo.license}`}
            </p>

            {visibleParts.length > 0 && (
              <div className="ls-parts-panel">
                <div className="ls-parts-head">
                  <span>Labeled parts ({visibleParts.length})</span>
                  <small>Click a badge to highlight</small>
                </div>
                <div className="ls-parts-chips" role="list">
                  {visibleParts.map((part, idx) => (
                    <button
                      key={`${part.label}:${idx}`}
                      type="button"
                      role="listitem"
                      className={`ls-part-chip tone-${idx % 5} ${activePart === idx && showLabels ? "is-active" : ""}`}
                      onClick={() => {
                        setShowLabels(true);
                        setUserBox(null);
                        setActivePart(idx);
                      }}
                    >
                      <span>{idx + 1}</span>
                      {part.label}
                    </button>
                  ))}
                </div>
                {activePartObj?.detail && (
                  <div className="ls-part-detail" aria-live="polite">
                    <strong>{activePartObj.label}</strong>
                    <p>{activePartObj.detail}</p>
                  </div>
                )}
              </div>
            )}

            <div className="ls-photo-actions">
              <button
                type="button"
                className={marking || userBox ? "is-active" : ""}
                onClick={() => {
                  if (userBox) {
                    setUserBox(null);
                    setMarking(false);
                  } else if (marking) {
                    setMarking(false);
                  } else {
                    setMarking(true);
                    setUserBox({ x: 0.4, y: 0.4 });
                  }
                }}
              >
                <Crosshair size={13} />
                {userBox
                  ? "Clear region"
                  : marking
                    ? "Done marking"
                    : "Mark a region"}
              </button>
              <a href={photo.page} target="_blank" rel="noreferrer">
                <ExternalLink size={12} />
                Source &amp; license
              </a>
            </div>
          </aside>
        </div>
      )}

      <div className="ls-photo-dock" role="toolbar" aria-label="Showcase controls">
        <button
          type="button"
          className={viewMode === "grid" ? "is-active" : ""}
          onClick={() =>
            setViewMode((m) => (m === "showcase" ? "grid" : "showcase"))
          }
        >
          {viewMode === "grid" ? (
            <>
              <ImageIcon size={13} />
              Showcase view
            </>
          ) : (
            <>
              <Grid2x2 size={13} />
              See all photos
            </>
          )}
        </button>

        {totalPhotos > 1 && (
          <>
            <button
              type="button"
              className={slideshowPlaying ? "is-active" : ""}
              onClick={() => {
                setViewMode("showcase");
                setSlideshowPlaying((p) => !p);
              }}
            >
              {slideshowPlaying ? <Pause size={13} /> : <Play size={13} />}
              {slideshowPlaying ? "Pause" : "Play slideshow"}
            </button>
            <button
              type="button"
              aria-label="Previous photograph"
              onClick={() => {
                setSlideshowPlaying(false);
                selectSlide(selected - 1);
                setViewMode("showcase");
              }}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              aria-label="Next photograph"
              onClick={() => {
                setSlideshowPlaying(false);
                selectSlide(selected + 1);
                setViewMode("showcase");
              }}
            >
              <ChevronRight size={14} />
            </button>
          </>
        )}

        {visibleParts.length > 0 && (
          <button
            type="button"
            className={showLabels ? "is-active" : ""}
            onClick={() => {
              setShowLabels((v) => !v);
              setUserBox(null);
            }}
          >
            <Tag size={13} />
            {showLabels ? "Labels on" : "Labels off"}
          </button>
        )}

        <span className="ls-dock-counter">
          {selected + 1} / {totalPhotos}
        </span>
      </div>

      <div className="ls-photo-credits">
        <ul>
          {photos.map((p, i) => (
            <li key={`${p.url}:${i}`} className={selected === i ? "is-active" : ""}>
              <button
                type="button"
                onClick={() => {
                  selectSlide(i);
                  setViewMode("showcase");
                }}
              >
                {p.marker ? <strong>{p.marker} · </strong> : null}
                {p.title.replace(/^File:/, "")}
              </button>
              <span>
                {" "}
                — {p.credit} ({p.license}){" "}
              </span>
              <a href={p.page} target="_blank" rel="noreferrer">
                Wikimedia ↗
              </a>
            </li>
          ))}
        </ul>
        <p className="ls-footnote">
          Click a badge or toggle “Mark a region” to inspect specific areas.
          Labeled parts are model-assisted annotations and should be checked
          against the photograph.
        </p>
      </div>
    </div>
  );
}
export function LessonScene(props: Props) {
  switch (props.lesson.engine) {
    case "custom":
      return (
        <CustomLessonScene
          lesson={props.lesson}
          time={props.time}
          onAskFollowup={props.onAskFollowup}
        />
      );
    case "algorithms":
      return <Algorithm {...props} />;
    case "geometry":
      return <Geometry {...props} />;
    case "projectile":
      return <Projectile {...props} />;
    case "music":
      return <Music {...props} />;
    case "breadboard":
      return <Breadboard {...props} />;
    case "language":
      return <Language {...props} />;
    case "images":
      return <Images {...props} />;
  }
}
