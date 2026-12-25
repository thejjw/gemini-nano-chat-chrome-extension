import { PROMPT_API_URL } from "../../lib/constants.js";

// Gate model setup on explicit acceptance, including after a local reset.
export function renderDisclaimerModal(container, onAccept, onDecline) {
  container.innerHTML = `
    <section class="disclaimer-modal">
      <h2>Chat on this device</h2>
      <p>Chrome runs Gemini Nano locally. This extension saves chats and attachments in this browser profile. You can delete them in Settings.</p>
      <h3>Before you start</h3>
      <p>Chrome may need to download the model over an unmetered connection. Check the <a href="${PROMPT_API_URL}" target="_blank" rel="noopener noreferrer">device requirements</a>.</p>
      <p>Gemini Nano can make mistakes. Verify important answers. This unofficial extension is provided as-is, without warranty or responsibility for generated content.</p>
      <p>By continuing, you acknowledge <a href="https://policies.google.com/terms/generative-ai/use-policy" target="_blank" rel="noopener noreferrer">Google's Generative AI Prohibited Uses Policy</a>.</p>
      <div class="modal-actions">
        <button id="disclaimer-decline" class="btn btn-secondary">Decline</button>
        <button id="disclaimer-accept" class="btn btn-primary">I understand, continue</button>
      </div>
    </section>`;
  container.querySelector("#disclaimer-accept").onclick = onAccept;
  container.querySelector("#disclaimer-decline").onclick = onDecline;
}
