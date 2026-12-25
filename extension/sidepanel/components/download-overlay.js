import { PROMPT_API_URL, SUPPORTED_LANGUAGES, modelOptions } from "../../lib/constants.js";

// Query Chrome on each opening: it can evict the model between visits.
export function renderDownloadOverlay(container, language, onReady) {
  container.innerHTML = `
    <section class="setup">
      <h2>Set up Gemini Nano</h2>
      <label for="download-language">Chat language</label>
      <select id="download-language"></select>
      <p role="status"></p>
      <progress max="1" aria-label="Model download" hidden></progress>
      <button class="btn btn-primary" id="start-download" hidden></button>
      <button class="btn btn-secondary" id="cancel-download" hidden>Cancel</button>
      <a href="${PROMPT_API_URL}" target="_blank" rel="noopener noreferrer">Check Chrome requirements</a>
    </section>`;
  const select = container.querySelector("select");
  for (const { code, name } of SUPPORTED_LANGUAGES) select.add(new Option(name, code));
  select.value = language;
  const status = container.querySelector("[role=status]");
  const progress = container.querySelector("progress");
  const start = container.querySelector("#start-download");
  const cancel = container.querySelector("#cancel-download");

  function retry(message) {
    status.textContent = message;
    select.disabled = false;
    progress.hidden = cancel.hidden = true;
    start.hidden = false;
    start.textContent = "Check again";
    start.onclick = check;
  }

  async function check() {
    select.disabled = start.hidden = true;
    status.textContent = "Checking model availability...";
    const options = modelOptions(select.value);
    try {
      const state = await LanguageModel.availability(options);
      if (state === "available") return onReady(select.value);
      if (state !== "downloadable" && state !== "downloading") {
        retry("Chrome cannot run this configuration. Try another language or check your device, free space and browser policies.");
        return;
      }
      const resuming = state === "downloading";
      status.textContent = resuming
        ? "Chrome is downloading the model. Continue to see progress."
        : "Chrome needs to download the model. Use an unmetered connection and keep this panel open.";
      select.disabled = start.hidden = false;
      start.textContent = resuming ? "Continue setup" : "Download model";
      // The create call must run directly in the click handler, before storage I/O.
      start.onclick = () => download(options);
    } catch (error) {
      retry(`Cannot check the model: ${error.message}`);
    }
  }

  async function download(options) {
    const controller = new AbortController();
    const { signal } = controller;
    select.disabled = start.hidden = true;
    cancel.hidden = progress.hidden = false;
    progress.removeAttribute("value");
    status.textContent = "Waiting for Chrome. Keep this panel open.";
    cancel.onclick = () => {
      controller.abort();
      retry("Stopped waiting for the model. Chrome may continue the download.");
    };
    try {
      const session = await LanguageModel.create({
        ...options, signal,
        monitor(monitor) {
          monitor.addEventListener("downloadprogress", ({ loaded }) => {
            progress.value = loaded;
            status.textContent = loaded === 1 ? "Starting model..." : `Downloading: ${Math.round(loaded * 100)}%`;
          }, { signal });
        },
      });
      session.destroy();
      if (!signal.aborted) onReady(select.value);
    } catch (error) {
      if (!signal.aborted) retry(`Model setup failed: ${error.message}`);
    }
  }

  select.onchange = check;
  check();
}
