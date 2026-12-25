/* SPDX-License-Identifier: zlib-acknowledgement
 * Copyright (c) 2026 @thejjw
 */

import { AIManager } from "../lib/ai-manager.js";
import * as storage from "../lib/storage.js";
import { renderVersionError } from "./components/version-error.js";
import { renderDisclaimerModal } from "./components/disclaimer-modal.js";
import { renderDownloadOverlay } from "./components/download-overlay.js";
import { renderSettingsPanel } from "./components/settings-panel.js";
import { renderChatList } from "./components/chat-list.js";
import { renderChatView } from "./components/chat-view.js";

const panel = document.getElementById("main-content");
const settingsBtn = document.getElementById("settings-btn");
const ai = new AIManager();
let language;
let updateSettings;
let generation = 0;

async function init() {
  if (!globalThis.LanguageModel) return renderVersionError(panel);
  if (await storage.getDisclaimerAccepted()) return setup();
  renderDisclaimerModal(panel, () => {
    storage.setDisclaimerAccepted(true).then(setup).catch(showError);
  }, () => {
    panel.innerHTML = `<section class="setup"><p>Review the terms to start chatting.</p>
      <button class="btn btn-primary">Review terms</button></section>`;
    panel.querySelector("button").onclick = () => init().catch(showError);
  });
}

async function setup() {
  const current = ++generation;
  settingsBtn.hidden = true;
  panel.replaceChildren();
  ai.destroySession();
  const saved = await storage.getSetting("language");
  if (current !== generation) return;
  language = saved;
  renderDownloadOverlay(panel, language, (selected) => {
    if (current !== generation) return;
    navigate(async () => {
      if (selected !== language) await storage.setSetting("language", selected);
      language = selected;
      ai.setLanguage(language);
      return storage.getActiveChatId();
    });
  });
}

function showError(error, container = panel) {
  container.innerHTML = `<section class="setup"><p role="alert"></p>
    <button class="btn btn-primary">Try again</button></section>`;
  container.querySelector("p").textContent = error.message;
  container.querySelector("button").onclick = () => init().catch(showError);
}

// Detach the old composer before awaiting storage so its queue cannot enter the next chat.
async function navigate(chooseChat) {
  const current = ++generation;
  settingsBtn.hidden = true;
  updateSettings = null;
  panel.innerHTML = `<nav aria-label="Chats" inert></nav>
    <main><p class="loading" role="status">Opening chat...</p></main>`;
  const nav = panel.querySelector("nav");
  const content = panel.querySelector("main");
  try {
    ai.destroySession();
    const id = await chooseChat();
    if (current !== generation) return;
    const chat = await storage.openChat(id);
    if (current !== generation) return;

    async function startNew() {
      // Keep the draft and current session intact if eviction is declined.
      nav.inert = settingsBtn.disabled = true;
      try {
        const created = await storage.createChat(count => {
          const oldest = count === 1 ? "the oldest chat" : `the ${count} oldest chats`;
          return confirm(`Starting a new chat will delete ${oldest} to stay within your history limit. Continue?`);
        });
        if (created && current === generation) navigate(() => created.id);
      } catch (error) {
        if (current === generation) alert(`Cannot create chat: ${error.message}`);
      } finally {
        nav.inert = settingsBtn.disabled = false;
      }
    }

    const refresh = () => renderChatList(nav, chat.id,
      next => navigate(() => next), startNew,
      id => {
        if (confirm("Delete this chat and its attachments?")) navigate(() => storage.deleteChat(id));
      });
    await refresh();
    if (current !== generation) return;
    // Restoring a long transcript must not block switching or deleting chats.
    nav.inert = false;
    settingsBtn.hidden = false;
    settingsBtn.onclick = () => openSettings(refresh).catch(showError);
    try {
      await ai.createSessionForChat(chat);
      if (current !== generation) return;
      const settings = await storage.getAllSettings();
      if (current !== generation) return;
      updateSettings = renderChatView(content, chat, ai, refresh, settings);
    } catch (error) {
      if (current === generation) showError(error, content);
    }
  } catch (error) {
    if (current === generation) showError(error);
  }
}

async function openSettings(refresh) {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Settings");
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  await renderSettingsPanel(dialog, (changed) => {
    dialog.close();
    if (changed) applySettings(refresh).catch(showError);
  });
  dialog.showModal();
}

async function applySettings(refresh) {
  const settings = await storage.getAllSettings();
  if (settings.language !== language) return setup();
  updateSettings?.(settings);
  await refresh();
}

init().catch(showError);
