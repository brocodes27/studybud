/* eslint-disable react-refresh/only-export-components, no-unused-vars */
import * as React from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useAnimate,
  type Transition,
} from "motion/react";

/** Canonical Animate UI tokens (skills/animate-ui/references/tokens.md). */
export const ease = {
  out: [0.23, 1, 0.32, 1],
  soft: [0.215, 0.61, 0.355, 1],
  draw: [0, 0, 0.58, 1],
  inOut: [0.77, 0, 0.175, 1],
  away: [0.33, 0.17, 0.67, 0.5],
  in: [0.4, 0, 1, 1],
  drawer: [0.34, 1.2, 0.64, 1],
  arrive: [0.11, 0, 0.5, 0],
  color: [0.25, 0.1, 0.25, 1],
  leave: [0, 0, 0.58, 1],
  enter: [0.25, 0.1, 0.35, 1],
  resize: [0.4, 0, 0.1, 1],
  fill: [0.4, 0, 0.2, 1],
} as const;

export const spring = {
  press: { type: "spring", stiffness: 550, damping: 30, restSpeed: 10 },
  pop: { type: "spring", stiffness: 400, damping: 29 },
  tooltip: { type: "spring", stiffness: 400, damping: 31 },
  dialog: { type: "spring", stiffness: 150, damping: 25 },
  toast: { type: "spring", stiffness: 280, damping: 24 },
  selection: { type: "spring", stiffness: 300, damping: 30 },
  highlight: { type: "spring", stiffness: 500, damping: 40 },
  reflow: { type: "spring", stiffness: 500, damping: 40 },
  handoff: { type: "spring", stiffness: 450, damping: 43 },
  morph: { type: "spring", stiffness: 660, damping: 52 },
  height: { type: "spring", stiffness: 300, damping: 30, bounce: 0, restDelta: 0.01 },
  slide: { type: "spring", stiffness: 300, damping: 35, restDelta: 0.01 },
  thumb: { type: "spring", stiffness: 300, damping: 25 },
  slider: { type: "spring", stiffness: 400, damping: 32 },
  bounce: { type: "spring", stiffness: 200, damping: 16 },
  checkPop: { type: "spring", stiffness: 500, damping: 24 },
  entrance: { type: "spring", stiffness: 200, damping: 20 },
  progress: { type: "spring", stiffness: 300, damping: 35, restDelta: 0.01, restSpeed: 0.1 },
  number: { type: "spring", stiffness: 90, damping: 50 },
} as const satisfies Record<string, Transition>;

export const transition = {
  fade: { duration: 0.2, ease: ease.out },
  color: { duration: 0.2, ease: ease.color },
  reveal: { duration: 0.3, ease: ease.out },
  disclosure: { duration: 0.35, ease: ease.soft },
  panelOut: { duration: 0.15, ease: ease.leave },
  panelIn: { duration: 0.3, ease: ease.enter },
  panelHeight: { duration: 0.45, ease: ease.resize },
  popOut: { duration: 0.15, ease: ease.out },
  swap: { duration: 0.15, ease: ease.out },
  spin: { duration: 0.3, ease: ease.out },
  dismiss: { duration: 0.2, ease: ease.away },
  shake: { duration: 0.4, ease: ease.inOut },
  instant: { duration: 0 },
} as const satisfies Record<string, Transition>;

export const scale = {
  press: 0.97,
  choice: 0.985,
  tooltip: 0.7,
  popover: 0.8,
  menu: 0.9,
  dialog: 0.8,
  icon: 0.5,
  toast: 0.96,
  fill: 0.7,
  action: 0.9,
} as const;

export const blur = {
  tooltip: "blur(6px)",
  icon: "blur(2px)",
  disclosure: "blur(2px)",
  surface: "blur(4px)",
  panel: "blur(5px)",
} as const;

export const shift = {
  handoff: 6,
  navigation: 24,
  tabs: 12,
  step: 24,
  shake: 3,
} as const;

export const rotate = {
  icon: 90,
} as const;

export const stagger = {
  stack: 0.03,
} as const;

const TempoContext = React.createContext<number>(1);

export function AnimateUIProvider({
  tempo = 1,
  children,
}: {
  tempo?: number;
  children: React.ReactNode;
}) {
  return <TempoContext.Provider value={tempo}>{children}</TempoContext.Provider>;
}

export function scaleTransition(t: Transition, tempo: number): Transition {
  if (tempo === 1) return t;
  const clamped = Math.max(0.5, Math.min(2, tempo));
  const next: Record<string, unknown> = { ...(t as Record<string, unknown>) };
  if (next.type === "spring") {
    if (typeof next.stiffness === "number") {
      next.stiffness = next.stiffness / (clamped * clamped);
    }
    if (typeof next.damping === "number") {
      next.damping = next.damping / clamped;
    }
  } else {
    if (typeof next.duration === "number") next.duration = next.duration * clamped;
    if (typeof next.delay === "number") next.delay = next.delay * clamped;
  }
  return next as Transition;
}

export function useTempoTransition<T extends Transition>(t: T): Transition {
  const tempo = React.useContext(TempoContext);
  return React.useMemo(() => scaleTransition(t, tempo), [t, tempo]);
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mql = window.matchMedia(REDUCED_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia(REDUCED_QUERY).matches;
}

/** SSR-safe reduced-motion hook that avoids hydration mismatch (Rule A1). */
export function useShouldReduceMotion(): boolean {
  return React.useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
}

export function ReducedMotionConfig({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Form step spatial container (references/interactions/form-steps.md). */
export function OnboardingFormSteps({
  stepKey,
  direction,
  children,
  className,
}: {
  stepKey: string | number;
  direction: 1 | -1;
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useShouldReduceMotion();
  const enter = useTempoTransition(transition.panelIn);
  const leave = useTempoTransition(transition.panelOut);
  const wrapRef = React.useRef<HTMLDivElement>(null);

  const away = (sign: number) => ({
    opacity: 0,
    filter: blur.panel,
    transform: `translateX(${reduce ? 0 : sign * shift.step}px)`,
  });

  return (
    <div className={className} ref={wrapRef}>
      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.div
          key={stepKey}
          custom={direction}
          variants={{
            enter: (dir: number) => away(dir),
            center: {
              opacity: 1,
              filter: "blur(0px)",
              transform: "translateX(0px)",
              transition: enter,
            },
            exit: (dir: number) => ({ ...away(-dir), transition: leave }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          onAnimationComplete={(name) => {
            if (name !== "center") return;
            wrapRef.current
              ?.querySelector<HTMLElement>("[data-step-focus]")
              ?.focus({ preventScroll: true });
          }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Continuous sliding highlight surface between items (references/recipes/indicator.md). */
export function GlidingHighlightSurface({
  layoutId,
  className = "aui-gliding-surface",
}: {
  layoutId: string;
  className?: string;
}) {
  const reduce = useShouldReduceMotion();
  const selSpring = useTempoTransition(spring.selection);
  const instant = useTempoTransition(transition.instant);
  return (
    <motion.span
      layoutId={layoutId}
      className={className}
      aria-hidden="true"
      transition={reduce ? instant : selSpring}
    />
  );
}

/** Tactile pressable choice button (references/recipes/press.md & card.md). */
export const PressableChoice = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof motion.button> & { surface?: "card" | "button" }
>(function PressableChoice({ surface = "card", whileTap, initial, transition: propTrans, ...props }, ref) {
  const reduce = useShouldReduceMotion();
  const pressSpring = useTempoTransition(spring.press);
  const targetScale = surface === "button" ? scale.press : scale.choice;
  return (
    <motion.button
      ref={ref}
      initial={initial ?? { transform: "scale(1)" }}
      whileTap={
        whileTap ?? {
          transform: reduce ? "scale(1)" : `scale(${targetScale})`,
        }
      }
      transition={propTrans ?? pressSpring}
      {...props}
    />
  );
});

/** Checkmark popping in/out from icon scale & blur (references/tokens.md). */
export function PopCheck({
  visible,
  children,
  className,
}: {
  visible: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useShouldReduceMotion();
  const checkPop = useTempoTransition(spring.checkPop);
  const popOut = useTempoTransition(transition.popOut);
  const fade = useTempoTransition(transition.fade);

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.span
          className={className}
          initial={{ opacity: 0, scale: reduce ? 1 : scale.icon, filter: blur.icon }}
          animate={{
            opacity: 1,
            scale: 1,
            filter: "blur(0px)",
            transition: reduce ? fade : checkPop,
          }}
          exit={{
            opacity: 0,
            scale: reduce ? 1 : scale.icon,
            filter: blur.icon,
            transition: popOut,
          }}
        >
          {children}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

/** Smooth height + blur disclosure panel (references/recipes/disclosure.md). */
export function DisclosurePanel({
  open,
  children,
  className,
}: {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useShouldReduceMotion();
  const disc = useTempoTransition(transition.disclosure);
  const fade = useTempoTransition(transition.reveal);

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          className={className}
          initial={reduce ? { opacity: 0, filter: blur.disclosure } : { height: 0, opacity: 0, filter: blur.disclosure }}
          animate={{
            height: "auto",
            opacity: 1,
            filter: "blur(0px)",
            transition: reduce ? fade : disc,
            transitionEnd: { filter: "none" },
          }}
          exit={
            reduce
              ? { opacity: 0, filter: blur.disclosure, transition: fade }
              : { height: 0, opacity: 0, filter: blur.disclosure, transition: disc }
          }
          style={{ overflow: "hidden" }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Layout-resizing button with blur label swap (references/interactions/status-button.md). */
export function StatusButton({
  label,
  busy = false,
  shine = false,
  className,
  children,
  onClick,
  disabled,
  type = "button",
  ...rest
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  label?: string;
  busy?: boolean;
  shine?: boolean;
  children?: React.ReactNode;
}) {
  const reduce = useShouldReduceMotion();
  const press = useTempoTransition(spring.press);
  const resize = useTempoTransition(spring.reflow);
  const swap = useTempoTransition(transition.swap);
  const textKey = label ?? (busy ? "busy" : "idle");

  return (
    <motion.button
      type={type}
      layout={!reduce}
      onClick={onClick}
      disabled={disabled || busy}
      initial={{ transform: "scale(1)" }}
      whileTap={{ transform: reduce ? "scale(1)" : `scale(${scale.press})` }}
      transition={{ ...press, layout: resize }}
      className={`aui-status-btn ${shine && !reduce ? "has-shine" : ""} ${className || ""}`.trim()}
      {...(rest as Record<string, unknown>)}
    >
      {shine && !reduce && <span className="aui-shine-sweep" aria-hidden="true" />}
      <span className="aui-status-inner">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={textKey}
            layout={reduce ? false : "position"}
            className="aui-status-label"
            initial={{ opacity: 0, filter: blur.icon }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, filter: blur.icon, transition: swap }}
            transition={{ ...swap, layout: resize }}
          >
            {children ?? label}
          </motion.span>
        </AnimatePresence>
      </span>
    </motion.button>
  );
}

/** Swaps dynamic text smoothly through light blur without resizing layout (recipes/swap.md). */
export function SwapText({
  text,
  reserveOptions,
  className,
}: {
  text: string;
  reserveOptions?: readonly string[];
  className?: string;
}) {
  const swap = useTempoTransition(transition.swap);

  if (reserveOptions && reserveOptions.length > 0) {
    return (
      <span className={`aui-swap-grid ${className || ""}`.trim()}>
        {reserveOptions.map((opt) => (
          <span key={opt} aria-hidden="true" className="aui-swap-ghost">
            {opt}
          </span>
        ))}
        <span className="aui-swap-live">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={text}
              style={{ display: "inline-block" }}
              initial={{ opacity: 0, filter: blur.icon }}
              animate={{ opacity: 1, filter: "blur(0px)", transition: swap }}
              exit={{ opacity: 0, filter: blur.icon, transition: swap }}
            >
              {text}
            </motion.span>
          </AnimatePresence>
        </span>
      </span>
    );
  }

  return (
    <span className={`aui-swap-inline ${className || ""}`.trim()}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={text}
          style={{ display: "inline-block" }}
          initial={{ opacity: 0, filter: blur.icon }}
          animate={{ opacity: 1, filter: "blur(0px)", transition: swap }}
          exit={{ opacity: 0, filter: blur.icon, transition: swap }}
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Per-character sliding odometer number (catalog.md -> Sliding Number). */
export function SlidingNumber({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const reduce = useShouldReduceMotion();
  const sel = useTempoTransition(spring.selection);
  const fade = useTempoTransition(transition.swap);
  const digits = String(value).split("");

  return (
    <span className={`aui-sliding-number ${className || ""}`.trim()}>
      {digits.map((digit, idx) => (
        <span key={idx} className="aui-digit-slot">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={digit}
              style={{ display: "inline-block" }}
              initial={reduce ? { opacity: 0 } : { y: "65%", opacity: 0, filter: blur.icon }}
              animate={reduce ? { opacity: 1, transition: fade } : { y: "0%", opacity: 1, filter: "blur(0px)", transition: sel }}
              exit={reduce ? { opacity: 0, transition: fade } : { y: "-65%", opacity: 0, filter: blur.icon, transition: fade }}
            >
              {digit}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

/** Spring-driven counting number for scores and totals (catalog.md -> Counting Number). */
export function CountingNumber({
  value,
  suffix = "",
  className,
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const reduce = useShouldReduceMotion();
  const [display, setDisplay] = React.useState(value);
  const fromRef = React.useRef(value);

  React.useEffect(() => {
    if (reduce) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }
    const startVal = fromRef.current === value ? 0 : fromRef.current;
    fromRef.current = value;
    const durationMs = 620;
    const startedAt = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startedAt) / durationMs);
      // Match Animate UI ease.out cubic profile
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(startVal + (value - startVal) * eased));
      if (t < 1) {
        raf = window.requestAnimationFrame(tick);
      }
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [value, reduce]);

  return (
    <span className={`aui-counting-number ${className || ""}`.trim()}>
      {display}
      {suffix}
    </span>
  );
}

/** Subtle container stagger for grids (catalog.md -> Effects). */
export function StaggerGroup({
  children,
  className,
  holdDelay = 0.032,
}: {
  children: React.ReactNode;
  className?: string;
  holdDelay?: number;
}) {
  const reduce = useShouldReduceMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : "hidden"}
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reduce ? 0 : holdDelay,
          },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useShouldReduceMotion();
  const entrance = useTempoTransition(spring.entrance);
  const reveal = useTempoTransition(transition.reveal);

  return (
    <motion.div
      className={className}
      variants={{
        hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 8, filter: blur.icon },
        visible: {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          transition: reduce ? reveal : { ...entrance, opacity: reveal, filter: reveal },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

/** View-Transition theme wipe button with 90deg icon spin swap (SKILL.md Theme wipe + tokens.md). */
export function ThemeWipeButton({
  lightTheme,
  onToggle,
  sunIcon,
  moonIcon,
  className,
}: {
  lightTheme: boolean;
  onToggle: () => void;
  sunIcon: React.ReactNode;
  moonIcon: React.ReactNode;
  className?: string;
}) {
  const reduce = useShouldReduceMotion();
  const press = useTempoTransition(spring.press);
  const spin = useTempoTransition(transition.spin);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    const doc = typeof document !== "undefined" ? (document as Document & {
      startViewTransition?: (cb: unknown) => { ready: Promise<void> };
    }) : null;

    if (reduce || !doc?.startViewTransition) {
      onToggle();
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const cx = Math.round(rect.left + rect.width / 2);
    const cy = Math.round(rect.top + rect.height / 2);
    const endR = Math.hypot(
      Math.max(cx, window.innerWidth - cx),
      Math.max(cy, window.innerHeight - cy),
    );

    try {
      const vt = doc.startViewTransition({
        update: onToggle,
        types: ["animate-ui-theme"],
      });
      void vt.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${cx}px ${cy}px)`,
                `circle(${Math.ceil(endR)}px at ${cx}px ${cy}px)`,
              ],
            },
            {
              duration: 520,
              easing: "cubic-bezier(0.23, 1, 0.32, 1)",
              pseudoElement: "::view-transition-new(root)",
            },
          );
        })
        .catch(() => {});
    } catch {
      onToggle();
    }
  };

  return (
    <motion.button
      type="button"
      className={className}
      aria-label={lightTheme ? "Use dark theme" : "Use light theme"}
      onClick={handleClick}
      initial={{ transform: "scale(1)" }}
      whileTap={{ transform: reduce ? "scale(1)" : `scale(${scale.press})` }}
      transition={press}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={lightTheme ? "sun" : "moon"}
          style={{ display: "inline-flex" }}
          initial={{
            opacity: 0,
            scale: reduce ? 1 : scale.icon,
            rotate: reduce ? 0 : -rotate.icon,
            filter: blur.icon,
          }}
          animate={{
            opacity: 1,
            scale: 1,
            rotate: 0,
            filter: "blur(0px)",
            transition: spin,
          }}
          exit={{
            opacity: 0,
            scale: reduce ? 1 : scale.icon,
            rotate: reduce ? 0 : rotate.icon,
            filter: blur.icon,
            transition: spin,
          }}
        >
          {lightTheme ? sunIcon : moonIcon}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}

const CELEBRATION_DOTS = Array.from({ length: 14 }, (_, idx) => {
  const angle = (idx / 14) * Math.PI * 2;
  const radius = idx % 2 === 0 ? 52 : 36;
  const tones = ["#61e4be", "#5ab2f6", "#f5d47c"];
  return {
    id: idx,
    dx: Math.round(Math.cos(angle) * radius),
    dy: Math.round(Math.sin(angle) * radius),
    color: tones[idx % tones.length],
    size: idx % 3 === 0 ? 5 : 3.5,
  };
});

/** Celebratory Curve particle burst on milestone completion (catalog.md -> Particles). */
export function CelebrationParticles({ active = true }: { active?: boolean }) {
  const reduce = useShouldReduceMotion();
  if (!active || reduce) return null;

  return (
    <span className="aui-particles" aria-hidden="true">
      {CELEBRATION_DOTS.map((dot, idx) => (
        <motion.span
          key={dot.id}
          className="aui-particle-dot"
          style={{
            width: dot.size,
            height: dot.size,
            background: dot.color,
          }}
          initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
          animate={{
            opacity: [0, 1, 0],
            x: dot.dx,
            y: dot.dy,
            scale: [0.4, 1.15, 0.3],
          }}
          transition={{
            duration: 0.85,
            delay: idx * 0.015,
            ease: ease.out,
          }}
        />
      ))}
    </span>
  );
}

/** Field validation shake hook (references/interactions/field-error.md). */
export function useShake<T extends HTMLElement>() {
  const [scope, animate] = useAnimate<T>();
  const reduce = useShouldReduceMotion();
  const timing = useTempoTransition(transition.shake);

  const shake = React.useCallback(() => {
    if (reduce || !scope.current) return;
    const s = shift.shake;
    void animate(
      scope.current,
      { x: [0, -s, s, -0.66 * s, 0.66 * s, -0.33 * s, 0.33 * s, 0] },
      timing,
    );
  }, [reduce, animate, scope, timing]);

  return [scope, shake] as const;
}

export { AnimatePresence, motion };
