;(() => {
  const script = document.currentScript
  const id = script.dataset.site,
    endpoint = new URL('/api/collect', script.dataset.instance || script.src)
  window.linkifyTrack = (event = 'page', kind = 'view', eventId = crypto.randomUUID()) => {
    if (
      window.linkifyConsent !== true ||
      navigator.globalPrivacyControl ||
      navigator.doNotTrack === '1' ||
      !/^[-\w]{1,48}$/.test(event)
    )
      return
    let source = ''
    try {
      source = new URL(document.referrer).hostname
    } catch {}
    fetch(endpoint, {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      body: JSON.stringify({ id, kind, event, eventId, source, consent: 'yes' }),
    }).catch(() => {})
  }
  window.linkifyTrack()
})()
