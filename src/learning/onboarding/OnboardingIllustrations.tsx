import React, { useMemo, useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import type {
  AdaptationEvent,
  MasteryTier,
  ProficiencyStage,
} from "../../../supabase/functions/_shared/auto-adapt.ts";
import type {
  ExplanationOrder,
  FeedbackTone,
  LearningModality,
  LearningPathDocument,
  ObjectiveType,
} from "../../../supabase/functions/_shared/learner-onboarding.ts";

if (typeof window !== "undefined") {
  gsap.registerPlugin(useGSAP);
}

const STROKE_PROPS = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.55,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const COMPACT_STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.55,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export interface SubjectGlyphSvgProps {
  subjectId: string;
  size?: number;
  className?: string;
}

export function SubjectGlyphSvg({
  subjectId,
  size = 24,
  className,
}: SubjectGlyphSvgProps) {
  return (
    <svg
      viewBox="0 0 28 28"
      width={size}
      height={size}
      className={`curve-subject-glyph ${className ?? ""}`.trim()}
      aria-hidden="true"
    >
      {subjectId === "computer-science" && (
        <g {...COMPACT_STROKE}>
          <rect x="4" y="5" width="20" height="14" rx="2.5" pathLength={1} className="curve-svg-draw" />
          <path d="M9 11l3 2.5L9 16" pathLength={1} className="curve-svg-draw" />
          <path d="M14.5 16H19" pathLength={1} className="curve-svg-draw" />
          <path d="M10 22.5h8" strokeOpacity="0.6" />
        </g>
      )}
      {subjectId === "mathematics" && (
        <g {...COMPACT_STROKE}>
          <path d="M5 19C8.5 19 10.5 7 14 7s5.5 12 9 12" pathLength={1} className="curve-svg-draw" />
          <path d="M4 21.5h20" strokeOpacity="0.45" />
          <path d="M14 4v20" strokeOpacity="0.35" strokeDasharray="2 2.5" />
          <circle cx="14" cy="7" r="2" fill="var(--mint, #61e4be)" stroke="none" />
        </g>
      )}
      {subjectId === "physics" && (
        <g {...COMPACT_STROKE}>
          <ellipse cx="14" cy="14" rx="9.5" ry="4" transform="rotate(-28 14 14)" strokeOpacity="0.7" />
          <ellipse cx="14" cy="14" rx="9.5" ry="4" transform="rotate(28 14 14)" pathLength={1} className="curve-svg-draw" />
          <circle cx="14" cy="14" r="2.2" fill="var(--mint, #61e4be)" stroke="none" />
        </g>
      )}
      {subjectId === "music" && (
        <g {...COMPACT_STROKE}>
          <path d="M3.5 15c2.5-6.5 4.5-6.5 7 0s4.5 6.5 7 0 4.5-6.5 7 0" pathLength={1} className="curve-svg-draw" />
          <circle cx="7" cy="10.2" r="1.4" fill="var(--comparison, #f5d47c)" stroke="none" />
          <circle cx="17.5" cy="15" r="1.4" fill="var(--mint, #61e4be)" stroke="none" />
        </g>
      )}
      {subjectId === "electronics" && (
        <g {...COMPACT_STROKE}>
          <path d="M3 14h4.5l2-4.5 3 9 3-9 2.5 4.5H25" pathLength={1} className="curve-svg-draw" />
          <circle cx="5.5" cy="14" r="1.6" fill="var(--mint, #61e4be)" stroke="none" />
          <circle cx="22.5" cy="14" r="1.6" fill="currentColor" stroke="none" />
        </g>
      )}
      {subjectId === "languages" && (
        <g {...COMPACT_STROKE}>
          <circle cx="11" cy="13" r="6" pathLength={1} className="curve-svg-draw" />
          <circle cx="17" cy="15" r="6" strokeOpacity="0.65" pathLength={1} className="curve-svg-draw" />
          <path d="M13.2 11.2c.8 1.2.8 4.4 0 5.6" stroke="var(--mint, #61e4be)" />
        </g>
      )}
      {subjectId === "visual-design" && (
        <g {...COMPACT_STROKE}>
          <rect x="5" y="5" width="18" height="18" rx="2" strokeOpacity="0.55" />
          <path d="M5 17a12 12 0 0 1 12-12" stroke="var(--mint, #61e4be)" pathLength={1} className="curve-svg-draw" />
          <path d="M17 5v18" strokeOpacity="0.45" />
          <circle cx="17" cy="17" r="1.7" fill="var(--comparison, #f5d47c)" stroke="none" />
        </g>
      )}
      {subjectId === "data-economics" && (
        <g {...COMPACT_STROKE}>
          <path d="M4.5 21.5h19" strokeOpacity="0.45" />
          <path d="M6.5 18l4.5-5 4 2.5 6.5-8.5" pathLength={1} className="curve-svg-draw" />
          <circle cx="21.5" cy="7" r="2" fill="var(--mint, #61e4be)" stroke="none" />
        </g>
      )}
      {![
        "computer-science",
        "mathematics",
        "physics",
        "music",
        "electronics",
        "languages",
        "visual-design",
        "data-economics",
      ].includes(subjectId) && (
        <g {...COMPACT_STROKE}>
          <circle cx="14" cy="14" r="8.5" strokeOpacity="0.55" />
          <path d="M8.5 14h11M14 8.5v11" pathLength={1} className="curve-svg-draw" />
          <circle cx="14" cy="14" r="2" fill="var(--mint, #61e4be)" stroke="none" />
        </g>
      )}
    </svg>
  );
}

export function AnimatedCheckSvg({
  checked = true,
  size = 16,
  className,
}: {
  checked?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 18 18"
      width={size}
      height={size}
      className={`curve-animated-check ${checked ? "is-checked" : ""} ${className ?? ""}`.trim()}
      aria-hidden="true"
    >
      <path
        d="M3.8 9.4 7.3 12.8 14.4 5.2"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        className="curve-check-path"
      />
    </svg>
  );
}

export interface StepRailSvgProps {
  currentStep: number;
  totalSteps?: number;
  labels?: string[];
  onSelectStep?: (_step: number) => void;
}

export function StepRailSvg({
  currentStep,
  totalSteps = 6,
  labels,
  onSelectStep,
}: StepRailSvgProps) {
  const width = 264;
  const padX = 18;
  const span = width - padX * 2;
  const ratio = totalSteps > 1 ? Math.max(0, Math.min(1, currentStep / (totalSteps - 1))) : 0;

  return (
    <svg
      viewBox={`0 0 ${width} 28`}
      className="curve-step-rail-svg"
      role="img"
      aria-label={`Step ${currentStep + 1} of ${totalSteps}`}
    >
      <line
        x1={padX}
        y1={14}
        x2={width - padX}
        y2={14}
        stroke="var(--line, #2a3032)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <line
        x1={padX}
        y1={14}
        x2={width - padX}
        y2={14}
        stroke="var(--mint, #61e4be)"
        strokeWidth="1.6"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="1"
        strokeDashoffset={1 - ratio}
        className="curve-step-rail-progress"
      />
      {Array.from({ length: totalSteps }, (_, idx) => {
        const cx = padX + (totalSteps > 1 ? (idx / (totalSteps - 1)) * span : span / 2);
        const isDone = idx < currentStep;
        const isActive = idx === currentStep;
        const interactive = Boolean(onSelectStep && idx < currentStep);
        return (
          <g
            key={idx}
            className={interactive ? "is-clickable" : undefined}
            onClick={interactive ? () => onSelectStep?.(idx) : undefined}
          >
            {labels?.[idx] && <title>{labels[idx]}</title>}
            {isActive && (
              <circle
                cx={cx}
                cy={14}
                r={7.5}
                fill="none"
                stroke="var(--mint, #61e4be)"
                strokeOpacity="0.35"
                strokeWidth="1"
                className="curve-svg-pulse"
              />
            )}
            <circle
              cx={cx}
              cy={14}
              r={isActive ? 4.2 : 3.2}
              fill={
                isActive
                  ? "var(--mint, #61e4be)"
                  : isDone
                    ? "var(--paper, #15191a)"
                    : "var(--surface, #191e20)"
              }
              stroke={
                isActive || isDone ? "var(--mint, #61e4be)" : "var(--line, #2a3032)"
              }
              strokeWidth="1.4"
            />
          </g>
        );
      })}
    </svg>
  );
}

export interface OnboardingSceneSvgProps {
  step: number;
  primarySubject: string;
  customSubject?: string;
  interests: string[];
  proficiency: ProficiencyStage;
  existingKnowledgeCount: number;
  preferredModalities: LearningModality[];
  explanationOrder: ExplanationOrder;
  feedbackTone: FeedbackTone;
  dailyMinutes: number;
  objectiveType: ObjectiveType;
  targetTimeline: string;
  quizActive?: boolean;
}

const DOMAIN_KEYFRAMES: Record<
  string,
  { figureTitle: string; caption: string; badge: string }
> = {
  "computer-science": {
    figureTitle: "Fig. 1.1",
    caption: "State transition graph",
    badge: "Systems & Logic",
  },
  mathematics: {
    figureTitle: "Fig. 1.2",
    caption: "Fourier convergence envelope",
    badge: "Calculus & Proof",
  },
  physics: {
    figureTitle: "Fig. 1.3",
    caption: "Orbital phase & vector impulse",
    badge: "Mechanics & Fields",
  },
  music: {
    figureTitle: "Fig. 1.4",
    caption: "Harmonic overtone series",
    badge: "Acoustics & Harmony",
  },
  electronics: {
    figureTitle: "Fig. 1.5",
    caption: "Resonant RLC transfer curve",
    badge: "Circuits & Signal",
  },
  languages: {
    figureTitle: "Fig. 1.6",
    caption: "Lexical lattice & inflection",
    badge: "Syntax & Idiom",
  },
  "visual-design": {
    figureTitle: "Fig. 1.7",
    caption: "Golden ratio proportion arc",
    badge: "Grid & Motion",
  },
  "data-economics": {
    figureTitle: "Fig. 1.8",
    caption: "Bayesian updating frontier",
    badge: "Probability & Markets",
  },
};

export function OnboardingSceneSvg({
  step,
  primarySubject,
  customSubject,
  interests,
  proficiency,
  existingKnowledgeCount,
  preferredModalities,
  explanationOrder,
  feedbackTone,
  dailyMinutes,
  objectiveType,
  targetTimeline,
  quizActive = false,
}: OnboardingSceneSvgProps) {
  const uid = React.useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement | null>(null);
  const hatchId = `curve-hatch-${uid}`;
  const gridId = `curve-grid-${uid}`;

  useGSAP(
    () => {
      const root = svgRef.current;
      if (!root) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const strokeNodes = root.querySelectorAll(".gsap-draw");
        if (strokeNodes.length > 0) {
          gsap.fromTo(
            strokeNodes,
            { strokeDasharray: 1, strokeDashoffset: 1 },
            {
              strokeDashoffset: 0,
              duration: 0.78,
              stagger: 0.06,
              ease: "power2.out",
              overwrite: true,
            },
          );
        }
        const softNodes = root.querySelectorAll(".gsap-fade");
        if (softNodes.length > 0) {
          gsap.fromTo(
            softNodes,
            { opacity: 0, y: 5 },
            {
              opacity: 1,
              y: 0,
              duration: 0.45,
              stagger: 0.04,
              ease: "power2.out",
              overwrite: true,
            },
          );
        }
      });
    },
    {
      scope: svgRef,
      dependencies: [
        step,
        primarySubject,
        proficiency,
        explanationOrder,
        objectiveType,
        quizActive,
      ],
    },
  );

  const domainMeta = DOMAIN_KEYFRAMES[primarySubject] ?? {
    figureTitle: "Fig. 1.0",
    caption: customSubject?.trim() ? `${customSubject.trim()} apparatus` : "Custom apparatus",
    badge: "Bespoke Track",
  };

  const proficiencyRings =
    proficiency === "advanced"
      ? 4
      : proficiency === "intermediate"
        ? 3
        : proficiency === "foundations"
          ? 2
          : 1;

  const dailyFraction = Math.max(0.12, Math.min(1, dailyMinutes / 90));
  const dialCircumference = 2 * Math.PI * 76;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 320 320"
      className="curve-onboarding-scene-svg"
      role="img"
      aria-label={`Interactive apparatus illustration for step ${step + 1}`}
    >
      <defs>
        <pattern
          id={hatchId}
          width="7"
          height="7"
          patternTransform="rotate(45)"
          patternUnits="userSpaceOnUse"
        >
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="7"
            stroke="currentColor"
            strokeOpacity="0.16"
            strokeWidth="1"
          />
        </pattern>
        <pattern id={gridId} width="32" height="32" patternUnits="userSpaceOnUse">
          <path
            d="M 32 0 L 0 0 0 32"
            fill="none"
            stroke="var(--line, #2a3032)"
            strokeWidth="0.65"
            strokeOpacity="0.5"
          />
        </pattern>
      </defs>

      {/* Subtle architectural paper grid */}
      <rect x="16" y="16" width="288" height="288" rx="14" fill={`url(#${gridId})`} />
      <rect
        x="16"
        y="16"
        width="288"
        height="288"
        rx="14"
        fill="none"
        stroke="var(--line, #2a3032)"
        strokeWidth="1"
      />

      {/* Corner registration ticks */}
      <g stroke="var(--muted, #8b9293)" strokeWidth="1" strokeOpacity="0.45">
        <path d="M24 30v-6h6" fill="none" />
        <path d="M290 24h6v6" fill="none" />
        <path d="M24 290v6h6" fill="none" />
        <path d="M296 290v6h-6" fill="none" />
      </g>

      {/* Top diagram annotation */}
      <text
        x="30"
        y="38"
        fill="var(--muted, #8b9293)"
        fontSize="10.5"
        fontFamily="Georgia, serif"
        fontStyle="italic"
      >
        {step === 0
          ? domainMeta.figureTitle
          : step === 1
            ? "Fig. 2.1"
            : step === 2
              ? "Fig. 3.1"
              : step === 3
                ? "Fig. 4.1"
                : "Fig. 5.1"}
      </text>
      <text
        x="290"
        y="38"
        textAnchor="end"
        fill="var(--mint, #61e4be)"
        fontSize="10"
        fontFamily="system-ui, sans-serif"
        letterSpacing="0.06em"
        opacity="0.88"
      >
        {step === 0
          ? domainMeta.badge
          : step === 1
            ? `${interests.length} lenses · ${preferredModalities.length} modes`
            : step === 2
              ? `${proficiency} · ${existingKnowledgeCount} concepts`
              : step === 3
                ? `${dailyMinutes} min / day`
                : quizActive
                  ? "Calibration active"
                  : "Calibrating path"}
      </text>

      {/* STAGE 0: SUBJECT APPARATUS */}
      {step === 0 && (
        <g>
          <circle
            cx="160"
            cy="158"
            r="84"
            fill="none"
            stroke="var(--line, #2a3032)"
            strokeDasharray="3 5"
            strokeWidth="1"
          />
          <circle
            cx="160"
            cy="158"
            r="56"
            fill={`url(#${hatchId})`}
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="1"
          />
          {primarySubject === "computer-science" && (
            <g {...STROKE_PROPS}>
              <rect x="86" y="108" width="52" height="36" rx="6" pathLength={1} className="gsap-draw" />
              <rect x="182" y="108" width="52" height="36" rx="6" pathLength={1} className="gsap-draw" />
              <rect x="134" y="176" width="52" height="36" rx="6" stroke="var(--mint, #61e4be)" pathLength={1} className="gsap-draw" />
              <path d="M138 126h44" pathLength={1} className="gsap-draw" />
              <path d="M112 144c0 24 22 32 48 32" pathLength={1} className="gsap-draw" />
              <path d="M208 144c0 24-22 32-48 32" stroke="var(--comparison, #f5d47c)" pathLength={1} className="gsap-draw" />
              <circle cx="160" cy="126" r="4" fill="var(--mint, #61e4be)" stroke="none" className="curve-svg-pulse" />
            </g>
          )}
          {primarySubject === "mathematics" && (
            <g {...STROKE_PROPS}>
              <path d="M64 162h192" strokeOpacity="0.4" />
              <path d="M160 76v164" strokeOpacity="0.4" />
              <path
                d="M72 200 C106 200, 126 98, 160 98 C194 98, 214 200, 248 200"
                stroke="var(--mint, #61e4be)"
                pathLength={1}
                className="gsap-draw"
              />
              <path
                d="M76 178 C118 118, 202 198, 244 138"
                stroke="var(--comparison, #f5d47c)"
                pathLength={1}
                className="gsap-draw"
              />
              <circle cx="160" cy="98" r="4" fill="var(--mint, #61e4be)" stroke="none" className="curve-svg-pulse" />
            </g>
          )}
          {primarySubject === "physics" && (
            <g>
              <g className="curve-svg-orbit-slow" style={{ transformOrigin: "160px 158px" }}>
                <ellipse
                  cx="160"
                  cy="158"
                  rx="82"
                  ry="32"
                  transform="rotate(-26 160 158)"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeOpacity="0.65"
                />
                <circle cx="232" cy="124" r="4.5" fill="var(--comparison, #f5d47c)" />
              </g>
              <g className="curve-svg-orbit" style={{ transformOrigin: "160px 158px" }}>
                <ellipse
                  cx="160"
                  cy="158"
                  rx="82"
                  ry="32"
                  transform="rotate(34 160 158)"
                  fill="none"
                  stroke="var(--mint, #61e4be)"
                  strokeWidth="1.55"
                  pathLength={1}
                  className="gsap-draw"
                />
                <circle cx="96" cy="114" r="4" fill="var(--mint, #61e4be)" />
              </g>
              <circle cx="160" cy="158" r="9" fill={`url(#${hatchId})`} stroke="currentColor" strokeWidth="1.5" />
              <circle cx="160" cy="158" r="3.5" fill="var(--mint, #61e4be)" />
            </g>
          )}
          {primarySubject === "music" && (
            <g {...STROKE_PROPS}>
              <path d="M56 158h208" strokeOpacity="0.32" />
              <path
                d="M64 158 C88 94, 112 94, 136 158 C160 222, 184 222, 208 158 C224 114, 240 114, 256 158"
                stroke="var(--mint, #61e4be)"
                pathLength={1}
                className="gsap-draw curve-svg-wave"
              />
              <path
                d="M64 158 C80 124, 96 124, 112 158 C128 192, 144 192, 160 158 C176 124, 192 124, 208 158 C224 192, 240 192, 256 158"
                stroke="var(--comparison, #f5d47c)"
                strokeOpacity="0.8"
                pathLength={1}
                className="gsap-draw"
              />
              <circle cx="136" cy="158" r="3.5" fill="currentColor" stroke="none" />
              <circle cx="208" cy="158" r="3.5" fill="var(--mint, #61e4be)" stroke="none" />
            </g>
          )}
          {primarySubject === "electronics" && (
            <g {...STROKE_PROPS}>
              <path d="M62 158h36l12-26 16 52 16-52 16 52 12-26h28" stroke="var(--mint, #61e4be)" pathLength={1} className="gsap-draw" />
              <path d="M198 138v40M210 138v40" stroke="var(--comparison, #f5d47c)" strokeWidth="2" />
              <path d="M210 158h44" pathLength={1} className="gsap-draw" />
              <rect x="62" y="102" width="192" height="112" rx="10" strokeOpacity="0.28" strokeDasharray="3 4" />
              <circle cx="62" cy="158" r="3.5" fill="var(--mint, #61e4be)" stroke="none" />
              <circle cx="254" cy="158" r="3.5" fill="currentColor" stroke="none" />
            </g>
          )}
          {primarySubject === "languages" && (
            <g {...STROKE_PROPS}>
              <circle cx="134" cy="154" r="46" pathLength={1} className="gsap-draw" />
              <circle cx="186" cy="162" r="46" stroke="var(--mint, #61e4be)" pathLength={1} className="gsap-draw" />
              <path d="M160 120c14 14 14 60 0 74" stroke="var(--comparison, #f5d47c)" pathLength={1} className="gsap-draw" />
              <circle cx="160" cy="158" r="3.5" fill="var(--mint, #61e4be)" stroke="none" />
            </g>
          )}
          {primarySubject === "visual-design" && (
            <g {...STROKE_PROPS}>
              <rect x="86" y="96" width="148" height="124" rx="4" strokeOpacity="0.45" />
              <line x1="178" y1="96" x2="178" y2="220" strokeOpacity="0.45" />
              <line x1="178" y1="162" x2="234" y2="162" strokeOpacity="0.45" />
              <path
                d="M86 220 A92 92 0 0 1 178 128 A56 56 0 0 1 234 184 A32 32 0 0 1 202 216"
                stroke="var(--mint, #61e4be)"
                pathLength={1}
                className="gsap-draw"
              />
              <circle cx="178" cy="162" r="4" fill="var(--comparison, #f5d47c)" stroke="none" />
            </g>
          )}
          {primarySubject === "data-economics" && (
            <g {...STROKE_PROPS}>
              <path d="M74 206h172" strokeOpacity="0.45" />
              <path d="M74 106v100" strokeOpacity="0.45" />
              <path
                d="M84 192 L120 164 L152 174 L190 126 L236 108"
                stroke="var(--mint, #61e4be)"
                pathLength={1}
                className="gsap-draw"
              />
              <path d="M84 206 L84 192 L236 108 L236 206 Z" fill={`url(#${hatchId})`} stroke="none" />
              <circle cx="190" cy="126" r="4" fill="var(--comparison, #f5d47c)" stroke="none" />
              <circle cx="236" cy="108" r="4.5" fill="var(--mint, #61e4be)" stroke="none" className="curve-svg-pulse" />
            </g>
          )}
          {!DOMAIN_KEYFRAMES[primarySubject] && (
            <g {...STROKE_PROPS}>
              <circle cx="160" cy="158" r="64" stroke="var(--mint, #61e4be)" pathLength={1} className="gsap-draw" />
              <path d="M108 158h104M160 106v104" strokeOpacity="0.55" pathLength={1} className="gsap-draw" />
              <circle cx="160" cy="158" r="4.5" fill="var(--mint, #61e4be)" stroke="none" />
            </g>
          )}
          <text
            x="160"
            y="264"
            textAnchor="middle"
            fill="var(--muted, #8b9293)"
            fontSize="11.5"
            fontFamily="Georgia, serif"
            fontStyle="italic"
          >
            {domainMeta.caption}
          </text>
        </g>
      )}

      {/* STAGE 1: ANALOGY LENSES & PEDAGOGY OSCILLATOR */}
      {step === 1 && (
        <g>
          <path d="M54 158h212" stroke="var(--line, #2a3032)" strokeWidth="1" />
          <path d="M160 82v152" stroke="var(--line, #2a3032)" strokeWidth="1" strokeDasharray="3 4" />
          {/* Harmonic layers count follows preferredModalities */}
          {Array.from({ length: Math.max(1, Math.min(4, preferredModalities.length)) }, (_, idx) => {
            const amp = 38 - idx * 7;
            const yBase = 158;
            const stroke =
              idx === 0
                ? "var(--mint, #61e4be)"
                : idx === 1
                  ? "var(--comparison, #f5d47c)"
                  : "currentColor";
            return (
              <path
                key={idx}
                d={`M64 ${yBase} Q112 ${yBase - amp}, 160 ${yBase} T256 ${yBase}`}
                fill="none"
                stroke={stroke}
                strokeOpacity={idx > 1 ? 0.52 : 0.92}
                strokeWidth={idx === 0 ? 1.7 : 1.35}
                pathLength={1}
                className="gsap-draw curve-svg-wave"
              />
            );
          })}
          {/* Intersecting analogy lens satellites modulated by interests */}
          {Array.from({ length: Math.max(1, Math.min(5, interests.length || 1)) }, (_, idx) => {
            const spread = Math.max(1, Math.min(5, interests.length || 1));
            const x = 92 + (spread > 1 ? (idx / (spread - 1)) * 136 : 68);
            const y = idx % 2 === 0 ? 124 : 192;
            return (
              <g key={idx} className="gsap-fade">
                <circle
                  cx={x}
                  cy={y}
                  r="14"
                  fill={`url(#${hatchId})`}
                  stroke={interests.length > 0 ? "var(--comparison, #f5d47c)" : "var(--muted, #8b9293)"}
                  strokeOpacity={interests.length > 0 ? 0.65 : 0.35}
                  strokeWidth="1.2"
                />
                <circle
                  cx={x}
                  cy={y}
                  r="2.8"
                  fill={interests.length > 0 ? "var(--comparison, #f5d47c)" : "var(--muted, #8b9293)"}
                />
              </g>
            );
          })}
          {/* Sequence indicator matching explanationOrder */}
          {explanationOrder === "intuition" && (
            <path d="M84 92c24-10 52 10 76 0s52 10 76 0" fill="none" stroke="var(--mint, #61e4be)" strokeWidth="1.35" pathLength={1} className="gsap-draw" />
          )}
          {explanationOrder === "example" && (
            <g stroke="var(--comparison, #f5d47c)" strokeWidth="1.4" fill="none">
              <rect x="86" y="84" width="22" height="14" rx="3" />
              <path d="M114 91h94" pathLength={1} className="gsap-draw" />
              <circle cx="220" cy="91" r="7" />
            </g>
          )}
          {explanationOrder === "steps" && (
            <path d="M90 100h34v-7h34v-7h34v-7h34" fill="none" stroke="var(--mint, #61e4be)" strokeWidth="1.4" pathLength={1} className="gsap-draw" />
          )}
          {explanationOrder === "overview" && (
            <g stroke="currentColor" strokeOpacity="0.7" fill="none" strokeWidth="1.3">
              <rect x="92" y="79" width="136" height="22" rx="4" />
              <line x1="138" y1="79" x2="138" y2="101" />
              <line x1="184" y1="79" x2="184" y2="101" />
            </g>
          )}
          {/* Tone meter dot row */}
          {(["encouraging", "direct", "socratic", "rigorous"] as FeedbackTone[]).map((tone, idx) => (
            <circle
              key={tone}
              cx={130 + idx * 20}
              cy="232"
              r={feedbackTone === tone ? 4 : 2.2}
              fill={feedbackTone === tone ? "var(--mint, #61e4be)" : "var(--muted, #8b9293)"}
              opacity={feedbackTone === tone ? 1 : 0.4}
            />
          ))}
          <text
            x="160"
            y="268"
            textAnchor="middle"
            fill="var(--muted, #8b9293)"
            fontSize="11.5"
            fontFamily="Georgia, serif"
            fontStyle="italic"
          >
            {explanationOrder} · {feedbackTone} cadence
          </text>
        </g>
      )}

      {/* STAGE 2: PROFICIENCY TOPOGRAPHY & MAPPED CONCEPTS */}
      {step === 2 && (
        <g>
          {Array.from({ length: 4 }, (_, idx) => {
            const r = 34 + idx * 17;
            const active = idx < proficiencyRings;
            return (
              <circle
                key={idx}
                cx="160"
                cy="158"
                r={r}
                fill={idx === 0 ? `url(#${hatchId})` : "none"}
                stroke={active ? "var(--mint, #61e4be)" : "var(--line, #2a3032)"}
                strokeWidth={active ? 1.55 : 1}
                strokeDasharray={active ? undefined : "3 4"}
                strokeOpacity={active ? 0.9 - idx * 0.14 : 0.75}
                className={active ? "gsap-draw" : undefined}
                pathLength={active ? 1 : undefined}
              />
            );
          })}
          {/* Rim ticks representing known prerequisite tags */}
          {Array.from({ length: Math.min(10, Math.max(1, existingKnowledgeCount)) }, (_, idx) => {
            const total = Math.min(10, Math.max(1, existingKnowledgeCount));
            const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
            const active = existingKnowledgeCount > 0;
            const x1 = 160 + Math.cos(angle) * 90;
            const y1 = 158 + Math.sin(angle) * 90;
            const x2 = 160 + Math.cos(angle) * (active ? 102 : 95);
            const y2 = 158 + Math.sin(angle) * (active ? 102 : 95);
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={active ? "var(--comparison, #f5d47c)" : "var(--line, #2a3032)"}
                strokeWidth={active ? 1.7 : 1}
                strokeLinecap="round"
              />
            );
          })}
          <circle cx="160" cy="158" r="5" fill="var(--mint, #61e4be)" className="curve-svg-pulse" />
          <text
            x="160"
            y="272"
            textAnchor="middle"
            fill="var(--muted, #8b9293)"
            fontSize="11.5"
            fontFamily="Georgia, serif"
            fontStyle="italic"
          >
            {proficiency} · {existingKnowledgeCount} mapped concepts
          </text>
        </g>
      )}

      {/* STAGE 3: CADENCE & HORIZON CHRONOGRAPH */}
      {step === 3 && (
        <g>
          <circle
            cx="160"
            cy="156"
            r="76"
            fill="none"
            stroke="var(--line, #2a3032)"
            strokeWidth="1.5"
          />
          <circle
            cx="160"
            cy="156"
            r="76"
            fill="none"
            stroke="var(--mint, #61e4be)"
            strokeWidth="2.4"
            strokeLinecap="round"
            transform="rotate(-90 160 156)"
            strokeDasharray={`${dialCircumference * dailyFraction} ${dialCircumference}`}
            className="curve-dial-sweep"
          />
          <circle cx="160" cy="156" r="52" fill={`url(#${hatchId})`} stroke="var(--line, #2a3032)" strokeWidth="1" />
          {/* 12 clock ticks */}
          {Array.from({ length: 12 }, (_, idx) => {
            const ang = (idx / 12) * Math.PI * 2;
            const x1 = 160 + Math.cos(ang) * 66;
            const y1 = 156 + Math.sin(ang) * 66;
            const x2 = 160 + Math.cos(ang) * 71;
            const y2 = 156 + Math.sin(ang) * 71;
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="var(--muted, #8b9293)"
                strokeOpacity={idx % 3 === 0 ? 0.75 : 0.35}
                strokeWidth={idx % 3 === 0 ? 1.4 : 1}
              />
            );
          })}
          {/* Center emblem by objectiveType */}
          {objectiveType === "build" && (
            <g {...STROKE_PROPS}>
              <polygon points="160,126 184,142 184,170 160,186 136,170 136,142" stroke="var(--comparison, #f5d47c)" pathLength={1} className="gsap-draw" />
              <line x1="160" y1="126" x2="160" y2="186" strokeOpacity="0.5" />
            </g>
          )}
          {objectiveType === "exam" && (
            <g {...STROKE_PROPS}>
              <path d="M138 176l14-26 12 10 20-32" stroke="var(--mint, #61e4be)" pathLength={1} className="gsap-draw" />
              <circle cx="184" cy="128" r="3.5" fill="var(--comparison, #f5d47c)" stroke="none" />
            </g>
          )}
          {objectiveType === "career" && (
            <g {...STROKE_PROPS}>
              <path d="M136 178v-16h16v-16h16v-16h16" stroke="var(--mint, #61e4be)" pathLength={1} className="gsap-draw" />
            </g>
          )}
          {objectiveType === "curiosity" && (
            <g {...STROKE_PROPS}>
              <circle cx="160" cy="156" r="22" stroke="var(--comparison, #f5d47c)" pathLength={1} className="gsap-draw" />
              <path d="M160 128v56M132 156h56" strokeOpacity="0.65" />
            </g>
          )}
          <text
            x="160"
            y="264"
            textAnchor="middle"
            fill="var(--muted, #8b9293)"
            fontSize="11.5"
            fontFamily="Georgia, serif"
            fontStyle="italic"
          >
            {targetTimeline} horizon · {objectiveType}
          </text>
        </g>
      )}

      {/* STAGE 4: CALIBRATION PENDULUM & READINESS */}
      {step >= 4 && (
        <g>
          <path d="M74 100h172" stroke="var(--line, #2a3032)" strokeWidth="1.2" />
          <g className={quizActive ? "curve-svg-pendulum-settled" : "curve-svg-pendulum"} style={{ transformOrigin: "160px 100px" }}>
            <line
              x1="160"
              y1="100"
              x2="160"
              y2="188"
              stroke="var(--mint, #61e4be)"
              strokeWidth="1.55"
              pathLength={1}
              className="gsap-draw"
            />
            <circle
              cx="160"
              cy="192"
              r="14"
              fill={`url(#${hatchId})`}
              stroke="var(--mint, #61e4be)"
              strokeWidth="1.6"
            />
            <circle cx="160" cy="192" r="4" fill="var(--comparison, #f5d47c)" />
          </g>
          {/* Protractor scale */}
          <path
            d="M92 184 A76 76 0 0 0 228 184"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1.3"
            pathLength={1}
            className="gsap-draw"
          />
          {[-45, -22, 0, 22, 45].map((deg, idx) => (
            <circle
              key={idx}
              cx={160 + Math.sin((deg * Math.PI) / 180) * 76}
              cy={116 + Math.cos((deg * Math.PI) / 180) * 76}
              r={deg === 0 ? 3.5 : 2}
              fill={deg === 0 ? "var(--mint, #61e4be)" : "var(--muted, #8b9293)"}
            />
          ))}
          <text
            x="160"
            y="264"
            textAnchor="middle"
            fill="var(--muted, #8b9293)"
            fontSize="11.5"
            fontFamily="Georgia, serif"
            fontStyle="italic"
          >
            {quizActive ? "Placement signal locked" : "Precision calibration ready"}
          </text>
        </g>
      )}
    </svg>
  );
}

export interface QuizCircuitSvgProps {
  currentIndex: number;
  totalQuestions: number;
  answeredStates: ("pending" | "answered" | "uncertain")[];
  activeConfidence?: number;
}

export function QuizCircuitSvg({
  currentIndex,
  totalQuestions,
  answeredStates,
  activeConfidence = 3,
}: QuizCircuitSvgProps) {
  const width = 360;
  const padX = 28;
  const span = width - padX * 2;
  const safeTotal = Math.max(1, totalQuestions);
  const activeX = padX + (safeTotal > 1 ? (currentIndex / (safeTotal - 1)) * span : span / 2);
  const pulseAmp = Math.max(4, Math.min(18, activeConfidence * 3.5));

  return (
    <svg
      viewBox={`0 0 ${width} 76`}
      className="curve-quiz-circuit-svg"
      role="img"
      aria-label={`Calibration signal at question ${currentIndex + 1} of ${safeTotal}`}
    >
      <path
        d={`M ${padX} 42 L ${width - padX} 42`}
        fill="none"
        stroke="var(--line, #2a3032)"
        strokeWidth="1.4"
      />
      <path
        d={`M ${padX} 42 C ${padX + span * 0.25} ${42 - pulseAmp}, ${padX + span * 0.6} ${42 + pulseAmp}, ${activeX} 42`}
        fill="none"
        stroke="var(--mint, #61e4be)"
        strokeWidth="1.6"
        pathLength={1}
        className="curve-svg-draw"
      />
      {Array.from({ length: safeTotal }, (_, idx) => {
        const cx = padX + (safeTotal > 1 ? (idx / (safeTotal - 1)) * span : span / 2);
        const state = answeredStates[idx] ?? "pending";
        const isCurrent = idx === currentIndex;
        const fill =
          state === "uncertain"
            ? "var(--comparison, #f5d47c)"
            : state === "answered" || isCurrent
              ? "var(--mint, #61e4be)"
              : "var(--surface, #191e20)";
        return (
          <g key={idx}>
            {isCurrent && (
              <circle
                cx={cx}
                cy={42}
                r={10}
                fill="none"
                stroke="var(--mint, #61e4be)"
                strokeOpacity="0.35"
                strokeWidth="1.1"
                className="curve-svg-pulse"
              />
            )}
            <circle
              cx={cx}
              cy={42}
              r={isCurrent ? 5.2 : 3.8}
              fill={fill}
              stroke={
                state === "pending" && !isCurrent
                  ? "var(--line, #2a3032)"
                  : state === "uncertain"
                    ? "var(--comparison, #f5d47c)"
                    : "var(--mint, #61e4be)"
              }
              strokeWidth="1.4"
            />
            <text
              x={cx}
              y={22}
              textAnchor="middle"
              fill={isCurrent ? "var(--ink, #e7e9e7)" : "var(--muted, #8b9293)"}
              fontSize="9.5"
              fontFamily="Georgia, serif"
              fontStyle={isCurrent ? "italic" : "normal"}
            >
              {idx + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function CalibrationArcSvg({
  masteryScore,
  recommendedTier,
}: {
  masteryScore: number;
  recommendedTier: MasteryTier;
}) {
  const clamped = Math.max(0, Math.min(100, masteryScore));
  const arcSpan = Math.PI * 58;
  const dashLength = (clamped / 100) * arcSpan;

  return (
    <svg
      viewBox="0 0 180 108"
      className="curve-calibration-arc-svg"
      role="img"
      aria-label={`Calibrated tier L${recommendedTier} at ${clamped}%`}
    >
      <path
        d="M 32 88 A 58 58 0 0 1 148 88"
        fill="none"
        stroke="var(--line, #2a3032)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M 32 88 A 58 58 0 0 1 148 88"
        fill="none"
        stroke="var(--mint, #61e4be)"
        strokeWidth="5"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={`${clamped / 100} 1`}
        className="curve-svg-draw"
      />
      {/* Reference tick markers for tiers L1..L5 */}
      {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
        const ang = Math.PI + t * Math.PI;
        const x1 = 90 + Math.cos(ang) * 48;
        const y1 = 88 + Math.sin(ang) * 48;
        const x2 = 90 + Math.cos(ang) * 53;
        const y2 = 88 + Math.sin(ang) * 53;
        return (
          <line
            key={idx}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--muted, #8b9293)"
            strokeOpacity={idx + 1 === recommendedTier ? 1 : 0.4}
            strokeWidth={idx + 1 === recommendedTier ? 1.8 : 1}
          />
        );
      })}
      <text
        x="90"
        y="74"
        textAnchor="middle"
        fill="var(--ink, #e7e9e7)"
        fontSize="22"
        fontFamily="Georgia, serif"
      >
        L{recommendedTier}
      </text>
      <text
        x="90"
        y="94"
        textAnchor="middle"
        fill="var(--muted, #8b9293)"
        fontSize="11"
        fontFamily="Georgia, serif"
        fontStyle="italic"
      >
        {Math.round(clamped)}% calibrated ({Math.round(dashLength)} rad)
      </text>
    </svg>
  );
}

export interface PathTrajectorySvgProps {
  path: LearningPathDocument;
  activeModuleIndex?: number;
  onSelectModule?: (_index: number) => void;
}

export function PathTrajectorySvg({
  path,
  activeModuleIndex,
  onSelectModule,
}: PathTrajectorySvgProps) {
  const uid = React.useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement | null>(null);
  const hatchId = `path-hatch-${uid}`;
  const width = 840;
  const height = 160;
  const padX = 72;
  const spanX = width - padX * 2;

  const nodes = useMemo(() => {
    const mods = path.modules ?? [];
    const count = Math.max(1, mods.length);
    return mods.map((mod, idx) => {
      const x = padX + (count > 1 ? (idx / (count - 1)) * spanX : spanX / 2);
      const completedCount = mod.lessons.filter((l) => l.status === "completed").length;
      const inProgress = mod.lessons.some((l) => l.status === "in_progress");
      const allDone = mod.lessons.length > 0 && completedCount === mod.lessons.length;
      const maxTier = mod.lessons.reduce<number>(
        (acc, l) => Math.max(acc, l.difficultyTier || 1),
        1,
      );
      // Elevation smoothly rises from L1 to L5
      const y = 114 - ((maxTier - 1) / 4) * 58 - idx * 3;
      return {
        mod,
        idx,
        x,
        y: Math.max(38, Math.min(118, y)),
        completedCount,
        totalCount: mod.lessons.length,
        allDone,
        inProgress,
        isSelected: activeModuleIndex === idx,
        maxTier,
      };
    });
  }, [path.modules, activeModuleIndex, spanX]);

  useGSAP(
    () => {
      const root = svgRef.current;
      if (!root) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const line = root.querySelector(".curve-trajectory-spine");
        if (line) {
          gsap.fromTo(
            line,
            { strokeDasharray: 1, strokeDashoffset: 1 },
            { strokeDashoffset: 0, duration: 0.95, ease: "power2.out" },
          );
        }
      });
    },
    { scope: svgRef, dependencies: [path.id, nodes.length] },
  );

  const curveD = useMemo(() => {
    if (nodes.length === 0) return `M ${padX} 92 L ${width - padX} 92`;
    if (nodes.length === 1) return `M ${padX} ${nodes[0].y} L ${width - padX} ${nodes[0].y}`;
    return nodes.reduce((acc, pt, idx) => {
      if (idx === 0) return `M ${pt.x} ${pt.y}`;
      const prev = nodes[idx - 1];
      const cx = (prev.x + pt.x) / 2;
      return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
    }, "");
  }, [nodes]);

  const areaD = useMemo(() => {
    if (nodes.length === 0) return "";
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    return `${curveD} L ${last.x} 132 L ${first.x} 132 Z`;
  }, [curveD, nodes]);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${width} ${height}`}
      className="curve-path-trajectory-svg"
      role="img"
      aria-label={`${path.title} module trajectory across ${nodes.length} modules`}
    >
      <defs>
        <pattern
          id={hatchId}
          width="7"
          height="7"
          patternTransform="rotate(45)"
          patternUnits="userSpaceOnUse"
        >
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="7"
            stroke="var(--mint, #61e4be)"
            strokeOpacity="0.14"
            strokeWidth="1"
          />
        </pattern>
      </defs>

      {/* Baseline */}
      <line
        x1={padX - 24}
        y1={132}
        x2={width - padX + 24}
        y2={132}
        stroke="var(--line, #2a3032)"
        strokeWidth="1"
      />

      {areaD && <path d={areaD} fill={`url(#${hatchId})`} />}

      {/* Trajectory backbone */}
      <path
        d={curveD}
        fill="none"
        stroke="var(--mint, #61e4be)"
        strokeWidth="1.8"
        strokeLinecap="round"
        pathLength={1}
        className="curve-trajectory-spine curve-svg-draw"
      />

      {/* Module nodes */}
      {nodes.map((node) => {
        const clickable = Boolean(onSelectModule);
        const nodeColor = node.allDone
          ? "var(--sorted, #4d9e88)"
          : node.inProgress || node.isSelected
            ? "var(--mint, #61e4be)"
            : "var(--muted, #8b9293)";
        return (
          <g
            key={node.mod.id}
            className={clickable ? "curve-trajectory-node is-clickable" : "curve-trajectory-node"}
            onClick={clickable ? () => onSelectModule?.(node.idx) : undefined}
          >
            <line
              x1={node.x}
              y1={node.y + 8}
              x2={node.x}
              y2={132}
              stroke="var(--line, #2a3032)"
              strokeDasharray="2.5 3"
              strokeWidth="1"
            />
            {(node.isSelected || node.inProgress) && (
              <circle
                cx={node.x}
                cy={node.y}
                r="13"
                fill="none"
                stroke="var(--mint, #61e4be)"
                strokeOpacity="0.4"
                strokeWidth="1.1"
                className="curve-svg-pulse"
              />
            )}
            <circle
              cx={node.x}
              cy={node.y}
              r={node.isSelected ? 7.5 : 6}
              fill={
                node.allDone || node.isSelected
                  ? nodeColor
                  : "var(--paper, #15191a)"
              }
              stroke={nodeColor}
              strokeWidth="1.65"
            />
            <text
              x={node.x}
              y={node.y - 14}
              textAnchor="middle"
              fill="var(--muted, #8b9293)"
              fontSize="10"
              fontFamily="Georgia, serif"
              fontStyle="italic"
            >
              M{node.idx + 1} · L{node.maxTier}
            </text>
            <text
              x={node.x}
              y={148}
              textAnchor="middle"
              fill={node.isSelected ? "var(--ink, #e7e9e7)" : "var(--muted, #8b9293)"}
              fontSize="10.5"
              fontFamily="system-ui, sans-serif"
            >
              {node.mod.title.length > 22
                ? `${node.mod.title.slice(0, 21)}…`
                : node.mod.title}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function EmptyCompassSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 132 112"
      width="132"
      height="112"
      className={`curve-empty-compass-svg ${className ?? ""}`.trim()}
      aria-hidden="true"
    >
      <circle
        cx="66"
        cy="58"
        r="40"
        fill="none"
        stroke="var(--line, #2a3032)"
        strokeDasharray="3 4"
        strokeWidth="1.2"
        className="curve-svg-orbit-slow"
        style={{ transformOrigin: "66px 58px" }}
      />
      <path
        d="M36 78 C52 38, 80 38, 96 78"
        fill="none"
        stroke="var(--mint, #61e4be)"
        strokeWidth="1.55"
        strokeLinecap="round"
        pathLength={1}
        className="curve-svg-draw"
      />
      <path
        d="M66 18 L48 82 M66 18 L84 82"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        className="curve-svg-draw"
      />
      <circle cx="66" cy="18" r="4" fill="var(--comparison, #f5d47c)" />
      <circle cx="66" cy="48" r="2.8" fill="var(--mint, #61e4be)" />
    </svg>
  );
}

export function AutoAdaptWaveSvg({
  enabled,
  tier,
  size = 24,
  className,
}: {
  enabled: boolean;
  tier: MasteryTier;
  size?: number;
  className?: string;
}) {
  const amp = enabled ? Math.min(7, 2.2 + tier * 0.95) : 0.8;
  return (
    <svg
      viewBox="0 0 32 18"
      width={size}
      height={Math.round((size * 18) / 32)}
      className={`curve-autoadapt-wave-svg ${enabled ? "is-enabled" : "is-muted"} ${className ?? ""}`.trim()}
      aria-hidden="true"
    >
      <path
        d={`M2 9 C7 ${9 - amp}, 11 ${9 - amp}, 16 9 C21 ${9 + amp}, 25 ${9 + amp}, 30 9`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        pathLength={1}
        className={enabled ? "curve-svg-wave curve-svg-draw" : "curve-svg-draw"}
      />
      {enabled && <circle cx="28.5" cy="9" r="1.8" fill="var(--mint, #61e4be)" />}
    </svg>
  );
}

export function MiniMasteryCurveSvg({
  currentTier,
  history,
}: {
  currentTier: MasteryTier;
  history: AdaptationEvent[];
}) {
  const width = 256;
  const height = 68;
  const padX = 16;
  const padY = 12;
  const spanX = width - padX * 2;
  const spanY = height - padY * 2;

  const samples = useMemo(() => {
    const recent = history.slice(-6);
    const tiers = recent.map((e) => e.newTier);
    if (tiers.length === 0 || tiers[tiers.length - 1] !== currentTier) {
      tiers.push(currentTier);
    }
    if (tiers.length === 1) {
      tiers.unshift(currentTier);
    }
    return tiers;
  }, [history, currentTier]);

  const points = samples.map((t, idx) => {
    const x = padX + (samples.length > 1 ? (idx / (samples.length - 1)) * spanX : spanX);
    const y = padY + (1 - (t - 1) / 4) * spanY;
    return { x, y, t };
  });

  const pathD = points.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x} ${pt.y}`;
    const prev = points[idx - 1];
    const cx = (prev.x + pt.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
  }, "");

  const last = points[points.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="curve-mini-mastery-svg"
      role="img"
      aria-label={`Mastery trajectory ending at tier L${currentTier}`}
    >
      {[1, 2, 3, 4, 5].map((tier) => {
        const y = padY + (1 - (tier - 1) / 4) * spanY;
        return (
          <line
            key={tier}
            x1={padX}
            y1={y}
            x2={width - padX}
            y2={y}
            stroke="var(--line, #2a3032)"
            strokeOpacity={tier === currentTier ? 0.9 : 0.45}
            strokeDasharray={tier === currentTier ? undefined : "2 3"}
            strokeWidth="1"
          />
        );
      })}
      <path
        d={pathD}
        fill="none"
        stroke="var(--mint, #61e4be)"
        strokeWidth="1.7"
        strokeLinecap="round"
        pathLength={1}
        className="curve-svg-draw"
      />
      {points.map((pt, idx) => (
        <circle
          key={idx}
          cx={pt.x}
          cy={pt.y}
          r={idx === points.length - 1 ? 3.5 : 2.1}
          fill={
            idx === points.length - 1
              ? "var(--mint, #61e4be)"
              : "var(--comparison, #f5d47c)"
          }
        />
      ))}
      <text
        x={last.x}
        y={Math.max(10, last.y - 6)}
        textAnchor="end"
        fill="var(--ink, #e7e9e7)"
        fontSize="9.5"
        fontFamily="Georgia, serif"
        fontStyle="italic"
      >
        L{currentTier}
      </text>
    </svg>
  );
}
