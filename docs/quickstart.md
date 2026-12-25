# Gemini Nano Chat quickstart

This Manifest V3 extension runs Gemini Nano in Chrome's side panel. No build, API key or package install is required.

1. Check the [Prompt API requirements](CHROME-PROMPT-API.md) and [Chrome's current guidance](https://developer.chrome.com/docs/ai/prompt-api).
2. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked** and select the repository's `extension` directory.
3. Click the toolbar action, review the terms and complete model setup. Check `chrome://on-device-internals` if Chrome cannot start the model.
4. Send a prompt, queue another, then reopen the panel to check the saved transcript. Test attachments only when Chrome enables those inputs.

5. Right-click selected text and choose **Attach selection to Gemini Nano Chat**. Check that the draft is unchanged and no reply starts until you send a question. Right-click the page background to attach a page snapshot instead. Check that **Remove** leaves the draft intact.

After editing, reload the extension in `chrome://extensions` and reopen the panel. Run `node --test tests/inference.test.mjs tests/storage.test.mjs tests/sharing.test.mjs` from the repository root with Node 24 or newer. These tests exercise session, storage and menu delivery edge cases without downloading a model; they do not replace a real-device check.
