importScripts("fields.js");

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  const parentId = "classify";
  chrome.contextMenus.create({ id: parentId, title: "Kom ihåg som", contexts: ["editable"] });
  for (const [id, names] of Object.entries(fieldNames)) {
    chrome.contextMenus.create({ id, parentId, title: names[0], contexts: ["editable"] });
  }
  chrome.contextMenus.create({ id: "ignore", parentId, title: "Lämna omärkt", contexts: ["editable"] });
  chrome.contextMenus.create({ id: "forget", parentId, title: "Glöm min regel", contexts: ["editable"] });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.parentMenuItemId !== "classify") return;
  chrome.tabs.sendMessage(tab.id, { choice: info.menuItemId }, { frameId: info.frameId ?? 0 })
    .catch(() => {}); // The tab may already have navigated.
});

// Recount live documents so worker suspension and frame navigation need no saved state.
const pending = new Set();
const running = new Set();
async function refreshBadge(tabId) {
  pending.add(tabId);
  if (running.has(tabId)) return;
  running.add(tabId);
  try {
    while (pending.delete(tabId)) {
      const frames = await chrome.webNavigation.getAllFrames({ tabId });
      const counts = await Promise.all((frames || []).map(({ documentId }) =>
        chrome.tabs.sendMessage(tabId, { getFieldCount: true }, { documentId }).catch(() => null)));
      let visible = 0;
      let total = 0;
      for (const count of counts) {
        if (!count) continue;
        visible += count.visible;
        total += count.total;
      }
      const title = total === 1 ? `${visible} synligt av 1 märkt fält` : `${visible} synliga av ${total} märkta fält`;
      await Promise.all([
        chrome.action.setBadgeText({ tabId, text: visible ? String(visible) : "" }),
        chrome.action.setTitle({ tabId, title: "Svensk autofyll · " + title }),
      ]);
    }
  } catch {
    // The tab may close during a recount.
  } finally {
    running.delete(tabId);
    pending.delete(tabId);
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.badgeChanged && sender.tab) void refreshBadge(sender.tab.id);
});
chrome.webNavigation.onCommitted.addListener(({ tabId }) => void refreshBadge(tabId));
