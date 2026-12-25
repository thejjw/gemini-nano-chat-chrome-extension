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
    title: "Attach selection to Gemini Nano Chat",
    contexts: ["selection"],
  });
  chrome.contextMenus.create({
    id: "use-page",
    title: "Use page in Gemini Nano Chat",
    contexts: ["page"],
    documentUrlPatterns: ["http://*/*", "https://*/*", "file:///*"],
  });
});

// Some menu selections flatten newlines. Restore layout only if the same text
// is still selected in the originating frame; inputs and restricted pages fall back.
async function readSelection(info, tabId) {
  const text = info.selectionText?.trim();
  if (!text || text.includes("\n")) return { type: "selection", text };
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [info.frameId ?? 0] },
      injectImmediately: true,
      func: () => window.getSelection()?.toString().trim(),
    });
    if (result?.includes("\n") && result.replace(/\s/g, "") === text.replace(/\s/g, "")) {
      return { type: "selection", text: result };
    }
  } catch {
    // Chrome still supplies the menu selection when script injection is blocked.
  }
  return { type: "selection", text };
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || !["send-selection", "use-page"].includes(info.menuItemId)) return;
  // Open before any await, while the context-menu gesture is still active.
  const opening = chrome.sidePanel.open({ windowId: tab.windowId });
  const item = info.menuItemId === "use-page"
    ? readPage(tab.id)
    : readSelection(info, tab.id);
  try {
    const [, share] = await Promise.all([opening, item]);
    if (share.text || share.error) await postToPanel(tab.windowId, share);
  } catch (error) {
    console.error("Could not open chat for this window:", error.message);
  }
});

chrome.windows.onRemoved.addListener(id => chrome.storage.session.remove(`share:${id}`));
