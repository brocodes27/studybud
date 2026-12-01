import fs from "node:fs";
import assert from "node:assert/strict";
const list = await fetch("http://127.0.0.1:9223/json").then((r) => r.json());
const page = list.find((x) => x.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0;
const pending = new Map();
let errors = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.reject(m.error) : p.resolve(m.result);
  } else if (m.method === "Runtime.exceptionThrown")
    errors.push(
      m.params.exceptionDetails.text +
        ": " +
        (m.params.exceptionDetails.exception?.description || ""),
    );
});
const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, { resolve, reject });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const evaluate = async (expression) => {
  const r = await call("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await call("Runtime.enable");
  await call("Page.enable");
  await call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await call("Page.navigate", { url: "http://127.0.0.1:5188/tests/visual-scenes.html" });
  await wait(2200);
  const names = ["algorithms", "geometry", "projectile", "music", "breadboard", "language", "images"];
  for (const name of names) {
    await evaluate(`document.querySelector('button[data-engine="${name}"]').click()`);
    await wait(100);
    assert.equal(
      await evaluate(`!!document.querySelector('.scene-container')`),
      true,
    );
    const timeline = await evaluate(
      `(()=>{const el=document.querySelector('input[aria-label="Lesson timeline"]');return +el.max})()`,
    );
    assert.ok(timeline > 0);
    await evaluate(
      `document.querySelector('input[aria-label="Lesson timeline"]').scrollIntoView({block:'center',behavior:'instant'})`,
    );
    await wait(50);
    const rect = await evaluate(
      `(()=>{const r=document.querySelector('input[aria-label="Lesson timeline"]').getBoundingClientRect();return {x:r.x+r.width*.5,y:r.y+r.height/2}})()`,
    );
    await call("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: rect.x,
      y: rect.y,
      button: "left",
      clickCount: 1,
    });
    await call("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: rect.x,
      y: rect.y,
      button: "left",
      clickCount: 1,
    });
    await wait(50);
    assert.notEqual(
      await evaluate(
        "document.querySelector('.player-time').innerText.split('/')[0].trim()",
      ),
      "0",
    );
    console.log("Engine rendered:", name);
  }
  await evaluate(`document.querySelector('button[data-engine="algorithms"]').click()`);
  await wait(100);
  await evaluate(
    `document.querySelector('[aria-label="Play lesson"]').click()`,
  );
  await wait(650);
  assert.equal(
    await evaluate(`!!document.querySelector('[aria-label="Pause lesson"]')`),
    true,
  );
  await evaluate(
    `document.querySelector('[aria-label="Pause lesson"]').click()`,
  );
  const shot = await call("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(
    "output/visual-lessons/algorithm-desktop.png",
    Buffer.from(shot.data, "base64"),
  );
  await call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await wait(100);
  assert.equal(
    await evaluate("document.documentElement.scrollWidth<=window.innerWidth"),
    true,
  );
  const mobile = await call("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(
    "output/visual-lessons/algorithm-mobile.png",
    Buffer.from(mobile.data, "base64"),
  );
  // Two short, silent PCM clips exercise actual browser media events and authored
  // durations which deliberately differ from the recordings.
  const pcm = Buffer.alloc(44 + 8000);
  pcm.write("RIFF", 0); pcm.writeUInt32LE(pcm.length - 8, 4);
  pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(8000, 24); pcm.writeUInt32LE(16000, 28);
  pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
  pcm.write("data", 36); pcm.writeUInt32LE(8000, 40);
  const clip = "data:audio/wav;base64," + pcm.toString("base64");
  const handoff = await evaluate(`(async () => {
    const { playLecture } = await import('/src/learning/lessons/lecturePlayback.ts');
    const { createLesson } = await import('/supabase/functions/_shared/visual-lessons.ts');
    const lesson = createLesson('geometry');
    const question = lesson.beats.find(b => b.question);
    lesson.beats = [question, {...lesson.beats[0], id:'second'}];
    const element = new Audio();
    let ended = 0, chapterTwo = false, progress = 0;
    element.addEventListener('ended', () => { ended++; });
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { player.stop(); reject(Error('Clips failed to finish')); }, 8000);
      const player = playLecture({lesson, audio:{[question.id]:${JSON.stringify(clip)},second:${JSON.stringify(clip)}},
        element, position:0, onTime:t => { progress = t; if(t > question.durationMs) chapterTwo = true; },
        onBlocked:() => reject(Error('Browser blocked playback')), onMissingAudio:missing => { if(missing) reject(Error('Clip failed')); },
        onEnd:() => { clearTimeout(timeout); player.stop(); resolve({ended,chapterTwo,finished: progress === question.durationMs + lesson.beats[1].durationMs}); }
      });
    });
  })()`);
  assert.deepEqual(handoff,{ended:2,chapterTwo:true,finished:true});
  console.log("Both recorded clips finished continuously across an unanswered question.");
  assert.deepEqual(errors, []);
  console.log(
    "Browser checks passed: development fixture, seven engines, playback, mobile layout, zero JS exceptions.",
  );
} finally {
  ws.close();
}
