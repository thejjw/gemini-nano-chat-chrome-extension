// The panel can open after the click, or already be listening in another window.
// Session storage survives worker suspension but not a browser restart.
const MAX_AGE = 5 * 60 * 1000;

// Serialize read-modify-write with the panel, including its initial inbox check.
export function postToPanel(windowId, item) {
  const key = `share:${windowId}`;
  return navigator.locks.request(key, async () => {
    const pending = (await chrome.storage.session.get(key))[key] || [];
    const now = Date.now();
    const items = pending.filter(entry => now - entry.created < MAX_AGE);
    items.push({ ...item, created: now });
    await chrome.storage.session.set({ [key]: items });
  });
}

// Only the ready chat in the originating window may consume a menu action.
export async function listenForShares(signal, receive) {
  const { id } = await chrome.windows.getCurrent();
  if (signal.aborted) return;
  const key = `share:${id}`;
  function drain() {
    return navigator.locks.request(key, async () => {
      const items = (await chrome.storage.session.get(key))[key];
      if (!items || signal.aborted) return;
      for (const item of items) {
        if (Date.now() - item.created < MAX_AGE) receive(item);
      }
      await chrome.storage.session.remove(key);
    });
  }
  function changed(changes) {
    if (changes[key]?.newValue) drain();
  }
  chrome.storage.session.onChanged.addListener(changed);
  signal.addEventListener("abort", () => chrome.storage.session.onChanged.removeListener(changed), { once: true });
  await drain();
}
