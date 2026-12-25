import * as storage from "../../lib/storage.js";

// Use a native picker so long chat titles never displace the conversation.
export async function renderChatList(container, activeChatId, onSelectChat, onNewChat, onDeleteChat) {
  const [chats, maxChats] = await Promise.all([storage.getChats(), storage.getSetting("maxChats")]);
  container.innerHTML = `
    <div class="chat-list">
      <select id="chat-select" aria-label="Chat history"></select>
      <button type="button" id="new-chat-btn" class="btn btn-primary btn-sm" title="New chat">New</button>
      <button type="button" id="delete-chat-btn" class="btn btn-secondary btn-sm" title="Delete current chat">Delete</button>
    </div>
  `;

  const select = container.querySelector("#chat-select");
  for (const chat of chats) {
    const count = chat.messages.length;
    const title = chat.title || "New chat";
    const label = count ? `${title} · ${count} ${count === 1 ? "message" : "messages"}` : title;
    select.add(new Option(label, chat.id));
  }
  select.value = activeChatId;
  const hasSelection = select.selectedIndex !== -1;
  if (!hasSelection) {
    const placeholder = new Option(chats.length ? "Select a chat" : "No chats yet", "", false, true);
    placeholder.disabled = true;
    select.add(placeholder, 0);
  }
  select.disabled = !chats.length;
  select.addEventListener("change", () => onSelectChat(select.value));

  const remove = container.querySelector("#delete-chat-btn");
  remove.disabled = !hasSelection || !onDeleteChat;
  remove.addEventListener("click", () => onDeleteChat(activeChatId));

  const excess = chats.length + 1 - maxChats;
  container.querySelector("#new-chat-btn").addEventListener("click", () => {
    if (excess > 0) {
      const oldest = excess === 1 ? "the oldest chat" : `the ${excess} oldest chats`;
      if (!confirm(`Starting a new chat will delete ${oldest} to stay within your history limit. Continue?`)) return;
    }
    onNewChat();
  });
}
