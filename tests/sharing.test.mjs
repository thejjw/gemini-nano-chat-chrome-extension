import test from "node:test";
import assert from "node:assert/strict";
import { listenForShares, postToPanel } from "../extension/lib/sharing.js";

// One worker, two browser windows and a panel that may not exist at click time.
test("menu clicks survive panel startup, remain window-local and arrive only once", async t => {
  const saved = new Map();
  const listeners = new Set();
  let click;
  const opened = [];
  const original = globalThis.chrome;
  globalThis.chrome = {
    runtime: { onInstalled: { addListener() {} } },
    action: { onClicked: { addListener() {} } },
    contextMenus: { onClicked: { addListener(handler) { click = handler; } } },
    windows: { getCurrent: async () => ({ id: 7 }), onRemoved: { addListener() {} } },
    sidePanel: { open({ windowId }) { opened.push(windowId); } },
    storage: { session: {
      async get(key) { return { [key]: structuredClone(saved.get(key)) }; },
      async set(values) {
        for (const [key, newValue] of Object.entries(values)) {
          saved.set(key, newValue);
          for (const notify of listeners) notify({ [key]: { newValue } });
        }
      },
      async remove(key) { saved.delete(key); },
      onChanged: {
        addListener(fn) { listeners.add(fn); },
        removeListener(fn) { listeners.delete(fn); },
      },
    } },
  };
  t.after(() => { globalThis.chrome = original; });
  if (!navigator.locks) {
    const locks = new Map();
    Object.defineProperty(navigator, "locks", { configurable: true, value: {
      request(key, run) {
        const pending = (locks.get(key) || Promise.resolve()).then(run);
        locks.set(key, pending);
        return pending;
      },
    } });
    t.after(() => { delete navigator.locks; });
  }
  await import("../extension/service-worker.js");
  const send = (selectionText, windowId = 7) => click({ menuItemId: "send-selection", selectionText }, { windowId });
  const first = send("first");
  assert.deepEqual(opened, [7]);
  await Promise.all([first, send("other window", 8), send("second")]);
  const received = [];
  const controller = new AbortController();
  await listenForShares(controller.signal, item => received.push(item.text));
  assert.deepEqual(received, ["first", "second"]);
  await send("live");
  await navigator.locks.request("share:7", () => {});
  assert.deepEqual(received, ["first", "second", "live"]);
  chrome.scripting = { executeScript: async () => [{ result: "one\n  two" }] };
  await send("one two");
  await send("different selection");
  await navigator.locks.request("share:7", () => {});
  assert.deepEqual(received.splice(3), ["one\n  two", "different selection"]);
  controller.abort();
  await postToPanel(7, { type: "selection", text: "expired" });
  saved.get("share:7")[0].created = 0;
  await listenForShares(new AbortController().signal, item => received.push(item.text));
  assert.deepEqual(received, ["first", "second", "live"]);
  assert.equal(saved.get("share:8")[0].text, "other window");
});
