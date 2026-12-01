/** Shared, deterministic lesson format. No executable model output crosses this boundary. */
import { parseCustomScene, type CustomScene } from "./custom-scene.ts";
import { parsePdfSource, PDF_MAX_BEATS, type PdfSource } from "./pdf-source.ts";
export const TRUSTED_IMAGE_HOSTS = new Set([
  "upload.wikimedia.org",
  "thumb.wikimedia.org",
]);
export const ENGINES = [
  "algorithms",
  "geometry",
  "projectile",
  "music",
  "breadboard",
  "language",
  "images",
] as const;
export type NativeEngine = (typeof ENGINES)[number];
export type Engine = NativeEngine | "custom";
export interface PhotoPart {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  detail?: string;
}
export interface ImageSlideSpec {
  query: string;
  marker?: string;
  title?: string;
  subtitle?: string;
  partsToLabel?: string[];
}
export type Config = {
  language: string;
  values: number[];
  a: number;
  b: number;
  speed: number;
  angle: number;
  gravity: number;
  bpm: number;
  root: number;
  scaleMode: "major" | "minor";
  voltage: number;
  resistance: number;
  reversed: boolean;
  patterns: boolean[][];
  trackGains: number[];
  words: { word: string; meaning: string; stress: string }[];
  imageQuery: string;
  imageSlides?: ImageSlideSpec[];
};
export interface Beat {
  sourcePage?: number;
  id: string;
  title: string;
  narration: string;
  durationMs: number;
  event: number;
  scene?: CustomScene;
  question?: {
    prompt: string;
    options: string[];
    answer: number;
    explanation: string;
  };
  audioPath?: string;
}
export interface Photo {
  url: string;
  title: string;
  page: string;
  credit: string;
  license: string;
  beatId?: string;
  marker?: string;
  subtitle?: string;
  observation?: string;
  box?: { x: number; y: number; width: number; height: number; label: string };
  parts?: PhotoPart[];
}
export interface Lesson {
  pdf?: PdfSource;
  schemaVersion: 1;
  id: string;
  engine: Engine;
  title: string;
  config: Config;
  beats: Beat[];
  sources: { title: string; url: string }[];
  photos: Photo[];
  createdAt: string;
  parentId?: string;
}
export interface SortEvent {
  values: number[];
  compare: number[];
  swapped: boolean;
  comparisons: number;
  swaps: number;
  line: number;
  sorted: number;
}
export const DEFAULT_CONFIG: Config = {
  language: "fr-FR",
  values: [5, 1, 4, 2, 8],
  a: 3,
  b: 4,
  speed: 20,
  angle: 30,
  gravity: 9.81,
  bpm: 100,
  root: 60,
  scaleMode: "major",
  voltage: 5,
  resistance: 330,
  reversed: false,
  patterns: [
    Array.from({ length: 16 }, (_, i) => i % 4 === 0),
    Array.from({ length: 16 }, (_, i) => i % 8 === 0),
    Array.from({ length: 16 }, (_, i) => i % 8 === 4),
    Array.from({ length: 16 }, (_, i) => i % 2 === 0),
  ],
  trackGains: [0.35, 0.65, 0.4, 0.2],
  words: [
    { word: "bonjour", meaning: "hello", stress: "bon·jour" },
    { word: "merci", meaning: "thank you", stress: "mer·ci" },
    { word: "livre", meaning: "book", stress: "livre" },
  ],
  imageQuery: "Ford Mustang",
};
const object = (x: unknown): Record<string, unknown> => {
  if (!x || typeof x !== "object" || Array.isArray(x))
    throw new Error("Expected an object");
  return x as Record<string, unknown>;
};
const str = (x: unknown, max = 2000) => {
  if (typeof x !== "string" || !x.trim() || x.length > max)
    throw new Error("Invalid text");
  return x.trim();
};
const number = (x: unknown, min: number, max: number) => {
  if (typeof x !== "number" || !Number.isFinite(x) || x < min || x > max)
    throw new Error("Value outside the supported range");
  return x;
};
export function parseConfig(raw: unknown): Config {
  const x = object(raw);
  const c = { ...DEFAULT_CONFIG };
  for (const [key, min, max] of [
    ["a", 1, 12],
    ["b", 1, 12],
    ["speed", 1, 50],
    ["angle", 5, 85],
    ["gravity", 1, 20],
    ["bpm", 40, 200],
    ["root", 48, 72],
    ["voltage", 1, 12],
    ["resistance", 100, 10000],
  ] as const)
    if (x[key] !== undefined) c[key] = number(x[key], min, max);
  if (x.values !== undefined) {
    if (!Array.isArray(x.values) || x.values.length < 2 || x.values.length > 12)
      throw new Error("Use 2–12 array values");
    c.values = x.values.map((v) => number(v, 1, 100));
  }
  if (x.reversed !== undefined) {
    if (typeof x.reversed !== "boolean") throw new Error("Invalid polarity");
    c.reversed = x.reversed;
  }
  if (x.patterns !== undefined) {
    if (
      !Array.isArray(x.patterns) ||
      x.patterns.length !== 4 ||
      x.patterns.some(
        (row) =>
          !Array.isArray(row) ||
          row.length !== 16 ||
          row.some((v) => typeof v !== "boolean"),
      )
    )
      throw new Error("Use four tracks with sixteen steps each");
    c.patterns = x.patterns.map((row) => [...row]);
  }
  if (x.trackGains !== undefined) {
    if (!Array.isArray(x.trackGains) || x.trackGains.length !== 4)
      throw new Error("Use four track volumes");
    c.trackGains = x.trackGains.map((v) => number(v, 0, 1));
  }
  if (!Number.isInteger(c.root)) throw new Error("Use a whole MIDI note");
  if (x.scaleMode !== undefined) {
    if (x.scaleMode !== "major" && x.scaleMode !== "minor")
      throw new Error("Invalid scale mode");
    c.scaleMode = x.scaleMode;
  }
  if (x.language !== undefined) {
    c.language = str(x.language, 35);
    try {
      Intl.getCanonicalLocales(c.language);
    } catch {
      throw new Error("Invalid language tag");
    }
  }
  if (x.words !== undefined) {
    if (!Array.isArray(x.words) || x.words.length < 2 || x.words.length > 8)
      throw new Error("Use 2–8 vocabulary cards");
    c.words = x.words.map((v) => {
      const w = object(v);
      return {
        word: str(w.word, 80),
        meaning: str(w.meaning, 120),
        stress: str(w.stress, 120),
      };
    });
  }
  if (x.imageQuery !== undefined) c.imageQuery = str(x.imageQuery, 100);
  if (x.imageSlides !== undefined) {
    if (
      !Array.isArray(x.imageSlides) ||
      x.imageSlides.length < 1 ||
      x.imageSlides.length > 10
    ) {
      throw new Error("Use 1–10 image slides");
    }
    c.imageSlides = x.imageSlides.map((v) => {
      const s = object(v);
      const slide: ImageSlideSpec = { query: str(s.query, 120) };
      if (s.marker !== undefined) slide.marker = str(s.marker, 32);
      if (s.title !== undefined) slide.title = str(s.title, 120);
      if (s.subtitle !== undefined) slide.subtitle = str(s.subtitle, 240);
      if (s.partsToLabel !== undefined) {
        if (
          !Array.isArray(s.partsToLabel) ||
          s.partsToLabel.length < 1 ||
          s.partsToLabel.length > 8
        ) {
          throw new Error("Use 1–8 parts to label");
        }
        slide.partsToLabel = s.partsToLabel.map((p) => str(p, 60));
      }
      return slide;
    });
  }
  return c;
}
export function sortTrace(input: number[]): SortEvent[] {
  const values = [...input];
  const events: SortEvent[] = [
    {
      values: [...values],
      compare: [],
      swapped: false,
      comparisons: 0,
      swaps: 0,
      line: 1,
      sorted: 0,
    },
  ];
  let comparisons = 0,
    swaps = 0;
  for (let end = values.length - 1; end > 0; end--) {
    let changed = false;
    for (let i = 0; i < end; i++) {
      comparisons++;
      events.push({
        values: [...values],
        compare: [i, i + 1],
        swapped: false,
        comparisons,
        swaps,
        line: 5,
        sorted: values.length - end - 1,
      });
      if (values[i] > values[i + 1]) {
        [values[i], values[i + 1]] = [values[i + 1], values[i]];
        swaps++;
        changed = true;
        events.push({
          values: [...values],
          compare: [i, i + 1],
          swapped: true,
          comparisons,
          swaps,
          line: 6,
          sorted: values.length - end - 1,
        });
      }
    }
    if (!changed) break;
  }
  events.push({
    values: [...values],
    compare: [],
    swapped: false,
    comparisons,
    swaps,
    line: 10,
    sorted: values.length,
  });
  return events;
}
export function projectile(c: Config, t: number) {
  const angle = (c.angle * Math.PI) / 180,
    vx = c.speed * Math.cos(angle),
    vy0 = c.speed * Math.sin(angle),
    flight = (2 * vy0) / c.gravity;
  const time = Math.max(0, Math.min(t, flight));
  return {
    x: vx * time,
    y: Math.max(0, vy0 * time - (c.gravity * time * time) / 2),
    vx,
    vy: vy0 - c.gravity * time,
    flight,
    range: vx * flight,
    apex: (vy0 * vy0) / (2 * c.gravity),
  };
}
export function breadboardNet(hole: string): string {
  const m = /^([A-J])(\d{1,2})$/.exec(hole.toUpperCase());
  if (!m || +m[2] < 1 || +m[2] > 30) throw new Error("Use holes A1–J30");
  return `${+m[2]}:${m[1] < "F" ? "left" : "right"}`;
}
export const PYTHON = [
  "def bubble_sort(a):",
  "    for end in range(len(a)-1, 0, -1):",
  "        changed = False",
  "        for i in range(end):",
  "            if a[i] > a[i+1]:",
  "                a[i], a[i+1] = a[i+1], a[i]",
  "                changed = True",
  "        if not changed:",
  "            break",
  "    return a",
];
const templates: Record<
  NativeEngine,
  {
    title: string;
    steps: [string, string][];
    question: [string, string[], number, string];
  }
> = {
  algorithms: {
    title: "Bubble sort, one comparison at a time",
    steps: [
      [
        "Meet the array",
        "Bubble sort compares neighboring values. Follow the highlighted pair.",
      ],
      [
        "Compare neighbors",
        "If the left value is greater than the right value, swap them.",
      ],
      [
        "Make a pass",
        "After a full pass, the largest remaining value has reached its final position.",
      ],
      [
        "Repeat with a smaller range",
        "Repeat comparisons on the unsorted prefix. A pass with no swaps lets us stop early.",
      ],
      [
        "Read the result",
        "The array is sorted. Worst-case work grows quadratically with the number of elements.",
      ],
    ],
    question: [
      "Which input makes an early-exit bubble sort stop after one pass?",
      ["Already sorted", "Reverse sorted", "All random"],
      0,
      "A pass without a swap proves that the array is already sorted.",
    ],
  },
  geometry: {
    title: "Why the squares of the sides matter",
    steps: [
      [
        "A right triangle",
        "The two perpendicular sides are a and b. The side opposite the right angle is the hypotenuse c.",
      ],
      [
        "Build the squares",
        "A square built on side a has area a squared. On b, the area is b squared.",
      ],
      [
        "Compare the areas",
        "For a right triangle, a squared plus b squared equals c squared.",
      ],
      [
        "Change the side lengths",
        "Move the controls. The hypotenuse is computed from the two legs. Next, use four triangles to see a general area proof.",
      ],
      [
        "The area proof",
        "Four right triangles fill a square of side a plus b around a central square of side c. Subtract their areas: c squared equals a squared plus b squared.",
      ],
    ],
    question: [
      "If a = 3 and b = 4, what is c?",
      ["5", "7", "25"],
      0,
      "The sum of the squares is 9 + 16 = 25. Its square root is 5.",
    ],
  },
  projectile: {
    title: "One launch, two components",
    steps: [
      [
        "Resolve the launch",
        "The initial velocity has a horizontal and a vertical component.",
      ],
      [
        "Gravity changes vertical velocity",
        "With no air resistance, horizontal velocity stays constant. Vertical velocity decreases as gravity acts downward.",
      ],
      [
        "At the highest point",
        "At the apex, vertical velocity is zero. Horizontal motion continues.",
      ],
      [
        "Return to the ground",
        "The ball returns to its launch height. Change the angle to compare trajectories.",
      ],
    ],
    question: [
      "At the highest point, which component is zero?",
      ["Horizontal velocity", "Vertical velocity", "Both components"],
      1,
      "Gravity changes vertical velocity; the horizontal component remains constant in this ideal model.",
    ],
  },
  music: {
    title: "From intervals to a four-track groove",
    steps: [
      [
        "Find the root",
        "The highlighted key is the root note. Each adjacent key is one semitone away.",
      ],
      [
        "Build a major chord",
        "A major triad uses the root, four semitones above it, and seven semitones above it.",
      ],
      [
        "Follow the circle",
        "Moving clockwise around the circle of fifths moves up seven semitones each time.",
      ],
      [
        "Make a groove",
        "Edit the sixteen steps. Piano chords, kick, snare, and hi-hat each have their own volume. Tempo controls the speed.",
      ],
    ],
    question: [
      "How many semitones separate a root from its perfect fifth?",
      ["4", "7", "12"],
      1,
      "A perfect fifth spans seven semitones.",
    ],
  },
  breadboard: {
    title: "Connect an LED on a breadboard",
    steps: [
      [
        "Understand the rows",
        "Holes A through E share a connection on each numbered row. F through J share a separate connection across the center gap.",
      ],
      [
        "Place the resistor",
        "The resistor connects D13 to D17. These are different numbered rows, so the resistor is not shorted by the board.",
      ],
      [
        "Complete the path",
        "The positive supply connects to row 13, then through the resistor to row 17, then through the LED to row 18 and ground.",
      ],
      [
        "Check polarity and current",
        "A forward LED needs the correct polarity. This model assumes a two-volt forward drop and computes current through the resistor.",
      ],
    ],
    question: [
      "Are A12 and E12 connected inside this board?",
      ["Yes", "No", "Only across the gap"],
      0,
      "A through E share the same numbered left-side connection. F through J are separate.",
    ],
  },
  language: {
    title: "A few words, remembered through practice",
    steps: [
      [
        "Meet the words",
        "Read each word and its meaning. The syllable guide is a reading aid, not a recording of a native speaker.",
      ],
      [
        "Notice the sounds",
        "Say each word aloud. Target-language pronunciation audio requires an appropriate language voice.",
      ],
      [
        "Recall the meaning",
        "Hide the meanings and try to recall them before revealing the cards.",
      ],
      [
        "Match the pairs",
        "Choose a word and its matching meaning. You can retry until every pair is connected.",
      ],
    ],
    question: [
      "Which practice asks you to retrieve a memory?",
      ["Rereading the answer", "Recalling before revealing", "Only listening"],
      1,
      "Trying to recall before seeing an answer practices retrieval.",
    ],
  },
  images: {
    title: "Look closer at real photographs",
    steps: [
      [
        "Find the subject",
        "These photographs come from Wikimedia Commons. Open the original source to see the description and licensing information.",
      ],
      [
        "Compare visible details",
        "Switch photographs and select a region to inspect. Image titles identify the files; they do not independently establish a historical claim.",
      ],
      [
        "Make an observation",
        "Draw attention to a visible part with the annotation control. Regions selected by you are observations, not verified model identifications.",
      ],
    ],
    question: [
      "What should you check before reusing a photograph?",
      ["Only its size", "Its source and license", "Only its title"],
      1,
      "A photograph can have attribution or license requirements even when it is publicly viewable.",
    ],
  },
};
export function createLesson(
  engine: Engine,
  config: Config = DEFAULT_CONFIG,
): Lesson {
  if (engine === "custom")
    throw new Error("Custom lessons require generated content");
  const template = templates[engine];
  const trace = sortTrace(config.values);
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    engine,
    title: template.title,
    config: parseConfig(config),
    beats: template.steps.map(([title, narration], i, all) => ({
      id: `beat-${i}`,
      title,
      narration,
      durationMs: Math.max(5500, narration.length * 65),
      event: Math.round((i / (all.length - 1)) * (trace.length - 1)),
      ...(i === all.length - 1
        ? {
            question: {
              prompt: template.question[0],
              options: template.question[1],
              answer: template.question[2],
              explanation: template.question[3],
            },
          }
        : {}),
    })),
    sources: [],
    photos: [],
    createdAt: new Date().toISOString(),
  };
}
export function parseBox(raw: unknown): NonNullable<Photo["box"]> {
  const b = object(raw);
  const x = number(b.x, 0, 1),
    y = number(b.y, 0, 1),
    width = number(b.width, 0.01, 1),
    height = number(b.height, 0.01, 1);
  if (x + width > 1 || y + height > 1)
    throw new Error("Annotation lies outside the image");
  return { x, y, width, height, label: str(b.label, 80) };
}
export function parsePartBox(raw: unknown): PhotoPart {
  const b = object(raw);
  const box = parseBox(b);
  return {
    ...box,
    ...(b.detail !== undefined ? { detail: str(b.detail, 220) } : {}),
  };
}
export function parseLesson(raw: unknown): Lesson {
  const x = object(raw);
  if (
    x.schemaVersion !== 1 ||
    (x.engine !== "custom" && !ENGINES.includes(x.engine as NativeEngine))
  )
    throw new Error("Unsupported lesson version or engine");
  const pdf = x.pdf === undefined ? undefined : parsePdfSource(x.pdf);
  if (pdf && x.engine !== "custom")
    throw new Error("Invalid PDF lecture engine");
  const config = parseConfig(x.config);
  if (
    !Array.isArray(x.beats) ||
    x.beats.length < 1 ||
    x.beats.length > (pdf ? PDF_MAX_BEATS : 12)
  )
    throw new Error("Use 1–12 lesson beats");
  const beats = x.beats.map((v, i) => {
    const b = object(v);
    const beat: Beat = {
      id: `beat-${i}`,
      title: str(b.title, 150),
      narration: str(b.narration, 1500),
      durationMs: number(b.durationMs, 1000, 180000),
      event: Math.floor(number(b.event ?? 0, 0, 200)),
    };
    if (pdf) {
      beat.sourcePage = number(b.sourcePage, 1, pdf.pageCount);
      if (!Number.isInteger(beat.sourcePage))
        throw new Error("Invalid PDF page");
    } else if (x.engine === "custom") beat.scene = parseCustomScene(b.scene);
    if (b.audioPath !== undefined) beat.audioPath = str(b.audioPath, 500);
    if (b.question) {
      const q = object(b.question);
      if (
        !Array.isArray(q.options) ||
        q.options.length < 2 ||
        q.options.length > 5
      )
        throw new Error("Invalid question");
      beat.question = {
        prompt: str(q.prompt, 400),
        options: q.options.map((o) => str(o, 200)),
        answer: number(q.answer, 0, q.options.length - 1),
        explanation: str(q.explanation, 800),
      };
      if (!Number.isInteger(beat.question.answer))
        throw new Error("Invalid answer");
    }
    return beat;
  });
  const urls = (v: unknown) => {
    const url = new URL(str(v, 2000));
    if (url.protocol !== "https:") throw new Error("HTTPS source required");
    return url.href;
  };
  const photos: Photo[] = Array.isArray(x.photos)
    ? x.photos.slice(0, 10).map((v) => {
        const p = object(v);
        const url = urls(p.url);
        if (!TRUSTED_IMAGE_HOSTS.has(new URL(url).hostname))
          throw new Error("Untrusted image host");
        const beatId = p.beatId === undefined ? undefined : str(p.beatId, 16);
        if (beatId !== undefined && !beats.some((beat) => beat.id === beatId && beat.scene?.studio?.kind === "motion"))
          throw new Error("Unknown motion reference chapter");
        let parts: PhotoPart[] | undefined;
        if (p.parts !== undefined) {
          if (!Array.isArray(p.parts) || p.parts.length > 8) {
            throw new Error("Too many image part labels");
          }
          parts = p.parts.map((part) => parsePartBox(part));
        }
        return {
          url,
          title: str(p.title, 300),
          page: urls(p.page),
          credit: str(p.credit, 500),
          license: str(p.license, 200),
          ...(beatId ? { beatId } : {}),
          ...(p.marker !== undefined ? { marker: str(p.marker, 40) } : {}),
          ...(p.subtitle !== undefined
            ? { subtitle: str(p.subtitle, 300) }
            : {}),
          ...(p.observation ? { observation: str(p.observation, 200) } : {}),
          ...(p.box ? { box: parseBox(p.box) } : {}),
          ...(parts?.length ? { parts } : {}),
        };
      })
    : [];
  return {
    schemaVersion: 1,
    ...(pdf ? { pdf } : {}),
    id: str(x.id, 100),
    engine: x.engine as Engine,
    title: str(x.title, 160),
    config,
    beats,
    sources: Array.isArray(x.sources)
      ? x.sources.slice(0, 10).map((v) => {
          const s = object(v);
          return { title: str(s.title, 300), url: urls(s.url) };
        })
      : [],
    photos,
    createdAt: str(x.createdAt, 100),
    ...(x.parentId ? { parentId: str(x.parentId, 100) } : {}),
  };
}
export function locate(lesson: Lesson, time: number) {
  let start = 0;
  const total = lesson.beats.reduce((n, b) => n + b.durationMs, 0);
  const clamped = Math.max(0, Math.min(time, total));
  for (let i = 0; i < lesson.beats.length; i++) {
    const b = lesson.beats[i];
    if (clamped < start + b.durationMs || i === lesson.beats.length - 1)
      return {
        index: i,
        beat: b,
        local: clamped - start,
        progress: (clamped - start) / b.durationMs,
        start,
        total,
      };
    start += b.durationMs;
  }
  throw new Error("Empty lesson");
}
