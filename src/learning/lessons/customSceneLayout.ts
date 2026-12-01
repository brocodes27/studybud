import type {
  CustomScene,
  SceneNode,
} from "../../../supabase/functions/_shared/custom-scene";

export interface LayoutNode extends SceneNode {
  order: number;
  cx: number;
  cy: number;
  row: number;
  col: number;
  subtitle: string;
}

export interface RoutedLink {
  index: number;
  fromId: string;
  toId: string;
  label?: string;
  path: string;
  cx: number;
  cy: number;
  lx: number;
  ly: number;
  pillWidth: number;
  pillHeight: number;
}

export interface SceneLayout {
  width: number;
  height: number;
  viewBox: string;
  nodes: LayoutNode[];
  links: RoutedLink[];
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const CARD_WIDTH = 276;
const CARD_HEIGHT = 152;
const GAP_Y = 164;
const ROW_PADDING_TOP = 64;
const PILL_HEIGHT = 28;
const MIN_CLEAR_GAP = 140;

const CLAUSE_BREAKS = [
  ", for example",
  ", such as",
  ", including",
  ";",
  ". ",
  " — ",
  " so that ",
];

export function conciseCardSubtitle(detail?: string, maxLen = 78): string {
  if (!detail) return "";
  const clean = detail.trim().replace(/\s+/g, " ");
  if (!clean) return "";
  if (clean.length <= maxLen) return clean;

  let bestBreak = -1;
  for (const token of CLAUSE_BREAKS) {
    const idx = clean.indexOf(token);
    if (idx >= 24 && idx <= maxLen) {
      if (bestBreak === -1 || idx < bestBreak) bestBreak = idx;
    }
  }
  if (bestBreak !== -1) {
    return clean.slice(0, bestBreak).replace(/[,;:\s]+$/, "");
  }

  const head = clean.slice(0, maxLen + 1);
  const lastSpace = head.lastIndexOf(" ");
  if (lastSpace >= 24) {
    return head.slice(0, lastSpace).replace(/[,;:\s]+$/, "");
  }
  return clean.slice(0, maxLen).replace(/[,;:\s]+$/, "");
}

function boxesOverlap(a: Box, b: Box, pad = 0): boolean {
  return (
    a.x < b.x + b.width + pad &&
    a.x + a.width + pad > b.x &&
    a.y < b.y + b.height + pad &&
    a.y + a.height + pad > b.y
  );
}

function needsSpaciousLayout(nodes: SceneNode[]): boolean {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      if (boxesOverlap(a, b, 12)) return true;

      const verticalOverlap =
        Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y) - 24;
      if (verticalOverlap) {
        const horizGap = Math.max(
          b.x - (a.x + a.width),
          a.x - (b.x + b.width),
        );
        if (horizGap < MIN_CLEAR_GAP) return true;
      }

      const horizontalOverlap =
        Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) - 24;
      if (horizontalOverlap) {
        const vertGap = Math.max(
          b.y - (a.y + a.height),
          a.y - (b.y + b.height),
        );
        if (vertGap < MIN_CLEAR_GAP) return true;
      }
    }
  }
  return false;
}

function columnsForRow(count: number): number[] {
  if (count <= 1) return [462];
  if (count === 2) return [192, 732];
  return [30, 462, 894];
}

function buildNormalizedNodes(nodes: SceneNode[]): {
  nodes: LayoutNode[];
  width: number;
  height: number;
} {
  const indexed = nodes.map((node, order) => ({ node, order }));
  const sortedByY = [...indexed].sort(
    (a, b) => a.node.y - b.node.y || a.node.x - b.node.x || a.order - b.order,
  );

  const rawRows: { anchorY: number; items: typeof indexed }[] = [];
  for (const item of sortedByY) {
    const current = rawRows[rawRows.length - 1];
    if (
      !current ||
      Math.abs(item.node.y - current.anchorY) > 95 ||
      current.items.length >= 3
    ) {
      rawRows.push({ anchorY: item.node.y, items: [item] });
    } else {
      current.items.push(item);
    }
  }

  const placed = new Array<LayoutNode>(nodes.length);
  rawRows.forEach((group, row) => {
    group.items.sort((a, b) => a.node.x - b.node.x || a.order - b.order);
    const xs = columnsForRow(group.items.length);
    const y = ROW_PADDING_TOP + row * (CARD_HEIGHT + GAP_Y);
    group.items.forEach(({ node, order }, col) => {
      const x = xs[col];
      placed[order] = {
        ...node,
        order,
        x,
        y,
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        cx: x + CARD_WIDTH / 2,
        cy: y + CARD_HEIGHT / 2,
        row,
        col,
        subtitle: conciseCardSubtitle(node.detail),
      };
    });
  });

  const rows = Math.max(1, rawRows.length);
  const height = Math.max(
    280,
    ROW_PADDING_TOP + rows * CARD_HEIGHT + (rows - 1) * GAP_Y + 48,
  );
  return { nodes: placed, width: 1200, height };
}

function buildPreservedNodes(nodes: SceneNode[]): {
  nodes: LayoutNode[];
  width: number;
  height: number;
} {
  const placed: LayoutNode[] = nodes.map((node, order) => ({
    ...node,
    order,
    cx: node.x + node.width / 2,
    cy: node.y + node.height / 2,
    row: Math.round(node.y / 140),
    col: Math.round(node.x / 300),
    subtitle: conciseCardSubtitle(node.detail),
  }));
  const maxX = placed.reduce((m, n) => Math.max(m, n.x + n.width), 960);
  const maxY = placed.reduce((m, n) => Math.max(m, n.y + n.height), 240);
  return {
    nodes: placed,
    width: Math.max(1000, Math.ceil(maxX + 40)),
    height: Math.max(280, Math.ceil(maxY + 40)),
  };
}

function ellipseEdge(node: LayoutNode, dx: number, dy: number) {
  const rx = node.width / 2;
  const ry = node.height / 2;
  const scale = 1 / Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2);
  if (!Number.isFinite(scale)) return { x: node.cx, y: node.cy };
  return { x: node.cx + dx * scale, y: node.cy + dy * scale };
}

function computeAnchors(from: LayoutNode, to: LayoutNode) {
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  const sameRow = Math.abs(from.cy - to.cy) < 40;

  if (sameRow && Math.abs(dx) > 10) {
    const nonAdjacent = Math.abs(to.col - from.col) > 1;
    if (nonAdjacent) {
      const start =
        from.shape === "ellipse"
          ? ellipseEdge(from, 0, -1)
          : { x: from.cx, y: from.y };
      const end =
        to.shape === "ellipse"
          ? ellipseEdge(to, 0, -1)
          : { x: to.cx, y: to.y };
      return { start, end, sameRow: true, nonAdjacent: true };
    }
    const dir = dx > 0 ? 1 : -1;
    const start =
      from.shape === "ellipse"
        ? ellipseEdge(from, dir, 0)
        : { x: from.cx + (dir * from.width) / 2, y: from.cy };
    const end =
      to.shape === "ellipse"
        ? ellipseEdge(to, -dir, 0)
        : { x: to.cx - (dir * to.width) / 2, y: to.cy };
    return { start, end, sameRow: true, nonAdjacent: false };
  }

  const verticalDir = dy >= 0 ? 1 : -1;
  if (from.shape === "ellipse" || to.shape === "ellipse") {
    const start =
      from.shape === "ellipse"
        ? ellipseEdge(from, dx, dy)
        : { x: from.cx, y: from.cy + (verticalDir * from.height) / 2 };
    const end =
      to.shape === "ellipse"
        ? ellipseEdge(to, -dx, -dy)
        : { x: to.cx, y: to.cy - (verticalDir * to.height) / 2 };
    return { start, end, sameRow: false, nonAdjacent: false };
  }

  return {
    start: { x: from.cx, y: from.cy + (verticalDir * from.height) / 2 },
    end: { x: to.cx, y: to.cy - (verticalDir * to.height) / 2 },
    sameRow: false,
    nonAdjacent: false,
  };
}

function quadPoint(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  t: number,
) {
  const inv = 1 - t;
  return {
    x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
    y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y,
  };
}

export function layoutCustomScene(scene: CustomScene): SceneLayout {
  const spacious = needsSpaciousLayout(scene.nodes)
    ? buildNormalizedNodes(scene.nodes)
    : buildPreservedNodes(scene.nodes);
  const { nodes, width, height } = spacious;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const obstacles: Box[] = nodes.map((n) => ({
    x: n.x,
    y: n.y,
    width: n.width,
    height: n.height,
  }));

  const pairCounts = new Map<string, number>();
  const pairSeen = new Map<string, number>();
  for (const l of scene.links) {
    const key = [l.from, l.to].sort().join("::");
    pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
  }

  const links: RoutedLink[] = [];

  scene.links.forEach((link, index) => {
    const from = nodeMap.get(link.from);
    const to = nodeMap.get(link.to);
    if (!from || !to) return;

    const key = [link.from, link.to].sort().join("::");
    const pairTotal = pairCounts.get(key) || 1;
    const seen = pairSeen.get(key) || 0;
    pairSeen.set(key, seen + 1);

    const { start, end, sameRow, nonAdjacent } = computeAnchors(from, to);
    const mx = (start.x + end.x) / 2;
    const my = (start.y + end.y) / 2;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    let ctrlX = mx;
    let ctrlY = my;
    let bow = 0;

    if (sameRow && nonAdjacent) {
      ctrlY = Math.min(from.y, to.y) - 62 - seen * 24;
    } else if (sameRow) {
      if (pairTotal > 1) {
        bow = seen % 2 === 0 ? -36 : 36;
      } else {
        bow = dx > 0 ? -18 : 18;
      }
      ctrlX = mx;
      ctrlY = my + bow;
    } else {
      const sign = index % 2 === 0 ? 1 : -1;
      const spread = pairTotal > 1 ? (seen === 0 ? -42 : 42) : sign * 28;
      ctrlX = mx + nx * spread;
      ctrlY = my + ny * spread;
    }

    const ctrl = { x: ctrlX, y: ctrlY };
    const pillWidth = link.label
      ? Math.min(260, Math.max(76, Math.ceil(link.label.length * 8.2 + 24)))
      : 0;

    let lx = mx;
    let ly = sameRow ? ctrl.y - (bow <= 0 ? 10 : -10) : my;

    if (link.label && pillWidth > 0) {
      const ts = [0.5, 0.34, 0.66, 0.25, 0.75];
      const dys = sameRow
        ? [0, -28, 28, -56, 56, -88, 88, -114, 114]
        : [0, -32, 32, -60, 60, -90, 90, -118, 118];
      let found: { x: number; y: number } | null = null;

      outer: for (const offsetY of dys) {
        for (const t of ts) {
          const pt = quadPoint(start, ctrl, end, t);
          const candidateX = Math.max(
            pillWidth / 2 - 8,
            Math.min(width - pillWidth / 2 + 8, pt.x),
          );
          const candidateY = Math.max(
            PILL_HEIGHT / 2 - 8,
            Math.min(height - PILL_HEIGHT / 2 + 8, pt.y + offsetY),
          );
          const pillBox: Box = {
            x: candidateX - pillWidth / 2,
            y: candidateY - PILL_HEIGHT / 2,
            width: pillWidth,
            height: PILL_HEIGHT,
          };
          const hits = obstacles.some((obs) => boxesOverlap(pillBox, obs, 8));
          if (!hits) {
            found = { x: candidateX, y: candidateY };
            break outer;
          }
        }
      }

      if (found) {
        lx = found.x;
        ly = found.y;
      } else {
        const pt = quadPoint(start, ctrl, end, 0.5);
        lx = pt.x;
        ly = pt.y + (index % 2 === 0 ? -36 : 36);
      }

      obstacles.push({
        x: lx - pillWidth / 2,
        y: ly - PILL_HEIGHT / 2,
        width: pillWidth,
        height: PILL_HEIGHT,
      });
    }

    links.push({
      index,
      fromId: link.from,
      toId: link.to,
      label: link.label,
      path: `M${start.x.toFixed(1)} ${start.y.toFixed(1)}Q${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
      cx: ctrl.x,
      cy: ctrl.y,
      lx,
      ly,
      pillWidth,
      pillHeight: PILL_HEIGHT,
    });
  });

  const viewBox = `-24 -24 ${width + 48} ${height + 48}`;
  return { width, height, viewBox, nodes, links };
}
