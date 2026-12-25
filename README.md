# Gemini Nano Chat (Unofficial)

Chat with Gemini Nano in Chrome's side panel. This unofficial extension is not affiliated with or endorsed by Google.

## Features

- **Local AI:** Powered by the built-in Chrome Prompt API (Gemini Nano) for on-device processing.
- **Local history:** Chats and attachments stay in this Chrome profile. See [Privacy](PRIVACY).
- **Streaming replies:** Stop a response, queue follow-ups, or edit their order while you wait.
- **Attachments:** Paste an image, choose an image or audio file, or record audio when supported.
- **Languages:** English, Spanish, Japanese, French and German, subject to Chrome's model support.
- **No API Keys:** Fully utilizes the browser's built-in AI capabilities, so no external API keys or subscriptions are required.

## Requirements

To use Gemini Nano Chat, you must meet the hardware and browser requirements for the built-in AI:

- **Browser**: Chrome version 138 or higher in a regular window. Incognito is disabled to keep private browsing content out of persistent chat history.
- **Hardware**: 16 GB RAM and 4 CPU cores, or a GPU with more than 4 GB VRAM. Audio requires a GPU.
- **Setup**: At least 22 GB free on the Chrome profile drive and an unmetered connection for the first download.

For full details, see the official [Chrome Built-in AI Documentation](https://developer.chrome.com/docs/ai/prompt-api).

## Installation

1. Download or clone this repository.
2. Go to `chrome://extensions` in your Chrome browser.
3. Enable "Developer mode" (top right).
4. Click "Load unpacked" and select the `extension` folder.

**Also available on the [Chrome Web Store](https://chromewebstore.google.com/detail/gemini-nano-chat-unoffici/gmakmkbabhpggomefcdggdncdbpbajpo)**
_(Note: The Chrome Web Store version may not always have the latest updates.)_

## Usage

- Click the extension icon to open the Gemini Nano Chat in your browser's side panel.
- Review the terms. If Chrome needs the model, choose **Download model** and keep the panel open. If setup fails, check `chrome://on-device-internals` and select **Check again**.
- Press Enter to send or Shift+Enter for a new line. Sending during a reply queues the next prompt. Switching chats or languages ends the current session and discards unsent drafts and queued messages.
- Use **Settings** to change language, history and queue limits, or the system prompt for new chats. Lowering the history limit takes effect when you start a new chat.
- A saved chat may exceed the model's context window. The transcript stays visible even if the model cannot use every turn.

### Ask about a selection or page

- **Ask about selected text:** Highlight text, right-click and choose **Attach selection to Gemini Nano Chat**. The panel opens with the excerpt attached above your draft. Nothing is sent until you enter your own question or instruction and press Send. You can attach multiple selections, expand each one to edit it, or remove it. The question and references stay separate in the saved conversation.
- **Ask about a page without selecting:** Right-click the page background and choose **Use page in Gemini Nano Chat**, or click **Use page** in the chat. Expand the page title to review or edit the excerpt. Ask a question, or send it without a question for a summary. **Remove** discards the excerpt before sending.
- The excerpt is a one-time snapshot of up to 6,000 characters of rendered text from the main document. It does not include shadow DOM or embedded frames and does not follow navigation. Sent text stays in chat history and can inform follow-ups. Start a new chat for unrelated pages.
- Chrome grants temporary tab access through an extension action or context-menu click. After switching tabs, use the page's right-click menu if the panel button cannot read the new tab. Chrome protects some pages, including browser settings and the Chrome Web Store. Scans, canvas content and embedded frames may have no readable text.

For development and verification, see the [quickstart](docs/quickstart.md).

## License
See [LICENSE](LICENSE).

---

## Author
- Jaewoo Jeon [@thejjw](https://github.com/thejjw)

If you find this extension helpful, consider supporting its development via GitHub Sponsors (one-time or monthly), or Buy Me a Coffee:

[![Buy Me A Coffee](https://cdn.buymeacoffee.com/buttons/default-yellow.png)](https://www.buymeacoffee.com/thejjw)

## Brand Notice

Gemini, Gemini Nano, Chrome, and Google are product and brand names associated with Google LLC. This extension is unofficial and is not affiliated with or endorsed by Google. All other product and company names are used for identification purposes only.
