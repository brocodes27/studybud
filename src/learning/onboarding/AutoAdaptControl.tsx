import { useEffect, useRef, useState } from "react";
import {
  TIER_METADATA,
  normalizeSubjectKey,
  type AdaptationEvent,
  type AutoAdaptProfile,
  type MasteryTier,
} from "../../../supabase/functions/_shared/auto-adapt";
import { AutoAdaptWaveSvg, MiniMasteryCurveSvg } from "./OnboardingIllustrations";
import "./onboarding-shared.css";

interface AutoAdaptControlProps {
  autoAdapt: AutoAdaptProfile;
  activeSubject?: string | null;
  recentNotice?: AdaptationEvent | null;
  onDismissNotice?: () => void;
  onUpdate: (_update: {
    enabled?: boolean;
    subject?: string;
    overrideTier?: MasteryTier;
    reset?: boolean;
  }) => Promise<void>;
}

const ALL_TIERS: readonly MasteryTier[] = [1, 2, 3, 4, 5];

export function AutoAdaptControl({
  autoAdapt,
  activeSubject,
  recentNotice,
  onDismissNotice,
  onUpdate,
}: AutoAdaptControlProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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
      <button
        type="button"
        className={`auto-adapt-pill ${autoAdapt.enabled ? "is-on" : "is-off"} ${open ? "is-open" : ""}`}
        aria-expanded={open}
        aria-label="Auto-Adapt difficulty settings"
        onClick={() => setOpen((v) => !v)}
      >
        <AutoAdaptWaveSvg enabled={autoAdapt.enabled} tier={displayTier} size={22} />
        <span>
          {autoAdapt.enabled
            ? `Auto-Adapt · L${displayTier} ${tierMeta.label}`
            : "Auto-Adapt paused"}
        </span>
        <span className="auto-adapt-caret" aria-hidden="true">
          ▾
        </span>
      </button>

      {recentNotice && !open && (
        <div className="auto-adapt-toast curve-fade-enter" role="status">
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
        </div>
      )}

      {open && (
        <section
          className="auto-adapt-popover curve-fade-enter"
          role="dialog"
          aria-label="Auto-Adapt Calibration Panel"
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
              <span />
              <small>{autoAdapt.enabled ? "Active" : "Paused"}</small>
            </button>
          </div>

          <div className="adapt-meter-card">
            <div className="adapt-meter-row">
              <strong>{tierMeta.shortLabel}</strong>
              <span>{displayScore}% mastery</span>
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
            <div className="adapt-tier-buttons">
              {ALL_TIERS.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  disabled={busy}
                  className={displayTier === tier ? "is-selected" : ""}
                  title={TIER_METADATA[tier].shortLabel}
                  onClick={() =>
                    void apply({
                      subject: displayLabel,
                      overrideTier: tier,
                    })
                  }
                >
                  <strong>L{tier}</strong>
                  <small>{TIER_METADATA[tier].label}</small>
                </button>
              ))}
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
        </section>
      )}
    </div>
  );
}
