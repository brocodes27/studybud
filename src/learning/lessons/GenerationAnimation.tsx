import { useEffect, useState } from "react";
import type { Engine } from "../../../supabase/functions/_shared/visual-lessons";
import "./generation-animation.css";
export type GenerationTopic = Engine | "general";
/** This guess chooses loading artwork only; the model still handles any subject. */
export function generationTopic(
  prompt: string,
  engine?: Engine | null,
): GenerationTopic {
  if (engine && engine !== "custom") return engine;
  if (
    /\b(music|musical|chords?|scales?|minor|major|notes?|semitones?|whole-step|half-step|octave|harmony|piano|guitar|melody|drums?|rhythm|sequencer|bpm|tempo|clef)\b/i.test(
      prompt,
    )
  )
    return "music";
  if (
    /\b(projectile|velocity|gravity|ballistic|trajectory|launch)\b/i.test(
      prompt,
    )
  )
    return "projectile";
  if (
    /\b(circuit|breadboard|resistor|led|electronics?|voltage)\b/i.test(prompt)
  )
    return "breadboard";
  if (
    /\b(sort|sorting|algorithm|javascript|python|code|coding|programming|closures?)\b/i.test(
      prompt,
    )
  )
    return "algorithms";
  if (
    /\b(math|algebra|geometry|triangle|pythagor\w*|calculus|derivatives?|integral|fraction|equation)\b/i.test(
      prompt,
    )
  )
    return "geometry";
  if (
    /\b(vocabulary|french|spanish|german|romanian|japanese|pronunciation|language)\b/i.test(
      prompt,
    )
  )
    return "language";
  if (/\b(photos?|photographs?|images?|mustangs?)\b/i.test(prompt))
    return "images";
  return "general";
}
function Bulb() {
  return (
    <g>
      <path d="M120 102v-7c-13-10-12-29 3-35 18-7 34 9 27 24-2 5-7 8-9 12v6ZM121 106h19m-18 5h17m-14 5h11M126 96l-4-16 8 5 8-5-4 16M131 50v-6m-27 16-5-5m60 5 5-5m-63 24h-7m66 0h7" />
      <path d="M128 102h7" />
    </g>
  );
}
function WizardThinking() {
  return (
    <g className="generation-scholar" strokeWidth="2.1">
      <path d="M84 61q32-9 66 0-33 5-66 0Z" />
      <path d="M90 57q9-34 40-46 7-2 9 4-9 8-10 21l16 21" />
      <path d="M99 70h13q-6.5 9.5-13 0Zm13 0q4-2 7 0m0 0h13q-6.5 9.5-13 0Z" />
      <path d="M93 61q-11 20-12 51m46-51q11 20 12 51" />
      <path d="M97 83q-3 31 8 58 11 10 22 0 11-27 8-58" />
      <path d="M74 152q-1-24 17-39 7-6 12-11m-2 0q5-9 11-7" />
      <path className="generation-thought" pathLength="1" d="M161 91c13-11 5-28 19-35 12-6 19 8 8 16" stroke="var(--mint)" />
    </g>
  );
}
function Music() {
  return (
    <>
      <g className="generation-scene-a">
        <g opacity=".4">
          <path d="M35 62H225M35 75H225M35 88H225M35 101H225M35 114H225" />
        </g>
        <path
          className="generation-trace"
          pathLength="1"
          d="M59 124C28 121 68 83 64 53c-2-20-19-6-11 15l16 51c5 22-22 26-24 10"
        />
        <g className="generation-notes">
          <path d="M98 99V67m35 22V58m32 37V55l34-8v37M165 61l34-8" />
          <ellipse cx="92" cy="101" rx="6" ry="4" fill="currentColor" />
          <ellipse cx="127" cy="91" rx="6" ry="4" fill="currentColor" />
          <ellipse cx="159" cy="97" rx="6" ry="4" fill="currentColor" />
          <ellipse cx="193" cy="86" rx="6" ry="4" fill="currentColor" />
        </g>
      </g>
      <g className="generation-scene-b">
        <g className="generation-record">
          <circle
            cx="116"
            cy="98"
            r="43"
            fill="currentColor"
            fillOpacity=".08"
          />
          <circle cx="116" cy="98" r="38" opacity=".45" />
          <circle cx="116" cy="98" r="32" opacity=".3" />
          <circle cx="116" cy="98" r="26" opacity=".25" />
          <path
            d="M89 91a29 29 0 0 1 20-21m26 42a29 29 0 0 1-23 16"
            opacity=".5"
          />
        </g>
        <circle cx="116" cy="98" r="12" fill="currentColor" />
        <g stroke="var(--paper)">
          <path d="M111 100q5 6 10 0" />
          <path d="M112 94h.1m8 0h.1" strokeWidth="2.8" />
        </g>
        <path
          className="generation-arm"
          d="M185 48l-34 63-7-4 7-9 6 5m25-58 5-9 6 3-5 10ZM185 53a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z"
        />
        <g className="generation-floating-note">
          <path d="M127 66V50l13-3v15m-13-7 13-3" />
          <ellipse cx="123" cy="68" rx="4" ry="3" fill="currentColor" />
          <ellipse cx="136" cy="64" rx="4" ry="3" fill="currentColor" />
        </g>
      </g>
    </>
  );
}
function Maths() {
  return (
    <>
      <g className="generation-scene-a">
        <path d="M32 120H226l-6-5m6 5-6 5M48 115v12m52-12v12m52-12v12m52-12v12" />
        <path
          className="generation-trace"
          pathLength="1"
          d="M48 118q23-85 52 0q23-85 52 0q23-85 52 0"
          opacity=".55"
        />
        <g className="generation-pencil">
          <path d="m201 116 8-17 7 4-9 16-6 2ZM208 100l7 4" />
        </g>
        <g className="generation-labels" fill="currentColor" stroke="none">
          <text x="44" y="143">
            0
          </text>
          <text x="96" y="143">
            3
          </text>
          <text x="148" y="143">
            6
          </text>
          <text x="200" y="143">
            9
          </text>
          <text x="64" y="66">
            +3
          </text>
          <text x="116" y="66">
            +3
          </text>
          <text x="168" y="66">
            +3
          </text>
        </g>
      </g>
      <g className="generation-scene-b">
        <path d="M42 132H216M74 133V54" opacity=".35" />
        <path
          className="generation-trace"
          pathLength="1"
          d="M74 132V59L177 132ZM74 117h15v15"
        />
        <path d="M77 60H40v72h34m104 0v36H75v-36" opacity=".6" />
        <g className="generation-labels" fill="currentColor" stroke="none">
          <text x="43" y="102">
            a²
          </text>
          <text x="119" y="156">
            b²
          </text>
          <text x="127" y="94">
            c
          </text>
        </g>
      </g>
    </>
  );
}
function Drawing({ topic }: { topic: GenerationTopic }) {
  if (topic === "music") return <Music />;
  if (topic === "geometry") return <Maths />;
  if (topic === "breadboard")
    return (
      <g className="generation-breathe">
        <Bulb />
        <path
          className="generation-trace"
          pathLength="1"
          d="M121 115h-22v17H57V83h34m49 32h22v17h41V83h-34M57 76v14m146-14v14M91 83l5-6 7 12 7-12 7 6"
        />
      </g>
    );
  if (topic === "projectile")
    return (
      <>
        <path d="M35 133h190" opacity=".35" />
        <path
          className="generation-trace"
          pathLength="1"
          d="M53 129Q133-28 210 129"
          strokeDasharray="3 6"
        />
        <circle
          className="generation-ball"
          cx="53"
          cy="129"
          r="7"
          fill="currentColor"
          fillOpacity=".15"
        />
        <path d="M52 131V104m0 27h27" />
      </>
    );
  if (topic === "algorithms")
    return (
      <>
        <path d="M35 139h190" opacity=".35" />
        {[0, 1, 2, 3, 4].map((n) => (
          <rect
            key={n}
            className={`generation-bar bar-${n}`}
            x={60 + n * 30}
            y={64 + (n % 3) * 15}
            width="18"
            height={75 - (n % 3) * 15}
            rx="3"
            fill="currentColor"
            fillOpacity=".1"
          />
        ))}
        <path d="m31 80-12 13 12 13m198-26 12 13-12 13" opacity=".6" />
      </>
    );
  if (topic === "images")
    return (
      <g className="generation-breathe">
        <rect x="57" y="48" width="146" height="99" rx="7" />
        <path
          className="generation-trace"
          pathLength="1"
          d="m62 131 40-42 34 30 24-20 38 36"
        />
        <circle className="generation-floating-note" cx="162" cy="75" r="10" />
        <path
          d="M47 70V39h30m106 0h30v31M47 126v31h30m106 0h30v-31"
          opacity=".4"
        />
      </g>
    );
  return (
    <g className="generation-breathe">
      <path
        className="generation-trace"
        pathLength="1"
        d="M130 69q-35-20-75-6v78q39-14 75 6q34-20 75-6V63q-40-14-75 6ZM130 70v76"
      />
      <path
        d="M67 80q28-8 51 2m-51 12q28-8 51 2m-51 12q28-8 51 2m24-28q23-10 51-2m-51 16q23-10 51-2m-51 16q23-10 51-2"
        opacity=".4"
      />
      {topic === "language" ? (
        <g className="generation-labels" fill="currentColor" stroke="none">
          <text x="80" y="49">
            A
          </text>
          <text x="166" y="44">
            あ
          </text>
        </g>
      ) : (
        <path
          className="generation-floating-note"
          d="m132 31 3 9 9 3-9 3-3 9-3-9-9-3 9-3Zm-48 7 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"
        />
      )}
    </g>
  );
}
const labels: Record<GenerationTopic, string> = {
  music: "Setting up the studio…",
  geometry: "Setting up the shapes…",
  algorithms: "Working through the logic…",
  breadboard: "Connecting the ideas…",
  projectile: "Setting things in motion…",
  language: "Finding the right words…",
  images: "Finding the pictures…",
  custom: "Sketching your explanation…",
  general: "Sketching your explanation…",
};
export function GenerationAnimation({
  topic,
  stage,
}: {
  topic: GenerationTopic;
  stage?: string;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const timer = setTimeout(() => setReady(true), 1500);
    return () => clearTimeout(timer);
  }, [topic]);
  return (
    <div
      className={`generation-animation generation-${topic} ${ready ? "is-ready" : ""}`}
      data-topic={topic}
      role="status"
      aria-live="polite"
    >
      <svg
        viewBox="0 0 260 190"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <g className="generation-intro">
          <g className="generation-orbit">
            <path d="M130 15c-102-4-110 151-6 155 104 5 114-152 6-155Zm0 5c-95-4-103 141-6 145 98 5 107-142 6-145Z" />
            <path
              className="generation-spiral"
              d="M99 43c-52 45-21 111 30 100 52-13 35-78-3-68-30 9-10 45 11 27"
            />
          </g>
          <g transform="translate(64 46) scale(.56)">
            <WizardThinking />
          </g>
        </g>
        <g className="generation-subject">
          <Drawing topic={topic} />
          <path d="M15 157H245" opacity=".15" />
        </g>
      </svg>
      <p>
        {stage === "planning"
          ? "Planning how to show your topic…"
          : stage === "diagramming"
            ? "Building your visuals…"
            : stage === "synthesizing"
              ? "Giving your lesson a voice…"
              : stage === "publishing"
                ? "Putting the final pieces together…"
                : labels[topic]}
      </p>
    </div>
  );
}
