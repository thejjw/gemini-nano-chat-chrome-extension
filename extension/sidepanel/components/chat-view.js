import * as storage from "../../lib/storage.js";
import { DEFAULTS } from "../../lib/constants.js";
import { listenForShares } from "../../lib/sharing.js";
import { readPage } from "../../lib/page-context.js";
import { renderMessageBubble, updateStreamingBubble, finalizeStreamingBubble } from "./message-bubble.js";
import { renderQueueView, renderEditDialog } from "./queue-view.js";
import { renderAttachmentInput } from "./attachment-input.js";

// Bind this composer and its pending messages to one live model session.
export function renderChatView(container, chat, aiManager, onChatUpdated, settings = {}) {
  const queue = [];
  const session = aiManager.getActiveSession();
  const signal = aiManager.sessionSignal;
  let running = false;
  let cancelled = false;
  let attaching = false;
  let editing = false;
  let failedSave = null;
  let scrollFrame = null;

  container.innerHTML = `
    <div class="chat-view">
      <div class="chat-messages" id="chat-messages" role="log" aria-label="Conversation" tabindex="0"></div>
      <div id="queue-container"></div>
      <div class="context-usage" id="context-usage"></div>
      <div id="chat-status" role="status"></div>
      <div id="save-actions" hidden>
        <button id="retry-save" class="btn btn-primary btn-sm">Retry save</button>
        <button id="skip-save" class="btn btn-secondary btn-sm">Continue without saving</button>
      </div>
      <div class="chat-input-area">
        <div id="references"></div>
        <div id="attachment-area"></div>
        <div class="chat-input-row">
          <textarea id="chat-input" aria-label="Message" placeholder="Type a message..." rows="1"></textarea>
          <button id="send-btn" class="btn btn-primary btn-sm" title="Send" aria-label="Send">➤</button>
          <button id="stop-btn" class="btn btn-secondary btn-sm" style="display:none" title="Stop response" aria-label="Stop response">⏹</button>
        </div>
      </div>
    </div>
  `;

  const messagesEl = container.querySelector("#chat-messages");
  const inputEl = container.querySelector("#chat-input");
  const sendBtn = container.querySelector("#send-btn");
  const stopBtn = container.querySelector("#stop-btn");
  const queueContainer = container.querySelector("#queue-container");
  const contextUsageEl = container.querySelector("#context-usage");
  const status = container.querySelector("#chat-status");
  const saveActions = container.querySelector("#save-actions");
  const attachmentHandler = renderAttachmentInput(container.querySelector("#attachment-area"), aiManager, busy => {
    attaching = busy;
    sendBtn.disabled = busy;
  }, report);

  const references = container.querySelector("#references");
  const questionRequired = "Write a question or instruction about the selected text before sending.";
  function clearQuestionHint() {
    if (status.textContent === questionRequired) report("");
  }
  const usePage = container.querySelector("#use-page");

  function receive(item) {
    if (!active()) return;
    if (item.error) {
      return report(references.childElementCount ? `${item.error} Your previous references are still attached.` : item.error);
    }
    const selection = item.type === "selection";
    const label = selection ? "Selected text" : `Page: ${item.title || "Current page"}`;
    const row = document.createElement("div");
    row.className = "reference";
    row.innerHTML = `<details><summary></summary><textarea rows="4"></textarea></details>
      <button type="button">Remove</button>`;
    const input = row.querySelector("textarea");
    input.dataset.source = item.type;
    input.dataset.label = label;
    input.setAttribute("aria-label", label);
    input.value = item.text;
    const summary = row.querySelector("summary");
    summary.textContent = selection
      ? `${label}: ${item.text.slice(0, 80)}`
      : `${item.truncated ? "First 6,000 characters · " : ""}${label}`;
    if (selection) input.oninput = () => { summary.textContent = `${label}: ${input.value.slice(0, 80)}`; };
    row.querySelector("button").onclick = () => {
      row.remove();
      clearQuestionHint();
      inputEl.focus();
    };
    references.append(row);
    references.scrollTop = references.scrollHeight;
    inputEl.focus();
  }

  usePage.onclick = async () => {
    usePage.disabled = true;
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return report("No active tab found.");
      receive(await readPage(tab.id));
    } finally {
      usePage.disabled = false;
    }
  };
  listenForShares(signal, receive).catch(error => report(`Cannot receive shared text: ${error.message}`));

  if (!chat.messages.length) {
    messagesEl.innerHTML = `<div class="empty-chat"><h2>What would you like to ask?</h2><p>Replies are generated on this device.</p><p>Enter sends. Shift+Enter adds a line.</p></div>`;
  }
  chat.messages.forEach(msg => renderMessageBubble(messagesEl, msg, false, settings));
  scrollToBottom();
  updateContextUsage();
  session.addEventListener("contextoverflow", updateContextUsage, { signal });
  session.addEventListener("quotaoverflow", updateContextUsage, { signal });

  function active() {
    return messagesEl.isConnected && !signal.aborted;
  }

  function report(message) {
    if (active()) status.textContent = message;
  }

  function updateContextUsage() {
    // Chrome 138 used inputUsage and inputQuota before the context API rename.
    const contextUsage = session.contextUsage ?? session.inputUsage;
    const contextWindow = session.contextWindow ?? session.inputQuota;
    const usage = Number.isFinite(contextUsage) && Number.isFinite(contextWindow)
      ? `Context: ${contextUsage}/${contextWindow} tokens` : "";
    contextUsageEl.textContent = aiManager.historyLimited
      ? `${usage} Some saved messages are outside the model’s context.` : usage;
  }

  inputEl.addEventListener("input", () => {
    clearQuestionHint();
    inputEl.style.height = "auto";
    inputEl.style.height = Math.min(inputEl.scrollHeight, 120) + "px";
  });
  inputEl.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!event.repeat) sendMessage();
  });
  inputEl.addEventListener("paste", event => {
    for (const file of event.clipboardData.files) {
      const type = file.type.split("/")[0];
      if (aiManager.supportsAttachment(type)) attachmentHandler.addAttachment(file, type);
    }
  });
  sendBtn.addEventListener("click", sendMessage);
  stopBtn.addEventListener("click", () => {
    if (!active()) return;
    cancelled = true;
    stopBtn.disabled = true;
    aiManager.abortGeneration();
  });
  container.querySelector("#retry-save").addEventListener("click", () => {
    const message = failedSave;
    if (!message || !active()) return;
    failedSave = null;
    saveActions.hidden = true;
    drain(message);
  });
  container.querySelector("#skip-save").addEventListener("click", () => {
    failedSave = null;
    cancelled = false;
    saveActions.hidden = true;
    report("Message not saved.");
    drain();
  });

  function sendMessage() {
    if (!active()) return;
    if (attaching) return report("Finish attaching or recording before sending.");
    if (failedSave) return report("Retry or skip the failed save before sending.");
    const limit = settings.maxQueuedMessages ?? DEFAULTS.maxQueuedMessages;
    if (queue.length >= limit) return report(`Queue full (${limit}). Wait or remove a queued message.`);
    let text = inputEl.value.trim();
    const parts = [];
    for (const input of references.querySelectorAll("textarea")) {
      if (!input.value.trim()) continue;
      if (!text && input.dataset.source === "selection") {
        inputEl.focus();
        return report(questionRequired);
      }
      parts.push({ type: "reference", label: input.dataset.label, value: input.value });
    }
    if (!text && parts.length) text = "Summarize the attached page text.";
    parts.push(...attachmentHandler.takeAttachments());
    if (!text && !parts.length) return;
    if (parts.length && text) parts.unshift({ type: "text", value: text });
    references.replaceChildren();
    inputEl.value = "";
    inputEl.style.height = "auto";
    inputEl.focus();
    queue.push({ role: "user", content: parts.length ? parts : text, timestamp: new Date().toISOString() });
    if (running || editing) renderQueue();
    else drain();
  }

  async function save(message) {
    try {
      const saved = await storage.addMessage(chat.id, message.role, message.content, message.perfStats);
      if (!saved) throw new Error("Chat no longer exists.");
    } catch (error) {
      if (active()) {
        failedSave = message;
        saveActions.hidden = false;
        report(`Message not saved: ${error.message}`);
      }
      return false;
    }
    if (!active()) return false;
    try {
      await onChatUpdated();
    } catch (error) {
      report(`Message saved, but the chat list could not refresh: ${error.message}`);
    }
    return active();
  }

  // Acquire the queue synchronously, before even the first storage operation.
  // A retry resumes at the failed write, never repeating a successful prompt.
  async function drain(retry = null) {
    if (running || failedSave || !active()) return;
    running = true;
    sendBtn.title = "Queue message";
    sendBtn.setAttribute("aria-label", sendBtn.title);
    try {
      while (active() && (retry || (!editing && queue.length))) {
        const message = retry ?? queue.shift();
        if (!retry) {
          renderQueue();
          messagesEl.querySelector(".empty-chat")?.remove();
          renderMessageBubble(messagesEl, message, false, settings);
          scrollToBottom();
        }
        retry = null;
        report("");
        const isUser = message.role === "user";
        stopBtn.style.display = isUser ? "inline-block" : "none";
        stopBtn.disabled = false;
        if (!await save(message) || !active()) break;
        if (isUser && !cancelled) {
          const answer = await generate(message.content);
          stopBtn.style.display = "none";
          if (!active() || (answer && !await save(answer))) break;
        } else if (cancelled) {
          report("Response stopped.");
        }
        cancelled = false;
      }
    } finally {
      running = false;
      stopBtn.style.display = "none";
      sendBtn.title = "Send";
      sendBtn.setAttribute("aria-label", sendBtn.title);
    }
  }

  async function generate(content) {
    const answer = { role: "assistant", content: "", timestamp: new Date().toISOString() };
    const bubble = renderMessageBubble(messagesEl, answer, true, settings);
    bubble.setAttribute("aria-busy", "true");
    scrollToBottom();
    const start = performance.now();
    let complete = false;
    try {
      await aiManager.sendStreamingMessage(content, chunk => {
        if (cancelled || !active()) return;
        const atEnd = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 48;
        answer.content += chunk;
        updateStreamingBubble(bubble, answer.content);
        if (atEnd) scrollToBottom();
      });
      if (!active() || cancelled) return;
      const durationMs = performance.now() - start;
      answer.perfStats = { durationMs };
      if (answer.content) {
        complete = true;
        return answer;
      }
      report("The model returned an empty response.");
    } catch (error) {
      if (error.name === "AbortError" || cancelled) report("Response stopped.");
      else if (error.name === "QuotaExceededError") report("Message too large for the model. Try a shorter prompt or fewer attachments.");
      else report(`Response failed: ${error.message}`);
    } finally {
      if (active()) {
        bubble.removeAttribute("aria-busy");
        if (answer.content) {
          finalizeStreamingBubble(bubble, answer.perfStats, settings);
          if (!complete) {
            const note = document.createElement("small");
            note.textContent = "Incomplete response · Not saved";
            bubble.append(note);
          }
        } else bubble.remove();
        updateContextUsage();
      }
    }
  }

  function renderQueue() {
    renderQueueView(queueContainer, queue, index => {
      queue.splice(index, 1);
      renderQueue();
    }, (from, to) => {
      const [item] = queue.splice(from, 1);
      queue.splice(to, 0, item);
      renderQueue();
    }, index => {
      const item = queue[index];
      const parts = Array.isArray(item.content) ? item.content : null;
      const text = parts?.find(part => part.type === "text");
      editing = true;
      function resume() {
        editing = false;
        renderQueue();
        drain();
      }
      renderEditDialog({ content: parts ? text?.value ?? "" : item.content }, newText => {
        if (!parts) item.content = newText;
        else if (text) text.value = newText;
        else parts.unshift({ type: "text", value: newText });
        resume();
      }, resume);
    }, () => {
      queue.length = 0;
      renderQueue();
    });
  }

  function scrollToBottom() {
    if (scrollFrame !== null) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = null;
      if (active()) messagesEl.scrollTop = messagesEl.scrollHeight;
    });
  }

  return function updateSettings(next) {
    settings = next;
    for (const el of messagesEl.querySelectorAll(".message-time")) el.hidden = settings.showTimestamp === false;
    for (const el of messagesEl.querySelectorAll(".message-perf")) el.hidden = settings.showPerfStats === false;
  };
}
