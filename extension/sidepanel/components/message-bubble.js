// Interpret a small Markdown subset without inserting model output into HTML.
function formatResponse(container, text) {
  const tokens = /```[^\n`]*\n([\s\S]*?)(?:```|$)|`([^`\n]+)`|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let offset = 0;
  const fragment = document.createDocumentFragment();
  for (const match of text.matchAll(tokens)) {
    const [token, block, code, bold, italic, label, url] = match;
    fragment.append(text.slice(offset, match.index));
    const node = document.createElement(url ? "a" : bold ? "strong" : italic ? "em" : "code");
    node.textContent = block ?? code ?? bold ?? italic ?? label;
    if (url) {
      node.href = url;
      node.target = "_blank";
      node.rel = "noopener noreferrer";
    }
    if (block !== undefined) {
      const pre = document.createElement("pre");
      pre.append(node);
      fragment.append(pre);
    } else {
      fragment.append(node);
    }
    offset = match.index + token.length;
  }
  fragment.append(text.slice(offset));
  container.replaceChildren(fragment);
}

function addCopy(bubble, text) {
  if (!text) return;
  const button = document.createElement("button");
  button.className = "message-copy";
  button.textContent = "Copy";
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Copy failed";
    }
    setTimeout(() => { button.textContent = "Copy"; }, 1500);
  };
  bubble.querySelector(".message-role").append(button);
}

function addStats(bubble, stats, settings) {
  if (!stats) return;
  const span = document.createElement("span");
  span.className = "message-perf";
  span.hidden = settings.showPerfStats === false;
  span.textContent = `${(stats.durationMs / 1000).toFixed(1)}s`;
  bubble.querySelector(".message-meta").append(span);
}

// Render stored messages and live responses using the same metadata and copy behavior.
export function renderMessageBubble(container, message, isStreaming = false, settings = {}) {
  const user = message.role === "user";
  const bubble = document.createElement("article");
  bubble.className = `message-bubble ${user ? "user" : "assistant"}`;
  bubble.classList.toggle("streaming", isStreaming);
  bubble.innerHTML = `<div class="message-role">${user ? "You" : "Gemini Nano"}<div class="message-meta"></div></div>
    <div class="message-text"></div>`;
  if (message.timestamp) {
    const time = document.createElement("time");
    time.className = "message-time";
    time.hidden = settings.showTimestamp === false;
    time.dateTime = message.timestamp;
    time.textContent = new Date(message.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    bubble.querySelector(".message-meta").append(time);
  }
  const parts = Array.isArray(message.content) ? message.content : [];
  const text = typeof message.content === "string" ? message.content : parts.find((part) => part.type === "text")?.value || "";
  const body = bubble.querySelector(".message-text");
  if (user) body.textContent = text;
  else if (!isStreaming) formatResponse(body, text);
  for (const { type, value, label } of parts) {
    if (type === "reference") {
      const reference = document.createElement("details");
      reference.className = "saved-reference";
      const summary = document.createElement("summary");
      summary.textContent = label;
      const excerpt = document.createElement("blockquote");
      excerpt.textContent = value;
      reference.append(summary, excerpt);
      bubble.append(reference);
    } else if (type === "image" && value.startsWith("data:image/")) {
      const image = new Image();
      image.loading = "lazy";
      image.alt = "Attached image";
      image.src = value;
      bubble.append(image);
    } else if (type === "audio" && value.startsWith("data:audio/")) {
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.preload = "none";
      audio.src = value;
      bubble.append(audio);
    }
  }
  if (!isStreaming) addCopy(bubble, text);
  addStats(bubble, message.perfStats, settings);
  container.append(bubble);
  return bubble;
}

// Avoid reparsing the entire response as Markdown for each token.
export function updateStreamingBubble(bubble, text) {
  bubble.querySelector(".message-text").textContent = text;
}

// Preserve the original Markdown for copying after formatting.
export function finalizeStreamingBubble(bubble, perfStats = null, settings = {}) {
  bubble.classList.remove("streaming");
  const body = bubble.querySelector(".message-text");
  const text = body.textContent;
  formatResponse(body, text);
  addCopy(bubble, text);
  addStats(bubble, perfStats, settings);
}
