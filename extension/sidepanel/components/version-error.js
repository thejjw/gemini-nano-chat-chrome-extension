import { PROMPT_API_URL } from "../../lib/constants.js";

// Explain missing browser support separately from model availability.
export function renderVersionError(container) {
  container.innerHTML = `<section class="setup">
      <h2>Chrome's Prompt API is missing</h2>
      <p>Use Chrome 138 or later on a supported desktop. If Chrome is managed, check with your administrator.</p>
      <a href="${PROMPT_API_URL}" target="_blank" rel="noopener noreferrer">Check browser requirements</a>
    </section>`;
}
