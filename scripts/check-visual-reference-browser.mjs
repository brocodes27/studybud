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
const click = async (selector) => {
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  await wait(350);
};
const capture = async (name) => {
  const shot = await call("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(
    "output/visual-lessons/" + name + ".png",
    Buffer.from(shot.data, "base64"),
  );
};
try {
  await call("Runtime.enable");
  await call("Page.enable");
  await call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await call("Page.navigate", {
    url: process.env.APP_URL || "http://127.0.0.1:5188/",
  });
  await wait(1800);
  for (let i = 0; i < 30; i++) {
    if (await evaluate(`!!document.querySelector('.chat-ui')`)) break;
    await wait(500);
  }
  assert.equal(await evaluate(`!!document.querySelector('.chat-ui')`), true);
  assert.match(
    await evaluate("document.body.innerText"),
    /What would you like/,
  );
  assert.equal(
    await evaluate(
      'getComputedStyle(document.querySelector(".lesson-app")).backgroundColor',
    ),
    "rgb(21, 25, 26)",
  );
  await click('[aria-label="Use light theme"]');
  assert.equal(
    await evaluate(
      'getComputedStyle(document.querySelector(".lesson-app")).backgroundColor',
    ),
    "rgb(245, 247, 245)",
  );
  await click('[aria-label="Use dark theme"]');
  assert.equal(
    await evaluate(
      `document.querySelector('.lesson-sidebar').classList.contains('is-open')`,
    ),
    true,
  );
  await click('[aria-label="Open navigation"]');
  await click('[aria-label="Open navigation"]');
  assert.equal(
    await evaluate(
      `document.querySelector('.lesson-sidebar').classList.contains('is-open')`,
    ),
    true,
  );
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
  });
  await wait(80);
  assert.equal(
    await evaluate(
      `document.querySelector('.lesson-sidebar').classList.contains('is-open')`,
    ),
    false,
  );
  await click('[aria-label="Open navigation"]');
  await click(".lesson-sidebar nav button");
  assert.equal(
    await evaluate(`document.querySelectorAll('.tree-branch').length`),
    7,
  );
  await capture("curriculum-desktop");
  assert.ok(await evaluate(`document.querySelector('.tree-art').clientWidth > 700`));
  await evaluate(`document.querySelector('.tree-search input').focus()`);
  await call("Input.insertText", { text: "recursion" });
  await wait(150);
  assert.match(await evaluate(`document.querySelector('.tree-results').innerText`), /Recursion & trees/i);
  await click('.tree-results button');
  assert.match(await evaluate(`document.querySelector('.tree-course h2').textContent`), /Recursion & trees/i);
  assert.equal(await evaluate(`document.querySelectorAll('.tree-unit-pill').length`), 8);
  await capture("curriculum-branch-desktop");
  await click('.tree-back-button');
  await evaluate(`document.querySelectorAll('.tree-branch')[2].click()`);
  await wait(80);
  await click(".tree-course button");
  assert.equal(
    await evaluate(`document.querySelector('#home-prompt').value`),
    "",
  );
  assert.match(
    await evaluate(`document.querySelector('#home-prompt').placeholder`),
    /computer science/,
  );
  assert.equal(
    await evaluate(
      `document.querySelectorAll('.home-examples, .suggestion-row, .scene-container').length`,
    ),
    0,
  );
  await click('[aria-label="Search or ask a question"]');
  assert.equal(await evaluate("document.activeElement.id"), "home-prompt");
  const orbitPosition = await evaluate(`getComputedStyle(document.querySelector('.sketch-orbit')).transform`);
  await wait(200);
  assert.notEqual(await evaluate(`getComputedStyle(document.querySelector('.sketch-orbit')).transform`), orbitPosition);
  await call("Emulation.setEmulatedMedia", {features: [{name: "prefers-reduced-motion", value: "reduce"}]});
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.sketch-orbit')).animationName`), "none");
  await call("Emulation.setEmulatedMedia",{features: []});
  await capture("home-desktop");
  await call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await wait(100);
  assert.equal(
    await evaluate("document.documentElement.scrollWidth<=innerWidth"),
    true,
  );
  await capture("reference-lesson-mobile");
  await click('[aria-label="Open navigation"]');
  await click(".lesson-new");
  assert.match(
    await evaluate("document.body.innerText"),
    /What would you like/,
  );
  assert.equal(
    await evaluate("document.documentElement.scrollWidth<=innerWidth"),
    true,
  );
  await capture("home-mobile");
  assert.deepEqual(errors, []);
  console.log(
    "Reference UI verified: dark/light themes, drawer, Escape, seven tree branches, empty subject composer, no examples, focus, mobile home. No JavaScript exceptions.",
  );
} finally {
  ws.close();
}
