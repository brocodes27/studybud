// Development-only scene fixture; never part of the production entrypoint.
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  createLesson,
  ENGINES,
  parseConfig,
  type Engine,
  type Lesson,
} from "../supabase/functions/_shared/visual-lessons";
import { LessonScene } from "../src/learning/lessons/LessonScene";
import "../src/learning/lessons/lessons.css";

const now = "2026-11-19T00:00:00.000Z";

const LANGCHAIN_CODELAB_FIXTURE: Lesson = {
  schemaVersion: 1,
  id: "custom-pipeline-fixture",
  engine: "custom",
  title: "How a LangChain chain executes in Python",
  config: parseConfig({}),
  beats: [
    {
      id: "beat-0",
      title: "Prompt -> Model -> Parser execution",
      narration:
        "Follow chain.py line by line as the prompt template formats variables, invokes the model, and validates structured JSON output.",
      durationMs: 12000,
      event: 0,
      scene: {
        caption: "Live Python LCEL trace inspecting each payload from prompt formatting through Pydantic JSON output.",
        nodes: [],
        links: [],
        studio: {
          kind: "code-lab",
          filename: "chain.py",
          language: "python",
          visualType: "pipeline",
          code: [
            "prompt = ChatPromptTemplate.from_template('Summarize {topic} in JSON')",
            "model = ChatModel(temperature=0.2)",
            "parser = JsonOutputParser(schema=SummarySchema)",
            "chain = prompt | model | parser",
            "raw_prompt = prompt.invoke({'topic': 'neural attention'})",
            "completion = model.invoke(raw_prompt)",
            "result = parser.invoke(completion)",
          ],
          presets: [
            {
              label: "Prompt formatting",
              stepIndex: 0,
              note: "Renders template variables into a structured chat message.",
            },
            {
              label: "Model inference",
              stepIndex: 2,
              note: "Streams raw token completion from the LLM.",
            },
            {
              label: "Parsed JSON",
              stepIndex: 3,
              note: "Validates raw text into typed Python dict fields.",
            },
          ],
          steps: [
            {
              line: 5,
              status: "Formatting template variables into prompt messages",
              variables: [
                { name: "topic", value: "'neural attention'", changed: true },
                { name: "step", value: "'prompt'", changed: true },
              ],
              items: [
                { label: "PromptTemplate", sublabel: "Renders {topic}", state: "active", badge: "running" },
                { label: "ChatModel", sublabel: "temp=0.2", state: "idle" },
                { label: "OutputParser", sublabel: "JsonSchema", state: "idle" },
              ],
              inspector: {
                title: "Formatted ChatPromptValue",
                input: "{ 'topic': 'neural attention' }",
                output: "System: Answer concisely\nUser: Summarize neural attention in JSON",
                metrics: [
                  { label: "Prompt tokens", value: "24" },
                  { label: "Stage", value: "1 / 3" },
                ],
              },
            },
            {
              line: 4,
              status: "LCEL pipe operator wires output types cleanly",
              variables: [
                { name: "chain", value: "RunnableSequence(3 steps)", changed: true },
              ],
              items: [
                { label: "PromptTemplate", sublabel: "Done", state: "done" },
                { label: "ChatModel", sublabel: "Ready", state: "compare", badge: "pipe |" },
                { label: "OutputParser", sublabel: "JsonSchema", state: "idle" },
              ],
              inspector: {
                title: "LCEL Composition",
                input: "ChatPromptValue",
                output: "PromptTemplate -> ChatModel -> JsonOutputParser",
              },
            },
            {
              line: 6,
              status: "Model returns raw completion string with JSON payload",
              variables: [
                { name: "latency_ms", value: "380", changed: true },
                { name: "tokens", value: "62", changed: true },
              ],
              items: [
                { label: "PromptTemplate", sublabel: "Done", state: "done" },
                { label: "ChatModel", sublabel: "380 ms", state: "active", badge: "stream" },
                { label: "OutputParser", sublabel: "Waiting", state: "idle" },
              ],
              inspector: {
                title: "AIMessage Completion",
                input: "Summarize neural attention in JSON",
                output: "{\"concept\": \"Self-Attention\", \"mechanism\": \"Query-Key dot product\"}",
                metrics: [
                  { label: "Model", value: "gpt-4o-mini" },
                  { label: "Latency", value: "380 ms" },
                ],
              },
            },
            {
              line: 7,
              status: "Parser validates schema fields into Python dict",
              variables: [
                { name: "result['concept']", value: "'Self-Attention'", changed: true },
                { name: "valid", value: "True", changed: true },
              ],
              items: [
                { label: "PromptTemplate", sublabel: "Done", state: "done" },
                { label: "ChatModel", sublabel: "Done", state: "done" },
                { label: "OutputParser", sublabel: "Schema OK", state: "done", badge: "valid" },
              ],
              inspector: {
                title: "Validated Python Dictionary",
                input: "{\"concept\": \"Self-Attention\", ...}",
                output: "{ concept: 'Self-Attention', mechanism: 'Query-Key dot product' }",
                metrics: [
                  { label: "Schema check", value: "Pass" },
                  { label: "Keys", value: "2" },
                ],
              },
            },
          ],
        },
      },
    },
  ],
  sources: [],
  photos: [],
  createdAt: now,
};

const EXTRA_STUDIOS: Record<string, Lesson> = {
  "studio-sim": {
    schemaVersion: 1,
    id: "fixture-sim",
    engine: "custom",
    title: "Derivative as the limit of secant slopes",
    config: parseConfig({}),
    beats: [
      {
        id: "beat-0",
        title: "Tangent and secant slope on x squared",
        narration: "Move x0 and h to watch the secant line converge onto the tangent slope.",
        durationMs: 12000,
        event: 0,
        scene: {
          caption: "Drag x0 along the parabola and shrink h toward zero to inspect the derivative.",
          nodes: [],
          links: [],
          studio: {
            kind: "simulation",
            domain: "graph",
            xLabel: "x",
            yLabel: "f(x)",
            xRange: [-3, 4],
            yRange: [-1, 14],
            sliders: [
              { id: "x0", label: "Point x0", min: -2, max: 3, step: 0.25, value: 1.5 },
              { id: "dx", label: "Step h", min: 0.1, max: 2, step: 0.1, value: 1 },
            ],
            curves: [
              { label: "f(x) = x^2", expr: "x^2", tone: "blue", fill: true },
              { label: "f'(x) = 2x", expr: "2*x", tone: "mint", dashed: true },
            ],
            tangentAt: { curveIndex: 0, xVar: "x0", dxVar: "dx" },
            readouts: [
              { label: "f(x0)", formula: "x0^2", expr: "x0^2" },
              { label: "Instantaneous slope", formula: "2 * x0", expr: "2*x0" },
              { label: "Secant slope", formula: "((x0+dx)^2 - x0^2) / dx", expr: "((x0+dx)^2 - x0^2) / dx" },
            ],
          },
        },
      },
    ],
    sources: [],
    photos: [],
    createdAt: now,
  },
  "studio-matrix": {
    schemaVersion: 1,
    id: "fixture-matrix",
    engine: "custom",
    title: "Self-attention weight matrix",
    config: parseConfig({}),
    beats: [
      {
        id: "beat-0",
        title: "How each token weights context",
        narration: "Select any query token row to compare normalized softmax attention weights.",
        durationMs: 10000,
        event: 0,
        scene: {
          caption: "Query rows distribute 100% attention weight across key tokens.",
          nodes: [],
          links: [],
          studio: {
            kind: "anatomy",
            variant: "matrix",
            subtitle: "Query -> Key Attention %",
            matrix: {
              rowLabels: ["The", "cat", "sat", "quietly"],
              colLabels: ["The", "cat", "sat", "quietly"],
              values: [
                [48, 36, 10, 6],
                [18, 52, 22, 8],
                [8, 56, 26, 10],
                [6, 14, 58, 22],
              ],
              unit: "%",
              highlightRow: 3,
              explanation: "'quietly' attends strongest (58%) to the verb 'sat' that it modifies.",
            },
          },
        },
      },
    ],
    sources: [],
    photos: [],
    createdAt: now,
  },
  "studio-exchange": {
    schemaVersion: 1,
    id: "fixture-exchange",
    engine: "custom",
    title: "TCP three-way handshake",
    config: parseConfig({}),
    beats: [
      {
        id: "beat-0",
        title: "Synchronizing sequence numbers",
        narration: "Step through SYN, SYN-ACK, and ACK between client and server.",
        durationMs: 10000,
        event: 0,
        scene: {
          caption: "Three packets synchronize both directions before HTTP bytes flow.",
          nodes: [],
          links: [],
          studio: {
            kind: "anatomy",
            variant: "exchange",
            subtitle: "TCP Connection Setup",
            exchange: {
              actors: [
                { id: "client", label: "Browser", role: "Initiator", tone: "blue" },
                { id: "server", label: "Origin Server", role: ":443 Listener", tone: "mint" },
              ],
              messages: [
                {
                  from: "client",
                  to: "server",
                  label: "1. SYN (seq=100)",
                  payload: "FLAGS=SYN SEQ=100 WIN=65535",
                  detail: "Client proposes starting sequence number 100.",
                  tone: "blue",
                },
                {
                  from: "server",
                  to: "client",
                  label: "2. SYN-ACK (seq=500, ack=101)",
                  payload: "FLAGS=SYN,ACK SEQ=500 ACK=101",
                  detail: "Server acknowledges 100 (+1 = 101) and advertises its own sequence 500.",
                  tone: "mint",
                },
                {
                  from: "client",
                  to: "server",
                  label: "3. ACK (ack=501)",
                  payload: "FLAGS=ACK SEQ=101 ACK=501",
                  detail: "Connection enters ESTABLISHED state; TLS/HTTP traffic can begin.",
                  tone: "purple",
                },
              ],
            },
          },
        },
      },
    ],
    sources: [],
    photos: [],
    createdAt: now,
  },
  "studio-timeline": {
    schemaVersion: 1,
    id: "fixture-timeline",
    engine: "custom",
    title: "Key sequence-modeling milestones",
    config: parseConfig({}),
    beats: [
      {
        id: "beat-0",
        title: "From RNNs to Transformers",
        narration: "Explore how removing recurrence unlocked parallel sequence training.",
        durationMs: 10000,
        event: 0,
        scene: {
          caption: "Three architectural leaps across modern language modeling.",
          nodes: [],
          links: [],
          studio: {
            kind: "timeline",
            spanLabel: "Sequence Architectures · 1997–2020",
            events: [
              {
                marker: "1997",
                title: "LSTM Gates",
                tagline: "Mitigated vanishing gradients along sequential chains",
                detail: "Added forget, input, and output gates to carry long-range state across timesteps.",
                tone: "blue",
                metrics: [{ label: "Parallelism", value: "Sequential O(n)", pct: 22 }],
              },
              {
                marker: "2017",
                title: "Transformer Attention",
                tagline: "Replaced recurrence with self-attention heads",
                detail: "All tokens attend directly in constant path length, unlocking massive GPU batching.",
                tone: "mint",
                metrics: [{ label: "Parallelism", value: "Full Matrix O(1)", pct: 95 }],
              },
              {
                marker: "2020",
                title: "In-Context Scaling",
                tagline: "Zero-shot prompting across task formats",
                detail: "Scaling model parameters and pretraining tokens enabled few-shot generalization.",
                tone: "purple",
                metrics: [{ label: "Context window", value: "2k -> 128k+", pct: 88 }],
              },
            ],
          },
        },
      },
    ],
    sources: [],
    photos: [],
    createdAt: now,
  },
  "studio-notebook": {
    schemaVersion: 1,
    id: "fixture-notebook",
    engine: "custom",
    title: "Spanish Ser vs Estar in practice",
    config: parseConfig({}),
    beats: [
      {
        id: "beat-0",
        title: "Essence versus state",
        narration: "Compare permanent identity with current location or temporary condition.",
        durationMs: 10000,
        event: 0,
        scene: {
          caption: "Read both patterns carefully, then match each Spanish phrase to its meaning.",
          nodes: [],
          links: [],
          studio: {
            kind: "notebook",
            kicker: "GRAMMAR SHEET",
            entries: [
              {
                heading: "ser (to be · identity & origin)",
                badge: "trait / essence",
                example: "Ella es ingeniera de Madrid.",
                translation: "She is an engineer from Madrid.",
                callout: "Use ser for professions, nationalities, dates, and inherent qualities.",
              },
              {
                heading: "estar (to be · state & location)",
                badge: "location / mood",
                example: "El café está cerca, pero hoy estoy cansado.",
                translation: "The cafe is nearby, though today I am tired.",
                callout: "Even permanent geographic locations take estar in Spanish.",
              },
            ],
            practice: {
              prompt: "Match the pairs",
              pairs: [
                { left: "Soy estudiante", right: "I am a student (identity)" },
                { left: "Estoy en casa", right: "I am at home (location)" },
                { left: "La sopa está fría", right: "The soup is cold right now" },
              ],
            },
          },
        },
      },
    ],
    sources: [],
    photos: [],
    createdAt: now,
  },
  "music-minor": createLesson(
    "music",
    parseConfig({ root: 59, scaleMode: "minor", bpm: 96 }),
  ),
  "studio-images": {
    schemaVersion: 1,
    id: "fixture-images",
    engine: "images",
    title: "Standout Ford Mustangs & Exterior Parts",
    config: parseConfig({
      imageQuery: "Ford Mustang evolution",
      imageSlides: [
        {
          query: "1965 Ford Mustang Shelby GT350",
          marker: "1965",
          title: "1965 Shelby Mustang GT350",
          subtitle: "Stripped-back fastback geometry, twin Le Mans racing stripes, and open front intake.",
          partsToLabel: ["Front grille & pony badge", "Twin racing stripes", "Fastback roofline"],
        },
        {
          query: "1967 Shelby GT500 Mustang",
          marker: "1967",
          title: "1967 Shelby Mustang GT500",
          subtitle: "Twin center grille driving lamps, functional hood scoop, and sculpted rear quarter scoops.",
          partsToLabel: ["Center grille lamps", "Hood scoop", "Side intake scoop"],
        },
        {
          query: "1969 Ford Mustang Boss 429",
          marker: "1969",
          title: "1969 Ford Mustang Boss 429",
          subtitle: "Oversized functional Shaker-style hood scoop and wide fender stance engineered for NASCAR.",
          partsToLabel: ["Hood scoop", "Quad headlamps", "Fastback silhouette"],
        },
        {
          query: "Ford Mustang S650 2024",
          marker: "2024",
          title: "2024 Ford Mustang (S650)",
          subtitle: "Tri-bar LED signature lighting, sculpted aero splitter, and modern chiseled rear haunches.",
          partsToLabel: ["LED headlamp signature", "Lower splitter", "Sculpted fender"],
        },
      ],
    }),
    beats: [
      {
        id: "beat-0",
        title: "1965 Shelby Mustang GT350",
        narration: "Carroll Shelby turned the compact 1965 fastback into a track-bred icon with twin stripes and crisp lightweight bodywork.",
        durationMs: 9000,
        event: 0,
      },
      {
        id: "beat-1",
        title: "1967 Shelby Mustang GT500",
        narration: "By 1967, center-mounted high-beam lamps, deeper hood louvers, and side air scoops gave the big-block GT500 an unmistakable silhouette.",
        durationMs: 9000,
        event: 1,
      },
      {
        id: "beat-2",
        title: "1969 Ford Mustang Boss 429",
        narration: "Wide fenders and an enlarged functional hood scoop marked the homologation Boss 429 of 1969.",
        durationMs: 9000,
        event: 2,
      },
      {
        id: "beat-3",
        title: "2024 Ford Mustang (S650)",
        narration: "Six decades later, the S650 Mustang carries forward the long hood, short deck, and tri-bar lighting in sharp modern aerodynamics.",
        durationMs: 9000,
        event: 3,
        question: {
          prompt: "Which signature visual cue links classic 1960s fastbacks with modern Mustangs?",
          options: [
            "A rear-engine layout",
            "Long sculpted hood and fastback roofline",
            "Flip-up pop headlights",
          ],
          answer: 1,
          explanation: "Across six decades, Mustang proportions center on a long hood, short rear deck, and fastback sweep.",
        },
      },
    ],
    sources: [
      {
        title: "1965 Ford Shelby Mustang GT350",
        url: "https://commons.wikimedia.org/wiki/File:1965_Ford_Shelby_Mustang_GT350_(16026653599).jpg",
      },
      {
        title: "1967 Shelby Mustang GT500",
        url: "https://commons.wikimedia.org/wiki/File:Apollo_Bay_(AU),_Shelby_Mustang_GT500_--_2019_--_081017.jpg",
      },
      {
        title: "1969 Ford Mustang Boss 429",
        url: "https://commons.wikimedia.org/wiki/File:Leimershof_7._US-Car-Treffen_Ford_Mustang_Boss_429-20230909-RM-170329.jpg",
      },
      {
        title: "2024 Ford Mustang GT (S650)",
        url: "https://commons.wikimedia.org/wiki/File:2024_Ford_Mustang_GT,_Kingsville,_Ontario,_2025-06-29.jpg",
      },
    ],
    photos: [
      {
        url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/1965_Ford_Shelby_Mustang_GT350_%2816026653599%29.jpg/1280px-1965_Ford_Shelby_Mustang_GT350_%2816026653599%29.jpg",
        page: "https://commons.wikimedia.org/wiki/File:1965_Ford_Shelby_Mustang_GT350_(16026653599).jpg",
        title: "1965 Shelby Mustang GT350",
        credit: "Jeremy from Sydney, Australia",
        license: "CC BY 2.0",
        marker: "1965",
        subtitle: "Compact fastback proportions with signature Le Mans racing stripes and open honeycomb grille.",
        parts: [
          {
            x: 0.24,
            y: 0.44,
            width: 0.44,
            height: 0.16,
            label: "Front honeycomb grille & pony",
            detail: "Open lower-drag cooling opening bearing the classic running-pony bar emblem.",
          },
          {
            x: 0.29,
            y: 0.24,
            width: 0.24,
            height: 0.16,
            label: "Twin hood stripes & scoop",
            detail: "Wimbledon White paint crossed by parallel blue Guardsman racing stripes.",
          },
          {
            x: 0.71,
            y: 0.42,
            width: 0.14,
            height: 0.18,
            label: "Recessed circular headlamp",
            detail: "Deep-set round sealed-beam headlamp integrated cleanly into the front fender.",
          },
        ],
      },
      {
        url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Apollo_Bay_%28AU%29%2C_Shelby_Mustang_GT500_--_2019_--_081017.jpg/1280px-Apollo_Bay_%28AU%29%2C_Shelby_Mustang_GT500_--_2019_--_081017.jpg",
        page: "https://commons.wikimedia.org/wiki/File:Apollo_Bay_(AU),_Shelby_Mustang_GT500_--_2019_--_081017.jpg",
        title: "1967 Shelby Mustang GT500",
        credit: "Dietmar Rabich",
        license: "CC BY-SA 4.0",
        marker: "1967",
        subtitle: "Extended fiberglass nose housing twin center lamps, functional hood scoops, and side brake ducts.",
        parts: [
          {
            x: 0.33,
            y: 0.46,
            width: 0.22,
            height: 0.16,
            label: "Inboard driving lamps",
            detail: "Pair of high-beam lamps mounted side-by-side inside the recessed grille.",
          },
          {
            x: 0.27,
            y: 0.29,
            width: 0.36,
            height: 0.16,
            label: "Twin-snorkel hood scoop",
            detail: "Fiberglass forward-facing intake feeding cold air into the V8 bay.",
          },
          {
            x: 0.64,
            y: 0.48,
            width: 0.15,
            height: 0.2,
            label: "Upper & lower side scoops",
            detail: "Dual quarter-panel scoops ducting air toward cockpit and rear drums.",
          },
        ],
      },
      {
        url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Leimershof_7._US-Car-Treffen_Ford_Mustang_Boss_429-20230909-RM-170329.jpg/1280px-Leimershof_7._US-Car-Treffen_Ford_Mustang_Boss_429-20230909-RM-170329.jpg",
        page: "https://commons.wikimedia.org/wiki/File:Leimershof_7._US-Car-Treffen_Ford_Mustang_Boss_429-20230909-RM-170329.jpg",
        title: "1969 Ford Mustang Boss 429",
        credit: "Ermell",
        license: "CC BY-SA 4.0",
        marker: "1969",
        subtitle: "Aggressive 1969 sportsroof stance featuring a large center hood scoop and flared wheel arches.",
        parts: [
          {
            x: 0.24,
            y: 0.3,
            width: 0.32,
            height: 0.16,
            label: "Manually controlled hood scoop",
            detail: "Low-profile ram-air inlet feeding the massive 429-cubic-inch V8.",
          },
          {
            x: 0.12,
            y: 0.47,
            width: 0.25,
            height: 0.21,
            label: "Quad lamp recessed fascia",
            detail: "Dual outer and inner lamps framing a darkened horizontal grille.",
          },
          {
            x: 0.56,
            y: 0.44,
            width: 0.26,
            height: 0.32,
            label: "Flared wheel arch",
            detail: "Widened steel fender clearance stamped to fit wider performance tires.",
          },
        ],
      },
      {
        url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/72/2024_Ford_Mustang_GT%2C_Kingsville%2C_Ontario%2C_2025-06-29.jpg/1280px-2024_Ford_Mustang_GT%2C_Kingsville%2C_Ontario%2C_2025-06-29.jpg",
        page: "https://commons.wikimedia.org/wiki/File:2024_Ford_Mustang_GT,_Kingsville,_Ontario,_2025-06-29.jpg",
        title: "2024 Ford Mustang GT (S650)",
        credit: "Crisco 1492",
        license: "CC BY-SA 4.0",
        marker: "2024",
        subtitle: "Seventh-generation S650 chassis with three-bar LED headlamps and hexagonal aero grille.",
        parts: [
          {
            x: 0.18,
            y: 0.46,
            width: 0.28,
            height: 0.22,
            label: "Hexagonal grille & splitter",
            detail: "Sharp lower aero chin splitter channels cooling air and reduces front lift.",
          },
          {
            x: 0.14,
            y: 0.38,
            width: 0.16,
            height: 0.14,
            label: "Tri-bar LED headlamps",
            detail: "Sleek horizontal housing echoing the triple-element Mustang lighting cue.",
          },
          {
            x: 0.54,
            y: 0.46,
            width: 0.26,
            height: 0.3,
            label: "Multi-spoke alloy & rotor",
            detail: "Large ventilated disc assembly tucked inside a chiseled wheel arch.",
          },
        ],
      },
    ],
    createdAt: now,
  },
};

function Fixture() {
  const [lesson, setLesson] = useState<Lesson>(() => createLesson("algorithms"));
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const total = lesson.beats.reduce((sum, beat) => sum + beat.durationMs, 0);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setTime((t) => Math.min(t + 50, total)), 50);
    return () => clearInterval(timer);
  }, [playing, total]);

  const load = (next: Lesson) => {
    setLesson(next);
    setTime(0);
    setPlaying(false);
  };

  return (
    <main
      className="lesson-app"
      style={{ display: "block", padding: 20, minHeight: "100vh", height: "auto" }}
      data-engine={lesson.engine}
    >
      <nav style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
        {ENGINES.map((engine) => (
          <button
            key={engine}
            data-engine={engine}
            onClick={() => load(createLesson(engine as Engine))}
          >
            {engine}
          </button>
        ))}
        <button data-engine="custom" onClick={() => load(LANGCHAIN_CODELAB_FIXTURE)}>
          custom
        </button>
        {Object.entries(EXTRA_STUDIOS).map(([key, item]) => (
          <button key={key} data-engine={key} onClick={() => load(item)}>
            {key}
          </button>
        ))}
      </nav>
      <div className="scene-container">
        <LessonScene
          lesson={lesson}
          time={time}
          playing={playing}
          muted
          onConfigChange={(config) => setLesson(createLesson(lesson.engine, config))}
        />
      </div>
      <input
        type="range"
        aria-label="Lesson timeline"
        min={0}
        max={total}
        value={time}
        onChange={(e) => {
          setPlaying(false);
          setTime(+e.target.value);
        }}
        style={{ width: "90%" }}
      />
      <span className="player-time">
        {Math.floor(time / 1000)} / {Math.floor(total / 1000)}
      </span>
      <button
        aria-label={playing ? "Pause lesson" : "Play lesson"}
        onClick={() => setPlaying((v) => !v)}
      >
        {playing ? "Pause" : "Play"}
      </button>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
