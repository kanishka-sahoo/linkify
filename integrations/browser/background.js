chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'save', title: 'Save in Linkify', contexts: ['page', 'link'] })
})
async function openLinkify(value, shortcut = false) {
  const { origin, workspace } = await chrome.storage.local.get(['origin', 'workspace'])
  if (!origin) return chrome.tabs.create({ url: chrome.runtime.getURL('popup.html') })
  const url = new URL(workspace ? '/dashboard/workspaces' : '/dashboard', origin)
  if (workspace) url.searchParams.set('org', workspace)
  if (shortcut) {
    if (!/^[a-z0-9-]+(?:\/[a-z0-9_-]+)?$/i.test(value)) return
    url.pathname = '/go/' + value
  } else {
    if (!/^https?:\/\//i.test(value)) return
    url.hash = 'save=' + encodeURIComponent(value)
  }
  return chrome.tabs.create({ url: url.href })
}
chrome.contextMenus.onClicked.addListener((info) => openLinkify(info.linkUrl || info.pageUrl))
chrome.omnibox.onInputEntered.addListener((text) => openLinkify(text.trim(), true))
chrome.runtime.onMessage.addListener((msg) => {
  if (typeof msg.url === 'string') void openLinkify(msg.url)
})
