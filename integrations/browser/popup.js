const field = document.querySelector('#instance'),
  workspace = document.querySelector('#workspace'),
  statusLine = document.querySelector('[role=status]')
chrome.storage.local.get(['origin', 'workspace']).then((v) => {
  field.value = v.origin || ''
  workspace.value = v.workspace || ''
})
async function configure() {
  const u = new URL(field.value)
  if (u.protocol !== 'https:' || u.username || u.password || u.pathname !== '/' || u.search || u.hash)
    throw Error('Use an HTTPS origin')
  await chrome.storage.local.set({ origin: u.origin, workspace: workspace.value.trim() })
  statusLine.textContent = 'Saved'
}
document.querySelector('form').onsubmit = (e) => {
  e.preventDefault()
  configure().catch(() => (statusLine.textContent = 'Use an HTTPS origin'))
}
document.querySelector('#save').onclick = async () => {
  try {
    await configure()
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!/^https?:\/\//i.test(tab.url)) throw Error()
    await chrome.runtime.sendMessage({ url: tab.url })
  } catch {
    statusLine.textContent = 'Check your instance and open a web page.'
  }
}
