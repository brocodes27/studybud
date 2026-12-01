import { useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  GitBranch,
  Leaf,
  Search,
  MessageSquare,
} from "lucide-react";
import type { Engine } from "../../../supabase/functions/_shared/visual-lessons";

interface BranchUnit {
  num: number;
  title: string;
  x: number;
  y: number;
  twigX: number;
  twigY: number;
}

interface BranchSpec {
  engine: Engine;
  label: string;
  color: string;
  tip: [number, number];
  bend: [number, number];
  prompt: string;
  units: BranchUnit[];
}

const ZOOM_COORDS: [number, number, number, number][] = [
  [64, 62, 660, 385],
  [38, 76, 445, 420],
  [46, 52, 515, 310],
  [20, 60, 265, 345],
  [66, 38, 665, 250],
  [44, 32, 470, 210],
  [62, 16, 610, 130],
  [24, 18, 290, 145],
];

function makeUnits(items: { title: string }[]): BranchUnit[] {
  return items.map((item, idx) => {
    const [x, y, twigX, twigY] = ZOOM_COORDS[idx];
    return {
      num: idx + 1,
      title: item.title,
      x,
      y,
      twigX,
      twigY,
    };
  });
}

const branches: BranchSpec[] = [
  {
    engine: "geometry",
    label: "Maths & data",
    color: "#d3bc5c",
    tip: [175, 245],
    bend: [355, 415],
    prompt: "Mathematics",
    units: makeUnits([
      { title: "Number & arithmetic" },
      { title: "Measurement & shape" },
      { title: "Pre-algebra" },
      { title: "Algebra 1" },
      { title: "Geometry" },
      { title: "Algebra 2" },
      { title: "Trigonometry & precalculus" },
      { title: "Calculus 1" },
    ]),
  },
  {
    engine: "projectile",
    label: "Sciences",
    color: "#8dbbaa",
    tip: [360, 100],
    bend: [460, 320],
    prompt: "Physics",
    units: makeUnits([
      { title: "Motion in a straight line" },
      { title: "Vectors & 2D kinematics" },
      { title: "Newton's laws" },
      { title: "Energy & work" },
      { title: "Momentum & collisions" },
      { title: "Gravity & orbits" },
      { title: "Waves & optics" },
      { title: "Thermodynamics" },
    ]),
  },
  {
    engine: "algorithms",
    label: "Technology",
    color: "#af94d1",
    tip: [590, 60],
    bend: [525, 310],
    prompt: "Computer science",
    units: makeUnits([
      { title: "Binary & counting bits" },
      { title: "Arrays & sorting" },
      { title: "Recursion & trees" },
      { title: "Graph search" },
      { title: "Dynamic programming" },
      { title: "Systems & memory" },
      { title: "Networks & protocols" },
      { title: "AI & language models" },
    ]),
  },
  {
    engine: "music",
    label: "Music",
    color: "#c282ad",
    tip: [815, 165],
    bend: [660, 355],
    prompt: "Music",
    units: makeUnits([
      { title: "Pitch & intervals" },
      { title: "Major scales & keys" },
      { title: "Natural minor scales" },
      { title: "Triads & inversions" },
      { title: "Circle of fifths" },
      { title: "Chord progressions" },
      { title: "Rhythm & drum grooves" },
      { title: "Melodic arrangement" },
    ]),
  },
  {
    engine: "breadboard",
    label: "Electronics",
    color: "#83b5cb",
    tip: [780, 100],
    bend: [610, 300],
    prompt: "Electronics",
    units: makeUnits([
      { title: "Charge & current" },
      { title: "Voltage & circuits" },
      { title: "Resistance & Ohm's law" },
      { title: "LEDs & polarity" },
      { title: "Series & parallel loops" },
      { title: "Capacitors & timing" },
      { title: "Logic gates" },
      { title: "Microcontrollers" },
    ]),
  },
  {
    engine: "language",
    label: "Languages",
    color: "#cda278",
    tip: [920, 295],
    bend: [690, 465],
    prompt: "Languages",
    units: makeUnits([
      { title: "Greetings & essentials" },
      { title: "Sounds & accent marks" },
      { title: "Everyday verbs" },
      { title: "Questions & replies" },
      { title: "Numbers & time" },
      { title: "Stories & tense" },
      { title: "Travel & directions" },
      { title: "Natural conversation" },
    ]),
  },
  {
    engine: "images",
    label: "Visual world",
    color: "#8eb596",
    tip: [85, 400],
    bend: [360, 480],
    prompt: "Visual exploration",
    units: makeUnits([
      { title: "Reading light & shadow" },
      { title: "Natural geometry" },
      { title: "Architecture & arches" },
      { title: "Historical machines" },
      { title: "Planet & landforms" },
      { title: "Flora & symmetry" },
      { title: "Anatomy & proportion" },
      { title: "Design & typography" },
    ]),
  },
];

export function KnowledgeTree({
  onSelect,
  onStart,
  chats,
  onOpen,
}: {
  onSelect: (engine: Engine) => void;
  onStart: (engine: Engine, title: string) => void;
  chats: { id: string; title: string }[];
  onOpen: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matchedUnits = needle
    ? branches.flatMap((branch, branchIndex) =>
        branch.units.flatMap((unit, unitIndex) =>
          `${branch.label} ${unit.title}`.toLowerCase().includes(needle)
            ? [{ branch, branchIndex, unit, unitIndex }]
            : [],
        ),
      )
    : [];
  const saved = chats.filter((chat) =>
    chat.title.toLowerCase().includes(needle),
  );
  const [selected, setSelected] = useState(0);
  const [zoomedBranch, setZoomedBranch] = useState<number | null>(null);
  const [selectedUnit, setSelectedUnit] = useState(0);

  const activeBranchIndex = zoomedBranch ?? selected;
  const branch = branches[activeBranchIndex];
  const unit = branch.units[selectedUnit] || branch.units[0];

  const selectBranch = (index: number) => {
    setSelected(index);
    setSelectedUnit(0);
    if (zoomedBranch !== null) {
      setZoomedBranch(index);
    }
  };

  return (
    <section className="knowledge-tree" aria-label="Interactive knowledge tree">
      <div className="tree-title">
        <div className="tree-title-row">
          <div>
            <h1>
              {zoomedBranch === null
                ? "Your knowledge tree"
                : `${branch.label} branch`}
            </h1>
            <p>
              {zoomedBranch === null
                ? "Pick a branch to explore, or find a topic across the tree."
                : `Choose one of ${branch.units.length} topics for your next lesson.`}
            </p>
          </div>
          {zoomedBranch !== null && (
            <button
              type="button"
              className="tree-back-button"
              onClick={() => setZoomedBranch(null)}
            >
              <ArrowLeft size={14} />
              All branches
            </button>
          )}
        </div>
      </div>

      <label className="tree-search">
        <Search size={16} aria-hidden="true" />
        <input
          aria-label="Search topics and saved lessons"
          placeholder="Search topics and saved lessons"
          type="search"
          maxLength={1900}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {needle ? (
        <div className="tree-results" aria-label="Search results">
          {saved.map((chat) => (
            <button key={chat.id} onClick={() => onOpen(chat.id)}>
              <MessageSquare size={16} />
              <span>
                {chat.title}
                <small>Saved lesson</small>
              </span>
              <ArrowRight size={15} />
            </button>
          ))}
          {matchedUnits.map(
            ({ branch: result, branchIndex, unit: item, unitIndex }) => (
              <button
                key={result.engine + item.num}
                onClick={() => {
                  setSelected(branchIndex);
                  setZoomedBranch(branchIndex);
                  setSelectedUnit(unitIndex);
                  setQuery("");
                }}
              >
                <Leaf size={16} />
                <span>
                  {item.title}
                  <small>{result.label}</small>
                </span>
                <ArrowRight size={15} />
              </button>
            ),
          )}
          {!saved.length && !matchedUnits.length && (
            <button onClick={() => onStart("custom", query.trim())}>
              <BookOpen size={16} />
              <span>
                Learn about “{query.trim()}”<small>Build a custom lesson</small>
              </span>
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      ) : zoomedBranch === null ? (
        <div className="tree-art">
          <svg
            viewBox="0 0 1100 680"
            role="img"
            aria-label="A branching learning tree. Choose an available subject using the labeled buttons."
          >
            <defs>
              <radialGradient id="tree-ground">
                <stop stopColor="#454f3b" stopOpacity=".45" />
                <stop offset="1" stopColor="var(--paper)" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="tree-trunk" x1="0" y1="0" x2="1" y2="0">
                <stop stopColor="#44443c" />
                <stop offset=".55" stopColor="#78705e" />
                <stop offset="1" stopColor="#393e36" />
              </linearGradient>
              <filter id="tree-glow">
                <feGaussianBlur stdDeviation="5" />
              </filter>
            </defs>
            <ellipse
              cx="550"
              cy="625"
              rx="430"
              ry="38"
              fill="url(#tree-ground)"
            />
            <path
              d="M515 626Q545 560 534 470Q524 402 479 342Q537 372 550 455Q553 323 606 253Q566 398 569 490Q568 574 596 626Z"
              fill="url(#tree-trunk)"
            />
            {branches.map((b, i) => {
              const active = i === selected;
              const [tx, ty] = b.tip;
              const [bx, by] = b.bend;
              const dx = tx - 550,
                dy = ty - 590;
              const normal = Math.atan2(dy, dx);
              return (
                <g key={b.engine}>
                  <path
                    d={`M550 600Q${bx} ${by} ${tx} ${ty}`}
                    fill="none"
                    stroke={b.color}
                    strokeWidth={active ? 5 : 3.5}
                    opacity={active ? 1 : 0.42}
                  />
                  {active && (
                    <path
                      d={`M550 600Q${bx} ${by} ${tx} ${ty}`}
                      fill="none"
                      stroke={b.color}
                      strokeWidth="12"
                      opacity=".24"
                      filter="url(#tree-glow)"
                    />
                  )}
                  {Array.from({ length: 11 }, (_, j) => {
                    const t = 0.28 + j * 0.061;
                    const x =
                        (1 - t) * (1 - t) * 550 +
                        2 * (1 - t) * t * bx +
                        t * t * tx,
                      y =
                        (1 - t) * (1 - t) * 600 +
                        2 * (1 - t) * t * by +
                        t * t * ty;
                    return [-1, 1].map((side) => {
                      const a = normal + side * (0.55 + (j % 3) * 0.13),
                        len = 39 + (j % 4) * 10,
                        endX = x + Math.cos(a) * len,
                        endY = y + Math.sin(a) * len;
                      return (
                        <g key={`${j}:${side}`}>
                          <path
                            d={`M${x} ${y}Q${(x + endX) / 2} ${y - 10} ${endX} ${endY}`}
                            fill="none"
                            stroke={active ? b.color : "#625f52"}
                            opacity={active ? 0.66 : 0.48}
                          />
                          {Array.from({ length: 4 }, (_, k) => {
                            const p = 0.2 + k * 0.23,
                              lx = x + (endX - x) * p,
                              ly = y + (endY - y) * p;
                            return (
                              <ellipse
                                key={k}
                                cx={lx}
                                cy={ly}
                                rx="7"
                                ry="3.3"
                                transform={`rotate(${(a * 180) / Math.PI + side * 38} ${lx} ${ly})`}
                                fill={k === 2 ? b.color : "#717062"}
                                opacity={active ? 0.76 : 0.46}
                              />
                            );
                          })}
                        </g>
                      );
                    });
                  })}
                </g>
              );
            })}
            {Array.from({ length: 45 }, (_, i) => {
              const x = 185 + i * 17.2,
                y = 620 + Math.sin(i * 2.4) * 7;
              return (
                <path
                  key={i}
                  d={`M${x} ${y + 8}q-3-11-7-13m7 13q0-18 6-21`}
                  fill="none"
                  stroke="#6e7562"
                  opacity=".35"
                />
              );
            })}
          </svg>
          {branches.map((b, i) => (
            <button
              key={b.engine}
              className={`tree-branch ${i === selected ? "selected" : ""}`}
              style={
                {
                  left: `${b.tip[0] / 11}%`,
                  top: `${Math.max(2, b.tip[1] / 6.8 - 7)}%`,
                  "--branch-color": b.color,
                } as CSSProperties
              }
              onClick={() => selectBranch(i)}
              onDoubleClick={() => {
                setSelected(i);
                setSelectedUnit(0);
                setZoomedBranch(i);
              }}
              aria-pressed={i === selected}
            >
              <i className="tree-bud" aria-hidden="true" />
              <span>{b.label}</span>
            </button>
          ))}
          <div className="tree-course">
            <span className="tree-course-kicker">
              <Leaf size={12} />
              SUBJECT
            </span>
            <h2>{branch.label}</h2>
            <p>{branch.units.length} topics</p>
            <div className="tree-course-actions">
              <button onClick={() => onSelect(branch.engine)}>
                <BookOpen size={15} />
                Ask a question <ArrowRight size={15} />
              </button>
              <button
                type="button"
                className="tree-zoom-button"
                onClick={() => {
                  setSelectedUnit(0);
                  setZoomedBranch(selected);
                }}
              >
                <GitBranch size={14} />
                Explore 8 units
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div
            className="tree-branch-bar"
            role="group"
            aria-label="Switch branch"
          >
            {branches.map((b, i) => (
              <button
                key={b.engine}
                className={`tree-branch is-bar ${i === activeBranchIndex ? "selected" : ""}`}
                style={{ "--branch-color": b.color } as CSSProperties}
                onClick={() => selectBranch(i)}
                aria-pressed={i === activeBranchIndex}
              >
                <i className="tree-bud" aria-hidden="true" />
                <span>{b.label}</span>
              </button>
            ))}
          </div>
          <div className="tree-art tree-art-zoomed">
            <svg
              viewBox="0 0 1100 540"
              role="img"
              aria-label={`Zoomed ${branch.label} branch showing ${branch.units.length} sequential learning units`}
            >
              <defs>
                <filter id="zoom-glow">
                  <feGaussianBlur stdDeviation="6" />
                </filter>
              </defs>
              <path
                d="M960 475Q720 445 530 355Q340 265 180 120"
                fill="none"
                stroke={branch.color}
                strokeWidth="12"
                opacity="0.22"
                filter="url(#zoom-glow)"
              />
              <path
                d="M960 475Q720 445 530 355Q340 265 180 120"
                fill="none"
                stroke={branch.color}
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              {branch.units.map((u, idx) => {
                const isSel = idx === selectedUnit;
                const ux = (u.x / 100) * 1100;
                const uy = (u.y / 100) * 540;
                const stemX = 960 - idx * 88;
                const stemY = 475 - idx * 44;
                return (
                  <g key={u.num}>
                    <path
                      d={`M${stemX} ${stemY}Q${(stemX + u.twigX) / 2} ${stemY - 22} ${u.twigX} ${u.twigY}`}
                      fill="none"
                      stroke={isSel ? branch.color : "#6e6b5e"}
                      strokeWidth={isSel ? 2.6 : 1.7}
                      opacity={isSel ? 0.95 : 0.65}
                    />
                    <line
                      x1={ux}
                      y1={uy}
                      x2={u.twigX}
                      y2={u.twigY}
                      stroke={isSel ? branch.color : "#8c8979"}
                      strokeWidth={1.3}
                      strokeDasharray="3 4"
                      opacity={0.75}
                    />
                    {[-22, 0, 22].map((off, leafIdx) => (
                      <ellipse
                        key={leafIdx}
                        cx={u.twigX + off * 0.7}
                        cy={u.twigY - leafIdx * 7}
                        rx="9"
                        ry="4"
                        transform={`rotate(${-30 + leafIdx * 24} ${u.twigX + off * 0.7} ${u.twigY - leafIdx * 7})`}
                        fill={isSel ? branch.color : "#717062"}
                        opacity={isSel ? 0.9 : 0.52}
                      />
                    ))}
                  </g>
                );
              })}
            </svg>
            {branch.units.map((u, idx) => (
              <button
                key={u.num}
                type="button"
                className={`tree-unit-pill ${idx === selectedUnit ? "selected" : ""}`}
                style={
                  {
                    left: `${u.x}%`,
                    top: `${u.y}%`,
                    "--branch-color": branch.color,
                  } as CSSProperties
                }
                aria-pressed={idx === selectedUnit}
                onClick={() => setSelectedUnit(idx)}
              >
                <span className="unit-num">{u.num}</span>
                <span>{u.title}</span>
              </button>
            ))}
            <div className="tree-course">
              <span className="tree-course-kicker">
                <Leaf size={12} />
                UNIT {unit.num} OF {branch.units.length}
              </span>
              <h2>{unit.title}</h2>
              <p>{branch.label}</p>
              <div className="tree-course-actions">
                <button onClick={() => onStart(branch.engine, unit.title)}>
                  <BookOpen size={15} />
                  Start lesson <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {!needle && chats.length > 0 && (
        <details className="saved-tree-lessons">
          <summary>
            Your saved lessons <span>{chats.length}</span>
          </summary>
          <div className="tree-results">
            {chats.map((chat) => (
              <button key={chat.id} onClick={() => onOpen(chat.id)}>
                <MessageSquare size={15} />
                <span>{chat.title}</span>
                <ArrowRight size={15} />
              </button>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
