/** Dumbledore in deep contemplation: wizard hat, half-moon spectacles, flowing beard, hand on chin, and swirling thought wisps. */
export function LearningSketch() {
  return (
    <svg
      viewBox="0 0 240 180"
      className="learning-sketch"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="sketch-hatch"
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-38)"
        >
          <path d="M0 0V6" opacity=".42" />
        </pattern>
      </defs>

      {/* Observatory halo & hatched night sky */}
      <path d="M46 151a74 74 0 1 1 144 0" opacity=".82" />
      <path d="M52 151a68 68 0 1 1 132 0" opacity=".48" />
      <path
        d="M53 79a65 65 0 0 1 130 0q-31 7-65 0t-65 0Z"
        fill="url(#sketch-hatch)"
        opacity=".5"
      />

      <g className="sketch-orbit">
        <circle cx="66" cy="56" r="2.4" fill="var(--mint)" stroke="none" />
        <path d="M68 53q5-5 11-8" stroke="var(--mint)" opacity=".5" />
      </g>
      {/* Crescent moon & twinkling stars */}
      <path d="M74 42a10 10 0 1 0 10 12 8 8 0 0 1-10-12Z" opacity=".85" />
      <path
        className="sketch-star"
        d="M64 81l2-5 2 5 5 2-5 2-2 5-2-5-5-2ZM167 43l1.6-4.4 1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6ZM181 74l1.4-3.6 1.4 3.6 3.6 1.4-3.6 1.4-1.4 3.6-1.4-3.6-3.6-1.4Z"
      />

      {/* Pointed wizard hat with curved brim & hanging tassel */}
      <path d="M84 61q32-9 66 0-33 5-66 0Z" />
      <path d="M90 57q9-34 40-46 7-2 9 4-9 8-10 21l16 21" />
      <path d="M90 52q27-7 53 0" opacity=".7" />
      <path d="M137 14q6 7 3 15" opacity=".75" />
      <path
        d="M112 31l1.2-3 1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2Z"
        opacity=".7"
      />

      {/* Face contour, pensive eyes & half-moon spectacles */}
      <path d="M97 62v15m38-15v15" opacity=".7" />
      <path d="M100 67q5-3 11-1m10 0q6-2 11 1" />
      <path d="M103 71.5q2.5-1.2 4.5 0m15.5 0q2.5-1.2 4.5 0" />
      <path d="M99 70h13q-6.5 9.5-13 0Zm13 0q4-2 7 0m0 0h13q-6.5 9.5-13 0Z" />
      <path d="M116 67l-1 11q1.5 2.5 3.5 1" />

      {/* Flowing hair over shoulders, mustache & long silver beard */}
      <path d="M93 61q-11 20-12 51m46-51q11 20 12 51" />
      <path d="M89 65q-6 17-5 40m55-40q6 17 5 40" opacity=".6" />
      <path d="M102 86q9-5 14-2 5-3 14 2-7 5-14 2-7 3-14-2Z" />
      <path d="M97 83q-3 31 8 58 11 10 22 0 11-27 8-58" />
      <path
        d="M104 95q-2 22 6 42m7-40q1 25-1 49m12-51q1 22-6 42"
        opacity=".65"
      />
      <path d="M109 135q7 3 14 0m-13 3q6 3 12 0" />

      {/* Draped scholar robes */}
      <path d="M88 106q-16 14-18 46m76-46q16 14 18 46" />
      <path d="M93 105l10 23m36-23-10 23" opacity=".65" />

      {/* Contemplative arm raised to stroke beard */}
      <path d="M74 152q-1-24 17-39 7-6 12-11" />
      <path d="M76 131q11-6 18 4" />
      <path d="M101 102q5-9 11-7-2 5-7 9m-2 2q6-6 10-4" />

      {/* Opposite arm, open spellbook, Pensieve thoughts & quill */}
      <g className="sketch-writing">
        <path d="M150 144q6-11 12-13 9 2 7 12" />
        <path d="M151 151q22-8 46-3l5 4h-54Z" />
        <path d="M158 147q18-6 36-2" opacity=".6" />
        <path d="M188 139l16-17m-10 10 7-4" opacity=".8" />
      </g>
      <g className="sketch-ink" stroke="var(--mint)">
        <path d="M166 144q5-2 9-1m3-1h4" />
      </g>
      <g fill="var(--mint)" stroke="none">
        <circle className="sketch-mote" cx="175" cy="117" r="2" />
        <circle className="sketch-mote second" cx="183" cy="110" r="1.5" />
      </g>

      {/* Swirling thought wisps rising into the night sky */}
      <g className="sketch-wisp">
        <path d="M161 91c13-11 5-28 19-35 12-6 19 8 8 16-7 5-12-2-6-7" />
        <path d="M150 70q14-8 16-22" opacity=".7" />
      </g>

      {/* Balance inkwell / hourglass on left */}
      <path d="M41 152l4-18h10l4 18M44 139q6 5 12 0" opacity=".8" />

      {/* Study desk ledge with subtle hatching */}
      <path d="M22 153q98-5 196 0l-6 7H26Z" />
      <path d="M31 162q92-3 174 0" opacity=".7" />
      <path
        d="M32 155l12 4m-1-5 12 4m0-4 12 4m104-4 12 4m-1-5 12 4m0-4 12 4"
        opacity=".55"
      />
    </svg>
  );
}
