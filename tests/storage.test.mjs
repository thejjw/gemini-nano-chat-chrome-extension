import assert from "node:assert/strict";
import test from "node:test";
import * as storage from "../extension/lib/storage.js";
import { DEFAULTS, BOUNDS } from "../extension/lib/constants.js";

// A second module instance represents another window sharing only browser APIs.
import * as otherPanel from "../extension/lib/storage.js?second-panel";

function setup(t, initial = {}) {
  let data = structuredClone(initial);
  const local = {
    async get(key) {
      return { [key]: structuredClone(data[key]) };
    },
    async set(values) {
      Object.assign(data, structuredClone(values));
    },
    async clear() {
      data = {};
    },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "chrome");
  const session = new Map([["share:1", [{ text: "pending" }]]]);
  globalThis.chrome = { storage: { local, session } };
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "chrome", original);
    else delete globalThis.chrome;
  });

  // Node versions without Web Locks still need browser-style per-name queues.
  if (!navigator.locks) {
    const queues = new Map();
    const locks = {
      request(name, run) {
        const task = (queues.get(name) ?? Promise.resolve()).then(run);
        queues.set(name, task.catch(() => {}));
        return task;
      },
    };
    Object.defineProperty(navigator, "locks", { configurable: true, value: locks });
    t.after(() => { delete navigator.locks; });
  }
}

test("two panels can append to the same conversation without losing either turn", async (t) => {
  setup(t);
  const { id } = await storage.createChat();
  await Promise.all([
    storage.addMessage(id, "user", "first"),
    otherPanel.addMessage(id, "user", "second"),
  ]);
  const [chat] = await storage.getChats();
  assert.deepEqual(chat.messages.map(({ content }) => content), ["first", "second"]);
});

test("late replies cannot resurrect a deleted chat", async (t) => {
  setup(t);
  const { id } = await storage.createChat();
  await Promise.all([
    storage.deleteChat(id),
    otherPanel.addMessage(id, "assistant", "late"),
  ]);
  assert.deepEqual(await storage.getChats(), []);
  assert.equal(await storage.getActiveChatId(), null);
});

test("saving a lower limit keeps the active oldest chat until the next creation", async (t) => {
  setup(t);
  const oldest = await storage.createChat();
  const middle = await storage.createChat();
  const newer = await storage.createChat();
  await storage.openChat(oldest.id);
  await Promise.all([
    storage.setSettings({ maxChats: 2, showTimestamp: false }),
    otherPanel.setSetting("language", "ja"),
  ]);
  assert.equal(await storage.getSetting("language"), "ja");
  assert.equal(await storage.getActiveChatId(), oldest.id);
  assert.deepEqual(await storage.getChats(), [newer, middle, oldest]);
  const newest = await storage.createChat(count => count === 2);
  assert.deepEqual(await storage.getChats(), [newest, newer]);
  assert.equal(await storage.getActiveChatId(), newest.id);
});

test("two opening windows share the first chat and stale selection falls back safely", async t => {
  setup(t);
  const [first, second] = await Promise.all([storage.openChat(), otherPanel.openChat()]);
  assert.equal(first.id, second.id);
  assert.deepEqual(await storage.getChats(), [first]);
  assert.equal((await storage.openChat("removed")).id, first.id);
});

test("a concurrent creation cannot cause an unconfirmed eviction", async t => {
  setup(t);
  await storage.setSetting("maxChats", 2);
  const first = await storage.createChat();
  let victims;
  const [second, declined] = await Promise.all([
    otherPanel.createChat(),
    storage.createChat(count => { victims = count; return false; }),
  ]);
  assert.equal(victims, 1);
  assert.equal(declined, null);
  assert.deepEqual(await storage.getChats(), [second, first]);
  assert.equal(await storage.getActiveChatId(), second.id);
});

test("malformed stored limits and invalid input cannot empty history or disable queueing", async (t) => {
  setup(t, { settings: { maxChats: null, maxQueuedMessages: 1.5 } });
  assert.equal(await storage.getSetting("maxChats"), DEFAULTS.maxChats);
  assert.equal(await storage.getSetting("maxQueuedMessages"), DEFAULTS.maxQueuedMessages);
  const chat = await storage.createChat();
  await storage.setSetting("maxChats", NaN);
  const next = await storage.createChat();
  assert.deepEqual(await storage.getChats(), [next, chat]);
  assert.equal(await storage.setSetting("maxChats", -1), BOUNDS.MAX_CHATS.min);
  assert.equal(await storage.setSetting("maxQueuedMessages", 1000), BOUNDS.MAX_QUEUED_MESSAGES.max);
});

test("reset cannot be undone by a pending history write", async (t) => {
  setup(t);
  const { id } = await storage.createChat();
  await storage.setDisclaimerAccepted(true);
  await Promise.all([otherPanel.addMessage(id, "assistant", "result"), storage.clearAllData()]);
  assert.deepEqual(await storage.getChats(), []);
  assert.equal(await storage.getActiveChatId(), null);
  assert.equal(await storage.getDisclaimerAccepted(), false);
  assert.equal(chrome.storage.session.size, 0);
});
