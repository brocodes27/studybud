import React, { useMemo } from "react";
import {
  createLibrary,
  createParser,
  defineComponent,
  Renderer,
  useTriggerAction,
  type ActionEvent,
  type OpenUIError,
} from "@openuidev/react-lang";
import { z } from "zod/v4";
import { ArrowRight, GitBranch, Sparkles } from "lucide-react";
import type { CustomScene } from "../../../supabase/functions/_shared/custom-scene";
import type { SceneLayout } from "./customSceneLayout";

const VALID_TONES = ["mint", "blue", "purple", "amber", "rose", "neutral"] as const;

export const FOLLOWUP_INTENT_LABELS = {
  deepen_node: "Deepen this part",
  compare_flow: "Compare connection",
  worked_example: "Worked example",
} as const;

export type LessonFollowupIntent = keyof typeof FOLLOWUP_INTENT_LABELS;

export type LessonOpenUIResolvedAction =
  | { kind: "focus_node"; nodeId: string }
  | { kind: "followup"; prompt: string };

const PartSpecCard = defineComponent({
  name: "PartSpecCard",
  description:
    "Interactive breakdown card for one diagram component with its active status, full explanation, and connection summary.",
  props: z.object({
    nodeId: z.string(),
    step: z.string(),
    label: z.string(),
    status: z.enum(["NOW EXPLAINING", "SELECTED", "WORKING"]),
    detail: z.string(),
    tone: z.enum(VALID_TONES),
    flow: z.string().optional(),
    active: z.boolean().optional(),
  }),
  component: ({ props }) => {
    const triggerAction = useTriggerAction();
    return (
      <button
        type="button"
        role="listitem"
        aria-pressed={Boolean(props.active)}
        className={`custom-breakdown-card tone-${props.tone} ${props.active ? "is-active" : ""}`}
        onClick={() => {
          void triggerAction(`Focus ${props.label}`, undefined, {
            type: "lesson_focus_node",
            params: { nodeId: props.nodeId },
          });
        }}
      >
        <span className="custom-breakdown-kicker">
          {props.step} · {props.status}
        </span>
        <strong>{props.label}</strong>
        <p>{props.detail}</p>
        {props.flow && (
          <span className="custom-card-flow">{props.flow}</span>
        )}
      </button>
    );
  },
});

const PartSpecGrid = defineComponent({
  name: "PartSpecGrid",
  description: "Responsive multi-card breakdown grid synced to the SVG canvas.",
  props: z.object({
    cards: z.array(PartSpecCard.ref),
  }),
  component: ({ props, renderNode }) => (
    <div className="custom-breakdown-grid" role="list" aria-label="Part breakdown">
      {renderNode(props.cards)}
    </div>
  ),
});

const FlowEdgeRow = defineComponent({
  name: "FlowEdgeRow",
  description:
    "One causal or data-flow relationship connecting two parts in the diagram.",
  props: z.object({
    fromId: z.string(),
    fromLabel: z.string(),
    relation: z.string(),
    toId: z.string(),
    toLabel: z.string(),
    active: z.boolean().optional(),
  }),
  component: ({ props }) => {
    const triggerAction = useTriggerAction();
    return (
      <button
        type="button"
        role="listitem"
        className={`openui-flow-row ${props.active ? "is-active" : ""}`}
        onClick={() => {
          void triggerAction(
            `Inspect flow from ${props.fromLabel} to ${props.toLabel}`,
            undefined,
            {
              type: "lesson_focus_node",
              params: { nodeId: props.fromId },
            },
          );
        }}
      >
        <span className="openui-flow-node">{props.fromLabel}</span>
        <span className="openui-flow-edge">
          <ArrowRight size={12} aria-hidden="true" />
          <span>{props.relation || "connects to"}</span>
        </span>
        <span className="openui-flow-node is-target">{props.toLabel}</span>
      </button>
    );
  },
});

const FlowMatrixTable = defineComponent({
  name: "FlowMatrixTable",
  description:
    "Structured interaction and data-flow matrix derived from diagram links.",
  props: z.object({
    title: z.string(),
    rows: z.array(FlowEdgeRow.ref),
  }),
  component: ({ props, renderNode }) => (
    <section className="openui-flow-matrix" aria-label={props.title}>
      <div className="openui-section-head">
        <GitBranch size={13} aria-hidden="true" />
        <span>{props.title}</span>
      </div>
      <div className="openui-flow-list" role="list">
        {renderNode(props.rows)}
      </div>
    </section>
  ),
});

const QuickProbeChip = defineComponent({
  name: "QuickProbeChip",
  description:
    "One context-aware follow-up prompt chip bound to a safe fixed intent.",
  props: z.object({
    nodeId: z.string(),
    label: z.string(),
    intent: z.enum(["deepen_node", "compare_flow", "worked_example"]),
  }),
  component: ({ props }) => {
    const triggerAction = useTriggerAction();
    return (
      <button
        type="button"
        className="openui-probe-chip"
        onClick={() => {
          void triggerAction(props.label, undefined, {
            type: "lesson_followup",
            params: { nodeId: props.nodeId, intent: props.intent },
          });
        }}
      >
        <Sparkles size={12} aria-hidden="true" />
        {props.label}
      </button>
    );
  },
});

const QuickProbeRow = defineComponent({
  name: "QuickProbeRow",
  description: "Row of safe generative follow-up chips for the focused concept.",
  props: z.object({
    chips: z.array(QuickProbeChip.ref),
    title: z.string().optional(),
  }),
  component: ({ props, renderNode }) => (
    <div className="openui-probe-bar" role="group" aria-label={props.title || "Explore further"}>
      {props.title && <span className="openui-probe-label">{props.title}</span>}
      <div className="openui-probe-chips">{renderNode(props.chips)}</div>
    </div>
  ),
});

const LessonWorkbench = defineComponent({
  name: "LessonWorkbench",
  description:
    "Root OpenUI container combining the breakdown cards, flow matrix, and follow-up probes.",
  props: z.object({
    title: z.string(),
    sections: z.array(
      z.union([PartSpecGrid.ref, FlowMatrixTable.ref, QuickProbeRow.ref]),
    ),
  }),
  component: ({ props, renderNode }) => (
    <div className="openui-workbench" aria-label={`${props.title} interactive details`}>
      {renderNode(props.sections)}
    </div>
  ),
});

export const lessonOpenUILibrary = createLibrary({
  root: "LessonWorkbench",
  components: [
    LessonWorkbench,
    PartSpecGrid,
    PartSpecCard,
    FlowMatrixTable,
    FlowEdgeRow,
    QuickProbeRow,
    QuickProbeChip,
  ],
  componentGroups: [
    {
      name: "Diagram Parts",
      components: ["LessonWorkbench", "PartSpecGrid", "PartSpecCard"],
      notes: ["Show concise, complete concept details synced with canvas selection."],
    },
    {
      name: "Flow & Probes",
      components: ["FlowMatrixTable", "FlowEdgeRow", "QuickProbeRow", "QuickProbeChip"],
      notes: ["Surface links and fixed-intent follow-up probes without free-form execution."],
    },
  ],
});

const lessonParser = createParser(lessonOpenUILibrary.toJSONSchema());

export function buildLessonOpenUIProgram(
  scene: CustomScene,
  activeIndex: number,
  selectedNodeId?: string | null,
): string {
  const safeActiveIndex = Math.max(
    0,
    Math.min(scene.nodes.length - 1, activeIndex),
  );
  const focusNode =
    (selectedNodeId && scene.nodes.find((n) => n.id === selectedNodeId)) ||
    scene.nodes[safeActiveIndex] ||
    scene.nodes[0];
  const nodeMap = new Map(scene.nodes.map((n) => [n.id, n]));

  const lines: string[] = [];
  const sectionRefs: string[] = ["grid"];
  if (scene.links.length > 0) sectionRefs.push("flowMatrix");
  if (focusNode) sectionRefs.push("probes");

  lines.push(
    `root = LessonWorkbench(${JSON.stringify(scene.caption)}, [${sectionRefs.join(", ")}])`,
  );

  const cardRefs: string[] = [];
  scene.nodes.forEach((node, index) => {
    const isSelected = Boolean(selectedNodeId && selectedNodeId === node.id);
    const isLive = !selectedNodeId && index === safeActiveIndex;
    const active = isSelected || isLive;
    const status = isSelected
      ? "SELECTED"
      : isLive
        ? "NOW EXPLAINING"
        : "WORKING";

    const outLabels = scene.links
      .filter((l) => l.from === node.id && l.label)
      .map((l) => `→ ${l.label}`);
    const inLabels = scene.links
      .filter((l) => l.to === node.id && l.label)
      .map((l) => `← ${l.label}`);
    const flow = [...outLabels, ...inLabels].slice(0, 2).join(" · ");

    const ref = `card${index}`;
    cardRefs.push(ref);
    lines.push(
      `${ref} = PartSpecCard(${JSON.stringify(node.id)}, ${JSON.stringify(String(index + 1).padStart(2, "0"))}, ${JSON.stringify(node.label)}, ${JSON.stringify(status)}, ${JSON.stringify(node.detail || scene.caption)}, ${JSON.stringify(node.tone)}, ${JSON.stringify(flow)}, ${active ? "true" : "false"})`,
    );
  });
  lines.push(`grid = PartSpecGrid([${cardRefs.join(", ")}])`);

  if (scene.links.length > 0) {
    const rowRefs: string[] = [];
    scene.links.forEach((link, idx) => {
      const fromNode = nodeMap.get(link.from);
      const toNode = nodeMap.get(link.to);
      if (!fromNode || !toNode) return;
      const active =
        focusNode?.id === fromNode.id || focusNode?.id === toNode.id;
      const ref = `flow${idx}`;
      rowRefs.push(ref);
      lines.push(
        `${ref} = FlowEdgeRow(${JSON.stringify(fromNode.id)}, ${JSON.stringify(fromNode.label)}, ${JSON.stringify(link.label || "flows to")}, ${JSON.stringify(toNode.id)}, ${JSON.stringify(toNode.label)}, ${active ? "true" : "false"})`,
      );
    });
    if (rowRefs.length > 0) {
      lines.push(
        `flowMatrix = FlowMatrixTable("Interaction & data flow", [${rowRefs.join(", ")}])`,
      );
    }
  }

  if (focusNode) {
    const c0 = `probe0 = QuickProbeChip(${JSON.stringify(focusNode.id)}, ${JSON.stringify(`Deepen: ${focusNode.label}`)}, "deepen_node")`;
    const c1 = `probe1 = QuickProbeChip(${JSON.stringify(focusNode.id)}, ${JSON.stringify(`Worked example for ${focusNode.label}`)}, "worked_example")`;
    const hasLink = scene.links.some(
      (l) => l.from === focusNode.id || l.to === focusNode.id,
    );
    const chipRefs = hasLink ? ["probe0", "probe1", "probe2"] : ["probe0", "probe1"];
    lines.push(c0);
    lines.push(c1);
    if (hasLink) {
      lines.push(
        `probe2 = QuickProbeChip(${JSON.stringify(focusNode.id)}, "Trace connected parts", "compare_flow")`,
      );
    }
    lines.push(
      `probes = QuickProbeRow([${chipRefs.join(", ")}], "Explore with tutor")`,
    );
  }

  return lines.join("\n");
}

export function resolveLessonOpenUIAction(
  event: ActionEvent,
  scene: CustomScene,
): LessonOpenUIResolvedAction | null {
  if (!event.params || typeof event.params !== "object") return null;
  const nodeMap = new Map(scene.nodes.map((n) => [n.id, n]));

  if (event.type === "lesson_focus_node") {
    if (!Object.prototype.hasOwnProperty.call(event.params, "nodeId"))
      return null;
    const nodeId = event.params.nodeId;
    if (typeof nodeId !== "string" || !nodeMap.has(nodeId)) return null;
    return { kind: "focus_node", nodeId };
  }

  if (event.type === "lesson_followup") {
    if (
      !Object.prototype.hasOwnProperty.call(event.params, "nodeId") ||
      !Object.prototype.hasOwnProperty.call(event.params, "intent")
    ) {
      return null;
    }
    const nodeId = event.params.nodeId;
    const intent = event.params.intent;
    const node = typeof nodeId === "string" ? nodeMap.get(nodeId) : undefined;
    if (
      !node ||
      typeof intent !== "string" ||
      !Object.prototype.hasOwnProperty.call(FOLLOWUP_INTENT_LABELS, intent)
    ) {
      return null;
    }

    if (intent === "deepen_node") {
      return {
        kind: "followup",
        prompt: `Go deeper into "${node.label}": explain its exact inputs, mechanism, and edge cases.`,
      };
    }
    if (intent === "compare_flow") {
      return {
        kind: "followup",
        prompt: `Trace how "${node.label}" connects to neighboring parts in this diagram step by step.`,
      };
    }
    return {
      kind: "followup",
      prompt: `Walk through a concrete worked example centered on "${node.label}" using real values.`,
    };
  }

  return null;
}

export function LessonOpenUIWorkbench({
  scene,
  layout: _layout,
  activeIndex,
  selectedNodeId,
  onFocusNode,
  onAskFollowup,
}: {
  scene: CustomScene;
  layout?: SceneLayout;
  activeIndex: number;
  selectedNodeId?: string | null;
  onFocusNode: (nodeId: string) => void;
  onAskFollowup?: (prompt: string) => void;
}) {
  const program = useMemo(
    () => buildLessonOpenUIProgram(scene, activeIndex, selectedNodeId),
    [scene, activeIndex, selectedNodeId],
  );

  const parsed = useMemo(() => {
    try {
      return lessonParser.parse(program);
    } catch {
      return null;
    }
  }, [program]);

  const hasCriticalError = Boolean(
    parsed?.meta.errors.some((err) =>
      ["unknown-component", "missing-required", "null-required"].includes(
        err.code,
      ),
    ),
  );

  if (!parsed?.root || hasCriticalError) {
    return null;
  }

  const handleAction = (event: ActionEvent) => {
    const resolved = resolveLessonOpenUIAction(event, scene);
    if (!resolved) return;
    if (resolved.kind === "focus_node") {
      onFocusNode(resolved.nodeId);
    } else if (resolved.kind === "followup" && onAskFollowup) {
      onAskFollowup(resolved.prompt);
    }
  };

  const handleErrors = (errors: OpenUIError[]) => {
    if (errors.length > 0) {
      console.warn("Lesson OpenUI renderer warnings:", errors);
    }
  };

  return (
    <Renderer
      library={lessonOpenUILibrary}
      response={program}
      isStreaming={false}
      onAction={handleAction}
      onError={handleErrors}
    />
  );
}
