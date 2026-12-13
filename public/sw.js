self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'POST' || req.url !== self.location.origin + '/receive') return
  event.respondWith(
    req.formData().then((form) => {
      const url = String(form.get('url') || form.get('text') || '').match(/https?:\/\/[^\s]+/i)?.[0] || ''
      return Response.redirect(self.location.origin + '/dashboard#save=' + encodeURIComponent(url), 303)
    }),
  )
})
