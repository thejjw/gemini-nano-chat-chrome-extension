// Keep files and microphone access scoped to the current conversation.
export function renderAttachmentInput(container, aiManager, setBusy, report) {
  container.innerHTML = `
    <div class="attachment-input">
      <button id="use-page" type="button" title="Attach text from the active tab to your next message">Use page</button>
      <button id="attach-image" aria-label="Attach image" title="Attach image">Image</button>
      <button id="attach-audio" aria-label="Attach audio file" title="Attach audio file">Audio</button>
      <button id="record-audio" class="btn btn-secondary btn-sm">Record</button>
    </div>
    <div class="attachment-preview" id="attachment-preview" aria-live="polite"></div>
    <input type="file" id="image-file-input" accept="image/*" hidden />
    <input type="file" id="audio-file-input" accept="audio/*" hidden />
  `;

  const attachments = [];
  const signal = aiManager.sessionSignal;
  const preview = container.querySelector("#attachment-preview");
  const recordButton = container.querySelector("#record-audio");
  let recorder = null;
  let pending = 0;

  function isActive() {
    return !signal.aborted && preview.isConnected;
  }

  function changePending(delta) {
    pending += delta;
    setBusy(pending > 0);
  }

  function renderPreviews() {
    preview.replaceChildren();
    attachments.forEach(({ type, dataUrl }, index) => {
      const chip = document.createElement("div");
      chip.className = "attachment-chip";
      chip.dataset.index = index;
      if (type === "image") {
        const image = document.createElement("img");
        image.src = dataUrl;
        image.className = "chip-thumb";
        image.alt = "Attached image";
        chip.append(image);
      } else {
        const label = document.createElement("span");
        label.className = "chip-audio";
        label.textContent = "Audio";
        chip.append(label);
      }
      const remove = document.createElement("button");
      remove.className = "chip-remove";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Remove ${type} attachment ${index + 1}`);
      remove.addEventListener("click", () => {
        attachments.splice(index, 1);
        renderPreviews();
        const buttons = preview.querySelectorAll("button");
        (buttons[index] ?? buttons[index - 1] ?? container.querySelector(`#attach-${type}`)).focus();
      });
      chip.append(remove);
      preview.append(chip);
    });
  }

  async function addAttachment(file, type) {
    if (!isActive()) return;
    if (!aiManager.supportsAttachment(type) || !file.type.startsWith(`${type}/`) || !file.size) {
      report(`Choose a supported, non-empty ${type} file.`);
      return;
    }
    changePending(1);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      if (!isActive()) return;
      attachments.push({ type, dataUrl });
      renderPreviews();
    } catch (error) {
      if (isActive()) report(`Cannot read ${type}: ${error.message}`);
    } finally {
      changePending(-1);
    }
  }

  for (const type of ["image", "audio"]) {
    const button = container.querySelector(`#attach-${type}`);
    const input = container.querySelector(`#${type}-file-input`);
    if (!aiManager.supportsAttachment(type)) {
      button.disabled = input.disabled = true;
      button.title = `This model session does not support ${type}.`;
      continue;
    }
    button.addEventListener("click", () => input.click());
    input.addEventListener("change", () => {
      const file = input.files[0];
      input.value = "";
      if (file) addAttachment(file, type);
    });
  }

  recordButton.disabled = !aiManager.supportsAttachment("audio") ||
    !navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder;
  recordButton.title = recordButton.disabled ? "Audio recording unavailable" : "Record microphone audio";
  recordButton.addEventListener("click", async () => {
    recordButton.disabled = true;
    if (recorder) {
      if (recorder.state !== "inactive") recorder.stop();
      return;
    }
    changePending(1);
    let stream;
    const release = () => {
      if (recorder) {
        recorder.onerror = null;
        recorder.onstop = null;
        recorder.ondataavailable = null;
      }
      stream?.getTracks().forEach(track => track.stop());
      signal.removeEventListener("abort", release);
      recorder = null;
      changePending(-1);
      recordButton.textContent = "Record";
      recordButton.disabled = false;
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isActive()) return release();
      const chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = event => chunks.push(event.data);
      recorder.onerror = () => {
        if (isActive()) report("Recording failed. Try attaching an audio file.");
        release();
      };
      recorder.onstop = () => {
        if (isActive()) addAttachment(new Blob(chunks, { type: recorder.mimeType }), "audio");
        release();
      };
      signal.addEventListener("abort", release, { once: true });
      recorder.start();
      recordButton.textContent = "Stop recording";
      recordButton.disabled = false;
    } catch (error) {
      release();
      if (isActive()) report(`Cannot record audio: ${error.message}`);
    }
  });

  return {
    addAttachment,
    takeAttachments() {
      const parts = attachments.map(({ type, dataUrl }) => ({ type, value: dataUrl }));
      attachments.length = 0;
      preview.replaceChildren();
      return parts;
    },
  };
}
