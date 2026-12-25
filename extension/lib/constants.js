/*
 * Gemini Nano Chat - constants.js
 * SPDX-License-Identifier: zlib-acknowledgement
 * Copyright (c) 2026 @thejjw
*/

export const SUPPORTED_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "es", name: "Spanish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "ja", name: "Japanese" },
];

export const DEFAULTS = {
  maxChats: 10,
  maxQueuedMessages: 5,
  defaultSystemPrompt: "You are a helpful, friendly assistant.",
  language: "en",
  showTimestamp: true,
  showPerfStats: true,
};

export const BOUNDS = {
  MAX_CHATS: { min: 1, max: 50 },
  MAX_QUEUED_MESSAGES: { min: 1, max: 20 },
};

export const PROMPT_API_URL = "https://developer.chrome.com/docs/ai/prompt-api";

export const STORAGE_KEYS = {
  DISCLAIMER_ACCEPTED: "disclaimerAccepted",
  SETTINGS: "settings",
  CHATS: "chats",
  ACTIVE_CHAT_ID: "activeChatId",
};

export const MESSAGE_ROLES = {
  SYSTEM: "system",
  USER: "user",
  ASSISTANT: "assistant",
};

// Include English for the default system prompt, even when answers use another language.
export function modelOptions(language, media = []) {
  const languages = language === "en" ? ["en"] : ["en", language];
  return {
    expectedInputs: [{ type: "text", languages }, ...media.map(type => ({ type }))],
    expectedOutputs: [{ type: "text", languages: [language] }],
  };
}
