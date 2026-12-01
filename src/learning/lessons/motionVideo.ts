import type { MotionLayer, MotionStudio, SceneTone } from "../../../supabase/functions/_shared/custom-scene";
import { locate, type Lesson, type Photo } from "../../../supabase/functions/_shared/visual-lessons";

export const MOTION_WIDTH = 960;
export const MOTION_HEIGHT = 540;

const STAGE_BG = "#101517";
const INK_PRIMARY = "#eef4f3";
const INK_MUTED = "#98a6a8";
const CARD_BACKING = "rgba(16, 22, 25, 0.90)";
const PANEL_BACKING = "rgba(18, 25, 28, 0.94)";
const SANS_FONT = '"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const MONO_FONT = '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace';

export interface ToneStyle {
  stroke: string;
  fill: string;
  glow: string;
  ink: string;
}

export const MOTION_PALETTE: Record<SceneTone, ToneStyle> = {
  mint: {
    stroke: "#61e4be",
    fill: "rgba(97, 228, 190, 0.16)",
    glow: "rgba(97, 228, 190, 0.24)",
    ink: "#61e4be",
  },
  blue: {
    stroke: "#5ab2f6",
    fill: "rgba(90, 178, 246, 0.16)",
    glow: "rgba(90, 178, 246, 0.22)",
    ink: "#7dc4fa",
  },
  purple: {
    stroke: "#42d3d8",
    fill: "rgba(66, 211, 216, 0.16)",
    glow: "rgba(66, 211, 216, 0.22)",
    ink: "#6be0e4",
  },
  amber: {
    stroke: "#f5d47c",
    fill: "rgba(245, 212, 124, 0.16)",
    glow: "rgba(245, 212, 124, 0.22)",
    ink: "#f7dc92",
  },
  rose: {
    stroke: "#e48d72",
    fill: "rgba(228, 141, 114, 0.16)",
    glow: "rgba(228, 141, 114, 0.22)",
    ink: "#eba38c",
  },
  neutral: {
    stroke: "#7e8b8e",
    fill: "rgba(30, 38, 42, 0.86)",
    glow: "rgba(126, 139, 142, 0.14)",
    ink: INK_PRIMARY,
  },
};

export type RectRole = "backdrop" | "banner" | "floor" | "panel" | "entity";

export interface TextPlacement {
  mode: "container-center" | "container-row" | "standalone";
  containerIndex: number | null;
  rowIndex: number;
  rowCount: number;
}

export interface MotionAnalysis {
  rectRoles: Map<number, RectRole>;
  textPlacements: Map<number, TextPlacement>;
  inspectables: { index: number; label: string; tone: SceneTone }[];
}

export interface DrawMotionOptions {
  highlightIndex?: number | null;
}

const paths = new WeakMap<MotionLayer, Path2D>();

export function motionPosition(layer: MotionLayer, progress: number) {
  let previous = { at: 0, x: layer.x, y: layer.y, opacity: layer.opacity };
  for (const next of layer.frames) {
    if (progress <= next.at) {
      const mix = Math.max(0, (progress - previous.at) / (next.at - previous.at));
      return {
        x: previous.x + (next.x - previous.x) * mix,
        y: previous.y + (next.y - previous.y) * mix,
        opacity: previous.opacity + (next.opacity - previous.opacity) * mix,
      };
    }
    previous = next;
  }
  return previous;
}

export function motionKeyframes(studio: MotionStudio): number[] {
  const stops = new Set<number>([0, 1]);
  for (const layer of studio.layers) {
    for (const frame of layer.frames) {
      stops.add(Number(frame.at.toFixed(2)));
    }
  }
  const sorted = [...stops].sort((a, b) => a - b);
  if (sorted.length <= 6) return sorted;
  const pruned: number[] = [0];
  for (let i = 1; i < sorted.length - 1; i++) {
    if (sorted[i] - pruned[pruned.length - 1] >= 0.14 && 1 - sorted[i] >= 0.12) {
      pruned.push(sorted[i]);
    }
  }
  pruned.push(1);
  return pruned;
}

function classifyRect(layer: Extract<MotionLayer, { shape: "rect" }>): RectRole {
  if (
    (layer.width >= 760 && layer.height >= 380) ||
    layer.width * layer.height >= MOTION_WIDTH * MOTION_HEIGHT * 0.65
  ) {
    return "backdrop";
  }
  if (layer.width >= 680 && layer.height <= 110) {
    return layer.y >= 400 ? "floor" : "banner";
  }
  if (layer.width >= 200 && layer.height >= 76) {
    return "panel";
  }
  return "entity";
}

function pointInLayer(px: number, py: number, container: MotionLayer): boolean {
  if (container.shape === "circle") {
    return Math.hypot(px - container.x, py - container.y) <= container.radius + 14;
  }
  if (container.shape === "rect") {
    const padX = 12;
    const padY = 14;
    return (
      px >= container.x - padX &&
      px <= container.x + container.width + padX &&
      py >= container.y - padY &&
      py <= container.y + container.height + padY
    );
  }
  return false;
}

/**
 * Classifies shapes and pairs text labels with enclosing containers so dark
 * schematic styling, centering, row stacking, and edge clamping stay intact.
 */
export function analyzeMotionScene(studio: MotionStudio): MotionAnalysis {
  const rectRoles = new Map<number, RectRole>();
  const textPlacements = new Map<number, TextPlacement>();
  const hostedTexts = new Map<number, number[]>();

  studio.layers.forEach((layer, index) => {
    if (layer.shape === "rect") {
      rectRoles.set(index, classifyRect(layer));
    }
  });

  studio.layers.forEach((layer, index) => {
    if (layer.shape !== "text") return;
    let hostIndex: number | null = null;
    for (let candidate = index - 1; candidate >= 0; candidate--) {
      const parent = studio.layers[candidate];
      if (parent.shape === "rect" && rectRoles.get(candidate) === "backdrop") continue;
      if (parent.shape !== "circle" && parent.shape !== "rect") continue;
      if (pointInLayer(layer.x, layer.y, parent)) {
        hostIndex = candidate;
        break;
      }
    }
    if (hostIndex !== null) {
      const list = hostedTexts.get(hostIndex) ?? [];
      list.push(index);
      hostedTexts.set(hostIndex, list);
    } else {
      textPlacements.set(index, {
        mode: "standalone",
        containerIndex: null,
        rowIndex: 0,
        rowCount: 1,
      });
    }
  });

  for (const [hostIndex, childIndices] of hostedTexts.entries()) {
    const host = studio.layers[hostIndex];
    const isRowHost =
      childIndices.length > 1 ||
      (host.shape === "rect" && (host.width >= 280 || rectRoles.get(hostIndex) === "banner"));
    childIndices.forEach((textIdx, rowIndex) => {
      textPlacements.set(textIdx, {
        mode: isRowHost ? "container-row" : "container-center",
        containerIndex: hostIndex,
        rowIndex,
        rowCount: childIndices.length,
      });
    });
  }

  const inspectables: MotionAnalysis["inspectables"] = [];
  studio.layers.forEach((layer, index) => {
    if (layer.shape === "rect") {
      const role = rectRoles.get(index);
      if (role === "backdrop") return;
      const children = hostedTexts.get(index) ?? [];
      const firstText = children.length ? studio.layers[children[0]] : null;
      const label = firstText?.shape === "text" ? firstText.label : role === "floor" ? "Ground plane" : role === "banner" ? "Status bar" : `Panel ${index + 1}`;
      inspectables.push({ index, label: label.slice(0, 26), tone: layer.tone });
    } else if (layer.shape === "circle") {
      const children = hostedTexts.get(index) ?? [];
      const firstText = children.length ? studio.layers[children[0]] : null;
      const label = firstText?.shape === "text" ? firstText.label : `Node ${index + 1}`;
      inspectables.push({ index, label: label.slice(0, 26), tone: layer.tone });
    }
  });

  return { rectRoles, textPlacements, inspectables };
}

function drawStageBackdrop(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = STAGE_BG;
  ctx.fillRect(0, 0, MOTION_WIDTH, MOTION_HEIGHT);

  const glow = ctx.createRadialGradient(
    MOTION_WIDTH * 0.5,
    MOTION_HEIGHT * 0.45,
    40,
    MOTION_WIDTH * 0.5,
    MOTION_HEIGHT * 0.5,
    MOTION_WIDTH * 0.62,
  );
  glow.addColorStop(0, "rgba(97, 228, 190, 0.045)");
  glow.addColorStop(0.6, "rgba(21, 29, 32, 0.02)");
  glow.addColorStop(1, "rgba(7, 10, 12, 0.35)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, MOTION_WIDTH, MOTION_HEIGHT);

  ctx.save();
  ctx.strokeStyle = "rgba(139, 146, 147, 0.055)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 24; x < MOTION_WIDTH; x += 24) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, MOTION_HEIGHT);
  }
  for (let y = 24; y < MOTION_HEIGHT; y += 24) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(MOTION_WIDTH, y + 0.5);
  }
  ctx.stroke();

  ctx.strokeStyle = "rgba(139, 146, 147, 0.11)";
  ctx.beginPath();
  for (let x = 96; x < MOTION_WIDTH; x += 96) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, MOTION_HEIGHT);
  }
  for (let y = 96; y < MOTION_HEIGHT; y += 96) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(MOTION_WIDTH, y + 0.5);
  }
  ctx.stroke();

  // Subtle schematic registration corners
  ctx.strokeStyle = "rgba(139, 146, 147, 0.25)";
  ctx.lineWidth = 1.2;
  const c = 16;
  const m = 12;
  ctx.beginPath();
  ctx.moveTo(m, m + c); ctx.lineTo(m, m); ctx.lineTo(m + c, m);
  ctx.moveTo(MOTION_WIDTH - m - c, m); ctx.lineTo(MOTION_WIDTH - m, m); ctx.lineTo(MOTION_WIDTH - m, m + c);
  ctx.moveTo(m, MOTION_HEIGHT - m - c); ctx.lineTo(m, MOTION_HEIGHT - m); ctx.lineTo(m + c, MOTION_HEIGHT - m);
  ctx.moveTo(MOTION_WIDTH - m - c, MOTION_HEIGHT - m); ctx.lineTo(MOTION_WIDTH - m, MOTION_HEIGHT - m); ctx.lineTo(MOTION_WIDTH - m, MOTION_HEIGHT - m - c);
  ctx.stroke();
  ctx.restore();
}

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, r: number) {
  const radius = Math.max(0, Math.min(r, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.arcTo(x + width, y, x + width, y + radius, radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo(x + radius, y + height);
  ctx.arcTo(x, y + height, x, y + height - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function parseVectorEndpoints(pathData: string): {
  closed: boolean;
  start: { x: number; y: number } | null;
  prev: { x: number; y: number } | null;
  end: { x: number; y: number } | null;
} {
  const trimmed = pathData.trim();
  const closed = /[Zz]\s*$/.test(trimmed);
  const tokens = trimmed.match(/[A-Za-z]|[-+]?(?:\d*\.\d+|\d+)/g) ?? [];
  const points: { x: number; y: number }[] = [];
  let cmd = "";
  let cx = 0;
  let cy = 0;
  let i = 0;
  const num = () => (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]) ? Number(tokens[i++]) : NaN);

  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i])) {
      cmd = tokens[i++];
      continue;
    }
    if (cmd === "M" || cmd === "L") {
      const x = num();
      const y = num();
      if (!Number.isFinite(x) || !Number.isFinite(y)) break;
      cx = x;
      cy = y;
      points.push({ x: cx, y: cy });
      if (cmd === "M") cmd = "L";
    } else if (cmd === "m" || cmd === "l") {
      const dx = num();
      const dy = num();
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) break;
      cx += dx;
      cy += dy;
      points.push({ x: cx, y: cy });
      if (cmd === "m") cmd = "l";
    } else if (cmd === "H" || cmd === "h") {
      const v = num();
      if (!Number.isFinite(v)) break;
      cx = cmd === "H" ? v : cx + v;
      points.push({ x: cx, y: cy });
    } else if (cmd === "V" || cmd === "v") {
      const v = num();
      if (!Number.isFinite(v)) break;
      cy = cmd === "V" ? v : cy + v;
      points.push({ x: cx, y: cy });
    } else {
      break;
    }
  }

  return {
    closed,
    start: points[0] ?? null,
    prev: points.length >= 2 ? points[points.length - 2] : null,
    end: points.length >= 1 ? points[points.length - 1] : null,
  };
}

function drawStyledRect(
  ctx: CanvasRenderingContext2D,
  layer: Extract<MotionLayer, { shape: "rect" }>,
  role: RectRole,
  palette: ToneStyle,
  highlighted: boolean,
) {
  if (role === "backdrop") {
    roundedRectPath(ctx, 14, 14, MOTION_WIDTH - 28, MOTION_HEIGHT - 28, 12);
    ctx.fillStyle = "rgba(18, 25, 28, 0.34)";
    ctx.fill();
    ctx.strokeStyle = "rgba(139, 146, 147, 0.14)";
    ctx.lineWidth = 1;
    ctx.stroke();
    return;
  }

  if (role === "banner") {
    roundedRectPath(ctx, 0, 0, layer.width, layer.height, 10);
    ctx.fillStyle = PANEL_BACKING;
    ctx.fill();
    ctx.strokeStyle = highlighted ? "#ffffff" : "rgba(139, 146, 147, 0.28)";
    ctx.lineWidth = highlighted ? 2.2 : 1.25;
    ctx.stroke();
    // Accent rule along left edge
    ctx.fillStyle = palette.stroke;
    ctx.fillRect(0, 6, 3, Math.max(8, layer.height - 12));
    return;
  }

  if (role === "floor") {
    ctx.fillStyle = "rgba(21, 28, 31, 0.94)";
    ctx.fillRect(0, 0, layer.width, layer.height);
    ctx.strokeStyle = highlighted ? "#ffffff" : palette.stroke;
    ctx.lineWidth = highlighted ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0.5);
    ctx.lineTo(layer.width, 0.5);
    ctx.stroke();
    ctx.strokeStyle = "rgba(139, 146, 147, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 12; x < layer.width; x += 24) {
      ctx.moveTo(x, 2);
      ctx.lineTo(x - 14, Math.min(layer.height, 20));
    }
    ctx.stroke();
    return;
  }

  const rx = Math.min(12, Math.max(6, Math.min(layer.width, layer.height) * 0.16));
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  roundedRectPath(ctx, 0, 0, layer.width, layer.height, rx);
  ctx.fillStyle = role === "panel" ? PANEL_BACKING : CARD_BACKING;
  ctx.fill();
  ctx.restore();

  // Translucent tone wash over dark surface
  roundedRectPath(ctx, 0, 0, layer.width, layer.height, rx);
  ctx.fillStyle = palette.fill;
  ctx.fill();

  if (role === "panel") {
    ctx.fillStyle = palette.stroke;
    ctx.fillRect(14, 0, Math.min(84, layer.width - 28), 2.5);
  }

  roundedRectPath(ctx, 0, 0, layer.width, layer.height, rx);
  ctx.strokeStyle = highlighted ? "#eef4f3" : palette.stroke;
  ctx.lineWidth = highlighted ? 2.6 : 1.75;
  ctx.stroke();
}

function drawStyledCircle(
  ctx: CanvasRenderingContext2D,
  layer: Extract<MotionLayer, { shape: "circle" }>,
  palette: ToneStyle,
  highlighted: boolean,
) {
  const r = layer.radius;
  if (r >= 22) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = highlighted ? palette.stroke : palette.glow;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = CARD_BACKING;
  ctx.fill();
  ctx.restore();

  const radial = ctx.createRadialGradient(0, -r * 0.25, r * 0.1, 0, 0, r);
  radial.addColorStop(0, palette.glow);
  radial.addColorStop(1, palette.fill);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = radial;
  ctx.fill();

  ctx.strokeStyle = highlighted ? "#eef4f3" : palette.stroke;
  ctx.lineWidth = highlighted ? 2.8 : 2;
  ctx.stroke();

  if (r >= 40) {
    ctx.strokeStyle = palette.stroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -r - 3); ctx.lineTo(0, -r + 5);
    ctx.moveTo(0, r - 5); ctx.lineTo(0, r + 3);
    ctx.moveTo(-r - 3, 0); ctx.lineTo(-r + 5, 0);
    ctx.moveTo(r - 5, 0); ctx.lineTo(r + 3, 0);
    ctx.stroke();
  }
}

function drawStyledPath(
  ctx: CanvasRenderingContext2D,
  layer: Extract<MotionLayer, { shape: "path" }>,
  palette: ToneStyle,
  opacity: number,
) {
  let path = paths.get(layer);
  if (!path) {
    path = new Path2D(layer.path);
    paths.set(layer, path);
  }
  const geom = parseVectorEndpoints(layer.path);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (geom.closed) {
    ctx.fillStyle = palette.fill;
    ctx.fill(path);
    ctx.globalAlpha = Math.max(opacity, Math.min(0.82, opacity + 0.38));
    ctx.strokeStyle = palette.stroke;
    ctx.lineWidth = 2;
    ctx.stroke(path);
    return;
  }

  ctx.strokeStyle = palette.stroke;
  ctx.lineWidth = 2.4;
  ctx.stroke(path);

  if (geom.start && geom.prev && geom.end) {
    const len = Math.hypot(geom.end.x - geom.prev.x, geom.end.y - geom.prev.y);
    if (len >= 18) {
      ctx.fillStyle = palette.stroke;
      ctx.beginPath();
      ctx.arc(geom.start.x, geom.start.y, 3.2, 0, Math.PI * 2);
      ctx.fill();

      const angle = Math.atan2(geom.end.y - geom.prev.y, geom.end.x - geom.prev.x);
      const head = 9;
      ctx.beginPath();
      ctx.moveTo(geom.end.x, geom.end.y);
      ctx.lineTo(
        geom.end.x - head * Math.cos(angle - Math.PI / 7),
        geom.end.y - head * Math.sin(angle - Math.PI / 7),
      );
      ctx.lineTo(
        geom.end.x - head * Math.cos(angle + Math.PI / 7),
        geom.end.y - head * Math.sin(angle + Math.PI / 7),
      );
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawStyledText(
  ctx: CanvasRenderingContext2D,
  layer: Extract<MotionLayer, { shape: "text" }>,
  placement: TextPlacement,
  studio: MotionStudio,
  progress: number,
  x: number,
  y: number,
  opacity: number,
) {
  const palette = MOTION_PALETTE[layer.tone] ?? MOTION_PALETTE.neutral;
  const host =
    placement.containerIndex !== null ? studio.layers[placement.containerIndex] : null;
  const hostPos = host ? motionPosition(host, progress) : null;
  const isTelemetry = /^[A-Z0-9_ ]+:\s/.test(layer.label);

  if (placement.mode === "container-center" && host && hostPos) {
    const cx =
      host.shape === "circle"
        ? hostPos.x + (x - layer.x)
        : host.shape === "rect"
          ? hostPos.x + host.width / 2 + (x - layer.x)
          : x;
    const cy =
      host.shape === "circle"
        ? hostPos.y + (y - layer.y)
        : host.shape === "rect"
          ? hostPos.y + host.height / 2 + (y - layer.y)
          : y;
    const maxW =
      host.shape === "circle"
        ? Math.max(44, host.radius * 1.58)
        : host.shape === "rect"
          ? Math.max(48, host.width - 20)
          : MOTION_WIDTH - 48;
    let fontSize = Math.min(layer.size, 24);
    ctx.font = `600 ${fontSize}px ${isTelemetry ? MONO_FONT : SANS_FONT}`;
    while (fontSize > 12 && ctx.measureText(layer.label).width > maxW) {
      fontSize -= 1;
      ctx.font = `600 ${fontSize}px ${isTelemetry ? MONO_FONT : SANS_FONT}`;
    }
    ctx.fillStyle = layer.tone === "neutral" ? INK_PRIMARY : palette.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(layer.label, cx, cy, maxW);
    return;
  }

  if (placement.mode === "container-row" && host?.shape === "rect" && hostPos) {
    const padX = 18;
    const maxW = Math.max(80, host.width - padX * 2);
    const rowCount = Math.max(1, placement.rowCount);
    const fontFamily = isTelemetry ? MONO_FONT : SANS_FONT;
    let fontSize = Math.min(layer.size, rowCount > 1 ? 18 : 20);
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    while (fontSize > 12 && ctx.measureText(layer.label).width > maxW) {
      fontSize -= 1;
      ctx.font = `600 ${fontSize}px ${fontFamily}`;
    }
    const slotH = host.height / rowCount;
    const targetX = hostPos.x + padX + (x - layer.x);
    const slideOffset = opacity < 0.99 ? (1 - opacity) * 4 : 0;
    const targetY = hostPos.y + slotH * (placement.rowIndex + 0.5) + slideOffset;
    const useMutedRow = rowCount > 1 && placement.rowIndex > 0 && layer.tone === "neutral" && opacity < 0.45;
    ctx.fillStyle = useMutedRow
      ? INK_MUTED
      : layer.tone === "neutral"
        ? (placement.rowIndex === 0 ? INK_PRIMARY : "#d5e0df")
        : palette.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(layer.label, targetX, targetY, maxW);
    return;
  }

  // Standalone canvas callout or title
  const maxW = MOTION_WIDTH - 48;
  const maxAllowedSize = y <= 92 ? 28 : 22;
  let fontSize = Math.min(layer.size, maxAllowedSize);
  const fontFamily = isTelemetry ? MONO_FONT : SANS_FONT;
  ctx.font = `600 ${fontSize}px ${fontFamily}`;
  while (fontSize > 13 && ctx.measureText(layer.label).width > maxW) {
    fontSize -= 1;
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
  }
  const textWidth = Math.min(maxW, ctx.measureText(layer.label).width);
  const clampedX = Math.max(24, Math.min(x, MOTION_WIDTH - 24 - textWidth));
  const clampedY = Math.max(24, Math.min(y, MOTION_HEIGHT - 22));

  if (clampedY > 92) {
    roundedRectPath(
      ctx,
      clampedX - 10,
      clampedY - fontSize * 0.72,
      textWidth + 20,
      fontSize * 1.44,
      8,
    );
    ctx.fillStyle = "rgba(16, 21, 23, 0.84)";
    ctx.fill();
    ctx.strokeStyle = "rgba(139, 146, 147, 0.22)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.fillStyle = layer.tone === "neutral" ? INK_PRIMARY : palette.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(layer.label, clampedX, clampedY - fontSize * 0.08, maxW);
}

export function hitTestMotionLayer(
  studio: MotionStudio,
  progress: number,
  px: number,
  py: number,
): number | null {
  const analysis = analyzeMotionScene(studio);
  for (let i = studio.layers.length - 1; i >= 0; i--) {
    const layer = studio.layers[i];
    if (layer.shape !== "circle" && layer.shape !== "rect") continue;
    if (layer.shape === "rect" && analysis.rectRoles.get(i) === "backdrop") continue;
    const pos = motionPosition(layer, progress);
    if (pos.opacity <= 0.04) continue;
    if (layer.shape === "circle" && Math.hypot(px - pos.x, py - pos.y) <= layer.radius + 6) {
      return i;
    }
    if (
      layer.shape === "rect" &&
      px >= pos.x &&
      px <= pos.x + layer.width &&
      py >= pos.y &&
      py <= pos.y + layer.height
    ) {
      return i;
    }
  }
  return null;
}

export function loadMotionImage(photo: Photo, signal: AbortSignal): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (signal.aborted) { resolve(null); return; }
    const image = new Image();
    const done = (result: HTMLImageElement | null) => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      image.onload = image.onerror = null;
      resolve(result);
    };
    const abort = () => {
      done(null);
      image.removeAttribute("src");
    };
    const timer = window.setTimeout(abort, 5000);
    signal.addEventListener("abort", abort, { once: true });
    image.crossOrigin = "anonymous";
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = photo.url;
  });
}

export function drawMotion(
  ctx: CanvasRenderingContext2D,
  studio: MotionStudio,
  progress: number,
  image?: HTMLImageElement | null,
  options?: DrawMotionOptions,
) {
  drawStageBackdrop(ctx);
  const analysis = analyzeMotionScene(studio);

  studio.layers.forEach((layer, index) => {
    const { x, y, opacity } = motionPosition(layer, progress);
    if (opacity <= 0) return;

    const palette = MOTION_PALETTE[layer.tone] ?? MOTION_PALETTE.neutral;
    const highlighted = options?.highlightIndex === index;

    ctx.save();
    ctx.globalAlpha = opacity;

    if (layer.shape === "text") {
      const placement = analysis.textPlacements.get(index) ?? {
        mode: "standalone",
        containerIndex: null,
        rowIndex: 0,
        rowCount: 1,
      };
      drawStyledText(ctx, layer, placement, studio, progress, x, y, opacity);
      ctx.restore();
      return;
    }

    ctx.translate(x, y);
    switch (layer.shape) {
      case "circle":
        drawStyledCircle(ctx, layer, palette, highlighted);
        break;
      case "rect":
        drawStyledRect(ctx, layer, analysis.rectRoles.get(index) ?? "entity", palette, highlighted);
        break;
      case "path":
        drawStyledPath(ctx, layer, palette, opacity);
        break;
    }
    ctx.restore();
  });

  if (image && studio.assetArea) {
    const { x, y, width, height } = studio.assetArea;
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    ctx.save();
    roundedRectPath(ctx, x, y, width, height, 10);
    ctx.fillStyle = PANEL_BACKING;
    ctx.fill();
    ctx.clip();
    ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
    ctx.restore();
    ctx.save();
    roundedRectPath(ctx, x, y, width, height, 10);
    ctx.strokeStyle = "rgba(139, 146, 147, 0.3)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
}

export function isMotionLesson(lesson: Lesson) {
  return lesson.beats.every((beat) => beat.scene?.studio?.kind === "motion");
}

const CAPTION_HEIGHT = 120;
function paintVideoFrame(ctx: CanvasRenderingContext2D, lesson: Lesson, time: number, images: Record<string, HTMLImageElement | null>) {
  const { beat, progress } = locate(lesson, time);
  const studio = beat.scene?.studio;
  if (studio?.kind !== "motion") return;
  const image = images[beat.id];
  drawMotion(ctx, studio, progress, image);
  ctx.fillStyle = STAGE_BG;
  ctx.fillRect(0, MOTION_HEIGHT, MOTION_WIDTH, CAPTION_HEIGHT);
  ctx.strokeStyle = "#2a3032";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, MOTION_HEIGHT + 0.5);
  ctx.lineTo(MOTION_WIDTH, MOTION_HEIGHT + 0.5);
  ctx.stroke();
  ctx.fillStyle = MOTION_PALETTE.mint.stroke;
  ctx.font = `600 22px ${SANS_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(beat.title, 36, MOTION_HEIGHT + 30, MOTION_WIDTH - 72);
  ctx.fillStyle = INK_PRIMARY;
  ctx.font = `17px ${SANS_FONT}`;
  let row = "";
  let y = MOTION_HEIGHT + 56;
  for (const word of (beat.scene?.caption ?? "").split(/\s+/)) {
    const next = row ? `${row} ${word}` : word;
    if (row && ctx.measureText(next).width > MOTION_WIDTH - 72) {
      ctx.fillText(row, 36, y);
      y += 22;
      row = word;
    } else row = next;
  }
  if (row) ctx.fillText(row, 36, y, MOTION_WIDTH - 72);
  const credit = image && lesson.photos.find((photo) => photo.beatId === beat.id);
  if (credit) {
    ctx.fillStyle = INK_MUTED;
    ctx.font = `13px ${SANS_FONT}`;
    ctx.fillText(`${credit.title} · ${credit.credit} · ${credit.license}`, 36, MOTION_HEIGHT + 109, MOTION_WIDTH - 72);
  }
}

export async function recordMotionVideo(lesson: Lesson, audio: Record<string, string>, signal: AbortSignal) {
  if (!isMotionLesson(lesson) || typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream)
    throw new Error("Video download is not available in this browser.");
  const canvas = document.createElement("canvas");
  canvas.width = MOTION_WIDTH;
  canvas.height = MOTION_HEIGHT + CAPTION_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not start the video renderer.");
  const sound = lesson.beats.some((beat) => !!audio[beat.id]) ? new AudioContext() : null;
  let stream: MediaStream | undefined;
  try {
    if (sound) await sound.resume();
    const clipsPromise = Promise.all(lesson.beats.map(async (beat) => {
      if (!sound || !audio[beat.id]) return null;
      const response = await fetch(audio[beat.id], { signal });
      if (!response.ok) throw new Error("Narration expired. Reopen the lesson and try again.");
      return sound.decodeAudioData(await response.arrayBuffer());
    }));
    const imagesPromise = Promise.all(lesson.photos.flatMap((photo) => {
      const beatId = photo.beatId;
      if (!beatId) return [];
      const studio = lesson.beats.find((beat) => beat.id === beatId)?.scene?.studio;
      if (studio?.kind !== "motion" || !studio.assetArea) return [];
      return [loadMotionImage(photo, signal).then((image) => [beatId, image] as const)];
    }));
    const [clips, imageEntries] = await Promise.all([clipsPromise, imagesPromise]);
    const images = Object.fromEntries(imageEntries);
    signal.throwIfAborted();
    paintVideoFrame(ctx, lesson, 0, images);
    stream = canvas.captureStream(30);
    const mix = sound?.createMediaStreamDestination();
    mix?.stream.getAudioTracks().forEach((track) => stream!.addTrack(track));
    const mimeType = ["video/webm;codecs=vp9,opus", "video/webm", "video/mp4"]
      .find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const total = locate(lesson, 0).total;
    const blob = await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      let frame = 0;
      const cleanup = () => {
        cancelAnimationFrame(frame);
        signal.removeEventListener("abort", abort);
      };
      const abort = () => {
        cleanup();
        if (recorder.state !== "inactive") recorder.stop();
        reject(signal.reason);
      };
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = () => {
        cleanup();
        reject(new Error("The video encoder stopped unexpectedly."));
      };
      recorder.onstop = () => {
        cleanup();
        const file = new Blob(chunks, { type: recorder.mimeType });
        if (file.size) resolve(file);
        else reject(new Error("No video frames were recorded."));
      };
      signal.addEventListener("abort", abort, { once: true });
      recorder.start(1000);
      const start = performance.now();
      if (sound && mix) {
        let at = sound.currentTime;
        lesson.beats.forEach((beat, index) => {
          const clip = clips[index];
          if (clip) {
            const source = sound.createBufferSource();
            source.buffer = clip;
            source.connect(mix);
            source.start(at, 0, Math.min(clip.duration, beat.durationMs / 1000));
          }
          at += beat.durationMs / 1000;
        });
      }
      const tick = (now: number) => {
        const elapsed = Math.min(total, now - start);
        paintVideoFrame(ctx, lesson, elapsed, images);
        if (elapsed < total) frame = requestAnimationFrame(tick);
        else recorder.stop();
      };
      frame = requestAnimationFrame(tick);
    });
    return { blob, extension: blob.type.includes("mp4") ? "mp4" : "webm" };
  } finally {
    stream?.getTracks().forEach((track) => track.stop());
    if (sound) await sound.close().catch(() => {});
  }
}
