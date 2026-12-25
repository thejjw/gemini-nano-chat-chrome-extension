/* SPDX-License-Identifier: zlib-acknowledgement
 * Copyright (c) 2026 @thejjw
 */

import { postToPanel } from "./lib/sharing.js";
import { readPage } from "./lib/page-context.js";

// A normal extension action grants activeTab; Chrome's built-in panel toggle does not.
chrome.action.onClicked.addListener(tab => chrome.sidePanel.open({ windowId: tab.windowId }));

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  chrome.contextMenus.create({
    id: "send-selection",
    title: "Send selection to Gemini Nano Chat",
    contexts: ["selection"],
  });
  chrome.contextMenus.create({
    id: "use-page",
    title: "Use page in Gemini Nano Chat",
    contexts: ["page"],
    documentUrlPatterns: ["http://*/*", "https://*/*", "file:///*"],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || !["send-selection", "use-page"].includes(info.menuItemId)) return;
  // Open before any await, while the context-menu gesture is still active.
  const opening = chrome.sidePanel.open({ windowId: tab.windowId });
  const item = info.menuItemId === "use-page"
    ? readPage(tab.id)
    : { type: "selection", text: info.selectionText?.trim() };
  try {
    const [, share] = await Promise.all([opening, item]);
    if (share.text || share.error) await postToPanel(tab.windowId, share);
  } catch (error) {
    console.error("Could not open chat for this window:", error.message);
  }
});

chrome.windows.onRemoved.addListener(id => chrome.storage.session.remove(`share:${id}`));
