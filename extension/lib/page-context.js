// This function runs in Chrome's isolated world in the top frame only.
function extractText(limit) {
  const root = document.body;
  if (!root || root.isContentEditable) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
      if (node.matches('script, style, template, noscript, input, textarea, select, [aria-hidden="true"]') ||
          node.isContentEditable || getComputedStyle(node).display === "none") return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_SKIP;
    },
  });
  let text = "";
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const value = node.data.trim();
    if (!value) continue;
    let box = node.parentElement;
    if (getComputedStyle(box).visibility !== "visible") continue;
    // display:contents has no box of its own, even when its text is rendered.
    while (box && getComputedStyle(box).display === "contents") box = box.parentElement;
    if (!box?.checkVisibility({ opacityProperty: true })) continue;
    // The container can be visible while its own text is not rendered.
    if (getComputedStyle(box).contentVisibility === "hidden" || box.matches("details:not([open])")) continue;
    text += (text ? "\n" : "") + value;
    if (text.length > limit) break;
  }
  return { title: document.title.slice(0, 160), text: text.slice(0, limit), truncated: text.length > limit };
}

// A panel click alone does not grant activeTab on a newly selected tab.
export async function readPage(tabId) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId }, injectImmediately: true, func: extractText, args: [6000],
    });
    if (!result?.text) return { error: "No readable page text found. Try selecting text or attaching a screenshot." };
    return { type: "page", ...result };
  } catch {
    return { error: "Cannot read this tab. Right-click the page and choose Use page in Gemini Nano Chat. Chrome blocks access to some pages." };
  }
}
