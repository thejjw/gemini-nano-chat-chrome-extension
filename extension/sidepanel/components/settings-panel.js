import * as storage from "../../lib/storage.js";
import { DEFAULTS, BOUNDS, SUPPORTED_LANGUAGES } from "../../lib/constants.js";

// Apply validated preferences together and notify the panel only after saving.
export async function renderSettingsPanel(container, onClose) {
  const settings = await storage.getAllSettings();
  container.innerHTML = `
    <form class="settings-panel">
      <div class="settings-header">
        <h3>Settings</h3>
        <button type="button" id="settings-close" class="btn-icon" aria-label="Close settings">×</button>
      </div>
      <div class="settings-group">
        <label for="setting-language">Language</label>
        <select id="setting-language" required></select>
      </div>
      <div class="settings-group">
        <label for="setting-max-chats">Max stored chats
          <span class="settings-range">(${BOUNDS.MAX_CHATS.min}–${BOUNDS.MAX_CHATS.max})</span>
        </label>
        <div class="settings-row">
          <input type="number" id="setting-max-chats" min="${BOUNDS.MAX_CHATS.min}" max="${BOUNDS.MAX_CHATS.max}" required />
          <span class="settings-default">Default: ${DEFAULTS.maxChats}</span>
        </div>
        <span class="settings-default">The limit applies when you start a new chat. Oldest chats go first.</span>
      </div>
      <div class="settings-group">
        <label for="setting-max-queue">Max queued messages
          <span class="settings-range">(${BOUNDS.MAX_QUEUED_MESSAGES.min}–${BOUNDS.MAX_QUEUED_MESSAGES.max})</span>
        </label>
        <div class="settings-row">
          <input type="number" id="setting-max-queue" min="${BOUNDS.MAX_QUEUED_MESSAGES.min}" max="${BOUNDS.MAX_QUEUED_MESSAGES.max}" required />
          <span class="settings-default">Default: ${DEFAULTS.maxQueuedMessages}</span>
        </div>
      </div>
      <div class="settings-group">
        <label for="setting-system-prompt">Default system prompt</label>
        <textarea id="setting-system-prompt" rows="3"></textarea>
        <span class="settings-default">Applies to new chats.</span>
      </div>
      <div class="settings-group settings-checkbox-group">
        <label class="settings-checkbox-label">
          <input type="checkbox" id="setting-show-timestamp" /> Show message timestamps
        </label>
      </div>
      <div class="settings-group settings-checkbox-group">
        <label class="settings-checkbox-label">
          <input type="checkbox" id="setting-show-perf" /> Show response speed and duration
        </label>
      </div>
      <div class="settings-error" role="alert"></div>
      <div class="settings-actions">
        <button type="button" id="settings-reset" class="btn btn-secondary">Reset to defaults</button>
        <button type="submit" id="settings-save" class="btn btn-primary">Save</button>
      </div>
      <div class="settings-divider"></div>
      <div class="settings-danger-zone">
        <h4>Delete extension data</h4>
        <p>Clear all chats and settings. Chrome keeps the downloaded model.</p>
        <button type="button" id="settings-reset-all" class="btn btn-danger">Reset all data</button>
      </div>
    </form>
  `;

  const form = container.querySelector("form");
  const language = form.querySelector("#setting-language");
  for (const { code, name } of SUPPORTED_LANGUAGES) language.add(new Option(name, code));
  language.value = settings.language;
  const maxChats = form.querySelector("#setting-max-chats");
  const maxQueue = form.querySelector("#setting-max-queue");
  const prompt = form.querySelector("#setting-system-prompt");
  const timestamps = form.querySelector("#setting-show-timestamp");
  const performance = form.querySelector("#setting-show-perf");
  maxChats.value = settings.maxChats;
  maxQueue.value = settings.maxQueuedMessages;
  prompt.value = settings.defaultSystemPrompt;
  prompt.placeholder = DEFAULTS.defaultSystemPrompt;
  timestamps.checked = settings.showTimestamp;
  performance.checked = settings.showPerfStats;

  async function apply(operation) {
    for (const control of form.elements) control.disabled = true;
    try {
      await operation();
    } catch (error) {
      for (const control of form.elements) control.disabled = false;
      form.querySelector(".settings-error").textContent = `Could not apply settings: ${error.message}`;
      return;
    }
    onClose(true);
  }

  form.querySelector("#settings-close").addEventListener("click", () => onClose(false));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const changes = {
      language: language.value,
      maxChats: maxChats.valueAsNumber,
      maxQueuedMessages: maxQueue.valueAsNumber,
      defaultSystemPrompt: prompt.value.trim() || DEFAULTS.defaultSystemPrompt,
      showTimestamp: timestamps.checked,
      showPerfStats: performance.checked,
    };
    // Don't overwrite unrelated edits made in another panel since opening.
    for (const key of Object.keys(changes)) {
      if (changes[key] === settings[key]) delete changes[key];
    }
    if (!Object.keys(changes).length) return onClose(false);
    apply(() => storage.setSettings(changes));
  });

  form.querySelector("#settings-reset").addEventListener("click", () => {
    if (Object.keys(DEFAULTS).every((key) => settings[key] === DEFAULTS[key])) return onClose(false);
    apply(storage.resetSettings);
  });

  form.querySelector("#settings-reset-all").addEventListener("click", () => {
    if (!confirm("Permanently delete all chats and settings? Chrome will keep the downloaded model.")) return;
    apply(async () => {
      await storage.clearAllData();
      window.location.reload();
    });
  });
}
