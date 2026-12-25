import test from "node:test";
import assert from "node:assert/strict";
import { AIManager } from "../extension/lib/ai-manager.js";

const chat = { systemPrompt: "Be concise.", messages: [] };
const user = content => ({ role: "user", content });
const assistant = content => ({ role: "assistant", content });
const image = { type: "image", value: "data:image/png;base64,AQID" };

function setup(t, overrides = {}) {
  const session = Object.assign(new EventTarget(), {
    history: [],
    async append(turn) { this.history.push(turn); },
    destroy() { this.destroyed = true; },
  });
  const previous = globalThis.LanguageModel;
  globalThis.LanguageModel = {
    availability: async () => "available",
    create: async () => session,
    ...overrides,
  };
  t.after(() => {
    if (previous === undefined) delete globalThis.LanguageModel;
    else globalThis.LanguageModel = previous;
  });
  return { manager: new AIManager(), session };
}

test("audio-only fallback skips unsupported image pairs without dropping later turns", async t => {
  const { manager, session } = setup(t, {
    availability: async ({ expectedInputs }) => expectedInputs.some(input => input.type === "image")
      ? "unavailable" : "available",
  });
  const messages = [user([image]), assistant("a photo"), user("next"), assistant("yes")];
  await manager.createSessionForChat({ ...chat, messages });
  assert.equal(manager.supportsAttachment("audio"), true);
  assert.equal(manager.supportsAttachment("image"), false);
  assert.equal(manager.historyLimited, true);
  assert.deepEqual(session.history, [[user("next"), assistant("yes")]]);
  assert.equal(messages[0].content[0].value, "data:image/png;base64,AQID");
});

test("creation can reject audio even after availability succeeds; restored images are Blobs", async t => {
  const { manager, session } = setup(t, {
    create: async ({ expectedInputs }) => {
      if (expectedInputs.some(input => input.type === "audio")) throw new DOMException("GPU", "NotSupportedError");
      return session;
    },
  });
  await manager.createSessionForChat({ ...chat, messages: [user([image])] });
  assert.equal(manager.supportsAttachment("audio"), false);
  assert.equal(manager.supportsAttachment("image"), true);
  const blob = session.history[0][0].content[0].value;
  assert.equal(blob.type, "image/png");
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), Uint8Array.of(1, 2, 3));
});

test("an oversized saved turn does not pin the transcript, discard the system prompt, or lose newer context", async t => {
  const { manager, session } = setup(t, {
    create: async ({ initialPrompts }) => {
      assert.deepEqual(initialPrompts, [{ role: "system", content: chat.systemPrompt }]);
      return session;
    },
  });
  session.append = async turn => {
    if (turn[0].content === "huge") throw new DOMException("too large", "QuotaExceededError");
    session.history.push(turn);
  };
  const messages = [user("first"), assistant("ok"), user("huge"), assistant("long"), user("last")];
  const stored = structuredClone(messages);
  await manager.createSessionForChat({ ...chat, messages });
  assert.deepEqual(messages, stored);
  assert.deepEqual(session.history, [[user("first"), assistant("ok")], [user("last")]]);
  assert.equal(manager.historyLimited, true);
  assert.equal(manager.supportsAttachment("audio"), true);
});

test("the user question stays separate from quoted text during generation and history restore", async t => {
  const { manager, session } = setup(t);
  const question = { type: "text", value: "What is the author claiming?" };
  const reference = { type: "reference", label: "Selected text", value: "First line\nSecond line" };
  const content = [question, reference];
  let sent;
  session.promptStreaming = async function* (input) {
    sent = input;
    yield "An answer";
  };
  await manager.createSessionForChat(chat);
  await manager.sendStreamingMessage(content, () => {});
  assert.deepEqual(sent[0].content[0], question);
  assert.equal(sent[0].content[1].type, "text");
  assert.match(sent[0].content[1].value, /Reference material.*Selected text.*\nFirst line\nSecond line/);
  await manager.createSessionForChat({ ...chat, messages: [user(content), assistant("An answer")] });
  assert.deepEqual(session.history[0][0], sent[0]);
});

test("Chrome 138 quota overflow marks restored history as incomplete", async t => {
  const { manager, session } = setup(t);
  session.append = async () => session.dispatchEvent(new Event("quotaoverflow"));
  await manager.createSessionForChat({ ...chat, messages: [user("previous")] });
  assert.equal(manager.historyLimited, true);
});

test("a stale session finishing creation cannot take over the selected chat", async t => {
  const started = Promise.withResolvers();
  const delayed = Promise.withResolvers();
  const stale = { destroy() { this.destroyed = true; } };
  const { manager, session } = setup(t, {
    create: async ({ initialPrompts }) => {
      if (!initialPrompts.length) return session;
      started.resolve();
      return delayed.promise;
    },
  });
  const first = manager.createSessionForChat(chat);
  await started.promise;
  await manager.createSessionForChat({ messages: [] });
  delayed.resolve(stale);
  await assert.rejects(first, { name: "AbortError" });
  assert.equal(stale.destroyed, true);
  assert.equal(manager.getActiveSession(), session);
});

test("late stream chunks cannot reach a detached chat or clear the new chat's stop controller", async t => {
  const { manager, session } = setup(t);
  const oldChunk = Promise.withResolvers();
  const newChunk = Promise.withResolvers();
  const chunks = [];
  session.promptStreaming = async function* () { yield await oldChunk.promise; };
  await manager.createSessionForChat(chat);
  const oldStream = manager.sendStreamingMessage("first", chunk => chunks.push(chunk));
  const next = Object.assign(new EventTarget(), {
    promptStreaming: async function* () { yield await newChunk.promise; },
  });
  globalThis.LanguageModel.create = async () => next;
  await manager.createSessionForChat(chat);
  session.dispatchEvent(new Event("contextoverflow"));
  assert.equal(manager.historyLimited, false);
  next.dispatchEvent(new Event("contextoverflow"));
  assert.equal(manager.historyLimited, true);
  const newStream = manager.sendStreamingMessage("second", chunk => chunks.push(chunk));
  oldChunk.resolve("stale");
  await assert.rejects(oldStream, { name: "AbortError" });
  manager.abortGeneration();
  newChunk.resolve("cancelled");
  await assert.rejects(newStream, { name: "AbortError" });
  assert.deepEqual(chunks, []);
});
