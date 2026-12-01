import { EventType, type BaseEvent, type RunAgentInput } from "@ag-ui/core";
import { EventSchema, RunAgentInputSchema } from "@ag-ui/core/schemas";
import { locate, type Lesson } from "../../../supabase/functions/_shared/visual-lessons";

export interface LessonAgUIInputParams {
  threadId: string;
  runId: string;
  prompt: string;
  operation: "generate" | "revise";
  engine?: string | null;
  beatId?: string;
}

export interface LessonAgUIEventParams {
  threadId: string;
  runId: string;
  stage?: string;
  lesson?: Lesson | null;
  timeMs?: number;
  activeNodeId?: string;
  error?: string;
}

export interface LessonFollowUpChip {
  id: string;
  label: string;
  prompt: string;
}

export function stageToToolName(stage: string): string {
  const clean = stage.trim().toLowerCase();
  if (clean.includes("queue")) return "queue_lesson";
  if (clean.includes("plan") || clean.includes("outline")) return "plan_lesson";
  if (clean.includes("diagram") || clean.includes("scene") || clean.includes("visual"))
    return "build_visual_scene";
  if (clean.includes("voice") || clean.includes("audio") || clean.includes("speech"))
    return "synthesize_narration";
  if (clean.includes("publish") || clean.includes("save")) return "publish_lesson";
  return clean.replace(/[^a-z0-9_]+/g, "_") || "generate_lesson";
}

export function createLessonAgUIInput(params: LessonAgUIInputParams): RunAgentInput {
  return RunAgentInputSchema.parse({
    threadId: params.threadId,
    runId: params.runId,
    protocolVersion: "1.0",
    messages: [
      {
        id: params.runId,
        role: "user",
        content: params.prompt,
      },
    ],
    tools: [],
    context: [],
    forwardedProps: {
      operation: params.operation,
      ...(params.engine ? { engine: params.engine } : {}),
      ...(params.beatId ? { beatId: params.beatId } : {}),
    },
  });
}

export function buildLessonAgUIEvents(params: LessonAgUIEventParams): BaseEvent[] {
  const now = Date.now();
  const events: BaseEvent[] = [
    EventSchema.parse({
      type: EventType.RUN_STARTED,
      threadId: params.threadId,
      runId: params.runId,
      timestamp: now,
    }),
  ];

  if (params.stage) {
    events.push(
      EventSchema.parse({
        type: EventType.STEP_STARTED,
        stepName: params.stage,
        timestamp: now + 1,
      }),
      EventSchema.parse({
        type: EventType.TOOL_CALL_START,
        toolCallId: `${params.runId}:${params.stage}`,
        toolCallName: stageToToolName(params.stage),
        timestamp: now + 2,
      }),
    );
  }

  if (params.lesson) {
    const at = locate(params.lesson, params.timeMs ?? 0);
    events.push(
      EventSchema.parse({
        type: EventType.STATE_SNAPSHOT,
        snapshot: {
          lessonId: params.lesson.id,
          title: params.lesson.title,
          engine: params.lesson.engine,
          beatId: at.beat.id,
          beatIndex: at.index,
          totalBeats: params.lesson.beats.length,
          activeNodeId: params.activeNodeId || null,
        },
        timestamp: now + 3,
      }),
      EventSchema.parse({
        type: EventType.RUN_FINISHED,
        threadId: params.threadId,
        runId: params.runId,
        result: {
          lessonId: params.lesson.id,
          engine: params.lesson.engine,
        },
        timestamp: now + 4,
      }),
    );
  }

  if (params.error) {
    events.push(
      EventSchema.parse({
        type: EventType.RUN_ERROR,
        message: params.error,
        code: "LESSON_ERROR",
        timestamp: now + 5,
      }),
    );
  }

  return events;
}

export function deriveLessonFollowUpChips(
  lesson: Lesson,
  timeMs: number,
  selectedNodeId?: string | null,
  masteryTier?: number,
): LessonFollowUpChip[] {
  const base = deriveBaseFollowUpChips(lesson, timeMs, selectedNodeId);
  if (typeof masteryTier !== "number" || !Number.isFinite(masteryTier)) {
    return base;
  }
  const at = locate(lesson, timeMs);
  if (masteryTier <= 2) {
    return [
      ...base,
      {
        id: `adapt:intuition:${at.beat.id}`,
        label: "Simpler intuition",
        prompt: `Explain "${at.beat.title}" more simply step by step with an intuitive everyday analogy.`,
      },
    ].slice(0, 4);
  }
  if (masteryTier >= 4) {
    return [
      ...base,
      {
        id: `adapt:rigor:${at.beat.id}`,
        label: "Edge cases & rigor",
        prompt: `Go deeper into "${at.beat.title}" with formal edge cases, trade-offs, and a harder check.`,
      },
    ].slice(0, 4);
  }
  return base;
}

function deriveBaseFollowUpChips(
  lesson: Lesson,
  timeMs: number,
  selectedNodeId?: string | null,
): LessonFollowUpChip[] {
  const at = locate(lesson, timeMs);
  const scene = at.beat.scene;
  const studio = scene?.studio;

  if (studio) {
    switch (studio.kind) {
      case "code-lab":
        return [
          {
            id: `codelab:edge:${at.beat.id}`,
            label: `Trace edge case in ${studio.filename}`,
            prompt: `Trace an edge case or failure mode step by step in "${studio.filename}" for "${at.beat.title}".`,
          },
          {
            id: `codelab:complexity:${at.beat.id}`,
            label: "Step-by-step complexity",
            prompt: `Break down the time and memory complexity of "${studio.filename}" across inputs in "${lesson.title}".`,
          },
          {
            id: `codelab:modify:${at.beat.id}`,
            label: `Modify ${studio.filename} example`,
            prompt: `Modify the example in "${studio.filename}" with new input data and trace how variables change.`,
          },
        ];
      case "simulation": {
        const firstSlider = studio.sliders[0]?.label || "parameter";
        const firstReadout = studio.readouts[0]?.formula || "the curve";
        return [
          {
            id: `sim:extreme:${at.beat.id}`,
            label: `Extreme value for ${firstSlider}`,
            prompt: `Show what happens when "${firstSlider}" approaches its extreme values in "${at.beat.title}".`,
          },
          {
            id: `sim:derive:${at.beat.id}`,
            label: `Derive ${firstReadout}`,
            prompt: `Walk step by step through how "${firstReadout}" is derived and check it numerically.`,
          },
          {
            id: `sim:scenario:${at.beat.id}`,
            label: "Real-world scenario",
            prompt: `Apply this "${at.beat.title}" simulation to a realistic numerical scenario and check its output.`,
          },
        ];
      }
      case "anatomy": {
        const partLabel =
          studio.parts?.[0]?.label ||
          studio.exchange?.actors[0]?.label ||
          studio.matrix?.rowLabels[0] ||
          at.beat.title;
        return [
          {
            id: `anatomy:deepen:${at.beat.id}`,
            label: `Deepen: ${partLabel}`,
            prompt: `Go deeper into "${partLabel}" inside "${at.beat.title}" with concrete values and mechanics.`,
          },
          {
            id: `anatomy:compare:${at.beat.id}`,
            label: "Compare layers & roles",
            prompt: `Compare how the key parts in "${at.beat.title}" interact and affect the overall system.`,
          },
          {
            id: `anatomy:failure:${at.beat.id}`,
            label: "Failure mode walkthrough",
            prompt: `Show what breaks in "${at.beat.title}" if "${partLabel}" fails or returns unexpected data.`,
          },
        ];
      }
      case "timeline": {
        const firstEvent = studio.events[0]?.title || at.beat.title;
        return [
          {
            id: `timeline:compare:${at.beat.id}`,
            label: `Compare eras in ${studio.spanLabel}`,
            prompt: `Compare the key milestones across "${studio.spanLabel}" side by side with concrete numbers.`,
          },
          {
            id: `timeline:trigger:${at.beat.id}`,
            label: `What triggered ${firstEvent}?`,
            prompt: `Explain the breakthroughs or causes behind "${firstEvent}" in "${lesson.title}".`,
          },
          {
            id: `timeline:impact:${at.beat.id}`,
            label: "Modern impact",
            prompt: `Connect "${at.beat.title}" to how it is applied or designed today.`,
          },
        ];
      }
      case "notebook": {
        const firstHeading = studio.entries[0]?.heading || at.beat.title;
        return [
          {
            id: `notebook:more:${at.beat.id}`,
            label: `More examples of ${firstHeading}`,
            prompt: `Give 3 more varied examples illustrating "${firstHeading}" in "${lesson.title}".`,
          },
          {
            id: `notebook:mistakes:${at.beat.id}`,
            label: "Common mistakes",
            prompt: `Show common mistakes people make with "${firstHeading}" and how to fix each one.`,
          },
          {
            id: `notebook:pairs:${at.beat.id}`,
            label: "Harder practice pairs",
            prompt: `Create a trickier matching exercise testing subtle distinctions in "${at.beat.title}".`,
          },
        ];
      }
      case "guitar":
        return [
          {
            id: `guitar:chords:${at.beat.id}`,
            label: "Practice chord changes",
            prompt: "Keep the playable guitar and show three open chords I can practise switching between.",
          },
          {
            id: `guitar:notes:${at.beat.id}`,
            label: "Find notes on the fretboard",
            prompt: "Use the playable fretboard to teach me where to find the same note on different strings.",
          },
        ];
      case "motion":
        return [{
          id: `motion:zoom:${at.beat.id}`,
          label: "Show this step in detail",
          prompt: `Create a close-up animation explaining the mechanism in "${at.beat.title}" in the "${lesson.title}" lesson.`,
        }];
      case "workbench":
        return [
          {
            id: `workbench:presets:${at.beat.id}`,
            label: "Try realistic examples",
            prompt: `Add realistic example presets to the interactive tool for "${lesson.title}".`,
          },
          {
            id: `workbench:formula:${at.beat.id}`,
            label: "Explain the calculation",
            prompt: `Keep the interactive tool and explain how its inputs determine the outputs for "${lesson.title}".`,
          },
        ];
    }
  }

  if (lesson.engine === "images") {
    const firstTitle =
      lesson.photos[0]?.title.replace(/^File:/, "") || lesson.config.imageQuery;
    return [
      {
        id: `images:parts:${at.beat.id}`,
        label: "Label more visible parts",
        prompt: `Focus closely on "${firstTitle}" and label additional exterior or functional parts in detail.`,
      },
      {
        id: `images:compare:${at.beat.id}`,
        label: "Compare two eras side by side",
        prompt: `Compare the design changes between two entries in "${lesson.title}" and highlight what changed visually.`,
      },
      {
        id: `images:closeup:${at.beat.id}`,
        label: "Inspect design engineering details",
        prompt: `Break down the signature engineering and functional details shown in "${lesson.title}".`,
      },
    ];
  }

  if (scene && scene.nodes.length > 0) {
    const activeIndex = Math.min(
      scene.nodes.length - 1,
      Math.floor(at.progress * scene.nodes.length),
    );
    const activeNode =
      (selectedNodeId && scene.nodes.find((n) => n.id === selectedNodeId)) ||
      scene.nodes[activeIndex];
    const peerNode =
      scene.nodes.find((n) => n.id !== activeNode.id) || activeNode;

    const chips: LessonFollowUpChip[] = [
      {
        id: `deepen:${activeNode.id}`,
        label: `Deepen: ${activeNode.label}`,
        prompt: `Go deeper on "${activeNode.label}" in step "${at.beat.title}" with concrete inputs and outputs.`,
      },
    ];
    if (peerNode.id !== activeNode.id) {
      chips.push({
        id: `compare:${activeNode.id}:${peerNode.id}`,
        label: `Compare ${activeNode.label} & ${peerNode.label}`,
        prompt: `Compare "${activeNode.label}" and "${peerNode.label}" in "${lesson.title}" and show how data flows between them.`,
      });
    }
    chips.push({
      id: `example:${at.beat.id}`,
      label: `Worked example: ${at.beat.title}`,
      prompt: `Show a step-by-step worked example for "${at.beat.title}" using real values.`,
    });
    return chips.slice(0, 3);
  }

  return [
    {
      id: `worked:${at.beat.id}`,
      label: `Worked example: ${at.beat.title}`,
      prompt: `Walk through a concrete worked example for "${at.beat.title}" in "${lesson.title}".`,
    },
    {
      id: `simpler:${at.beat.id}`,
      label: `Explain "${at.beat.title}" intuitively`,
      prompt: `Explain "${at.beat.title}" even more intuitively with a visual intuition check.`,
    },
    {
      id: `quiz:${at.beat.id}`,
      label: `Practice check for step ${at.index + 1}`,
      prompt: `Give me a follow-up variation on "${at.beat.title}" to test my understanding.`,
    },
  ];
}

/** Split narration text into spoken prefix and muted upcoming suffix based on beat progress. */
export function splitNarrationProgress(
  text: string,
  progress: number,
  active: boolean,
): { spoken: string; upcoming: string } {
  const clean = text.trim();
  if (!clean) return { spoken: "", upcoming: "" };
  if (!active) return { spoken: clean, upcoming: "" };
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  if (clamped >= 0.995) return { spoken: clean, upcoming: "" };
  const words = clean.split(/\s+/);
  if (words.length <= 2) return { spoken: clean, upcoming: "" };
  const count = Math.max(1, Math.ceil(words.length * clamped));
  return {
    spoken: words.slice(0, count).join(" "),
    upcoming: words.slice(count).join(" "),
  };
}
