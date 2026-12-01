import { useEffect, useId, useMemo, useState } from "react";
import {
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Code2,
  FileText,
  Film,
  Layers,
  Music2,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import type {
  AnatomyStudio,
  CodeLabStudio,
  CustomStudio,
  NotebookStudio,
  SceneTone,
  SimulationStudio,
  TimelineStudio,
} from "../../../supabase/functions/_shared/custom-scene";
import {
  evalMathExpr,
  findIntersection,
  numericDerivative,
  sampleCurve,
} from "./customStudioMath";
import { GuitarStudio } from "./GuitarStudio";
import { WorkbenchStudio } from "./WorkbenchStudio";
import { MotionStudio } from "./MotionStudio";
import type { Photo } from "../../../supabase/functions/_shared/visual-lessons";
import "./interactive-artifacts.css";

const TONE_COLORS: Record<SceneTone, string> = {
  mint: "var(--mint)",
  blue: "var(--scene-blue)",
  purple: "var(--scene-purple)",
  amber: "var(--scene-amber)",
  rose: "var(--scene-rose)",
  neutral: "var(--muted)",
};

const STUDIO_META: Record<
  CustomStudio["kind"],
  { label: string; Icon: typeof Code2 }
> = {
  "code-lab": { label: "CODE LAB", Icon: Code2 },
  simulation: { label: "INTERACTIVE SIM", Icon: Activity },
  anatomy: { label: "ARCHITECTURE", Icon: Layers },
  timeline: { label: "TIMELINE", Icon: Clock },
  notebook: { label: "NOTEBOOK", Icon: FileText },
  guitar: { label: "GUITAR", Icon: Music2 },
  workbench: { label: "INTERACTIVE TOOL", Icon: Activity },
  motion: { label: "ANIMATED LESSON", Icon: Film },
};

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1000) return value.toFixed(0);
  const rounded = Number(value.toFixed(2));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function StudioTransport({
  stepIndex,
  totalSteps,
  playing,
  onStep,
  onTogglePlay,
}: {
  stepIndex: number;
  totalSteps: number;
  playing: boolean;
  onStep: (index: number) => void;
  onTogglePlay: () => void;
}) {
  const max = Math.max(0, totalSteps - 1);
  return (
    <div className="cs-transport" role="group" aria-label="Studio playback controls">
      <div className="cs-transport-btns">
        <button
          type="button"
          className="cs-tbtn"
          aria-label="First step"
          disabled={stepIndex <= 0}
          onClick={() => onStep(0)}
        >
          <ChevronsLeft size={13} />
        </button>
        <button
          type="button"
          className="cs-tbtn"
          aria-label="Previous step"
          disabled={stepIndex <= 0}
          onClick={() => onStep(Math.max(0, stepIndex - 1))}
        >
          <ChevronLeft size={13} />
        </button>
        <button
          type="button"
          className="cs-tbtn is-play"
          aria-label={playing ? "Pause studio steps" : "Play studio steps"}
          onClick={onTogglePlay}
        >
          {playing ? <Pause size={13} /> : <Play size={13} />}
        </button>
        <button
          type="button"
          className="cs-tbtn"
          aria-label="Next step"
          disabled={stepIndex >= max}
          onClick={() => onStep(Math.min(max, stepIndex + 1))}
        >
          <ChevronRight size={13} />
        </button>
        <button
          type="button"
          className="cs-tbtn"
          aria-label="Last step"
          disabled={stepIndex >= max}
          onClick={() => onStep(max)}
        >
          <ChevronsRight size={13} />
        </button>
      </div>
      <input
        type="range"
        className="cs-trange"
        aria-label="Studio step scrubber"
        min={0}
        max={max}
        step={1}
        value={stepIndex}
        onChange={(e) => onStep(Number(e.target.value))}
      />
      <span className="cs-tcount">
        Step {stepIndex + 1} of {totalSteps}
      </span>
    </div>
  );
}

function CodeLabStudioView({
  studio,
  beatId,
  beatProgress,
}: {
  studio: CodeLabStudio;
  beatId: string;
  beatProgress: number;
}) {
  const [manualStep, setManualStep] = useState<number | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);

  useEffect(() => {
    setManualStep(null);
    setAutoPlay(false);
  }, [beatId]);

  useEffect(() => {
    if (!autoPlay || studio.steps.length <= 1) return;
    const timer = window.setInterval(() => {
      setManualStep((prev) => {
        const current = prev ?? 0;
        if (current >= studio.steps.length - 1) {
          setAutoPlay(false);
          return current;
        }
        return current + 1;
      });
    }, 1400);
    return () => window.clearInterval(timer);
  }, [autoPlay, studio.steps.length]);

  const derivedStep = Math.min(
    studio.steps.length - 1,
    Math.max(0, Math.floor(beatProgress * studio.steps.length)),
  );
  const stepIndex = Math.min(
    studio.steps.length - 1,
    Math.max(0, manualStep ?? derivedStep),
  );
  const step = studio.steps[stepIndex];
  const items = step.items || [];
  const hasNumericBars =
    studio.visualType === "array" &&
    items.some((item) => typeof item.value === "number");
  const maxBar = Math.max(
    1,
    ...items.map((item) =>
      typeof item.value === "number" ? Math.abs(item.value) : 0,
    ),
  );
  const activePreset = studio.presets?.find((p) => p.stepIndex === stepIndex);

  const selectStep = (next: number) => {
    setAutoPlay(false);
    setManualStep(Math.max(0, Math.min(studio.steps.length - 1, next)));
  };

  return (
    <div className="cs-codelab">
      <div className="cs-ide">
        <div className="cs-ide-head">
          <div className="cs-ide-file">
            <Code2 size={13} aria-hidden="true" />
            <strong>{studio.filename}</strong>
            <span className="cs-lang-tag">{studio.language}</span>
          </div>
          <span className="cs-line-pill">Line {step.line}</span>
        </div>
        <div className="cs-code-lines" role="list" aria-label="Code execution trace">
          {studio.code.map((lineText, idx) => {
            const lineNum = idx + 1;
            const active = lineNum === step.line;
            return (
              <button
                key={lineNum}
                type="button"
                role="listitem"
                className={`cs-code-line ${active ? "is-active" : ""}`}
                onClick={() => {
                  const found = studio.steps.findIndex(
                    (s) => s.line === lineNum,
                  );
                  if (found >= 0) selectStep(found);
                }}
              >
                <span className="cs-ln">{lineNum}</span>
                <code>{lineText || " "}</code>
              </button>
            );
          })}
        </div>
        {step.variables.length > 0 && (
          <div className="cs-var-watch" aria-label="Variable watch">
            {step.variables.map((v) => (
              <span
                key={v.name}
                className={`cs-var-chip ${v.changed ? "is-changed" : ""}`}
              >
                <em>{v.name}</em> = <strong>{v.value}</strong>
              </span>
            ))}
          </div>
        )}
        {studio.presets && studio.presets.length > 0 && (
          <div className="cs-presets" role="group" aria-label="Execution presets">
            {studio.presets.map((preset) => (
              <button
                key={`${preset.label}:${preset.stepIndex}`}
                type="button"
                className={`cs-preset-btn ${stepIndex === preset.stepIndex ? "is-active" : ""}`}
                onClick={() => selectStep(preset.stepIndex)}
              >
                {preset.label}
              </button>
            ))}
            {activePreset?.note && (
              <p className="cs-preset-note">{activePreset.note}</p>
            )}
          </div>
        )}
      </div>

      <div className="cs-codelab-stage">
        {studio.visualType === "pipeline" && items.length > 0 && (
          <div className="cs-pipeline-rail" role="list" aria-label="Pipeline stages">
            {items.map((item, idx) => (
              <button
                key={`${item.label}:${idx}`}
                type="button"
                role="listitem"
                className={`cs-pipe-stage state-${item.state}`}
                onClick={() => {
                  if (idx < studio.steps.length) selectStep(idx);
                }}
              >
                <span className="cs-pipe-idx">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <div className="cs-pipe-text">
                  <strong>{item.label}</strong>
                  {item.sublabel && <small>{item.sublabel}</small>}
                </div>
                {item.badge && <span className="cs-item-badge">{item.badge}</span>}
              </button>
            ))}
          </div>
        )}

        {studio.visualType === "array" && items.length > 0 && (
          <div
            className={`cs-array-stage ${hasNumericBars ? "is-bars" : "is-cells"}`}
            aria-label="Array trace visualizer"
          >
            {items.map((item, idx) => {
              const heightPct =
                hasNumericBars && typeof item.value === "number"
                  ? Math.max(18, Math.round((Math.abs(item.value) / maxBar) * 100))
                  : 100;
              return (
                <div
                  key={`${item.label}:${idx}`}
                  className={`cs-array-item state-${item.state}`}
                >
                  {item.badge && (
                    <span className="cs-ptr-badge">{item.badge}</span>
                  )}
                  {hasNumericBars ? (
                    <div className="cs-bar-track">
                      <div
                        className="cs-bar-fill"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                  ) : null}
                  <strong className="cs-array-val">{item.label}</strong>
                  {item.sublabel && <small>{item.sublabel}</small>}
                </div>
              );
            })}
          </div>
        )}

        {studio.visualType === "stack" && items.length > 0 && (
          <div className="cs-stack-stage" aria-label="Call stack frames">
            {items.map((item, idx) => (
              <div
                key={`${item.label}:${idx}`}
                className={`cs-stack-frame state-${item.state}`}
              >
                <div>
                  <strong>{item.label}</strong>
                  {item.sublabel && <small>{item.sublabel}</small>}
                </div>
                {item.badge && <span className="cs-item-badge">{item.badge}</span>}
              </div>
            ))}
          </div>
        )}

        {studio.visualType === "table" && items.length > 0 && (
          <div className="cs-table-stage" role="list" aria-label="Execution state rows">
            {items.map((item, idx) => (
              <div
                key={`${item.label}:${idx}`}
                role="listitem"
                className={`cs-table-row state-${item.state}`}
              >
                <strong>{item.label}</strong>
                <span>{item.sublabel || "—"}</span>
                {item.badge && <em className="cs-item-badge">{item.badge}</em>}
              </div>
            ))}
          </div>
        )}

        {step.inspector && (
          <section className="cs-inspector" aria-label={step.inspector.title}>
            <div className="cs-inspector-head">
              <span>RUNTIME INSPECTOR</span>
              <strong>{step.inspector.title}</strong>
            </div>
            <div className="cs-inspector-io">
              {step.inspector.input && (
                <div className="cs-io-box">
                  <small>INPUT</small>
                  <pre>{step.inspector.input}</pre>
                </div>
              )}
              <div className="cs-io-box is-output">
                <small>OUTPUT</small>
                <pre>{step.inspector.output}</pre>
              </div>
            </div>
            {step.inspector.metrics && step.inspector.metrics.length > 0 && (
              <div className="cs-inspector-metrics">
                {step.inspector.metrics.map((m) => (
                  <div key={m.label}>
                    <small>{m.label}</small>
                    <strong>{m.value}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <div className="cs-step-status">
          <small>THIS STEP</small>
          <p>{step.status}</p>
        </div>

        <StudioTransport
          stepIndex={stepIndex}
          totalSteps={studio.steps.length}
          playing={autoPlay}
          onStep={selectStep}
          onTogglePlay={() => {
            if (!autoPlay && stepIndex >= studio.steps.length - 1) {
              setManualStep(0);
            }
            setAutoPlay((v) => !v);
          }}
        />
      </div>
    </div>
  );
}

function SimulationStudioView({
  studio,
  beatId,
}: {
  studio: SimulationStudio;
  beatId: string;
}) {
  const clipId = `sim-clip-${useId().replace(/:/g, "")}`;
  const defaults = useMemo(
    () =>
      Object.fromEntries(studio.sliders.map((sl) => [sl.id, sl.value])),
    [studio.sliders],
  );
  const [values, setValues] = useState<Record<string, number>>(defaults);

  useEffect(() => {
    setValues(defaults);
  }, [beatId, defaults]);

  const [xMin, xMax] = studio.xRange;
  const [yMin, yMax] = studio.yRange;
  const x0 = studio.tangentAt
    ? (values[studio.tangentAt.xVar] ?? (xMin + xMax) / 2)
    : (xMin + xMax) / 2;
  const evalVars = { ...values, x: x0 };

  const plotW = 760;
  const plotH = 340;
  const pad = { left: 56, right: 24, top: 22, bottom: 42 };
  const innerW = plotW - pad.left - pad.right;
  const innerH = plotH - pad.top - pad.bottom;

  const mapX = (x: number) =>
    pad.left + ((x - xMin) / (xMax - xMin)) * innerW;
  const mapY = (y: number) =>
    pad.top + innerH - ((y - yMin) / (yMax - yMin)) * innerH;

  const sampledCurves = useMemo(
    () =>
      studio.curves.map((curve) => ({
        curve,
        pts: sampleCurve(curve.expr, values, xMin, xMax, 96),
      })),
    [studio.curves, values, xMin, xMax],
  );

  const tangentInfo = useMemo(() => {
    if (!studio.tangentAt) return null;
    const target = studio.curves[studio.tangentAt.curveIndex];
    if (!target) return null;
    const { y0, slope } = numericDerivative(target.expr, values, x0);
    if (!Number.isFinite(y0) || !Number.isFinite(slope)) return null;
    const dx = studio.tangentAt.dxVar ? (values[studio.tangentAt.dxVar] ?? 0) : 0;
    let secantPoint: { x: number; y: number; slope: number } | null = null;
    if (Number.isFinite(dx) && Math.abs(dx) > 1e-4) {
      try {
        const y2 = evalMathExpr(target.expr, { ...values, x: x0 + dx });
        if (Number.isFinite(y2)) {
          secantPoint = { x: x0 + dx, y: y2, slope: (y2 - y0) / dx };
        }
      } catch {
        secantPoint = null;
      }
    }
    return { y0, slope, tone: target.tone, secantPoint };
  }, [studio.tangentAt, studio.curves, values, x0]);

  const intersection = useMemo(() => {
    if (!studio.showIntersection || studio.curves.length < 2) return null;
    return findIntersection(
      studio.curves[0].expr,
      studio.curves[1].expr,
      values,
      xMin,
      xMax,
    );
  }, [studio.showIntersection, studio.curves, values, xMin, xMax]);

  const ticksX = Array.from({ length: 5 }, (_, i) => xMin + ((xMax - xMin) * i) / 4);
  const ticksY = Array.from({ length: 5 }, (_, i) => yMin + ((yMax - yMin) * i) / 4);

  return (
    <div className="cs-sim">
      <div className="cs-sim-main">
        {studio.domain === "graph" ? (
          <div className="cs-sim-plot">
            <div className="cs-sim-legend">
              {studio.curves.map((curve, idx) => (
                <span key={`${curve.label}:${idx}`} className="cs-legend-pill">
                  <i style={{ background: TONE_COLORS[curve.tone] }} />
                  {curve.label}
                </span>
              ))}
            </div>
            <svg
              viewBox={`0 0 ${plotW} ${plotH}`}
              role="img"
              aria-label={`${studio.yLabel} versus ${studio.xLabel}`}
            >
              <defs>
                <clipPath id={clipId}>
                  <rect
                    x={pad.left}
                    y={pad.top}
                    width={innerW}
                    height={innerH}
                  />
                </clipPath>
              </defs>
              {ticksX.map((tx, i) => {
                const px = mapX(tx);
                return (
                  <g key={`vx:${i}`}>
                    <line
                      x1={px}
                      y1={pad.top}
                      x2={px}
                      y2={pad.top + innerH}
                      className="cs-grid-line"
                    />
                    <text
                      x={px}
                      y={plotH - 18}
                      textAnchor="middle"
                      className="cs-axis-tick"
                    >
                      {formatNum(tx)}
                    </text>
                  </g>
                );
              })}
              {ticksY.map((ty, i) => {
                const py = mapY(ty);
                return (
                  <g key={`hy:${i}`}>
                    <line
                      x1={pad.left}
                      y1={py}
                      x2={pad.left + innerW}
                      y2={py}
                      className="cs-grid-line"
                    />
                    <text
                      x={pad.left - 8}
                      y={py + 4}
                      textAnchor="end"
                      className="cs-axis-tick"
                    >
                      {formatNum(ty)}
                    </text>
                  </g>
                );
              })}
              <line
                x1={pad.left}
                y1={pad.top + innerH}
                x2={pad.left + innerW}
                y2={pad.top + innerH}
                className="cs-axis-line"
              />
              <line
                x1={pad.left}
                y1={pad.top}
                x2={pad.left}
                y2={pad.top + innerH}
                className="cs-axis-line"
              />
              <text
                x={pad.left + innerW / 2}
                y={plotH - 3}
                textAnchor="middle"
                className="cs-axis-title"
              >
                {studio.xLabel}
              </text>
              <text
                x={14}
                y={pad.top + innerH / 2}
                textAnchor="middle"
                transform={`rotate(-90 14 ${pad.top + innerH / 2})`}
                className="cs-axis-title"
              >
                {studio.yLabel}
              </text>

              <g clipPath={`url(#${clipId})`}>
                {sampledCurves.map(({ curve, pts }, idx) => {
                  if (pts.length < 2) return null;
                  const pathD = pts
                    .map(
                      (pt, pIdx) =>
                        `${pIdx === 0 ? "M" : "L"}${mapX(pt.x).toFixed(1)} ${mapY(pt.y).toFixed(1)}`,
                    )
                    .join(" ");
                  const color = TONE_COLORS[curve.tone];
                  const fillD = curve.fill
                    ? `${pathD} L${mapX(pts[pts.length - 1].x).toFixed(1)} ${(pad.top + innerH).toFixed(1)} L${mapX(pts[0].x).toFixed(1)} ${(pad.top + innerH).toFixed(1)} Z`
                    : "";
                  return (
                    <g key={`${curve.label}:${idx}`}>
                      {fillD && (
                        <path
                          d={fillD}
                          fill={color}
                          fillOpacity="0.12"
                        />
                      )}
                      <path
                        d={pathD}
                        fill="none"
                        stroke={color}
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeDasharray={curve.dashed ? "7 5" : undefined}
                      />
                    </g>
                  );
                })}

                {tangentInfo &&
                  (() => {
                    const span = (xMax - xMin) * 0.28;
                    const tx1 = x0 - span;
                    const tx2 = x0 + span;
                    const ty1 = tangentInfo.y0 + tangentInfo.slope * (tx1 - x0);
                    const ty2 = tangentInfo.y0 + tangentInfo.slope * (tx2 - x0);
                    const cx = mapX(x0);
                    const cy = mapY(tangentInfo.y0);
                    return (
                      <g>
                        <line
                          x1={cx}
                          y1={pad.top + innerH}
                          x2={cx}
                          y2={cy}
                          stroke="var(--muted)"
                          strokeDasharray="4 4"
                          strokeWidth="1.2"
                        />
                        <line
                          x1={mapX(tx1)}
                          y1={mapY(ty1)}
                          x2={mapX(tx2)}
                          y2={mapY(ty2)}
                          stroke="var(--scene-amber)"
                          strokeWidth="2.4"
                        />
                        {tangentInfo.secantPoint && (
                          <>
                            <line
                              x1={cx}
                              y1={cy}
                              x2={mapX(tangentInfo.secantPoint.x)}
                              y2={mapY(tangentInfo.secantPoint.y)}
                              stroke="var(--scene-rose)"
                              strokeWidth="2"
                              strokeDasharray="5 4"
                            />
                            <circle
                              cx={mapX(tangentInfo.secantPoint.x)}
                              cy={mapY(tangentInfo.secantPoint.y)}
                              r="5"
                              fill="var(--scene-rose)"
                              stroke="var(--surface)"
                              strokeWidth="2"
                            />
                          </>
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r="6.5"
                          fill="var(--scene-amber)"
                          stroke="var(--surface)"
                          strokeWidth="2"
                        />
                        <rect
                          x={Math.min(plotW - 148, cx + 10)}
                          y={Math.max(pad.top + 4, cy - 30)}
                          width="136"
                          height="24"
                          rx="12"
                          fill="var(--surface)"
                          stroke="var(--scene-amber)"
                          strokeWidth="1.2"
                        />
                        <text
                          x={Math.min(plotW - 148, cx + 10) + 68}
                          y={Math.max(pad.top + 4, cy - 30) + 15.5}
                          textAnchor="middle"
                          className="cs-plot-pill"
                        >
                          slope = {formatNum(tangentInfo.slope)}
                        </text>
                      </g>
                    );
                  })()}

                {intersection && (
                  <g>
                    <circle
                      cx={mapX(intersection.x)}
                      cy={mapY(intersection.y)}
                      r="10"
                      fill="var(--mint)"
                      fillOpacity="0.22"
                    />
                    <circle
                      cx={mapX(intersection.x)}
                      cy={mapY(intersection.y)}
                      r="5.5"
                      fill="var(--mint)"
                      stroke="var(--surface)"
                      strokeWidth="2"
                    />
                    <rect
                      x={Math.min(plotW - 150, mapX(intersection.x) + 10)}
                      y={Math.max(pad.top + 6, mapY(intersection.y) - 28)}
                      width="138"
                      height="24"
                      rx="12"
                      fill="var(--surface)"
                      stroke="var(--mint)"
                      strokeWidth="1.2"
                    />
                    <text
                      x={Math.min(plotW - 150, mapX(intersection.x) + 10) + 69}
                      y={Math.max(pad.top + 6, mapY(intersection.y) - 28) + 15.5}
                      textAnchor="middle"
                      className="cs-plot-pill"
                    >
                      ({formatNum(intersection.x)}, {formatNum(intersection.y)})
                    </text>
                  </g>
                )}
              </g>
            </svg>
          </div>
        ) : (
          <div className="cs-sim-meters" aria-label="Live simulation meters">
            {studio.curves.map((curve, idx) => {
              let val = NaN;
              try {
                val = evalMathExpr(curve.expr, evalVars);
              } catch {
                val = NaN;
              }
              const pct = Number.isFinite(val)
                ? Math.max(
                    0,
                    Math.min(100, ((val - yMin) / (yMax - yMin)) * 100),
                  )
                : 0;
              return (
                <div key={`${curve.label}:${idx}`} className="cs-meter-card">
                  <div className="cs-meter-top">
                    <strong>{curve.label}</strong>
                    <span>{formatNum(val)}</span>
                  </div>
                  <div className="cs-meter-bar">
                    <div
                      style={{
                        width: `${pct}%`,
                        background: TONE_COLORS[curve.tone],
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="cs-working-grid" aria-label="Live formula readouts">
          {studio.readouts.map((rd) => {
            let val = NaN;
            try {
              val = evalMathExpr(rd.expr, evalVars);
            } catch {
              val = NaN;
            }
            return (
              <div key={rd.label} className="cs-working-card">
                <small>WORKING · {rd.label}</small>
                <div className="cs-working-formula">{rd.formula}</div>
                <strong className="cs-working-val">
                  {formatNum(val)}
                  {rd.unit ? ` ${rd.unit}` : ""}
                </strong>
              </div>
            );
          })}
        </div>
      </div>

      <aside className="cs-sim-controls" aria-label="Interactive parameters">
        <div className="cs-sim-ctrl-head">
          <strong>Parameters</strong>
          <button
            type="button"
            className="cs-reset-btn"
            onClick={() => setValues(defaults)}
          >
            <RotateCcw size={12} />
            Reset
          </button>
        </div>
        {studio.sliders.map((sl) => {
          const v = values[sl.id] ?? sl.value;
          return (
            <label key={sl.id} className="cs-slider-field">
              <span>
                <em>{sl.label}</em>
                <strong>
                  {formatNum(v)}
                  {sl.unit ? ` ${sl.unit}` : ""}
                </strong>
              </span>
              <input
                type="range"
                min={sl.min}
                max={sl.max}
                step={sl.step}
                value={v}
                onChange={(e) =>
                  setValues((prev) => ({
                    ...prev,
                    [sl.id]: Number(e.target.value),
                  }))
                }
              />
            </label>
          );
        })}
      </aside>
    </div>
  );
}

function AnatomyStudioView({
  studio,
  beatId,
  beatProgress,
}: {
  studio: AnatomyStudio;
  beatId: string;
  beatProgress: number;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedRow, setSelectedRow] = useState<number>(
    studio.matrix?.highlightRow ?? 0,
  );
  const [selectedCol, setSelectedCol] = useState<number>(0);
  const [msgStep, setMsgStep] = useState<number | null>(null);
  const [msgPlay, setMsgPlay] = useState(false);

  useEffect(() => {
    setSelectedId(null);
    setSelectedRow(studio.matrix?.highlightRow ?? 0);
    setSelectedCol(0);
    setMsgStep(null);
    setMsgPlay(false);
  }, [beatId, studio.matrix?.highlightRow]);

  const exchangeMsgs = studio.exchange?.messages || [];
  useEffect(() => {
    if (!msgPlay || exchangeMsgs.length <= 1) return;
    const timer = window.setInterval(() => {
      setMsgStep((prev) => {
        const cur = prev ?? 0;
        if (cur >= exchangeMsgs.length - 1) {
          setMsgPlay(false);
          return cur;
        }
        return cur + 1;
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [msgPlay, exchangeMsgs.length]);

  if ((studio.variant === "layers" || studio.variant === "rings") && studio.parts) {
    const parts = studio.parts;
    const autoIdx = Math.min(
      parts.length - 1,
      Math.floor(beatProgress * parts.length),
    );
    const activePart =
      parts.find((p) => p.id === selectedId) || parts[autoIdx] || parts[0];

    return (
      <div className="cs-anatomy">
        {studio.variant === "layers" ? (
          <div className="cs-layers" role="list" aria-label="Architecture layers">
            {parts.map((part, idx) => {
              const active = part.id === activePart.id;
              return (
                <button
                  key={part.id}
                  type="button"
                  role="listitem"
                  aria-pressed={active}
                  className={`cs-layer-row tone-${part.tone} ${active ? "is-active" : ""}`}
                  onClick={() => setSelectedId(part.id)}
                >
                  <div className="cs-layer-meta">
                    <span className="cs-layer-idx">L{idx + 1}</span>
                    {part.tag && <span className="cs-item-badge">{part.tag}</span>}
                    <strong>{part.label}</strong>
                  </div>
                  {typeof part.metric === "number" && (
                    <div className="cs-layer-meter">
                      <div className="cs-meter-bar">
                        <div
                          style={{
                            width: `${part.metric}%`,
                            background: TONE_COLORS[part.tone],
                          }}
                        />
                      </div>
                      <small>{part.metricLabel || `${part.metric}%`}</small>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="cs-rings-wrap">
            <svg
              className="cs-rings-svg"
              viewBox="0 0 520 330"
              role="group"
              aria-label="Concentric structure rings"
            >
              {parts.map((part, idx) => {
                const maxR = 140;
                const minR = 34;
                const r =
                  maxR -
                  ((maxR - minR) * idx) / Math.max(1, parts.length - 1);
                const active = part.id === activePart.id;
                const labelY = 54 + idx * (220 / Math.max(1, parts.length - 1));
                const ringEdgeX = 185 + r * 0.72;
                return (
                  <g
                    key={part.id}
                    className={`cs-ring-node ${active ? "is-active" : ""}`}
                    role="button"
                    tabIndex={0}
                    aria-label={part.label}
                    onClick={() => setSelectedId(part.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedId(part.id);
                      }
                    }}
                  >
                    <circle
                      cx="185"
                      cy="165"
                      r={r}
                      fill={TONE_COLORS[part.tone]}
                      fillOpacity={active ? "0.24" : "0.08"}
                      stroke={TONE_COLORS[part.tone]}
                      strokeWidth={active ? "2.6" : "1.4"}
                    />
                    <polyline
                      points={`${ringEdgeX.toFixed(1)},165 322,${labelY.toFixed(1)} 336,${labelY.toFixed(1)}`}
                      fill="none"
                      stroke={active ? TONE_COLORS[part.tone] : "var(--line)"}
                      strokeWidth={active ? "1.8" : "1"}
                    />
                    <text
                      x="342"
                      y={labelY + 4}
                      fill={active ? "var(--ink)" : "var(--muted)"}
                      fontSize="12.5"
                      fontWeight={active ? "600" : "500"}
                    >
                      {part.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        <aside className="cs-anatomy-detail" aria-live="polite">
          <div className="cs-detail-kicker">
            <span style={{ color: TONE_COLORS[activePart.tone] }}>
              {activePart.tag || "INSPECTOR"}
            </span>
            {activePart.metricLabel && <small>{activePart.metricLabel}</small>}
          </div>
          <h4>{activePart.label}</h4>
          <p>{activePart.detail}</p>
          {activePart.specs && activePart.specs.length > 0 && (
            <dl className="cs-spec-list">
              {activePart.specs.map((sp) => (
                <div key={sp.key}>
                  <dt>{sp.key}</dt>
                  <dd>{sp.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </aside>
      </div>
    );
  }

  if (studio.variant === "matrix" && studio.matrix) {
    const m = studio.matrix;
    const flat = m.values.flat();
    const minVal = Math.min(...flat);
    const maxVal = Math.max(...flat);
    const span = Math.max(1e-6, maxVal - minVal);
    const safeRow = Math.min(m.rowLabels.length - 1, Math.max(0, selectedRow));
    const safeCol = Math.min(m.colLabels.length - 1, Math.max(0, selectedCol));
    const focusedVal = m.values[safeRow][safeCol];

    return (
      <div className="cs-matrix-wrap">
        <div
          className="cs-matrix-grid"
          style={{
            gridTemplateColumns: `minmax(96px, auto) repeat(${m.colLabels.length}, minmax(52px, 1fr))`,
          }}
          role="grid"
          aria-label={studio.subtitle || "Interactive comparison matrix"}
        >
          <div className="cs-matrix-corner">
            {studio.subtitle || "Row / Col"}
          </div>
          {m.colLabels.map((col, cIdx) => (
            <div
              key={`${col}:${cIdx}`}
              className={`cs-matrix-colhead ${safeCol === cIdx ? "is-focus" : ""}`}
            >
              {col}
            </div>
          ))}
          {m.rowLabels.map((row, rIdx) => (
            <div key={`${row}:${rIdx}`} className="cs-matrix-row-contents">
              <button
                type="button"
                className={`cs-matrix-rowhead ${safeRow === rIdx ? "is-active" : ""}`}
                onClick={() => setSelectedRow(rIdx)}
              >
                {row}
              </button>
              {m.colLabels.map((col, cIdx) => {
                const val = m.values[rIdx][cIdx];
                const alpha = 0.1 + ((val - minVal) / span) * 0.72;
                const isSelected = safeRow === rIdx && safeCol === cIdx;
                return (
                  <button
                    key={`${rIdx}:${cIdx}`}
                    type="button"
                    className={`cs-matrix-cell ${safeRow === rIdx ? "in-row" : ""} ${isSelected ? "is-selected" : ""}`}
                    style={{
                      background: `color-mix(in srgb, var(--mint) ${Math.round(alpha * 100)}%, var(--panel))`,
                    }}
                    aria-label={`${row} to ${col}: ${formatNum(val)}${m.unit || ""}`}
                    onClick={() => {
                      setSelectedRow(rIdx);
                      setSelectedCol(cIdx);
                    }}
                  >
                    {formatNum(val)}
                    {m.unit ? <small>{m.unit}</small> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="cs-matrix-inspector">
          <div>
            <small>SELECTED CELL</small>
            <strong>
              {m.rowLabels[safeRow]} → {m.colLabels[safeCol]}:{" "}
              {formatNum(focusedVal)}
              {m.unit || ""}
            </strong>
          </div>
          {m.explanation && <p>{m.explanation}</p>}
        </div>
      </div>
    );
  }

  if (studio.variant === "exchange" && studio.exchange) {
    const { actors, messages } = studio.exchange;
    const derived = Math.min(
      messages.length - 1,
      Math.max(0, Math.floor(beatProgress * messages.length)),
    );
    const activeIdx = Math.min(
      messages.length - 1,
      Math.max(0, msgStep ?? derived),
    );
    const activeMsg = messages[activeIdx];
    const actorIndex = new Map(actors.map((a, idx) => [a.id, idx]));

    return (
      <div className="cs-exchange">
        <div className="cs-exchange-board">
          <div
            className="cs-actor-row"
            style={{ gridTemplateColumns: `repeat(${actors.length}, 1fr)` }}
          >
            {actors.map((actor) => (
              <div key={actor.id} className={`cs-actor-pill tone-${actor.tone}`}>
                <strong>{actor.label}</strong>
                {actor.role && <small>{actor.role}</small>}
              </div>
            ))}
          </div>

          <div className="cs-message-lanes">
            {messages.map((msg, idx) => {
              const fromIdx = actorIndex.get(msg.from) ?? 0;
              const toIdx = actorIndex.get(msg.to) ?? 0;
              const startPct = ((Math.min(fromIdx, toIdx) + 0.5) / actors.length) * 100;
              const endPct = ((Math.max(fromIdx, toIdx) + 0.5) / actors.length) * 100;
              const leftPct = fromIdx === toIdx ? Math.max(8, startPct - 10) : startPct;
              const widthPct = fromIdx === toIdx ? 20 : Math.max(12, endPct - startPct);
              const reverse = toIdx < fromIdx;
              const isActive = idx === activeIdx;
              const isPast = idx < activeIdx;
              return (
                <button
                  key={`${msg.from}:${msg.to}:${idx}`}
                  type="button"
                  className={`cs-exchange-msg ${isActive ? "is-active" : ""} ${isPast ? "is-past" : ""}`}
                  onClick={() => {
                    setMsgPlay(false);
                    setMsgStep(idx);
                  }}
                >
                  <span
                    className={`cs-msg-track ${reverse ? "is-rtl" : ""}`}
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      borderColor: TONE_COLORS[msg.tone || "mint"],
                    }}
                  >
                    <em className="cs-msg-label">{msg.label}</em>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <section className="cs-inspector" aria-live="polite">
          <div className="cs-inspector-head">
            <span>MESSAGE {activeIdx + 1} OF {messages.length}</span>
            <strong>{activeMsg.label}</strong>
          </div>
          {activeMsg.payload && (
            <div className="cs-io-box">
              <small>PAYLOAD</small>
              <pre>{activeMsg.payload}</pre>
            </div>
          )}
          <p className="cs-msg-detail">{activeMsg.detail}</p>
        </section>

        <StudioTransport
          stepIndex={activeIdx}
          totalSteps={messages.length}
          playing={msgPlay}
          onStep={(next) => {
            setMsgPlay(false);
            setMsgStep(next);
          }}
          onTogglePlay={() => {
            if (!msgPlay && activeIdx >= messages.length - 1) setMsgStep(0);
            setMsgPlay((v) => !v);
          }}
        />
      </div>
    );
  }

  return null;
}

function TimelineStudioView({
  studio,
  beatId,
  beatProgress,
}: {
  studio: TimelineStudio;
  beatId: string;
  beatProgress: number;
}) {
  const [manualIdx, setManualIdx] = useState<number | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);

  useEffect(() => {
    setManualIdx(null);
    setAutoPlay(false);
  }, [beatId]);

  useEffect(() => {
    if (!autoPlay || studio.events.length <= 1) return;
    const timer = window.setInterval(() => {
      setManualIdx((prev) => {
        const cur = prev ?? 0;
        if (cur >= studio.events.length - 1) {
          setAutoPlay(false);
          return cur;
        }
        return cur + 1;
      });
    }, 1800);
    return () => window.clearInterval(timer);
  }, [autoPlay, studio.events.length]);

  const derived = Math.min(
    studio.events.length - 1,
    Math.max(0, Math.floor(beatProgress * studio.events.length)),
  );
  const activeIdx = Math.min(
    studio.events.length - 1,
    Math.max(0, manualIdx ?? derived),
  );
  const activeEvent = studio.events[activeIdx];

  return (
    <div className="cs-timeline">
      <div className="cs-timeline-top">
        <span className="cs-tl-span">{studio.spanLabel}</span>
        <div className="cs-tl-rail" role="tablist" aria-label={studio.spanLabel}>
          {studio.events.map((ev, idx) => (
            <button
              key={`${ev.marker}:${idx}`}
              type="button"
              role="tab"
              aria-selected={idx === activeIdx}
              className={`cs-tl-node tone-${ev.tone} ${idx === activeIdx ? "is-active" : ""} ${idx < activeIdx ? "is-past" : ""}`}
              onClick={() => {
                setAutoPlay(false);
                setManualIdx(idx);
              }}
            >
              <span className="cs-tl-dot" />
              <strong>{ev.marker}</strong>
            </button>
          ))}
        </div>
      </div>

      <article className={`cs-tl-stage tone-${activeEvent.tone}`}>
        <div className="cs-tl-hero">
          <div className="cs-tl-marker">{activeEvent.marker}</div>
          <div>
            <h3>{activeEvent.title}</h3>
            <p className="cs-tl-tagline">{activeEvent.tagline}</p>
          </div>
        </div>
        <p className="cs-tl-detail">{activeEvent.detail}</p>
        {activeEvent.metrics && activeEvent.metrics.length > 0 && (
          <div className="cs-tl-metrics">
            {activeEvent.metrics.map((m) => (
              <div key={m.label} className="cs-tl-metric">
                <div className="cs-meter-top">
                  <small>{m.label}</small>
                  <strong>{m.value}</strong>
                </div>
                {typeof m.pct === "number" && (
                  <div className="cs-meter-bar">
                    <div
                      style={{
                        width: `${m.pct}%`,
                        background: TONE_COLORS[activeEvent.tone],
                      }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </article>

      <StudioTransport
        stepIndex={activeIdx}
        totalSteps={studio.events.length}
        playing={autoPlay}
        onStep={(next) => {
          setAutoPlay(false);
          setManualIdx(next);
        }}
        onTogglePlay={() => {
          if (!autoPlay && activeIdx >= studio.events.length - 1) setManualIdx(0);
          setAutoPlay((v) => !v);
        }}
      />
    </div>
  );
}

function NotebookStudioView({
  studio,
  beatId,
  beatProgress,
}: {
  studio: NotebookStudio;
  beatId: string;
  beatProgress: number;
}) {
  const [showAll, setShowAll] = useState(true);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    setSelectedLeft(null);
    setMatched([]);
    setStatus("");
  }, [beatId]);

  const pairs = studio.practice?.pairs || [];
  const rightOrder = useMemo(() => {
    if (pairs.length <= 1) return pairs.map((_, i) => i);
    return pairs.map((_, i) => (pairs.length - 1 - i));
  }, [pairs]);

  const visibleCount = showAll
    ? studio.entries.length
    : Math.max(
        1,
        Math.min(
          studio.entries.length,
          Math.ceil(Math.max(0.2, beatProgress) * studio.entries.length),
        ),
      );

  return (
    <div className="cs-notebook">
      <div className="cs-nb-head">
        <span className="cs-nb-kicker">{studio.kicker}</span>
        {studio.entries.length > 1 && (
          <button
            type="button"
            className="cs-reset-btn"
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll ? "Step-by-step" : "Show all entries"}
          </button>
        )}
      </div>

      <div className="cs-nb-entries">
        {studio.entries.slice(0, visibleCount).map((entry, idx) => (
          <article key={`${entry.heading}:${idx}`} className="cs-nb-entry">
            <div className="cs-nb-entry-head">
              <h4>{entry.heading}</h4>
              {entry.badge && <span className="cs-nb-badge">{entry.badge}</span>}
            </div>
            {entry.subhead && <p className="cs-nb-sub">{entry.subhead}</p>}
            {(entry.example || entry.translation) && (
              <div className="cs-nb-example">
                {entry.example && <strong>{entry.example}</strong>}
                {entry.translation && <em>{entry.translation}</em>}
              </div>
            )}
            {entry.callout && (
              <blockquote className="cs-nb-callout">{entry.callout}</blockquote>
            )}
          </article>
        ))}
      </div>

      {studio.practice && pairs.length > 0 && (
        <section className="cs-nb-practice" aria-label={studio.practice.prompt}>
          <div className="cs-nb-practice-head">
            <strong>{studio.practice.prompt}</strong>
            <button
              type="button"
              className="cs-reset-btn"
              onClick={() => {
                setSelectedLeft(null);
                setMatched([]);
                setStatus("");
              }}
            >
              <RotateCcw size={12} />
              Reset
            </button>
          </div>
          <div className="cs-match-grid">
            <div className="cs-match-col">
              {pairs.map((p, idx) => (
                <button
                  key={`l:${idx}`}
                  type="button"
                  disabled={matched.includes(idx)}
                  className={`cs-match-btn ${matched.includes(idx) ? "is-matched" : selectedLeft === idx ? "is-selected" : ""}`}
                  onClick={() => setSelectedLeft(idx)}
                >
                  <span>{p.left}</span>
                  {matched.includes(idx) && <Check size={13} />}
                </button>
              ))}
            </div>
            <div className="cs-match-col">
              {rightOrder.map((origIdx) => (
                <button
                  key={`r:${origIdx}`}
                  type="button"
                  disabled={matched.includes(origIdx)}
                  className={`cs-match-btn ${matched.includes(origIdx) ? "is-matched" : ""}`}
                  onClick={() => {
                    if (selectedLeft === null) {
                      setStatus("Select an item on the left first.");
                      return;
                    }
                    if (selectedLeft === origIdx) {
                      setMatched((prev) => [...prev, origIdx]);
                      setSelectedLeft(null);
                      setStatus("Matched.");
                    } else {
                      setStatus("Not that match — try another pair.");
                    }
                  }}
                >
                  <span>{pairs[origIdx].right}</span>
                  {matched.includes(origIdx) && <Check size={13} />}
                </button>
              ))}
            </div>
          </div>
          <p className="cs-match-status" role="status">
            {matched.length === pairs.length
              ? "All pairs matched."
              : status || `${matched.length} of ${pairs.length} matched`}
          </p>
        </section>
      )}
    </div>
  );
}

export function CustomStudioStage({
  studio,
  beatId,
  beatTitle,
  beatIndex,
  totalBeats,
  beatProgress,
  caption,
  reference,
}: {
  studio: CustomStudio;
  beatId: string;
  beatTitle: string;
  beatIndex: number;
  totalBeats: number;
  beatProgress: number;
  caption: string;
  reference?: Photo;
  onAskFollowup?: (prompt: string) => void;
}) {
  const meta = STUDIO_META[studio.kind];
  const Icon = meta.Icon;

  return (
    <div className="custom-studio" data-studio-kind={studio.kind}>
      <div className="custom-studio-header">
        <div className="custom-studio-title">
          <span className="cs-kind-pill">
            <Icon size={12} aria-hidden="true" />
            {meta.label}
          </span>
          <strong>{beatTitle}</strong>
        </div>
        <small>
          Step {beatIndex + 1} of {totalBeats}
        </small>
      </div>

      {studio.kind === "code-lab" && (
        <CodeLabStudioView
          studio={studio}
          beatId={beatId}
          beatProgress={beatProgress}
        />
      )}
      {studio.kind === "simulation" && (
        <SimulationStudioView studio={studio} beatId={beatId} />
      )}
      {studio.kind === "anatomy" && (
        <AnatomyStudioView
          studio={studio}
          beatId={beatId}
          beatProgress={beatProgress}
        />
      )}
      {studio.kind === "timeline" && (
        <TimelineStudioView
          studio={studio}
          beatId={beatId}
          beatProgress={beatProgress}
        />
      )}
      {studio.kind === "notebook" && (
        <NotebookStudioView
          studio={studio}
          beatId={beatId}
          beatProgress={beatProgress}
        />
      )}
      {studio.kind === "guitar" && <GuitarStudio key={beatId} studio={studio} />}
      {studio.kind === "workbench" && <WorkbenchStudio key={beatId} studio={studio} />}

      {studio.kind === "motion" && (
        <MotionStudio studio={studio} title={beatTitle} caption={caption}
          progress={beatProgress} reference={reference} />
      )}

      <p className="custom-scene-caption">{caption}</p>
    </div>
  );
}
