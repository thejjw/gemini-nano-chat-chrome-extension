/*
 * Gemini Nano Chat - storage.js
 * SPDX-License-Identifier: zlib-acknowledgement
 * Copyright (c) 2026 @thejjw
*/

import { DEFAULTS, BOUNDS, STORAGE_KEYS } from "./constants.js";

const { SETTINGS, DISCLAIMER_ACCEPTED, CHATS, ACTIVE_CHAT_ID } = STORAGE_KEYS;

// Each window has its own panel and JS context, but shares extension storage.
function write(operation) {
  return navigator.locks.request("nano-chat-storage", operation);
}

function limit(value, { min, max }, fallback) {
  return Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function normalizeSettings(settings) {
  const result = { ...DEFAULTS, ...settings };
  result.maxChats = limit(result.maxChats, BOUNDS.MAX_CHATS, DEFAULTS.maxChats);
  result.maxQueuedMessages = limit(result.maxQueuedMessages, BOUNDS.MAX_QUEUED_MESSAGES, DEFAULTS.maxQueuedMessages);
  return result;
}

// Read one normalized preference.
export async function getSetting(key) {
  return (await getAllSettings())[key];
}

// Apply defaults to older profiles without rewriting them.
export async function getAllSettings() {
  const result = await chrome.storage.local.get(SETTINGS);
  return normalizeSettings(result[SETTINGS]);
}

// Merge just the submitted fields under the shared write lock.
export function setSettings(changes) {
  return write(async () => {
    const current = await getAllSettings();
    const settings = normalizeSettings({ ...current, ...changes });
    await chrome.storage.local.set({ [SETTINGS]: settings });
    return settings;
  });
}

// Persist a single preference and return its normalized value.
export async function setSetting(key, value) {
  return (await setSettings({ [key]: value }))[key];
}

// Restore preferences without deleting conversations.
export function resetSettings() {
  return write(async () => {
    await chrome.storage.local.set({ [SETTINGS]: DEFAULTS });
    return { ...DEFAULTS };
  });
}

// Clear extension data, not the browser-managed model.
export function clearAllData() {
  return write(() => Promise.all([chrome.storage.local.clear(), chrome.storage.session.clear()]));
}

// Require an explicit acknowledgment before setup.
export async function getDisclaimerAccepted() {
  const result = await chrome.storage.local.get(DISCLAIMER_ACCEPTED);
  return result[DISCLAIMER_ACCEPTED] === true;
}

// Remember consent across extension upgrades.
export function setDisclaimerAccepted(value) {
  return write(() => chrome.storage.local.set({ [DISCLAIMER_ACCEPTED]: value }));
}

// Read saved conversations in creation order, newest first.
export async function getChats() {
  const result = await chrome.storage.local.get(CHATS);
  return result[CHATS] ?? [];
}

// Called only under the write lock, after any removal was approved.
async function insertChat(chats, settings) {
  const now = new Date().toISOString();
  const chat = {
    id: crypto.randomUUID(),
    title: "",
    systemPrompt: settings.defaultSystemPrompt || DEFAULTS.defaultSystemPrompt,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
  chats.unshift(chat);
  await chrome.storage.local.set({ [CHATS]: chats, [ACTIVE_CHAT_ID]: chat.id });
  return chat;
}

// Resolve stale selections and create the first conversation only once across windows.
export function openChat(id) {
  return write(async () => {
    const chats = await getChats();
    if (!chats.length) return insertChat(chats, await getAllSettings());
    const chat = chats.find(item => item.id === id) || chats[0];
    await chrome.storage.local.set({ [ACTIVE_CHAT_ID]: chat.id });
    return chat;
  });
}

// Decide retention from the same snapshot we commit, not a stale history picker.
export function createChat(confirmRemoval) {
  return write(async () => {
    const [settings, chats] = await Promise.all([getAllSettings(), getChats()]);
    const excess = chats.length + 1 - settings.maxChats;
    if (excess > 0) {
      if (!confirmRemoval?.(excess)) return null;
      chats.length -= excess;
    }
    return insertChat(chats, settings);
  });
}

function editChat(chatId, edit) {
  return write(async () => {
    const chats = await getChats();
    const chat = chats.find((candidate) => candidate.id === chatId);
    if (!chat) return null;
    const result = edit(chat);
    chat.updatedAt = new Date().toISOString();
    await chrome.storage.local.set({ [CHATS]: chats });
    return result;
  });
}

// Return null when another panel deleted the conversation.
export function addMessage(chatId, role, content, perfStats = null) {
  return editChat(chatId, (chat) => {
    const message = { role, content, timestamp: new Date().toISOString() };
    if (perfStats) message.perfStats = perfStats;
    chat.messages.push(message);
    if (role === "user" && !chat.title) {
      const text = typeof content === "string"
        ? content
        : content.find((p) => p.type === "text")?.value || (content[0]?.type === "audio" ? "Audio attachment" : "Image attachment");
      chat.title = text.substring(0, 60);
    }
    return message;
  });
}

// Remove a conversation and clear its selection in the same write.
export function deleteChat(chatId) {
  return write(async () => {
    const [chats, activeId] = await Promise.all([getChats(), getActiveChatId()]);
    const index = chats.findIndex((chat) => chat.id === chatId);
    if (index === -1) return;
    chats.splice(index, 1);
    const changes = { [CHATS]: chats };
    if (activeId === chatId) changes[ACTIVE_CHAT_ID] = null;
    await chrome.storage.local.set(changes);
  });
}

// Restore the last selected chat on opening.
export async function getActiveChatId() {
  const result = await chrome.storage.local.get(ACTIVE_CHAT_ID);
  return result[ACTIVE_CHAT_ID] ?? null;
}

