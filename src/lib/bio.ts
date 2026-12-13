import { validateUrl } from './link-domain'

export const themes = {
  Iris: ['#efedff', '#282050', '#5844ce', '#b6a4ff', '#ffffff'],
  Lagoon: ['#e1f6f1', '#103c40', '#00645d', '#5dd5ba', '#ffffff'],
  Peach: ['#fff0e8', '#4b2126', '#af3545', '#ffae79', '#fffaf6'],
  Midnight: ['#13182c', '#f0f3ff', '#98afff', '#4857af', '#232c48'],
}
export const blocks = [
  'Button',
  'Heading',
  'Text',
  'Image',
  'Social',
  'YouTube',
  'Spotify',
  'Contact',
  'Newsletter',
] as const
export type Block = {
  label: string
  url: string
  type?: (typeof blocks)[number]
  start?: string
  end?: string
  ref?: string
}
export function visible(b: Block, when = Date.now()) {
  return (!b.start || Date.parse(b.start) <= when) && (!b.end || Date.parse(b.end) > when)
}
export function embed(b: Block) {
  const u = new URL(b.url)
  if (b.type === 'YouTube' && ['youtu.be', 'www.youtube.com', 'youtube.com'].includes(u.hostname)) {
    const id = u.searchParams.get('v') || u.pathname.split('/').pop()
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return 'https://www.youtube-nocookie.com/embed/' + id
  }
  if (
    b.type === 'Spotify' &&
    u.hostname === 'open.spotify.com' &&
    /^\/(track|album|playlist|episode)\/[a-zA-Z0-9]+$/.test(u.pathname)
  )
    return 'https://open.spotify.com/embed' + u.pathname
  throw Error('Use a valid YouTube video or Spotify link.')
}
export function blockUrl(type: string) {
  return !['Heading', 'Text', 'Contact', 'Newsletter'].includes(type)
}
export type Bio = {
  hideBrand?: boolean
  measure?: boolean
  colors?: string[]
  name: string
  about: string
  avatar: string
  theme: keyof typeof themes
  links: Block[]
}
function field(value: unknown, limit: number, optional = false) {
  if (typeof value !== 'string' || value.trim().length > limit || (!optional && !value.trim()))
    throw Error('Check the length of your profile fields.')
  return value.trim()
}
export function validBioHandle(handle: string) {
  return /^[a-z0-9][a-z0-9_-]{1,31}$/.test(handle)
}

export function parseBio(input: unknown) {
  const data = input as { action: string; handle: string; profile: Bio }
  if (data?.action === 'unpublish' || data?.action === 'delete') return { action: data.action } as const
  if (!['save', 'publish'].includes(data?.action)) throw Error('Unknown action')
  const handle = field(data.handle, 32).toLowerCase()
  if (!validBioHandle(handle))
    throw Error('Choose a handle with 2–32 letters, numbers, underscores or dashes.')
  const p = data.profile
  if (
    !p ||
    typeof p.theme !== 'string' ||
    !Object.hasOwn(themes, p.theme) ||
    !Array.isArray(p.links) ||
    p.links.length > 20
  )
    throw Error('Invalid profile')
  if (data.action === 'publish' && !p.links.length) throw Error('Add a link before publishing.')
  const avatar = p.avatar ? validateUrl(p.avatar) : ''
  if (avatar && !avatar.startsWith('https://')) throw Error('Use an HTTPS image address.')
  const profile: Bio = {
    name: field(p.name, 60),
    about: field(p.about, 200, true),
    theme: p.theme,
    avatar,
    hideBrand: p.hideBrand === true,
    measure: p.measure === true,
    ...(Array.isArray(p.colors) &&
    p.colors.length === 5 &&
    p.colors.every((c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c))
      ? { colors: p.colors }
      : {}),
    links: p.links.map((item) => {
      const type = item.type ?? 'Button'
      if (!blocks.includes(type)) throw Error('Invalid block')
      const b: Block = {
        type,
        label: field(item.label, type === 'Text' ? 500 : 80),
        url: blockUrl(type) ? validateUrl(item.url) : '',
      }
      if (['YouTube', 'Spotify'].includes(type)) embed(b)
      if (type === 'Image' && !b.url.startsWith('https://')) throw Error('Images require HTTPS.')
      if (item.start) b.start = new Date(item.start).toISOString()
      if (item.end) b.end = new Date(item.end).toISOString()
      if (b.start && b.end && b.start >= b.end) throw Error('End must follow start.')
      if (item.ref && type === 'Button') b.ref = field(item.ref, 100)
      return b
    }),
  }
  return { action: data.action, handle, profile }
}
