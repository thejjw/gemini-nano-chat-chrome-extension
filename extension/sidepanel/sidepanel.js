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
  settingsBtn.hidden = true;
  panel.replaceChildren();
  await ai.destroySession();
  language = await storage.getSetting("language");
  renderDownloadOverlay(panel, language, (selected) => {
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
  settingsBtn.hidden = true;
  updateSettings = null;
  panel.innerHTML = `<nav aria-label="Chats" inert></nav>
    <main><p class="loading" role="status">Opening chat...</p></main>`;
  const nav = panel.querySelector("nav");
  const content = panel.querySelector("main");
  try {
    await ai.destroySession();
    const id = await chooseChat();
    const chats = await storage.getChats();
    const chat = chats.find((item) => item.id === id) || chats[0] || await storage.createChat();
    if (chat.id !== id) await storage.setActiveChatId(chat.id);

    const refresh = () => renderChatList(nav, chat.id,
      (next) => navigate(async () => {
        await storage.setActiveChatId(next);
        return next;
      }),
      () => navigate(async () => (await storage.createChat()).id),
      (current) => {
        if (confirm("Delete this chat and its attachments?")) navigate(() => storage.deleteChat(current));
      });
    await refresh();
    try {
      await ai.createSessionForChat(chat);
      updateSettings = renderChatView(content, chat, ai, refresh, await storage.getAllSettings());
    } catch (error) {
      // Keep navigation accessible even when one saved conversation cannot load.
      showError(error, content);
    }
    nav.inert = false;
    settingsBtn.hidden = false;
    settingsBtn.onclick = () => openSettings(refresh).catch(showError);
  } catch (error) {
    showError(error);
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
