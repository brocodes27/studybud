/** A generated diagram or studio is declarative data, never HTML, JavaScript, or executable SVG. */
export type SceneTone = "mint" | "blue" | "purple" | "amber" | "rose" | "neutral";

export interface SceneNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  shape: "card" | "ellipse";
  label: string;
  detail?: string;
  tone: SceneTone;
}

export interface CodeLabStudio {
  kind: "code-lab";
  filename: string;
  language: string;
  code: string[];
  visualType: "array" | "pipeline" | "stack" | "table";
  presets?: { label: string; stepIndex: number; note?: string }[];
  steps: {
    line: number;
    status: string;
    variables: { name: string; value: string; changed?: boolean }[];
    items?: {
      label: string;
      value?: number;
      sublabel?: string;
      state: "idle" | "active" | "compare" | "done" | "dim" | "accent";
      badge?: string;
    }[];
    inspector?: {
      title: string;
      input?: string;
      output: string;
      metrics?: { label: string; value: string }[];
    };
  }[];
}

export interface SimulationStudio {
  kind: "simulation";
  domain: "graph" | "meters";
  xLabel: string;
  yLabel: string;
  xRange: [number, number];
  yRange: [number, number];
  sliders: {
    id: string;
    label: string;
    min: number;
    max: number;
    step: number;
    value: number;
    unit?: string;
  }[];
  curves: {
    label: string;
    expr: string;
    tone: SceneTone;
    dashed?: boolean;
    fill?: boolean;
  }[];
  tangentAt?: { curveIndex: number; xVar: string; dxVar?: string };
  showIntersection?: boolean;
  readouts: {
    label: string;
    formula: string;
    expr: string;
    unit?: string;
  }[];
}

export interface AnatomyStudio {
  kind: "anatomy";
  variant: "layers" | "matrix" | "exchange" | "rings";
  subtitle?: string;
  parts?: {
    id: string;
    label: string;
    tag?: string;
    metric?: number;
    metricLabel?: string;
    detail: string;
    tone: SceneTone;
    specs?: { key: string; value: string }[];
  }[];
  matrix?: {
    rowLabels: string[];
    colLabels: string[];
    values: number[][];
    unit?: string;
    highlightRow?: number;
    explanation?: string;
  };
  exchange?: {
    actors: { id: string; label: string; role?: string; tone: SceneTone }[];
    messages: {
      from: string;
      to: string;
      label: string;
      payload?: string;
      detail: string;
      tone?: SceneTone;
    }[];
  };
}

export interface TimelineStudio {
  kind: "timeline";
  spanLabel: string;
  events: {
    marker: string;
    title: string;
    tagline: string;
    detail: string;
    tone: SceneTone;
    metrics?: { label: string; value: string; pct?: number }[];
  }[];
}

export interface NotebookStudio {
  kind: "notebook";
  kicker: string;
  entries: {
    heading: string;
    subhead?: string;
    example?: string;
    translation?: string;
    callout?: string;
    badge?: string;
  }[];
  practice?: {
    prompt: string;
    pairs: { left: string; right: string }[];
  };
}

export interface GuitarStudio {
  kind: "guitar";
  tuning: number[];
  startFret?: number;
  chords: { label: string; frets: number[] }[];
}

export interface WorkbenchStudio {
  kind: "workbench";
  controls: (SimulationStudio["sliders"][number] & {
    input: "number" | "range";
  })[];
  actions: { label: string; update: Record<string, string> }[];
  outputs: { label: string; expr: string; unit?: string }[];
}

export interface MotionFrame {
  at: number;
  x: number;
  y: number;
  opacity: number;
}

export type MotionLayer = {
  tone: SceneTone;
  x: number;
  y: number;
  opacity: number;
  frames: MotionFrame[];
} & (
  | { shape: "circle"; radius: number; label?: string; sublabel?: string }
  | { shape: "rect"; width: number; height: number; label?: string; sublabel?: string }
  | { shape: "path"; path: string }
  | { shape: "text"; label: string; size: number }
);

export interface MotionStudio {
  kind: "motion";
  layers: MotionLayer[];
  assetQuery?: string;
  assetId?: string;
  assetArea?: { x: number; y: number; width: number; height: number };
}

export type CustomStudio =
  | CodeLabStudio
  | SimulationStudio
  | AnatomyStudio
  | TimelineStudio
  | NotebookStudio
  | GuitarStudio
  | WorkbenchStudio
  | MotionStudio;

export interface CustomScene {
  caption: string;
  studio?: CustomStudio;
  nodes: SceneNode[];
  links: { from: string; to: string; label?: string }[];
}

const VALID_TONES = new Set<SceneTone>([
  "mint",
  "blue",
  "purple",
  "amber",
  "rose",
  "neutral",
]);

const SAFE_MATH_FUNCS = new Set([
  "sin",
  "cos",
  "tan",
  "abs",
  "sqrt",
  "exp",
  "ln",
  "log",
  "min",
  "max",
  "floor",
  "ceil",
  "round",
]);

const record = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v))
    throw new Error("Invalid diagram object");
  return v as Record<string, unknown>;
};

const text = (v: unknown, limit: number, label = "diagram text") => {
  if (typeof v !== "string" || !v.trim() || v.length > limit)
    throw new Error(`Invalid ${label} (expected string <= ${limit} chars)`);
  return v.trim();
};

const optionalText = (v: unknown, limit: number, label = "diagram text") => {
  if (v === undefined || v === null || v === "") return undefined;
  return text(v, limit, label);
};

const scalarText = (
  v: unknown,
  limit: number,
  label: string,
  truncateDisplay = false,
): string => {
  let raw = "";
  if (typeof v === "string") {
    raw = v.trim();
  } else if (typeof v === "number" && Number.isFinite(v)) {
    raw = String(v);
  } else if (typeof v === "boolean") {
    raw = String(v);
  } else if (v && typeof v === "object") {
    raw = JSON.stringify(v, null, 2);
  }
  if (!raw) throw new Error(`Invalid ${label} (empty)`);
  if (raw.length > limit) {
    if (truncateDisplay) return raw.slice(0, limit);
    throw new Error(`Invalid ${label} (exceeds ${limit} chars)`);
  }
  return raw;
};

const optionalScalarText = (
  v: unknown,
  limit: number,
  label: string,
  truncateDisplay = false,
): string | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  return scalarText(v, limit, label, truncateDisplay);
};

const numeric = (
  v: unknown,
  min: number,
  max: number,
  label?: string,
) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) {
    throw new Error(
      label
        ? `Invalid ${label} (expected ${min}..${max}, got ${JSON.stringify(v)})`
        : "Invalid diagram coordinates",
    );
  }
  return v;
};

const intInRange = (
  v: unknown,
  min: number,
  max: number,
  label: string,
) => {
  const n = numeric(v, min, max, label);
  if (!Number.isInteger(n))
    throw new Error(`Invalid ${label} (expected integer)`);
  return n;
};

const parseTone = (v: unknown, fallback?: SceneTone): SceneTone => {
  if ((v === undefined || v === null || v === "") && fallback) return fallback;
  if (typeof v !== "string" || !VALID_TONES.has(v as SceneTone))
    throw new Error("Invalid diagram tone");
  return v as SceneTone;
};

const parseId = (v: unknown, limit = 40) => {
  const s = text(v, limit, "studio identifier");
  if (!/^[a-zA-Z0-9_-]+$/.test(s)) throw new Error("Invalid studio identifier");
  return s;
};

export function validateSafeMathExpr(
  rawExpr: unknown,
  allowedVars: Set<string>,
): string {
  const expr = text(rawExpr, 140, "simulation expression");
  if (!/^[0-9a-zA-Z_+\-*/^().,\s]+$/.test(expr)) {
    throw new Error("Unsupported math operator or character");
  }
  let depth = 0;
  for (const ch of expr) {
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth < 0) throw new Error("Unbalanced math parentheses");
    }
  }
  if (depth !== 0) throw new Error("Unbalanced math parentheses");

  // Strip valid numeric/scientific literals before scanning identifiers so 1e-4 or 2e3 don't misparse.
  const stripped = expr.replace(/\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/g, " ");
  const ids = stripped.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
  for (const ident of ids) {
    if (
      !allowedVars.has(ident) &&
      ident !== "pi" &&
      ident !== "e" &&
      !SAFE_MATH_FUNCS.has(ident)
    ) {
      throw new Error(`Unknown math symbol: ${ident}`);
    }
  }
  return expr;
}

function parseCodeLabStudio(s: Record<string, unknown>): CodeLabStudio {
  const filename = text(s.filename, 80, "code-lab filename");
  const language = text(s.language, 40, "code-lab language");
  if (!Array.isArray(s.code) || s.code.length < 2 || s.code.length > 30) {
    throw new Error("Code studio requires 2–30 code lines");
  }
  const code = s.code.map((line, i) => {
    if (typeof line !== "string" || line.length > 200)
      throw new Error(`Invalid code-lab line ${i + 1}`);
    return line;
  });
  const visualType = s.visualType;
  if (
    visualType !== "array" &&
    visualType !== "pipeline" &&
    visualType !== "stack" &&
    visualType !== "table"
  ) {
    throw new Error("Invalid code studio visual type");
  }
  if (!Array.isArray(s.steps) || s.steps.length < 1 || s.steps.length > 16) {
    throw new Error("Code studio requires 1–16 steps");
  }
  const validStates = new Set([
    "idle",
    "active",
    "compare",
    "done",
    "dim",
    "accent",
  ]);
  const steps = s.steps.map((rawStep, idx) => {
    const st = record(rawStep);
    const line = intInRange(st.line, 1, code.length, `code-lab step[${idx}].line`);
    const status = scalarText(st.status, 180, `code-lab step[${idx}].status`, true);
    const rawVars = st.variables === undefined || st.variables === null ? [] : st.variables;
    if (!Array.isArray(rawVars) || rawVars.length > 10) {
      throw new Error(`Invalid code-lab step[${idx}].variables`);
    }
    const variables = rawVars.map((v, vIdx) => {
      const vr = record(v);
      return {
        name: scalarText(vr.name, 40, `code-lab variable[${vIdx}].name`),
        value: scalarText(vr.value, 100, `code-lab variable[${vIdx}].value`, true),
        ...(typeof vr.changed === "boolean" ? { changed: vr.changed } : {}),
      };
    });
    let items: CodeLabStudio["steps"][number]["items"];
    if (st.items !== undefined && st.items !== null) {
      if (!Array.isArray(st.items) || st.items.length > 14) {
        throw new Error(`Invalid code-lab step[${idx}].items`);
      }
      items = st.items.map((it, iIdx) => {
        const ir = record(it);
        const state =
          ir.state === undefined || ir.state === null
            ? "idle"
            : ir.state;
        if (typeof state !== "string" || !validStates.has(state)) {
          throw new Error(`Invalid code-lab item[${iIdx}].state`);
        }
        const rawSub = optionalScalarText(
          ir.sublabel,
          100,
          `code-lab item[${iIdx}].sublabel`,
          true,
        );
        const numericValue =
          typeof ir.value === "number"
            ? numeric(ir.value, -1e9, 1e9, `code-lab item[${iIdx}].value`)
            : undefined;
        const promotedSub =
          !rawSub && typeof ir.value !== "number"
            ? optionalScalarText(
                ir.value,
                100,
                `code-lab item[${iIdx}].value`,
                true,
              )
            : undefined;
        const sublabel = rawSub || promotedSub;
        const badge = optionalScalarText(
          ir.badge,
          32,
          `code-lab item[${iIdx}].badge`,
          true,
        );
        return {
          label: scalarText(ir.label, 80, `code-lab item[${iIdx}].label`, true),
          state: state as NonNullable<
            CodeLabStudio["steps"][number]["items"]
          >[number]["state"],
          ...(numericValue !== undefined ? { value: numericValue } : {}),
          ...(sublabel ? { sublabel } : {}),
          ...(badge ? { badge } : {}),
        };
      });
    }
    let inspector: CodeLabStudio["steps"][number]["inspector"];
    if (st.inspector !== undefined && st.inspector !== null) {
      const ins = record(st.inspector);
      let metrics: { label: string; value: string }[] | undefined;
      if (ins.metrics !== undefined && ins.metrics !== null) {
        if (!Array.isArray(ins.metrics) || ins.metrics.length > 6)
          throw new Error("Invalid code-lab inspector metrics");
        metrics = ins.metrics.map((m, mIdx) => {
          const mr = record(m);
          return {
            label: scalarText(mr.label, 40, `inspector.metrics[${mIdx}].label`, true),
            value: scalarText(mr.value, 60, `inspector.metrics[${mIdx}].value`, true),
          };
        });
      }
      const input = optionalScalarText(
        ins.input,
        800,
        "code-lab inspector.input",
        true,
      );
      inspector = {
        title: scalarText(ins.title, 80, "code-lab inspector.title", true),
        ...(input ? { input } : {}),
        output: scalarText(
          ins.output,
          800,
          "code-lab inspector.output",
          true,
        ),
        ...(metrics ? { metrics } : {}),
      };
    }
    return {
      line,
      status,
      variables,
      ...(items ? { items } : {}),
      ...(inspector ? { inspector } : {}),
    };
  });

  let presets: CodeLabStudio["presets"];
  if (s.presets !== undefined && s.presets !== null) {
    if (!Array.isArray(s.presets) || s.presets.length > 6) {
      throw new Error("Invalid code studio presets");
    }
    presets = s.presets.map((p, pIdx) => {
      const pr = record(p);
      const rawStepIndex = intInRange(
        pr.stepIndex,
        0,
        steps.length,
        `code-lab preset[${pIdx}].stepIndex`,
      );
      const stepIndex =
        rawStepIndex === steps.length ? steps.length - 1 : rawStepIndex;
      const note = optionalScalarText(
        pr.note,
        160,
        `code-lab preset[${pIdx}].note`,
        true,
      );
      return {
        label: scalarText(pr.label, 60, `code-lab preset[${pIdx}].label`, true),
        stepIndex,
        ...(note ? { note } : {}),
      };
    });
  }

  return {
    kind: "code-lab",
    filename,
    language,
    code,
    visualType,
    ...(presets ? { presets } : {}),
    steps,
  };
}

function parseSimulationStudio(s: Record<string, unknown>): SimulationStudio {
  const domain = s.domain;
  if (domain !== "graph" && domain !== "meters") {
    throw new Error("Invalid simulation domain");
  }
  const xLabel = text(s.xLabel, 60, "simulation xLabel");
  const yLabel = text(s.yLabel, 60, "simulation yLabel");
  if (!Array.isArray(s.xRange) || s.xRange.length !== 2)
    throw new Error("Invalid simulation xRange");
  if (!Array.isArray(s.yRange) || s.yRange.length !== 2)
    throw new Error("Invalid simulation yRange");
  const xMin = numeric(s.xRange[0], -1e6, 1e6, "simulation xRange[0]");
  const xMax = numeric(s.xRange[1], -1e6, 1e6, "simulation xRange[1]");
  const yMin = numeric(s.yRange[0], -1e6, 1e6, "simulation yRange[0]");
  const yMax = numeric(s.yRange[1], -1e6, 1e6, "simulation yRange[1]");
  if (xMin >= xMax || yMin >= yMax)
    throw new Error("Simulation range min must be below max");

  if (
    !Array.isArray(s.sliders) ||
    s.sliders.length < 1 ||
    s.sliders.length > 4
  ) {
    throw new Error("Simulation requires 1–4 sliders");
  }
  const allowedVars = new Set<string>(["x"]);
  const seenSliderIds = new Set<string>();
  const sliders = s.sliders.map((sl, slIdx) => {
    const r = record(sl);
    const id = text(r.id, 20, `simulation slider[${slIdx}].id`);
    if (
      !/^[a-zA-Z][a-zA-Z0-9_]{0,19}$/.test(id) ||
      id === "x" ||
      seenSliderIds.has(id) ||
      SAFE_MATH_FUNCS.has(id)
    ) {
      throw new Error(`Invalid simulation slider[${slIdx}].id`);
    }
    seenSliderIds.add(id);
    allowedVars.add(id);
    const min = numeric(r.min, -1e6, 1e6, `slider[${slIdx}].min`);
    const max = numeric(r.max, -1e6, 1e6, `slider[${slIdx}].max`);
    if (min >= max) throw new Error(`Slider[${slIdx}] min must be less than max`);
    const step = numeric(r.step, 1e-6, max - min, `slider[${slIdx}].step`);
    const rawVal = numeric(r.value, -1e6, 1e6, `slider[${slIdx}].value`);
    const value = Math.max(min, Math.min(max, rawVal));
    const unit = optionalText(r.unit, 20, `slider[${slIdx}].unit`);
    return {
      id,
      label: text(r.label, 60, `slider[${slIdx}].label`),
      min,
      max,
      step,
      value,
      ...(unit ? { unit } : {}),
    };
  });

  if (!Array.isArray(s.curves) || s.curves.length < 1 || s.curves.length > 4) {
    throw new Error("Simulation requires 1–4 curves");
  }
  const curves = s.curves.map((cv, cIdx) => {
    const r = record(cv);
    return {
      label: text(r.label, 60, `curve[${cIdx}].label`),
      expr: validateSafeMathExpr(r.expr, allowedVars),
      tone: parseTone(r.tone, "mint"),
      ...(typeof r.dashed === "boolean" ? { dashed: r.dashed } : {}),
      ...(typeof r.fill === "boolean" ? { fill: r.fill } : {}),
    };
  });

  let tangentAt: SimulationStudio["tangentAt"];
  if (s.tangentAt !== undefined && s.tangentAt !== null) {
    const t = record(s.tangentAt);
    const curveIndex = intInRange(
      t.curveIndex,
      0,
      curves.length - 1,
      "simulation tangentAt.curveIndex",
    );
    const xVar = text(t.xVar, 20, "simulation tangentAt.xVar");
    if (!allowedVars.has(xVar)) throw new Error("Invalid tangent xVar");
    let dxVar: string | undefined;
    if (t.dxVar !== undefined && t.dxVar !== null && t.dxVar !== "") {
      dxVar = text(t.dxVar, 20, "simulation tangentAt.dxVar");
      if (!allowedVars.has(dxVar)) throw new Error("Invalid tangent dxVar");
    }
    tangentAt = { curveIndex, xVar, ...(dxVar ? { dxVar } : {}) };
  }

  if (
    !Array.isArray(s.readouts) ||
    s.readouts.length < 1 ||
    s.readouts.length > 6
  ) {
    throw new Error("Simulation requires 1–6 readouts");
  }
  const readouts = s.readouts.map((rd, rIdx) => {
    const r = record(rd);
    const unit = optionalText(r.unit, 20, `readout[${rIdx}].unit`);
    return {
      label: text(r.label, 60, `readout[${rIdx}].label`),
      formula: text(r.formula, 100, `readout[${rIdx}].formula`),
      expr: validateSafeMathExpr(r.expr, allowedVars),
      ...(unit ? { unit } : {}),
    };
  });

  return {
    kind: "simulation",
    domain,
    xLabel,
    yLabel,
    xRange: [xMin, xMax],
    yRange: [yMin, yMax],
    sliders,
    curves,
    ...(tangentAt ? { tangentAt } : {}),
    ...(typeof s.showIntersection === "boolean"
      ? { showIntersection: s.showIntersection }
      : {}),
    readouts,
  };
}

function parseAnatomyStudio(s: Record<string, unknown>): AnatomyStudio {
  const variant = s.variant;
  if (
    variant !== "layers" &&
    variant !== "matrix" &&
    variant !== "exchange" &&
    variant !== "rings"
  ) {
    throw new Error("Invalid anatomy variant");
  }
  const subtitle = optionalText(s.subtitle, 180, "anatomy subtitle");

  if (variant === "layers" || variant === "rings") {
    if (!Array.isArray(s.parts) || s.parts.length < 2 || s.parts.length > 8) {
      throw new Error(`Anatomy ${variant} requires 2–8 parts`);
    }
    const ids = new Set<string>();
    const parts = s.parts.map((pt, pIdx) => {
      const r = record(pt);
      const id = parseId(r.id);
      if (ids.has(id)) throw new Error("Duplicate anatomy part id");
      ids.add(id);
      const tag = optionalScalarText(r.tag, 40, `anatomy part[${pIdx}].tag`, true);
      const metricLabel = optionalScalarText(
        r.metricLabel,
        60,
        `anatomy part[${pIdx}].metricLabel`,
        true,
      );
      let specs: { key: string; value: string }[] | undefined;
      if (r.specs !== undefined && r.specs !== null) {
        if (!Array.isArray(r.specs) || r.specs.length > 4)
          throw new Error("Invalid anatomy part specs");
        specs = r.specs.map((sp, spIdx) => {
          const sr = record(sp);
          return {
            key: scalarText(sr.key, 40, `anatomy spec[${spIdx}].key`, true),
            value: scalarText(sr.value, 100, `anatomy spec[${spIdx}].value`, true),
          };
        });
      }
      return {
        id,
        label: scalarText(r.label, 80, `anatomy part[${pIdx}].label`, true),
        detail: scalarText(r.detail, 500, `anatomy part[${pIdx}].detail`, true),
        tone: parseTone(r.tone, "mint"),
        ...(tag ? { tag } : {}),
        ...(r.metric !== undefined && r.metric !== null
          ? { metric: numeric(r.metric, 0, 100, `anatomy part[${pIdx}].metric`) }
          : {}),
        ...(metricLabel ? { metricLabel } : {}),
        ...(specs ? { specs } : {}),
      };
    });
    return {
      kind: "anatomy",
      variant,
      ...(subtitle ? { subtitle } : {}),
      parts,
    };
  }

  if (variant === "matrix") {
    const m = record(s.matrix);
    if (
      !Array.isArray(m.rowLabels) ||
      m.rowLabels.length < 2 ||
      m.rowLabels.length > 8 ||
      !Array.isArray(m.colLabels) ||
      m.colLabels.length < 2 ||
      m.colLabels.length > 8
    ) {
      throw new Error("Anatomy matrix requires 2–8 row and column labels");
    }
    const rowLabels = m.rowLabels.map((l, idx) =>
      scalarText(l, 40, `matrix.rowLabels[${idx}]`, true),
    );
    const colLabels = m.colLabels.map((l, idx) =>
      scalarText(l, 40, `matrix.colLabels[${idx}]`, true),
    );
    if (!Array.isArray(m.values) || m.values.length !== rowLabels.length) {
      throw new Error("Matrix row count mismatch");
    }
    const values = m.values.map((row, rIdx) => {
      if (!Array.isArray(row) || row.length !== colLabels.length) {
        throw new Error("Matrix column count mismatch");
      }
      return row.map((cell, cIdx) =>
        numeric(cell, -1e6, 1e6, `matrix.values[${rIdx}][${cIdx}]`),
      );
    });
    const unit = optionalText(m.unit, 24, "matrix.unit");
    const explanation = optionalText(m.explanation, 400, "matrix.explanation");
    let highlightRow: number | undefined;
    if (m.highlightRow !== undefined && m.highlightRow !== null) {
      const rawHighlight = intInRange(
        m.highlightRow,
        0,
        rowLabels.length,
        "matrix.highlightRow",
      );
      highlightRow =
        rawHighlight === rowLabels.length ? rowLabels.length - 1 : rawHighlight;
    }
    return {
      kind: "anatomy",
      variant: "matrix",
      ...(subtitle ? { subtitle } : {}),
      matrix: {
        rowLabels,
        colLabels,
        values,
        ...(unit ? { unit } : {}),
        ...(highlightRow !== undefined ? { highlightRow } : {}),
        ...(explanation ? { explanation } : {}),
      },
    };
  }

  const ex = record(s.exchange);
  if (
    !Array.isArray(ex.actors) ||
    ex.actors.length < 2 ||
    ex.actors.length > 5
  ) {
    throw new Error("Exchange studio requires 2–5 actors");
  }
  const actorIds = new Set<string>();
  const actors = ex.actors.map((a, aIdx) => {
    const ar = record(a);
    const id = parseId(ar.id);
    if (actorIds.has(id)) throw new Error("Duplicate exchange actor id");
    actorIds.add(id);
    const role = optionalScalarText(ar.role, 60, `exchange actor[${aIdx}].role`, true);
    return {
      id,
      label: scalarText(ar.label, 50, `exchange actor[${aIdx}].label`, true),
      ...(role ? { role } : {}),
      tone: parseTone(ar.tone, "mint"),
    };
  });
  if (
    !Array.isArray(ex.messages) ||
    ex.messages.length < 2 ||
    ex.messages.length > 10
  ) {
    throw new Error("Exchange studio requires 2–10 messages");
  }
  const messages = ex.messages.map((msg, mIdx) => {
    const mr = record(msg);
    const from = parseId(mr.from);
    const to = parseId(mr.to);
    if (!actorIds.has(from) || !actorIds.has(to)) {
      throw new Error("Exchange message references unknown actor");
    }
    const payload = optionalScalarText(
      mr.payload,
      500,
      `exchange message[${mIdx}].payload`,
      true,
    );
    return {
      from,
      to,
      label: scalarText(mr.label, 80, `exchange message[${mIdx}].label`, true),
      ...(payload ? { payload } : {}),
      detail: scalarText(mr.detail, 400, `exchange message[${mIdx}].detail`, true),
      ...(mr.tone !== undefined && mr.tone !== null
        ? { tone: parseTone(mr.tone, "mint") }
        : {}),
    };
  });
  return {
    kind: "anatomy",
    variant: "exchange",
    ...(subtitle ? { subtitle } : {}),
    exchange: { actors, messages },
  };
}

function parseTimelineStudio(s: Record<string, unknown>): TimelineStudio {
  const spanLabel = text(s.spanLabel, 80, "timeline spanLabel");
  if (
    !Array.isArray(s.events) ||
    s.events.length < 2 ||
    s.events.length > 10
  ) {
    throw new Error("Timeline studio requires 2–10 events");
  }
  const events = s.events.map((ev, evIdx) => {
    const er = record(ev);
    let metrics:
      | { label: string; value: string; pct?: number }[]
      | undefined;
    if (er.metrics !== undefined && er.metrics !== null) {
      if (!Array.isArray(er.metrics) || er.metrics.length > 4)
        throw new Error("Invalid timeline event metrics");
      metrics = er.metrics.map((m, mIdx) => {
        const mr = record(m);
        return {
          label: scalarText(mr.label, 40, `timeline metrics[${mIdx}].label`, true),
          value: scalarText(mr.value, 50, `timeline metrics[${mIdx}].value`, true),
          ...(mr.pct !== undefined && mr.pct !== null
            ? { pct: numeric(mr.pct, 0, 100, `timeline metrics[${mIdx}].pct`) }
            : {}),
        };
      });
    }
    return {
      marker: scalarText(er.marker, 40, `timeline events[${evIdx}].marker`, true),
      title: scalarText(er.title, 90, `timeline events[${evIdx}].title`, true),
      tagline: scalarText(er.tagline, 140, `timeline events[${evIdx}].tagline`, true),
      detail: scalarText(er.detail, 500, `timeline events[${evIdx}].detail`, true),
      tone: parseTone(er.tone, "mint"),
      ...(metrics ? { metrics } : {}),
    };
  });
  return { kind: "timeline", spanLabel, events };
}

function parseNotebookStudio(s: Record<string, unknown>): NotebookStudio {
  const kicker = text(s.kicker, 40, "notebook kicker");
  if (
    !Array.isArray(s.entries) ||
    s.entries.length < 1 ||
    s.entries.length > 8
  ) {
    throw new Error("Notebook studio requires 1–8 entries");
  }
  const entries = s.entries.map((en, enIdx) => {
    const er = record(en);
    const subhead = optionalScalarText(er.subhead, 140, `notebook[${enIdx}].subhead`, true);
    const example = optionalScalarText(er.example, 260, `notebook[${enIdx}].example`, true);
    const translation = optionalScalarText(
      er.translation,
      200,
      `notebook[${enIdx}].translation`,
      true,
    );
    const callout = optionalScalarText(er.callout, 400, `notebook[${enIdx}].callout`, true);
    const badge = optionalScalarText(er.badge, 40, `notebook[${enIdx}].badge`, true);
    return {
      heading: scalarText(er.heading, 90, `notebook[${enIdx}].heading`, true),
      ...(subhead ? { subhead } : {}),
      ...(example ? { example } : {}),
      ...(translation ? { translation } : {}),
      ...(callout ? { callout } : {}),
      ...(badge ? { badge } : {}),
    };
  });
  let practice: NotebookStudio["practice"];
  if (s.practice !== undefined && s.practice !== null) {
    const pr = record(s.practice);
    if (!Array.isArray(pr.pairs) || pr.pairs.length < 2 || pr.pairs.length > 6) {
      throw new Error("Notebook practice requires 2–6 pairs");
    }
    practice = {
      prompt: text(pr.prompt, 160, "notebook practice.prompt"),
      pairs: pr.pairs.map((p, pIdx) => {
        const pair = record(p);
        return {
          left: scalarText(pair.left, 100, `notebook pairs[${pIdx}].left`, true),
          right: scalarText(pair.right, 120, `notebook pairs[${pIdx}].right`, true),
        };
      }),
    };
  }
  return {
    kind: "notebook",
    kicker,
    entries,
    ...(practice ? { practice } : {}),
  };
}

function parseGuitarStudio(s: Record<string, unknown>): GuitarStudio {
  const six = (value: unknown, min: number, max: number, label: string) => {
    if (!Array.isArray(value) || value.length !== 6)
      throw new Error(`Guitar requires six ${label} entries, low string to high`);
    return value.map((entry) => intInRange(entry, min, max, label));
  };
  if (!Array.isArray(s.chords) || s.chords.length > 8)
    throw new Error("Use up to eight guitar chord shapes");
  return {
    kind: "guitar",
    tuning: six(s.tuning, 24, 84, "tuning"),
    startFret: s.startFret === undefined ? 0 : intInRange(s.startFret, 0, 18, "start fret"),
    chords: s.chords.map((entry) => {
      const chord = record(entry);
      const frets = six(chord.frets, -1, 24, "fret");
      if (frets.every((fret) => fret === -1))
        throw new Error("A chord needs a sounding string");
      return { label: text(chord.label, 32, "chord label"), frets };
    }),
  };
}

function parseWorkbenchStudio(s: Record<string, unknown>): WorkbenchStudio {
  if (!Array.isArray(s.controls) || s.controls.length < 1 || s.controls.length > 6)
    throw new Error("Workbench requires 1–6 controls");
  const ids = new Set<string>();
  const controls: WorkbenchStudio["controls"] = s.controls.map((entry) => {
    const control = record(entry);
    const id = text(control.id, 20, "control identifier");
    if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(id) || ids.has(id) ||
        ["pi", "e", "constructor", "prototype"].includes(id) || SAFE_MATH_FUNCS.has(id))
      throw new Error("Invalid or duplicate workbench control identifier");
    ids.add(id);
    const input = control.input;
    if (input !== "number" && input !== "range") throw new Error("Invalid control input");
    const min = numeric(control.min, -1e9, 1e9, "control minimum");
    const max = numeric(control.max, min, 1e9, "control maximum");
    return {
      id, input, min, max,
      label: text(control.label, 60, "control label"),
      step: numeric(control.step, 1e-6, max - min, "control step"),
      value: numeric(control.value, min, max, "control starting value"),
      unit: optionalText(control.unit, 24, "control unit"),
    };
  });
  if (!Array.isArray(s.actions) || s.actions.length > 8)
    throw new Error("Use up to eight workbench actions");
  const actions = s.actions.map((entry) => {
    const action = record(entry);
    const assignments = Object.entries(record(action.update));
    if (!assignments.length || assignments.some(([id]) => !ids.has(id)))
      throw new Error("Actions must update declared controls");
    return {
      label: text(action.label, 40, "action label"),
      update: Object.fromEntries(assignments.map(([id, expr]) => [id, validateSafeMathExpr(expr, ids)])),
    };
  });
  if (!Array.isArray(s.outputs) || s.outputs.length < 1 || s.outputs.length > 6)
    throw new Error("Workbench requires 1–6 outputs");
  const outputs = s.outputs.map((entry) => {
    const output = record(entry);
    return {
      label: text(output.label, 60, "output label"),
      expr: validateSafeMathExpr(output.expr, ids),
      unit: optionalText(output.unit, 24, "output unit"),
    };
  });
  return { kind: "workbench", controls, actions, outputs };
}

function parseMotionStudio(s: Record<string, unknown>): MotionStudio {
  if (!Array.isArray(s.layers) || !s.layers.length || s.layers.length > 30)
    throw new Error("A motion scene needs 1–30 drawing layers");
  const position = (p: Record<string, unknown>) => ({
    x: numeric(p.x, -960, 1920, "layer x"),
    y: numeric(p.y, -540, 1080, "layer y"),
    opacity: p.opacity === undefined ? 1 : numeric(p.opacity, 0, 1, "layer opacity"),
  });
  const layers: MotionLayer[] = s.layers.map((raw) => {
    const layer = record(raw);
    const rawFrames = layer.frames ?? [];
    if (!Array.isArray(rawFrames) || rawFrames.length > 8)
      throw new Error("Use at most eight motion keyframes per layer");
    let prior = 0;
    const frames = rawFrames.map((entry) => {
      const frame = record(entry);
      const at = numeric(frame.at, 0, 1, "motion keyframe time");
      if (at <= prior) throw new Error("Motion keyframes must strictly increase");
      prior = at;
      return { at, ...position(frame) };
    });
    const base = { tone: parseTone(layer.tone), ...position(layer), frames };
    switch (layer.shape) {
      case "circle": {
        const label = optionalText(layer.label, 60, "shape label");
        const sublabel = optionalText(layer.sublabel, 60, "shape sublabel");
        return {
          ...base,
          shape: "circle",
          radius: numeric(layer.radius, 1, 540, "radius"),
          ...(label ? { label } : {}),
          ...(sublabel ? { sublabel } : {}),
        };
      }
      case "rect": {
        const label = optionalText(layer.label, 60, "shape label");
        const sublabel = optionalText(layer.sublabel, 60, "shape sublabel");
        return {
          ...base,
          shape: "rect",
          width: numeric(layer.width, 1, 960, "width"),
          height: numeric(layer.height, 1, 540, "height"),
          ...(label ? { label } : {}),
          ...(sublabel ? { sublabel } : {}),
        };
      }
      case "path": {
        const path = text(layer.path, 1000, "drawing path");
        if (!/^[Mm][MmLlHhVvCcSsQqTtAaZz0-9.,+\s-]*$/.test(path))
          throw new Error("Unsupported drawing path");
        return { ...base, shape: "path", path };
      }
      case "text":
        return { ...base, shape: "text", label: text(layer.label, 80, "drawing label"), size: numeric(layer.size, 16, 72, "text size") };
      default:
        throw new Error("Invalid motion layer shape");
    }
  });
  if (!layers.some((layer) => layer.frames.some(({ x, y, opacity }) =>
    x !== layer.x || y !== layer.y || opacity !== layer.opacity
  ))) throw new Error("A motion scene needs at least one visibly animated layer");
  const assetQuery = optionalText(s.assetQuery, 120, "reference image search");
  const assetId = optionalText(s.assetId, 16, "reference image ID");
  if (assetId && !/^ref-[1-2]-[1-3]$/.test(assetId)) throw new Error("Invalid reference image ID");
  let assetArea: MotionStudio["assetArea"];
  if ((assetQuery || assetId) && s.assetArea !== undefined) {
    const area = record(s.assetArea);
    const x = numeric(area.x, 0, 840, "reference x");
    const y = numeric(area.y, 0, 460, "reference y");
    assetArea = {
      x, y,
      width: numeric(area.width, 120, Math.min(420, 960 - x), "reference width"),
      height: numeric(area.height, 80, Math.min(280, 540 - y), "reference height"),
    };
  }
  return { kind: "motion", layers, ...(assetQuery ? { assetQuery } : {}), ...(assetId ? { assetId } : {}), ...(assetArea ? { assetArea } : {}) };
}

export function parseCustomStudio(raw: unknown): CustomStudio {
  const s = record(raw);
  switch (s.kind) {
    case "code-lab":
      return parseCodeLabStudio(s);
    case "simulation":
      return parseSimulationStudio(s);
    case "anatomy":
      return parseAnatomyStudio(s);
    case "timeline":
      return parseTimelineStudio(s);
    case "notebook":
      return parseNotebookStudio(s);
    case "guitar":
      return parseGuitarStudio(s);
    case "workbench":
      return parseWorkbenchStudio(s);
    case "motion":
      return parseMotionStudio(s);
    default:
      throw new Error("Unsupported studio kind");
  }
}

export function parseCustomScene(raw: unknown): CustomScene {
  const scene = record(raw);
  const caption = text(scene.caption, 300, "scene caption");
  const studio =
    scene.studio !== undefined ? parseCustomStudio(scene.studio) : undefined;
  const hasLegacyNodes = Array.isArray(scene.nodes) && scene.nodes.length > 0;
  if (studio && !hasLegacyNodes) {
    return { caption, studio, nodes: [], links: [] };
  }
  if (
    !Array.isArray(scene.nodes) ||
    scene.nodes.length < 1 ||
    scene.nodes.length > 12
  )
    throw new Error("Use 1–12 diagram nodes");
  if (!Array.isArray(scene.links) || scene.links.length > 24)
    throw new Error("Use at most 24 diagram links");
  const ids = new Set<string>();
  const nodes: SceneNode[] = scene.nodes.map((value) => {
    const n = record(value),
      id = text(n.id, 40);
    if (!/^[a-zA-Z0-9_-]+$/.test(id) || ids.has(id))
      throw new Error("Invalid or duplicate diagram node id");
    ids.add(id);
    const width = numeric(n.width, 100, 900),
      height = numeric(n.height, 70, 450);
    const x = numeric(n.x, 0, 1000 - width),
      y = numeric(n.y, 0, 560 - height);
    if (n.shape !== "card" && n.shape !== "ellipse")
      throw new Error("Invalid diagram shape");
    const tone = parseTone(n.tone);
    return {
      id,
      x,
      y,
      width,
      height,
      shape: n.shape,
      label: text(n.label, 100),
      tone,
      ...(n.detail ? { detail: text(n.detail, 500) } : {}),
    };
  });
  const links = scene.links.map((value) => {
    const l = record(value),
      from = text(l.from, 40),
      to = text(l.to, 40);
    if (!ids.has(from) || !ids.has(to) || from === to)
      throw new Error("Invalid diagram link target");
    return { from, to, ...(l.label ? { label: text(l.label, 80) } : {}) };
  });
  return { caption, ...(studio ? { studio } : {}), nodes, links };
}
