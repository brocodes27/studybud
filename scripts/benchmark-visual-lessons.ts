import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import {
  ENGINES,
  createLesson,
  parseLesson,
  sortTrace,
  locate,
} from "../supabase/functions/_shared/visual-lessons.ts";
const rows = ENGINES.map((engine) => {
  const begin = performance.now();
  let bytes = 0;
  for (let i = 0; i < 100; i++) {
    const l = createLesson(engine);
    const serialized = JSON.stringify(l);
    bytes = Buffer.byteLength(serialized);
    parseLesson(JSON.parse(serialized));
    const trace = sortTrace(l.config.values);
    if (trace.length > 200) throw new Error("Trace too large");
    for (let t = 0; t < 30000; t += 100) locate(l, t);
  }
  const lesson = createLesson(engine);
  return {
    engine,
    meanCompileValidateAnd300SeeksMs: (performance.now() - begin) / 100,
    documentBytes: bytes,
    beats: lesson.beats.length,
    narrationCharacters: lesson.beats.reduce(
      (n, b) => n + b.narration.length,
      0,
    ),
    speechRequestsWithoutCache: lesson.beats.length,
  };
});
const report = {
  recordedAt: new Date().toISOString(),
  mode: "local deterministic benchmark",
  iterations: 100,
  providerCalls: 0,
  billingCost: null,
  latencySlo:
    "Requires a provider-backed run; local timings exclude queue/network/audio generation",
  rows,
};
writeFileSync(
  "docs/visual-lesson-benchmark.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report, null, 2));
