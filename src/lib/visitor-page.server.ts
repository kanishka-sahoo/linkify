import { FOLD_PATH } from '~/lib/brand'

export function visitorPage(title: string, body: string, status = 200, footer = 'Short link powered by Linkify.') {
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} · Linkify</title>
<style>
  :root { color-scheme: light dark; --bg: #ffffff; --fg: #182238; --muted: #58677d; --line: #dfe5ef; --field-line: #cbd4e4; --field: #ffffff;
          --brand: #304ccc; --on-brand: #ffffff; --ring: #304ccc; --chip: #edf1fa; --soft: #f6f8fc; --err: #b42318; --err-bg: #fdecea }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #1a1e25; --fg: #e7eaf0; --muted: #b9c0cc; --line: #2c323c; --field-line: #424a57; --field: #15181d;
            --brand: #405ed7; --on-brand: #ffffff; --ring: #a7baff; --chip: #2f3540; --soft: #121519; --err: #ffb4ab; --err-bg: #3b1d22 }
  }
  * { box-sizing: border-box }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 1.25rem;
         background: var(--soft); color: var(--fg); font: 16px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
         -webkit-font-smoothing: antialiased }
  main { min-width: 0; overflow-wrap: anywhere; width: 100%; max-width: 25rem; background: var(--bg); border: 1px solid var(--line); border-radius: 1.1rem; padding: 2rem }
  @media (max-width: 30rem) { main { padding: 1.5rem } }
  .mark { display: grid; place-items: center; width: 2.5rem; height: 2.5rem; margin-bottom: 1.75rem; border-radius: .6rem;
          background: #304ccc; color: #fff }
  h1 { font-size: 1.5rem; line-height: 1.2; letter-spacing: -.02em; margin: 0 0 .5rem; font-weight: 600; font-synthesis: none }
  p { color: var(--muted); margin: 0 0 1.5rem; text-wrap: pretty }
  code { font: .88em ui-monospace, "SF Mono", Menlo, monospace; color: var(--fg); background: var(--chip); padding: .15em .45em; border-radius: .35em; overflow-wrap: anywhere }
  form { display: grid; gap: .75rem }
  label { font-size: .875rem; font-weight: 500 }
  input { width: 100%; min-width: 0; height: 2.75rem; padding: 0 .85rem; border-radius: .6rem; border: 1px solid var(--field-line); background: var(--field);
          color: var(--fg); font: inherit }
  input:focus-visible { outline: none; border-color: var(--ring); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ring) 28%, transparent) }
  button:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px }
  button { height: 2.75rem; border-radius: .6rem; border: 0; background: var(--brand); color: var(--on-brand);
           font: inherit; font-weight: 600; cursor: pointer }
  button:hover { filter: brightness(1.08) }
  button:disabled, input:disabled { opacity: .55; cursor: not-allowed }
  .err { color: var(--err); background: var(--err-bg); padding: .6rem .75rem; border-radius: .6rem; font-size: .9rem; margin: 0 0 1rem }
  .foot { margin: 1.75rem 0 0; padding-top: 1rem; border-top: 1px solid var(--line); font-size: .85rem }
  p:has(a) { margin: .75rem 0 }
  a { display: block; color: var(--ring); border: 1px solid var(--line); padding: .8rem 1rem; border-radius: .45rem; text-decoration: none }
  a:hover, a:focus-visible { background: var(--chip) }
  .report p { margin: 0; font-variant-numeric: tabular-nums; border-bottom: 1px solid var(--line); padding: .85rem 0; font-weight: 500 }
  @media (prefers-reduced-motion: no-preference) {
    button, a { transition: background .16s, filter .16s }
    .mark path { stroke-dasharray: 64; animation: fold .65s ease-out }
    @keyframes fold { from { stroke-dashoffset: 64 } }
  }
</style>
</head>
<body><main>
<div class="mark" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="${FOLD_PATH}"/></svg></div>
${body}
<p class="foot">${footer}</p>
</main></body>
</html>`,
    {
      status,
      headers: {
        'cache-control': 'private, no-store',
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy':
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
      },
    },
  )
}
