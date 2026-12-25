/* SPDX-License-Identifier: zlib-acknowledgement
 * Copyright (c) 2026 @thejjw
 */

// Let Chrome handle toolbar clicks even when the worker is asleep.
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});
