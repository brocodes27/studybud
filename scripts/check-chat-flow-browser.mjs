// Live UI acceptance in the isolated Chrome profile, with one disposable account.
import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const app = process.env.APP_URL || "http://127.0.0.1:5188";
assert.ok(["http://127.0.0.1:5188", "https://www.curveapp.tech"].includes(app));
const url = process.env.VITE_SUPABASE_URL;
assert.equal(new URL(url).hostname, "yjdcshkqgzcubniinwoc.supabase.co");
const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const client = createClient(url, process.env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const list = await fetch("http://127.0.0.1:9223/json").then((r) => r.json());
const ws = new WebSocket(
  list.find((p) => p.type === "page").webSocketDebuggerUrl,
);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0,
  userId;
const pending = new Map(),
  errors = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
  } else if (m.method === "Runtime.exceptionThrown")
    errors.push(m.params.exceptionDetails.text);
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
  if (r.exceptionDetails) throw new Error("Browser evaluation failed");
  return r.result.value;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (expression, label, timeout = 20000, failOnLessonError = false) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await evaluate(expression)) return;
    if (failOnLessonError) {
      const err = await evaluate(`document.querySelector('.lesson-error')?.textContent?.trim() || ''`);
      if (err) throw new Error(`${label} failed with lesson error: ${err}`);
    }
    await wait(500);
  }
  throw new Error("Timed out: " + label);
};
const click = async (selector) => {
  await evaluate(
    `(()=>{const element=document.querySelector(${JSON.stringify(selector)});element.focus();if(element instanceof SVGElement)element.dispatchEvent(new MouseEvent('click',{bubbles:true}));else element.click();})()`,
  );
  await wait(150);
};
const shot = async (name) => {
  const s = await call("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(
    `output/visual-lessons/${name}.png`,
    Buffer.from(s.data, "base64"),
  );
};
const ok = (r, label) => {
  if (r.error) throw new Error(label + ": " + r.error.message);
  return r.data;
};
try {
  await call("Runtime.enable");
  await call("Page.enable");
  await call("Page.addScriptToEvaluateOnNewDocument", { source: `
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function(...args) {
      if (this.src.includes('/object/sign/visual-lesson-audio/')) window.__testChapterAudio = this;
      return play.apply(this, args);
    };
  ` });
  await call("Page.bringToFront");
  await call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await call("Page.navigate", { url: app });
  await until(`!!document.querySelector('#home-prompt')`, "home");
  await evaluate("localStorage.clear();sessionStorage.clear()");
  await call("Page.reload");
  await wait(900);
  await until(`!!document.querySelector('#home-prompt')`, "fresh home");
  await click("#home-prompt");
  const custom = process.env.CHECK_CUSTOM_LESSON === "1";
  const question = custom
    ? "Explain how LangChain works with prompt templates, models, tools, memory, and output parsers in Python."
    : "Prove the Pythagorean theorem with legs 3 and 4";
  await call("Input.insertText", { text: question });
  await wait(100);
  assert.equal(
    await evaluate(`document.querySelector('#home-prompt').value`),
    question,
  );
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
    modifiers: 8,
    text: "\r",
    unmodifiedText: "\r",
  });
  await call("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Enter",
    code: "Enter",
    modifiers: 8,
  });
  assert.equal(await evaluate("location.pathname"), "/");
  assert.match(
    await evaluate(`document.querySelector('#home-prompt').value`),
    /\n/,
  );
  await evaluate(
    `document.querySelector('#home-prompt').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}))`,
  );
  assert.equal(await evaluate("location.pathname"), "/");
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
  });
  await until(`location.pathname==='/auth'`, "sign-in from send");
  await until(`!!document.querySelector('.chat-auth form')`, "sign-in form");
  assert.equal(
    (await evaluate(`sessionStorage.getItem('curve.chatDraft')`)).trim(),
    question,
  );
  await shot("chat-sign-in");
  console.log(
    "Anonymous flow: Enter submits, Shift+Enter adds a line, IME composition is preserved, sign-in keeps the draft.",
  );
  const email = `visual-chat-${randomUUID()}@example.invalid`,
    password = randomBytes(32).toString("hex");
  userId = ok(
    await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role: "student" },
      app_metadata: { deployment_test: true },
    }),
    "Test user",
  ).user.id;
  const plans = ok(
    await service.from("subscription_plans").select("id").limit(1),
    "Test plan",
  );
  ok(
    await service.from("subscriptions").insert({
      user_id: userId,
      plan_id: plans[0].id,
      status: "active",
      current_period_start: new Date(Date.now() - 60000).toISOString(),
      current_period_end: new Date(Date.now() + 3600000).toISOString(),
      payment_provider: "test",
    }),
    "Test entitlement",
  );
  const auth = ok(
    await client.auth.signInWithPassword({ email, password }),
    "Sign-in",
  );
  const key = `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
  await evaluate(
    `localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(JSON.stringify(auth.session))})`,
  );
  await call("Page.navigate", { url: app });
  await wait(900);
  await until(
    `!!document.querySelector('#home-prompt') && !!document.querySelector('[aria-label="Account menu"]')`,
    "main app without onboarding",
  );
  assert.equal(
    (await evaluate(`document.querySelector('#home-prompt').value`)).trim(),
    question,
  );
  await click("#home-prompt");
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
  });
  await until(
    `location.pathname.startsWith('/c/') && !!document.querySelector('[aria-label="Stop generating"]')`,
    "chat URL and stop control",
  );
  const chatPath = await evaluate("location.pathname");
  if (custom) {
    await until(
      `!!document.querySelector('.generation-animation svg')`,
      "custom generation SVG",
    );
    await until(
      `!!document.querySelector('.generation-orbit')`,
      "generation orbit renders",
    );
    await call("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    assert.equal(
      await evaluate(
        `getComputedStyle(document.querySelector('.generation-orbit')).animationName`,
      ),
      "none",
    );
    await call("Emulation.setEmulatedMedia", { features: [] });
  }
  assert.equal(
    await evaluate(`document.querySelectorAll('.lesson-message.user').length`),
    1,
  );
  await shot("chat-generating");
  await click(".lesson-sidebar > .lesson-new");
  await until(
    `location.pathname==='/' && !!document.querySelector('#home-prompt')`,
    "new chat",
  );
  assert.equal(
    await evaluate(`document.querySelector('#home-prompt').value`),
    "",
  );
  await until(
    `document.querySelectorAll('.lesson-chat-list > button').length===1`,
    "history",
  );
  await click(".lesson-chat-list > button");
  await until(`location.pathname===${JSON.stringify(chatPath)}`, "reopen chat");
  await until(
    `!!document.querySelector('.lesson-artifact') && !document.querySelector('[aria-label="Stop generating"]')`,
    "live narrated lesson",
    240000,
    true,
  );
  assert.ok(await evaluate(`!!document.querySelector('.scene-container')`));
  await until(`!!document.querySelector('[aria-label="Pause lesson"]') && Number(document.querySelector('[aria-label="Lesson timeline"]').value)>0`,
    "newly generated lesson starts and advances", 15000);
  await until(`(() => {
    const clip = window.__testChapterAudio;
    return clip && !clip.paused && !clip.muted && clip.volume > 0 && clip.currentTime > 0.35;
  })()`, "unmuted published chapter audio plays", 15000);
  const rms = await evaluate(`(async () => {
    const response = await fetch(window.__testChapterAudio.currentSrc);
    if (!response.ok) throw Error('Chapter audio could not be downloaded');
    const context = new OfflineAudioContext(1, 1, 24000);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    const samples = buffer.getChannelData(0);
    let energy = 0;
    for (const sample of samples) energy += sample * sample;
    return Math.sqrt(energy / samples.length);
  })()`);
  assert.ok(rms > 0.002, "The published ElevenLabs recording must contain audible samples");
  console.log("Published chapter played unmuted and its decoded waveform contained speech-level signal.");

  await click('[aria-label="Focus on lecture"]');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.lesson-conversation')).display`), "none");
  await click('[aria-label="Show captions"]');
  assert.ok(await evaluate(`document.querySelector('.lesson-caption').getBoundingClientRect().height > 0`));
  await click('[aria-label="Exit focus view"]');
  assert.equal(await evaluate(`document.body.innerText.includes('AG-UI')`), false);
  console.log("New revision autoplays and advances, with working focus view and captions.");

  if (custom) {
    assert.equal(
      await evaluate(`document.querySelector('.lesson-app').dataset.engine`),
      "custom",
    );
    assert.ok(await evaluate(`!!document.querySelector('.custom-studio')`));
    assert.equal(
      await evaluate(`!!document.querySelector('.custom-scene-board')`),
      false,
      "Expected bespoke interactive studio instead of a box-and-arrow flowchart",
    );
    const kind = await evaluate(
      `document.querySelector('.custom-studio')?.dataset.studioKind`,
    );
    assert.ok(
      ["code-lab", "simulation", "anatomy", "timeline", "notebook"].includes(
        kind,
      ),
    );
    assert.ok(
      await evaluate(
        `!!document.querySelector('.custom-studio button:not(:disabled)')`,
      ),
    );
    await click(".custom-studio button:not(:disabled)");
    const before = await evaluate(
      `document.querySelector('.custom-scene-caption').textContent`,
    );
    await click(".continue-button");
    assert.notEqual(
      await evaluate(
        `document.querySelector('.custom-scene-caption').textContent`,
      ),
      before,
    );
    const followup =
      "Add a concrete tool-calling example where the agent looks up weather data before parsing JSON output.";
    await click("#followup");
    await call("Input.insertText", { text: followup });
    await call("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Enter",
      code: "Enter",
    });
    await until(
      `!!document.querySelector('[aria-label="Stop generating"]')`,
      "custom revision queued",
    );
    await until(
      `!!document.querySelector('.revision-select') && !document.querySelector('[aria-label="Stop generating"]')`,
      "custom revision published",
      240000,
      true,
    );
    await until(`!!document.querySelector('[aria-label="Pause lesson"]') && Number(document.querySelector('[aria-label="Lesson timeline"]').value)>0`,
      "revised lesson autoplays", 18000, true);
    assert.match(
      await evaluate(`document.querySelector('.lesson-artifact').textContent`),
      /weather|tool|json|parser|langchain/i,
    );
    assert.ok(await evaluate(`!!document.querySelector('.custom-studio')`));
    assert.equal(
      await evaluate(`!!document.querySelector('.custom-scene-board')`),
      false,
    );
    const lessons = ok(
      await service
        .from("curve_visual_lessons")
        .select("document,parent_revision_id")
        .eq("chat_id", chatPath.split("/").at(-1)),
      "Verify generated revisions",
    );
    assert.equal(lessons.length, 2);
    assert.ok(
      lessons.every(
        ({ document }) =>
          document.engine === "custom" &&
          document.beats.every((beat) => beat.scene?.studio && beat.audioPath),
      ),
    );
    assert.ok(lessons.some((row) => row.parent_revision_id));
    console.log(
      "Custom interactive studio and follow-up rendered zero flowcharts, both with ElevenLabs narration.",
    );
  }
  await shot("chat-canvas-desktop");
  await click(".canvas-toggle");
  assert.equal(
    await evaluate(`!!document.querySelector('.lesson-stage')`),
    false,
  );
  await shot("chat-conversation-desktop");
  await call("Page.reload");
  await wait(900);
  await until(
    `!!document.querySelector('.lesson-artifact')`,
    "direct chat URL restore",
  );
  assert.equal(await evaluate("location.pathname"), chatPath);
  await click(".canvas-toggle");
  await call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await wait(300);
  assert.equal(
    await evaluate("document.documentElement.scrollWidth<=innerWidth"),
    true,
  );
  await shot("chat-conversation-mobile");
  await click(".canvas-toggle");
  await wait(200);
  assert.equal(
    await evaluate("document.documentElement.scrollWidth<=innerWidth"),
    true,
  );
  await shot("chat-canvas-mobile");
  assert.deepEqual(errors, []);
  console.log(
    "Signed-in flow passed: no onboarding gate, live generation, chat URL, background generation, history, reload, canvas toggle and mobile layout.",
  );
} finally {
  try {
    await evaluate("localStorage.clear();sessionStorage.clear()");
    await call("Page.navigate", { url: app });
  } catch {}
  if (userId) {
    ok(
      await service.from("curve_visual_chats").delete().eq("user_id", userId),
      "Chat cleanup",
    );
    const files = ok(
      await service.storage
        .from("visual-lesson-audio")
        .list(userId, { limit: 1000 }),
      "Audio listing",
    );
    if (files.length)
      ok(
        await service.storage
          .from("visual-lesson-audio")
          .remove(files.map((f) => `${userId}/${f.name}`)),
        "Audio cleanup",
      );
    await client.auth.signOut();
    await service.from("subscriptions").delete().eq("user_id", userId);
    ok(await service.auth.admin.deleteUser(userId), "Account cleanup");
    console.log("Disposable browser acceptance account and data cleaned up.");
  }
  ws.close();
}
