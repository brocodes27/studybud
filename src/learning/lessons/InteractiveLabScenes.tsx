import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import {
  breadboardNet,
  locate,
  projectile,
  type Config,
  type Lesson,
} from "../../../supabase/functions/_shared/visual-lessons";

export const fmtNum = (n: number, places = 1) =>
  n.toFixed(places).replace(/\.0$/, "");

export interface LabSceneProps {
  lesson: Lesson;
  time: number;
  onConfigChange: (_config: Config) => void;
}

function LabSlider({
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
  onChange: (_value: number) => void;
  unit?: string;
}) {
  return (
    <label className="ls-slider">
      <span>
        {label}
        <strong>
          {fmtNum(value, step < 1 ? 1 : 0)}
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

/** Interactive graph-paper geometry lab with draggable vertices and 4-column working strip. */
export function GeometryLab({ lesson, time, onConfigChange }: LabSceneProps) {
  const uid = React.useId().replace(/:/g, "");
  const gridMinorId = `geo-minor-${uid}`;
  const gridMajorId = `geo-major-${uid}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState<"A" | "B" | null>(null);
  const [showControls, setShowControls] = useState(false);
  const [manualProof, setManualProof] = useState<boolean | null>(null);

  const a = Math.max(1, Math.min(12, lesson.config.a));
  const b = Math.max(1, Math.min(12, lesson.config.b));
  const c = Math.hypot(a, b);
  const degA = (Math.atan2(b, a) * 180) / Math.PI;
  const degB = 90 - degA;
  const at = locate(lesson, time);
  const showSquares = true;
  const showProof = manualProof ?? at.index >= 4;

  // Compute safe uniform pixel scale so all three squares stay inside 760x440 for any (a,b) in [1..12].
  const s = Math.min(24, 336 / Math.max(8, a + 1.55 * b, 1.45 * a + b));
  const C = { x: 356, y: Math.max(66, 56 + (a + b) * s) };
  const A = { x: C.x, y: C.y - a * s };
  const B = { x: C.x + b * s, y: C.y };

  const hA = [
    C,
    A,
    { x: C.x - a * s, y: A.y },
    { x: C.x - a * s, y: C.y },
  ];
  const hB = [
    C,
    B,
    { x: B.x, y: B.y + b * s },
    { x: C.x, y: C.y + b * s },
  ];
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const hC = [
    A,
    B,
    { x: B.x + dy, y: B.y - dx },
    { x: A.x + dy, y: A.y - dx },
  ];
  const pts = (ps: { x: number; y: number }[]) =>
    ps.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  const updateFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg || !dragging) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const local = pt.matrixTransform(ctm.inverse());
    if (dragging === "A") {
      const nextA = Math.max(1, Math.min(12, Math.round((C.y - local.y) / s)));
      if (nextA !== a) onConfigChange({ ...lesson.config, a: nextA });
    } else if (dragging === "B") {
      const nextB = Math.max(1, Math.min(12, Math.round((local.x - C.x) / s)));
      if (nextB !== b) onConfigChange({ ...lesson.config, b: nextB });
    }
  };

  return (
    <div className="ls-geo-studio">
      <div className="ls-geo-canvas-wrap">
        <svg
          ref={svgRef}
          viewBox="0 0 760 440"
          className="ls-geo-svg"
          role="img"
          aria-label={`Interactive right triangle with legs a=${a}, b=${b}, hypotenuse c=${fmtNum(c, 2)}. Drag corner A or B to resize.`}
          onPointerMove={(e) => {
            if (dragging) updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (dragging) {
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                /* Ignore if not captured. */
              }
              setDragging(null);
            }
          }}
          onPointerCancel={() => setDragging(null)}
        >
          <defs>
            <pattern
              id={gridMinorId}
              width="18"
              height="18"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 18 0 L 0 0 0 18"
                fill="none"
                stroke="var(--line)"
                strokeOpacity="0.34"
                strokeWidth="0.7"
              />
            </pattern>
            <pattern
              id={gridMajorId}
              width="90"
              height="90"
              patternUnits="userSpaceOnUse"
            >
              <rect width="90" height="90" fill={`url(#${gridMinorId})`} />
              <path
                d="M 90 0 L 0 0 0 90"
                fill="none"
                stroke="var(--line)"
                strokeOpacity="0.68"
                strokeWidth="0.9"
              />
            </pattern>
          </defs>

          <rect
            x="8"
            y="8"
            width="744"
            height="424"
            rx="12"
            fill="var(--canvas)"
            stroke="var(--line)"
          />
          <rect
            x="8"
            y="8"
            width="744"
            height="424"
            rx="12"
            fill={`url(#${gridMajorId})`}
          />

          {showSquares && (
            <g>
              <polygon
                points={pts(hA)}
                fill="rgba(90, 178, 246, 0.16)"
                stroke="#5ab2f6"
                strokeWidth="1.6"
              />
              <polygon
                points={pts(hB)}
                fill="rgba(229, 153, 82, 0.16)"
                stroke="#e59952"
                strokeWidth="1.6"
              />
              <polygon
                points={pts(hC)}
                fill="rgba(97, 228, 190, 0.15)"
                stroke="var(--mint)"
                strokeWidth="1.6"
              />
              <text
                x={C.x - (a * s) / 2}
                y={(A.y + C.y) / 2 + 5}
                textAnchor="middle"
                className="ls-geo-area-text is-blue"
              >
                a² = {a * a}
              </text>
              <text
                x={(C.x + B.x) / 2}
                y={C.y + (b * s) / 2 + 5}
                textAnchor="middle"
                className="ls-geo-area-text is-amber"
              >
                b² = {b * b}
              </text>
              <text
                x={(A.x + B.x + dy) / 2}
                y={(A.y + B.y - dx) / 2 + 5}
                textAnchor="middle"
                className="ls-geo-area-text is-mint"
              >
                c² = {a * a + b * b}
              </text>
            </g>
          )}

          {/* Triangle body & right-angle marker */}
          <polygon
            points={pts([C, A, B])}
            fill="rgba(97, 228, 190, 0.12)"
            stroke="var(--ink)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d={`M${C.x} ${(C.y - Math.min(14, (a * s) * 0.3)).toFixed(1)}h${Math.min(14, b * s * 0.3).toFixed(1)}v${Math.min(14, a * s * 0.3).toFixed(1)}`}
            fill="none"
            stroke="var(--ink)"
            strokeOpacity="0.7"
            strokeWidth="1.4"
          />

          {/* Angle annotations */}
          <text
            x={A.x - 10}
            y={A.y - 12}
            textAnchor="end"
            className="ls-geo-angle is-amber"
          >
            {fmtNum(degA, 1)}°
          </text>
          <text
            x={B.x + 12}
            y={B.y + 18}
            className="ls-geo-angle is-blue"
          >
            {fmtNum(degB, 1)}°
          </text>
          <text
            x={C.x - 10}
            y={C.y + 18}
            textAnchor="end"
            className="ls-geo-angle"
          >
            90°
          </text>

          {/* Vertex names */}
          <text x={A.x + 10} y={A.y - 8} className="ls-geo-vertex">
            A
          </text>
          <text x={B.x + 12} y={B.y + 4} className="ls-geo-vertex">
            B
          </text>
          <text x={C.x - 16} y={C.y - 6} className="ls-geo-vertex">
            C
          </text>

          {/* Side lengths along interior legs */}
          <text
            x={C.x + 8}
            y={(A.y + C.y) / 2 + 4}
            className="ls-geo-side"
          >
            {a}
          </text>
          <text
            x={(C.x + B.x) / 2}
            y={C.y - 6}
            textAnchor="middle"
            className="ls-geo-side"
          >
            {b}
          </text>
          <text
            x={(A.x + B.x) / 2 + 9}
            y={(A.y + B.y) / 2 - 7}
            className="ls-geo-side is-mint"
          >
            {fmtNum(c, 2)}
          </text>

          {/* Interactive Draggable Handles for A and B */}
          <g
            className={`ls-geo-handle ${dragging === "A" ? "is-dragging" : ""}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              try {
                svgRef.current?.setPointerCapture(e.pointerId);
              } catch {
                /* Ignore test environments without pointer capture. */
              }
              setDragging("A");
            }}
          >
            <circle cx={A.x} cy={A.y} r="13" fill="transparent" />
            <circle cx={A.x} cy={A.y} r="5.5" fill="var(--mint)" stroke="var(--canvas)" strokeWidth="2" />
          </g>
          <g
            className={`ls-geo-handle ${dragging === "B" ? "is-dragging" : ""}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              try {
                svgRef.current?.setPointerCapture(e.pointerId);
              } catch {
                /* Ignore test environments without pointer capture. */
              }
              setDragging("B");
            }}
          >
            <circle cx={B.x} cy={B.y} r="13" fill="transparent" />
            <circle cx={B.x} cy={B.y} r="5.5" fill="var(--comparison)" stroke="var(--canvas)" strokeWidth="2" />
          </g>
        </svg>

        {/* 4-column Live Working Strip */}
        <div className="ls-geo-working-strip" aria-label="Live geometric computation">
          <div>
            <small>WORKING</small>
            <strong>a² + b² = c²</strong>
            <span>
              Area {fmtNum(0.5 * a * b, 1)} · Perimeter {fmtNum(a + b + c, 1)}
            </span>
          </div>
          <div>
            <small>TRIANGLE ABC</small>
            <strong>
              AB {fmtNum(c, 2)} · BC {b} · CA {a}
            </strong>
            <span>
              ∠A {fmtNum(degA, 1)}° · ∠B {fmtNum(degB, 1)}° · ∠C 90°
            </span>
          </div>
          <div>
            <small>ANGLE SUM</small>
            <strong>
              {fmtNum(degA, 1)}° + {fmtNum(degB, 1)}° + 90° = 180°
            </strong>
            <span>Right angle at C locks hypotenuse AB</span>
          </div>
          <div>
            <small>RIGHT ANGLE, SO</small>
            <strong>
              {a * a} + {b * b} = {a * a + b * b} ✓
            </strong>
            <span>
              a = {a}, b = {b}, c = {fmtNum(c, 2)}
            </span>
          </div>
        </div>
      </div>

      <div className="ls-geo-bar">
        <button
          type="button"
          className={showControls ? "is-active" : ""}
          onClick={() => setShowControls((v) => !v)}
        >
          {showControls ? "Hide sliders" : `Sliders (a=${a}, b=${b})`}
        </button>
        <button
          type="button"
          className={showProof ? "is-active" : ""}
          onClick={() => setManualProof((v) => !(v ?? showProof))}
        >
          {showProof ? "Hide area proof" : "Show general area proof"}
        </button>
      </div>

      {showControls && (
        <div className="ls-geo-controls-row">
          <LabSlider
            label="Side a (vertical leg)"
            value={a}
            min={1}
            max={12}
            onChange={(nextA) => onConfigChange({ ...lesson.config, a: nextA })}
          />
          <LabSlider
            label="Side b (base leg)"
            value={b}
            min={1}
            max={12}
            onChange={(nextB) => onConfigChange({ ...lesson.config, b: nextB })}
          />
        </div>
      )}

      {showProof && (
        <div className="ls-area-proof">
          <div>
            <h3>A general proof by area</h3>
            <p className="ls-equation">
              (a + b)² − 4(ab / 2) = c² &nbsp;→&nbsp; a² + b² = c²
            </p>
            <p className="ls-footnote">
              Four congruent right triangles around a central c² square fill an
              (a + b)² frame cleanly without gaps or overlap.
            </p>
          </div>
          <svg
            viewBox="0 0 320 310"
            width="220"
            height="214"
            role="img"
            aria-label="Four congruent right triangles surrounding a central square of side c"
          >
            <g transform="translate(20,16)">
              {(() => {
                const S = 250;
                const k = S / (a + b);
                const ak = a * k;
                const bk = b * k;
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
                      fill="rgba(97, 228, 190, 0.14)"
                      stroke="var(--ink)"
                    />
                    {polys.map((poly, idx) => (
                      <polygon
                        key={idx}
                        points={poly}
                        fill={
                          idx % 2
                            ? "rgba(229, 153, 82, 0.22)"
                            : "rgba(90, 178, 246, 0.22)"
                        }
                        stroke="var(--line)"
                      />
                    ))}
                    <text
                      x={S / 2}
                      y={S / 2 + 5}
                      textAnchor="middle"
                      className="ls-geo-area-text is-mint"
                    >
                      c²
                    </text>
                    <text
                      x={S / 2}
                      y={S + 22}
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
        </div>
      )}
    </div>
  );
}

interface ProjectileTrial {
  speed: number;
  angle: number;
  gravity: number;
  range: number;
  apex: number;
  flight: number;
}

/** Interactive projectile lab with live Launch, ghost trials, and Velocity-vs-Time graph. */
export function ProjectileLab({ lesson, time, onConfigChange }: LabSceneProps) {
  const c = lesson.config;
  const duration = Math.max(
    1,
    lesson.beats.reduce((n, b) => n + b.durationMs, 0),
  );
  const full = projectile(c, 1e6);
  const rad = (c.angle * Math.PI) / 180;
  const vx0 = c.speed * Math.cos(rad);
  const vy0 = c.speed * Math.sin(rad);

  const [controlsOpen, setControlsOpen] = useState(false);
  const [simRunning, setSimRunning] = useState(false);
  const [simElapsedSec, setSimElapsedSec] = useState<number | null>(null);
  const [trials, setTrials] = useState<ProjectileTrial[]>(() => {
    const comp = { ...c, angle: c.angle === 15 ? 30 : 15 };
    const compFull = projectile(comp, 1e6);
    return [
      {
        speed: comp.speed,
        angle: comp.angle,
        gravity: comp.gravity,
        range: compFull.range,
        apex: compFull.apex,
        flight: compFull.flight,
      },
    ];
  });

  useEffect(() => {
    setSimRunning(false);
    setSimElapsedSec(null);
  }, [time, lesson.id]);

  useEffect(() => {
    if (!simRunning) return;
    let raf = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - started) / 1000;
      if (elapsed >= full.flight) {
        setSimElapsedSec(full.flight);
        setSimRunning(false);
        return;
      }
      setSimElapsedSec(elapsed);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [simRunning, full.flight]);

  const activeTimeSec =
    simElapsedSec !== null
      ? Math.min(full.flight, Math.max(0, simElapsedSec))
      : full.flight * Math.max(0, Math.min(1, time / duration));
  const state = projectile(c, activeTimeSec);

  const triggerLaunch = () => {
    setTrials((prev) => {
      const exists = prev.some(
        (t) =>
          t.speed === c.speed &&
          t.angle === c.angle &&
          Math.abs(t.gravity - c.gravity) < 0.05,
      );
      if (exists) return prev;
      return [
        {
          speed: c.speed,
          angle: c.angle,
          gravity: c.gravity,
          range: full.range,
          apex: full.apex,
          flight: full.flight,
        },
        ...prev,
      ].slice(0, 6);
    });
    setSimElapsedSec(0);
    setSimRunning(true);
  };

  const maxRange = Math.max(
    full.range,
    ...trials.map((t) => t.range),
    10,
  );
  const maxApex = Math.max(
    full.apex,
    ...trials.map((t) => t.apex),
    5,
  );
  const xScale = 580 / maxRange;
  const yScale = 175 / maxApex;
  const X = (x: number) => 66 + x * xScale;
  const Y = (y: number) => 228 - y * yScale;

  const arcPath = (cfg: { speed: number; angle: number; gravity: number }) => {
    const f = projectile(cfg, 1e6);
    return Array.from({ length: 73 }, (_, i) => {
      const p = projectile(cfg, (f.flight * i) / 72);
      return `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`;
    }).join(" ");
  };

  // Velocity-vs-Time graph scales
  const vMax = Math.max(Math.abs(vx0), Math.abs(vy0), 10);
  const vx1 = 44;
  const vx2 = 388;
  const vZeroY = 66;
  const vSpanY = 48;
  const vX = (sec: number) =>
    vx1 + (Math.max(0, Math.min(full.flight, sec)) / Math.max(0.1, full.flight)) * (vx2 - vx1);
  const vY = (vel: number) => vZeroY - (vel / vMax) * vSpanY;

  return (
    <div className="ls-proj-studio">
      <div className="ls-proj-head">
        <div className="ls-proj-working">
          <small>WORKING</small>
          <span>
            vₓ = {c.speed} cos {c.angle}° = {fmtNum(vx0, 1)} m/s &nbsp;·&nbsp; vᵧ ={" "}
            {c.speed} sin {c.angle}° = {fmtNum(vy0, 1)} m/s
          </span>
        </div>
        <button
          type="button"
          className={`ls-proj-toggle-btn ${controlsOpen ? "is-active" : ""}`}
          onClick={() => setControlsOpen((v) => !v)}
        >
          {controlsOpen ? "Hide controls" : "All controls"}
        </button>
      </div>

      {controlsOpen && (
        <div className="ls-proj-controls-drawer">
          <LabSlider
            label="Initial speed"
            value={c.speed}
            min={5}
            max={50}
            unit=" m/s"
            onChange={(speed) => onConfigChange({ ...c, speed })}
          />
          <LabSlider
            label="Launch angle"
            value={c.angle}
            min={5}
            max={85}
            unit="°"
            onChange={(angle) => onConfigChange({ ...c, angle })}
          />
          <LabSlider
            label="Gravity"
            value={c.gravity}
            min={1}
            max={20}
            step={0.1}
            unit=" m/s²"
            onChange={(gravity) => onConfigChange({ ...c, gravity })}
          />
        </div>
      )}

      <div className="ls-proj-canvas-card">
        <div className="ls-proj-overlay-bar">
          <span className="ls-proj-clock">t = {fmtNum(activeTimeSec, 2)} s</span>
          <button
            type="button"
            className="ls-proj-launch-btn"
            onClick={triggerLaunch}
          >
            {simRunning ? <Pause size={12} /> : <Play size={12} />}
            {simRunning ? "Replay" : "Launch"}
          </button>
        </div>

        <svg
          viewBox="0 0 700 264"
          className="ls-proj-svg"
          role="img"
          aria-label={`Projectile at ${fmtNum(state.x)} m range, ${fmtNum(state.y)} m height, vx=${fmtNum(state.vx)} m/s, vy=${fmtNum(state.vy)} m/s`}
        >
          <defs>
            <marker
              id="proj-arrow"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto-start-reverse"
            >
              <path d="M0 0L6 3L0 6Z" fill="context-stroke" />
            </marker>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((frac, idx) => {
            const yVal = maxApex * frac;
            const py = Y(yVal);
            return (
              <g key={idx}>
                <line
                  x1="66"
                  x2="656"
                  y1={py}
                  y2={py}
                  stroke="var(--line)"
                  strokeOpacity="0.6"
                />
                <text x="58" y={py + 3} textAnchor="end" className="ls-small">
                  {fmtNum(yVal, 0)} m
                </text>
              </g>
            );
          })}

          <line x1="66" y1="228" x2="660" y2="228" className="ls-axis" />
          <line x1="66" y1="228" x2="66" y2="26" className="ls-axis" />

          {/* Ghost comparison paths from trials */}
          {trials.map((trial, idx) => (
            <path
              key={`${trial.speed}-${trial.angle}-${idx}`}
              d={arcPath(trial)}
              fill="none"
              stroke="var(--muted)"
              strokeOpacity="0.34"
              strokeWidth="1.4"
              strokeDasharray="4 5"
            />
          ))}

          {/* Active trajectory */}
          <path
            d={arcPath(c)}
            fill="none"
            stroke="var(--mint)"
            strokeWidth="2.4"
          />

          {/* Launcher barrel */}
          <g transform={`translate(66,228) rotate(${-c.angle})`}>
            <rect
              x="-4"
              y="-5"
              width="28"
              height="10"
              rx="4"
              fill="var(--raised)"
              stroke="var(--muted)"
              strokeWidth="1.2"
            />
          </g>
          <circle
            cx="66"
            cy="228"
            r="7"
            fill="var(--surface)"
            stroke="var(--muted)"
            strokeWidth="1.4"
          />
          <text x="98" y="218" className="ls-small">
            {c.angle}°
          </text>

          {/* Apex vertical drop guide & label */}
          <line
            x1={X(full.range / 2)}
            y1={Y(full.apex)}
            x2={X(full.range / 2)}
            y2="228"
            stroke="var(--line)"
            strokeDasharray="3 3"
          />
          <text
            x={X(full.range / 2)}
            y={Math.max(18, Y(full.apex) - 10)}
            textAnchor="middle"
            className="ls-small"
          >
            {fmtNum(full.apex, 2)} m high
          </text>

          {/* Landing marker */}
          <circle cx={X(full.range)} cy="228" r="4" fill="var(--mint)" />
          <text
            x={Math.min(648, X(full.range))}
            y="246"
            textAnchor="middle"
            className="ls-proj-mint-label"
          >
            {fmtNum(full.range, 2)} m
          </text>

          {/* Moving ball & sky-blue/amber velocity components (no purple!) */}
          <circle
            cx={X(state.x)}
            cy={Y(state.y)}
            r="6.5"
            fill="var(--mint)"
            stroke="var(--canvas)"
            strokeWidth="1.5"
          />
          <line
            x1={X(state.x)}
            y1={Y(state.y)}
            x2={X(state.x) + state.vx * 1.9}
            y2={Y(state.y)}
            stroke="#5ab2f6"
            strokeWidth="2"
            markerEnd="url(#proj-arrow)"
          />
          <line
            x1={X(state.x)}
            y1={Y(state.y)}
            x2={X(state.x)}
            y2={Y(state.y) - state.vy * 1.9}
            stroke="#e59952"
            strokeWidth="2"
            markerEnd="url(#proj-arrow)"
          />
          <text
            x={X(state.x) + state.vx * 1.9 + 6}
            y={Y(state.y) + 3}
            fill="#5ab2f6"
            fontSize="10.5"
          >
            vₓ {fmtNum(state.vx, 1)}
          </text>
          <text
            x={X(state.x) + 8}
            y={Y(state.y) - state.vy * 1.9}
            fill="#e59952"
            fontSize="10.5"
          >
            vᵧ {fmtNum(state.vy, 1)}
          </text>
        </svg>
      </div>

      {/* Bottom Velocity-vs-Time + Telemetry Strip */}
      <div className="ls-proj-bottom-grid">
        <div className="ls-proj-vel-card">
          <div className="ls-proj-vel-head">
            <strong>Velocity m/s, against time</strong>
            <span>
              <em className="is-across">— across</em>
              <em className="is-up">— up</em>
            </span>
          </div>
          <svg
            viewBox="0 0 420 128"
            className="ls-proj-vel-svg"
            aria-label="Horizontal and vertical velocity components over flight time"
          >
            <line
              x1={vx1}
              y1={vZeroY}
              x2={vx2}
              y2={vZeroY}
              stroke="var(--line)"
              strokeDasharray="3 3"
            />
            <text x="36" y={vZeroY + 4} textAnchor="end" className="ls-small">
              0
            </text>
            {/* v_x horizontal constant line */}
            <line
              x1={vx1}
              y1={vY(vx0)}
              x2={vx2}
              y2={vY(vx0)}
              stroke="#5ab2f6"
              strokeWidth="2"
            />
            {/* v_y vertical slope under gravity */}
            <line
              x1={vx1}
              y1={vY(vy0)}
              x2={vx2}
              y2={vY(vy0 - c.gravity * full.flight)}
              stroke="#e59952"
              strokeWidth="2"
            />
            {/* Live time cursor */}
            <line
              x1={vX(activeTimeSec)}
              y1="14"
              x2={vX(activeTimeSec)}
              y2="112"
              stroke="var(--muted)"
              strokeOpacity="0.65"
              strokeDasharray="2 3"
            />
            <circle cx={vX(activeTimeSec)} cy={vY(state.vx)} r="3.5" fill="#5ab2f6" />
            <circle cx={vX(activeTimeSec)} cy={vY(state.vy)} r="3.5" fill="#e59952" />
            <text x={vx2} y={Math.max(12, vY(vx0) - 6)} textAnchor="end" fill="#5ab2f6" fontSize="10">
              vₓ {fmtNum(state.vx, 1)}
            </text>
            <text x={vx2} y={Math.min(118, vY(state.vy) + 12)} textAnchor="end" fill="#e59952" fontSize="10">
              vᵧ {fmtNum(state.vy, 1)}
            </text>
            <text x={vX(activeTimeSec)} y="123" textAnchor="middle" className="ls-small">
              {fmtNum(activeTimeSec, 2)}s
            </text>
          </svg>
        </div>

        <div className="ls-proj-metrics-card">
          <div>
            <small>Range</small>
            <strong>{fmtNum(full.range, 2)} m</strong>
          </div>
          <div>
            <small>Peak height</small>
            <strong>{fmtNum(full.apex, 2)} m</strong>
          </div>
          <div>
            <small>Flight time</small>
            <strong>{fmtNum(full.flight, 2)} s</strong>
          </div>
        </div>
      </div>

      {trials.length > 0 && (
        <div className="ls-proj-trials" role="group" aria-label="Comparison trials">
          <span>Trials ({trials.length})</span>
          {trials.map((t, idx) => (
            <button
              key={`${t.speed}-${t.angle}-${idx}`}
              type="button"
              className={
                t.speed === c.speed && t.angle === c.angle ? "is-active" : ""
              }
              onClick={() =>
                onConfigChange({
                  ...c,
                  speed: t.speed,
                  angle: t.angle,
                  gravity: t.gravity,
                })
              }
            >
              {t.angle}° · {t.speed}m/s ({fmtNum(t.range, 1)}m)
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Interactive 30-column breadboard lab with digital benchtop power supply and live net inspection. */
export function BreadboardLab({ lesson, time, onConfigChange }: LabSceneProps) {
  const uid = React.useId().replace(/:/g, "");
  const ledGlowId = `led-glow-${uid}`;
  const c = lesson.config;
  const at = locate(lesson, time);
  const [selected, setSelected] = useState("E12");
  const [hovered, setHovered] = useState<string | null>(null);
  const [switchClosed, setSwitchClosed] = useState(true);

  const inspectedHole = hovered || selected;
  const activeNet = breadboardNet(inspectedHole);
  const circuitActive = switchClosed && !c.reversed && at.index >= 2;
  const current = circuitActive
    ? Math.max(0, ((c.voltage - 2) / c.resistance) * 1000)
    : 0;

  const cols = useMemo(() => Array.from({ length: 30 }, (_, i) => i + 1), []);
  const colX = (col: number) => 222 + (col - 1) * 18.6;
  const rowY = (rowLetter: string) => {
    const upper = ["A", "B", "C", "D", "E"];
    const lower = ["F", "G", "H", "I", "J"];
    const uIdx = upper.indexOf(rowLetter);
    if (uIdx >= 0) return 118 + uIdx * 18;
    const lIdx = lower.indexOf(rowLetter);
    return 222 + lIdx * 18;
  };

  const inspectedColMatch = /^([A-J])(\d+)$/.exec(inspectedHole);
  const inspectedCol = inspectedColMatch ? Number(inspectedColMatch[2]) : null;
  const inspectedGroupTop = inspectedColMatch
    ? ["A", "B", "C", "D", "E"].includes(inspectedColMatch[1])
    : false;

  return (
    <div className="ls-bb-studio">
      <div className="ls-bb-canvas-wrap">
        <svg
          viewBox="0 0 820 356"
          className="ls-bb-svg"
          role="img"
          aria-label="30-column electronics breadboard with 5 volt benchtop power supply, LED, resistor, and pushbutton switch"
        >
          <defs>
            <radialGradient id={ledGlowId}>
              <stop offset="0%" stopColor="#ff7d70" stopOpacity="0.88" />
              <stop offset="55%" stopColor="#e48d72" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#e48d72" stopOpacity="0" />
            </radialGradient>
          </defs>

          <rect
            x="6"
            y="6"
            width="808"
            height="344"
            rx="14"
            fill="var(--canvas)"
            stroke="var(--line)"
          />

          {/* Left Benchtop Power Supply */}
          <g transform="translate(28, 86)">
            <rect
              x="0"
              y="0"
              width="126"
              height="104"
              rx="10"
              fill="var(--surface)"
              stroke="var(--line)"
              strokeWidth="1.4"
            />
            <rect
              x="12"
              y="14"
              width="82"
              height="38"
              rx="6"
              fill="#0d1214"
              stroke="var(--line)"
            />
            <text
              x="72"
              y="40"
              textAnchor="end"
              fill="#dbe7ea"
              fontFamily="ui-monospace, monospace"
              fontSize="19"
            >
              {c.voltage.toFixed(2)}
            </text>
            <text
              x="78"
              y="40"
              fill="var(--muted)"
              fontFamily="ui-monospace, monospace"
              fontSize="10"
            >
              V
            </text>
            <circle cx="18" cy="78" r="3" fill="var(--mint)" />
            <text x="27" y="81" className="ls-bb-psu-label">
              SUPPLY
            </text>
            {/* + / - Supply Binding Posts */}
            <circle cx="110" cy="24" r="5" fill="#d9675d" />
            <circle cx="110" cy="46" r="5" fill="#566473" />
          </g>

          {/* Jumper Leads from Supply into Top Power Rails */}
          <path
            d={`M 138 110 C 165 80, 178 60, ${colX(1)} 62`}
            fill="none"
            stroke="#d9675d"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d={`M 138 132 C 166 105, 180 80, ${colX(1)} 82`}
            fill="none"
            stroke="#566473"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Main Breadboard Slab */}
          <rect
            x="184"
            y="42"
            width="606"
            height="286"
            rx="12"
            fill="var(--board-surface)"
            stroke="var(--line)"
            strokeWidth="1.5"
          />

          {/* Top Power Rails (+ and -) */}
          <line x1="208" y1="56" x2="770" y2="56" stroke="#c85f57" strokeWidth="1.4" />
          <line x1="208" y1="88" x2="770" y2="88" stroke="#5372a3" strokeWidth="1.4" />
          <text x="196" y="66" fill="#c85f57" fontSize="11">+</text>
          <text x="196" y="85" fill="#5372a3" fontSize="12">−</text>

          {/* Bottom Power Rails */}
          <line x1="208" y1="296" x2="770" y2="296" stroke="#c85f57" strokeWidth="1.4" />
          <line x1="208" y1="322" x2="770" y2="322" stroke="#5372a3" strokeWidth="1.4" />

          {/* Power Rail Holes */}
          {[1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30].map((col) => (
            <g key={`rails-${col}`}>
              <circle cx={colX(col)} cy="62" r="3" fill="#13191d" />
              <circle cx={colX(col)} cy="82" r="3" fill="#13191d" />
              <circle cx={colX(col)} cy="303" r="3" fill="#13191d" />
              <circle cx={colX(col)} cy="316" r="3" fill="#13191d" />
            </g>
          ))}

          {/* Column Numbers (1, 5, 10, 15, 20, 25, 30) */}
          {[1, 5, 10, 15, 20, 25, 30].map((col) => (
            <text
              key={`col-${col}`}
              x={colX(col)}
              y="105"
              textAnchor="middle"
              className="ls-bb-coord"
            >
              {col}
            </text>
          ))}

          {/* Row Letters (a-e & f-j) on Left and Right Edges */}
          {["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"].map((r) => (
            <g key={`row-${r}`}>
              <text
                x="198"
                y={rowY(r.toUpperCase()) + 4}
                textAnchor="middle"
                className="ls-bb-coord"
              >
                {r}
              </text>
              <text
                x="778"
                y={rowY(r.toUpperCase()) + 4}
                textAnchor="middle"
                className="ls-bb-coord"
              >
                {r}
              </text>
            </g>
          ))}

          {/* Center IC Gap Strip */}
          <rect
            x="208"
            y="198"
            width="562"
            height="14"
            rx="3"
            fill="rgba(16, 21, 23, 0.48)"
          />

          {/* Highlight Active Electrical Strip when Hovering / Selected */}
          {inspectedCol !== null && (
            <rect
              x={colX(inspectedCol) - 7}
              y={(inspectedGroupTop ? rowY("A") : rowY("F")) - 8}
              width="14"
              height={4 * 18 + 16}
              rx="7"
              fill="none"
              stroke="var(--ink)"
              strokeOpacity="0.88"
              strokeWidth="1.8"
            />
          )}

          {/* 30 x 10 Holes Matrix */}
          {cols.map((col) =>
            ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"].map((letter) => {
              const coord = `${letter}${col}`;
              const inNet = breadboardNet(coord) === activeNet;
              return (
                <circle
                  key={coord}
                  cx={colX(col)}
                  cy={rowY(letter)}
                  r={inNet ? "4.1" : "3"}
                  fill={inNet ? "#e7eef2" : "#12181c"}
                  className="ls-bb-hole"
                  onMouseEnter={() => setHovered(coord)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => setSelected(coord)}
                >
                  <title>{coord}</title>
                </circle>
              );
            }),
          )}

          {/* Circuit Components Overlay */}
          {/* 1. Red jumper from + rail to a12 */}
          <path
            d={`M ${colX(12)} 62 C ${colX(12) - 10} 84, ${colX(12) - 10} 98, ${colX(12)} ${rowY("A")}`}
            fill="none"
            stroke="#d9675d"
            strokeWidth="2.6"
            strokeLinecap="round"
          />

          {/* 2. Resistor from d13 to d17 */}
          {at.index >= 1 && (
            <g>
              <line
                x1={colX(13)}
                y1={rowY("D")}
                x2={colX(17)}
                y2={rowY("D")}
                stroke="#9ca6af"
                strokeWidth="2.6"
              />
              <rect
                x={colX(13) + 14}
                y={rowY("D") - 7}
                width={colX(17) - colX(13) - 28}
                height="14"
                rx="4"
                fill="#d6b47e"
                stroke="#8e7346"
              />
              <path
                d={`M${colX(14) + 6} ${rowY("D") - 6.5}v13m10-13v13m10-13v13`}
                stroke="#985936"
                strokeWidth="2.5"
              />
            </g>
          )}

          {/* 3. LED from e12 to e13 */}
          {at.index >= 2 && (
            <g>
              {current > 0 && (
                <circle
                  cx={(colX(12) + colX(13)) / 2}
                  cy={rowY("E")}
                  r="28"
                  fill={`url(#${ledGlowId})`}
                />
              )}
              <line
                x1={colX(12)}
                y1={rowY("E")}
                x2={colX(13)}
                y2={rowY("E")}
                stroke="#aeb8c2"
                strokeWidth="2"
              />
              <circle
                cx={(colX(12) + colX(13)) / 2}
                cy={rowY("E")}
                r="9.5"
                fill={current > 0 ? "#ed746a" : "#6f7782"}
                stroke="var(--ink)"
                strokeWidth="1.2"
              />
            </g>
          )}

          {/* 4. Tactile Pushbutton Switch across c17 to c21 */}
          <g
            className="ls-bb-switch"
            onClick={() => setSwitchClosed((v) => !v)}
          >
            <line
              x1={colX(17)}
              y1={rowY("C")}
              x2={colX(21)}
              y2={rowY("C")}
              stroke="#86909a"
              strokeWidth="2"
            />
            <rect
              x={colX(18) - 2}
              y={rowY("C") - 10}
              width={colX(20) - colX(18) + 4}
              height="20"
              rx="4"
              fill={switchClosed ? "#263136" : "#1a2024"}
              stroke={switchClosed ? "var(--mint)" : "var(--muted)"}
              strokeWidth="1.4"
            />
            <circle
              cx={(colX(18) + colX(20)) / 2}
              cy={rowY("C")}
              r="5"
              fill={switchClosed ? "var(--mint)" : "var(--muted)"}
            />
            <title>Click to toggle pushbutton ({switchClosed ? "Closed" : "Open"})</title>
          </g>

          {/* 5. Return Ground wire from a21 to negative rail */}
          <path
            d={`M ${colX(21)} ${rowY("A")} C ${colX(21) + 12} 96, ${colX(21) + 12} 88, ${colX(21)} 82`}
            fill="none"
            stroke="#566473"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Bottom Interactive Status & Component Dock */}
      <div className="ls-bb-status-line">
        <span className="ls-bb-net-badge">
          Hole {inspectedHole} → {activeNet}
        </span>
        <span className="ls-bb-loop-text">
          {c.reversed
            ? "LED polarity reversed — current blocked across the diode."
            : !switchClosed
              ? "Switch open — click the pushbutton or Switch control below to close the loop."
              : at.index < 2
                ? "Step forward to place the LED and complete the circuit."
                : `Loop closed: ${fmtNum(current, 2)} mA flowing through the ${c.resistance} Ω resistor.`}
        </span>
      </div>

      <div className="ls-bb-dock">
        <button
          type="button"
          className={switchClosed ? "is-active" : ""}
          onClick={() => setSwitchClosed((v) => !v)}
        >
          Switch: {switchClosed ? "Closed" : "Open"}
        </button>
        <button
          type="button"
          className={c.reversed ? "is-warn" : ""}
          onClick={() => onConfigChange({ ...c, reversed: !c.reversed })}
        >
          <RotateCcw size={13} />
          {c.reversed ? "LED Reversed" : "Flip LED polarity"}
        </button>
        <div className="ls-bb-sliders">
          <LabSlider
            label="Supply"
            value={c.voltage}
            min={2}
            max={12}
            step={0.5}
            unit=" V"
            onChange={(voltage) => onConfigChange({ ...c, voltage })}
          />
          <LabSlider
            label="Resistor"
            value={c.resistance}
            min={100}
            max={1000}
            step={20}
            unit=" Ω"
            onChange={(resistance) => onConfigChange({ ...c, resistance })}
          />
        </div>
      </div>

      {current > 20 && (
        <p className="ls-warning">
          Current exceeds 20 mA. Increase resistance before wiring this circuit
          on hardware.
        </p>
      )}
    </div>
  );
}
