import { useEffect, useRef, useState } from "react";
import {
  TIER_METADATA,
  normalizeSubjectKey,
  type AdaptationEvent,
  type AutoAdaptProfile,
  type MasteryTier,
} from "../../../supabase/functions/_shared/auto-adapt";
import { AutoAdaptWaveSvg, MiniMasteryCurveSvg } from "./OnboardingIllustrations";
import {
  AnimatePresence,
  CountingNumber,
  GlidingHighlightSurface,
  PressableChoice,
  ReducedMotionConfig,
  SwapText,
  blur as auiBlur,
  motion,
  scale as auiScale,
  spring,
  transition as auiTransition,
  useShouldReduceMotion,
} from "./animateUiMotion";
import "./onboarding-shared.css";

interface AutoAdaptControlProps {
  autoAdapt: AutoAdaptProfile;
  activeSubject?: string | null;
  recentNotice?: AdaptationEvent | null;
  onDismissNotice?: () => void;
  /* eslint-disable no-unused-vars */
  onUpdate: (update: {
    enabled?: boolean;
    subject?: string;
    overrideTier?: MasteryTier;
    reset?: boolean;
  }) => Promise<void>;
  /* eslint-enable no-unused-vars */
}

const ALL_TIERS: readonly MasteryTier[] = [1, 2, 3, 4, 5];

export function AutoAdaptControl(props: AutoAdaptControlProps) {
  return (
    <ReducedMotionConfig>
      <AutoAdaptControlInner {...props} />
    </ReducedMotionConfig>
  );
}

function AutoAdaptControlInner({
  autoAdapt,
  activeSubject,
  recentNotice,
  onDismissNotice,
  onUpdate,
}: AutoAdaptControlProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const reduce = useShouldReduceMotion();

  const subjectKey = activeSubject ? normalizeSubjectKey(activeSubject) : null;
  const activeState =
    (subjectKey && autoAdapt.subjects[subjectKey]) ||
    Object.values(autoAdapt.subjects)[0] ||
    null;

  const displayTier: MasteryTier = activeState?.tier ?? autoAdapt.globalTier;
  const displayScore = activeState?.score ?? autoAdapt.globalScore;
  const displayLabel = activeState?.label || activeSubject || "Overall";
  const tierMeta = TIER_METADATA[displayTier];

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const apply = async (update: Parameters<AutoAdaptControlProps["onUpdate"]>[0]) => {
    setBusy(true);
    try {
      await onUpdate(update);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auto-adapt-anchor" ref={containerRef}>
      <PressableChoice
        type="button"
        surface="button"
        className={`auto-adapt-pill ${autoAdapt.enabled ? "is-on" : "is-off"} ${open ? "is-open" : ""}`}
        aria-expanded={open}
        aria-label="Auto-Adapt difficulty settings"
        onClick={() => setOpen((v) => !v)}
      >
        <AutoAdaptWaveSvg enabled={autoAdapt.enabled} tier={displayTier} size={22} />
        <span>
          <SwapText
            text={
              autoAdapt.enabled
                ? `Auto-Adapt · L${displayTier} ${tierMeta.label}`
                : "Auto-Adapt paused"
            }
          />
        </span>
        <motion.span
          className="auto-adapt-caret"
          aria-hidden="true"
          animate={{ rotate: open ? 180 : 0 }}
          transition={auiTransition.disclosure}
        >
          ▾
        </motion.span>
      </PressableChoice>

      <AnimatePresence>
        {recentNotice && !open && (
          <motion.div
            key={recentNotice.id}
            className="auto-adapt-toast"
            role="status"
            style={{ transformOrigin: "top right" }}
            initial={{
              opacity: 0,
              filter: auiBlur.surface,
              transform: `scale(${reduce ? 1 : auiScale.toast}) translateY(${reduce ? 0 : -6}px)`,
            }}
            animate={{
              opacity: 1,
              filter: "blur(0px)",
              transform: "scale(1) translateY(0px)",
              transition: spring.toast,
            }}
            exit={{
              opacity: 0,
              filter: auiBlur.surface,
              transform: `scale(${reduce ? 1 : auiScale.toast})`,
              transition: auiTransition.dismiss,
            }}
          >
            <AutoAdaptWaveSvg enabled={true} tier={recentNotice.newTier} size={18} />
            <span>{recentNotice.reason}</span>
            {onDismissNotice && (
              <button
                type="button"
                aria-label="Dismiss adaptation notice"
                onClick={onDismissNotice}
              >
                ×
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.section
            className="auto-adapt-popover"
            role="dialog"
            aria-label="Auto-Adapt Calibration Panel"
            style={{ transformOrigin: "top right" }}
            initial={{
              opacity: 0,
              filter: auiBlur.surface,
              transform: `scale(${reduce ? 1 : auiScale.popover})`,
            }}
            animate={{
              opacity: 1,
              filter: "blur(0px)",
              transform: "scale(1)",
              transition: spring.pop,
            }}
            exit={{
              opacity: 0,
              filter: auiBlur.surface,
              transform: `scale(${reduce ? 1 : auiScale.popover})`,
              transition: auiTransition.dismiss,
            }}
          >
            <div className="adapt-pop-head">
              <div>
                <span className="adapt-eyebrow">Auto-Adapt engine</span>
                <h3>{displayLabel}</h3>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoAdapt.enabled}
                disabled={busy}
                className={`adapt-switch ${autoAdapt.enabled ? "is-on" : ""}`}
                onClick={() => void apply({ enabled: !autoAdapt.enabled })}
              >
                <motion.span
                  layout={!reduce}
                  transition={spring.thumb}
                />
                <small>{autoAdapt.enabled ? "Active" : "Paused"}</small>
              </button>
            </div>

            <div className="adapt-meter-card">
              <div className="adapt-meter-row">
                <strong>{tierMeta.shortLabel}</strong>
                <span>
                  <CountingNumber value={displayScore} suffix="%" /> mastery
                </span>
              </div>
              <MiniMasteryCurveSvg
                currentTier={displayTier}
                history={autoAdapt.history}
              />
              <p className="adapt-tier-summary">{tierMeta.summary}</p>
              {activeState && (
                <div className="adapt-stats-line">
                  <span>
                    Guidance:{" "}
                    <strong>
                      {activeState.scaffolding === "high"
                        ? "High scaffolding"
                        : activeState.scaffolding === "minimal"
                          ? "Concise / rigorous"
                          : "Balanced"}
                    </strong>
                  </span>
                  {activeState.streak > 0 && (
                    <span className="adapt-streak">{activeState.streak} streak</span>
                  )}
                </div>
              )}
            </div>

            <div className="adapt-override-group">
              <span className="adapt-group-label">Set current response level manually</span>
              <div className="adapt-tier-buttons aui-highlight-group">
                {ALL_TIERS.map((tier) => {
                  const selected = displayTier === tier;
                  return (
                    <PressableChoice
                      key={tier}
                      type="button"
                      surface="button"
                      disabled={busy}
                      className={`aui-selectable-item ${selected ? "is-selected" : ""}`}
                      title={TIER_METADATA[tier].shortLabel}
                      onClick={() =>
                        void apply({
                          subject: displayLabel,
                          overrideTier: tier,
                        })
                      }
                    >
                      {selected && (
                        <GlidingHighlightSurface layoutId="auto-adapt-tier-pill" />
                      )}
                      <span className="aui-item-content">
                        <strong>L{tier}</strong>
                        <small>{TIER_METADATA[tier].label}</small>
                      </span>
                    </PressableChoice>
                  );
                })}
              </div>
            </div>

            {autoAdapt.history.length > 0 && (
              <div className="adapt-history">
                <span className="adapt-group-label">Recent adaptations</span>
                <ul>
                  {autoAdapt.history
                    .slice(-3)
                    .reverse()
                    .map((evt) => (
                      <li key={evt.id}>
                        <span className="adapt-history-badge">L{evt.newTier}</span>
                        <span>{evt.reason}</span>
                      </li>
                    ))}
                </ul>
              </div>
            )}

            <div className="adapt-pop-footer">
              <button
                type="button"
                className="adapt-reset-btn"
                disabled={busy}
                onClick={() => void apply({ reset: true })}
              >
                Reset Auto-Adapt history
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
