import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

export interface ConstellationProps {
  stage: number; // 0..4 (or 5 synthesis)
  understandingPct: number;
  primarySubject: string;
  tierLabel?: string;
  compact?: boolean;
}

const STAGE_NODES = [
  { cx: 48, cy: 96, label: "Skills" },
  { cx: 146, cy: 76, label: "Interests" },
  { cx: 248, cy: 62, label: "Proficiency" },
  { cx: 350, cy: 40, label: "Outcome" },
  { cx: 452, cy: 20, label: "Calibration" },
];

export function OnboardingConstellation({
  stage,
  understandingPct,
  primarySubject,
  tierLabel,
  compact = false,
}: ConstellationProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const arcRef = useRef<SVGPathElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (arcRef.current) {
          const progress = Math.max(0.14, Math.min(1, (stage + 1) / STAGE_NODES.length));
          gsap.to(arcRef.current, {
            strokeDashoffset: 1 - progress,
            duration: 0.75,
            ease: "power3.out",
          });
        }
        gsap.fromTo(
          ".constellation-node.is-active .constellation-halo",
          { scale: 0.75, opacity: 0.2 },
          {
            scale: 1.35,
            opacity: 0.7,
            duration: 1.6,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut",
            transformOrigin: "center center",
          },
        );
        gsap.fromTo(
          ".constellation-twig.is-bloomed",
          { scale: 0.5, opacity: 0 },
          {
            scale: 1,
            opacity: 0.9,
            duration: 0.45,
            stagger: 0.05,
            ease: "back.out(1.7)",
            transformOrigin: "center center",
          },
        );
      });
      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [stage], revertOnUpdate: true },
  );

  return (
    <div
      ref={rootRef}
      className={`onboarding-constellation ${compact ? "is-compact" : ""}`}
      aria-label="Onboarding trajectory progress"
    >
      <div className="constellation-telemetry">
        <span className="telemetry-pill">
          <i className="telemetry-dot" aria-hidden="true" />
          Curve Understanding · <strong>{understandingPct}%</strong>
        </span>
        {primarySubject && (
          <span className="telemetry-subject">
            {primarySubject}
            {tierLabel ? ` · ${tierLabel}` : ""}
          </span>
        )}
      </div>

      <svg
        viewBox="0 0 500 116"
        className="constellation-svg"
        fill="none"
        role="img"
        aria-label={`Step ${Math.min(stage + 1, 5)} of 5`}
      >
        {/* Subtle observatory grid lines */}
        <path
          d="M20 96H480M20 62H480M20 26H480"
          stroke="currentColor"
          strokeOpacity="0.08"
          strokeDasharray="3 6"
        />

        {/* Ghost curve */}
        <path
          d="M48 96 C 122 86, 178 66, 248 62 C 322 57, 386 30, 452 20"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Living progress curve */}
        <path
          ref={arcRef}
          d="M48 96 C 122 86, 178 66, 248 62 C 322 57, 386 30, 452 20"
          stroke="var(--mint)"
          strokeWidth="3.2"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1"
          strokeDashoffset={1 - Math.max(0.14, Math.min(1, (stage + 1) / STAGE_NODES.length))}
        />

        {/* Botanical tributary sprigs along unlocked nodes */}
        {STAGE_NODES.map((node, idx) => {
          const unlocked = idx <= stage;
          const active = idx === stage;
          const twigOffset = idx % 2 === 0 ? -15 : 16;
          return (
            <g
              key={node.label}
              className={`constellation-node ${unlocked ? "is-unlocked" : ""} ${active ? "is-active" : ""}`}
            >
              <path
                className={`constellation-twig ${unlocked ? "is-bloomed" : ""}`}
                d={`M${node.cx} ${node.cy} Q${node.cx + 9} ${node.cy + twigOffset * 0.6} ${node.cx + 16} ${node.cy + twigOffset}`}
                stroke={idx === 4 ? "var(--comparison)" : "var(--mint)"}
                strokeWidth="1.5"
                strokeOpacity={unlocked ? 0.72 : 0.14}
                strokeLinecap="round"
              />
              {unlocked && (
                <ellipse
                  className="constellation-twig is-bloomed"
                  cx={node.cx + 17}
                  cy={node.cy + twigOffset}
                  rx="4.2"
                  ry="2.2"
                  transform={`rotate(${idx % 2 === 0 ? -24 : 24} ${node.cx + 17} ${node.cy + twigOffset})`}
                  fill={idx === 4 ? "var(--comparison)" : "var(--mint)"}
                  fillOpacity="0.82"
                />
              )}
              {active && (
                <circle
                  className="constellation-halo"
                  cx={node.cx}
                  cy={node.cy}
                  r="13"
                  fill="var(--mint)"
                  fillOpacity="0.18"
                />
              )}
              <circle
                cx={node.cx}
                cy={node.cy}
                r={active ? 6.5 : unlocked ? 5 : 4}
                fill={
                  active
                    ? "var(--mint)"
                    : unlocked
                      ? idx === 4
                        ? "var(--comparison)"
                        : "var(--mint)"
                      : "var(--raised)"
                }
                stroke={unlocked ? "var(--paper)" : "var(--line)"}
                strokeWidth="2"
              />
              <text
                x={node.cx}
                y={idx === 4 ? node.cy + 20 : node.cy + 22}
                textAnchor="middle"
                fontSize="10"
                fontWeight={active ? "700" : "500"}
                fill={active ? "var(--ink)" : "var(--muted)"}
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
