import { validateUrl } from './link-domain'

export const themes = {
  Iris: ['#efedff', '#282050', '#5844ce', '#b6a4ff', '#ffffff'],
  Lagoon: ['#e1f6f1', '#103c40', '#00645d', '#5dd5ba', '#ffffff'],
  Peach: ['#fff0e8', '#4b2126', '#af3545', '#ffae79', '#fffaf6'],
  Midnight: ['#13182c', '#f0f3ff', '#98afff', '#4857af', '#232c48'],
}
export type Bio = {
  name: string
  about: string
  avatar: string
  theme: keyof typeof themes
  links: { label: string; url: string }[]
}
function field(value: unknown, limit: number, optional = false) {
  if (typeof value !== 'string' || value.trim().length > limit || (!optional && !value.trim()))
    throw Error('Check the length of your profile fields.')
  return value.trim()
}
export function parseBio(input: unknown) {
  const data = input as { action: string; handle: string; profile: Bio }
  if (data?.action === 'unpublish' || data?.action === 'delete') return { action: data.action } as const
  if (!['save', 'publish'].includes(data?.action)) throw Error('Unknown action')
  const handle = field(data.handle, 32).toLowerCase()
  if (!/^[a-z0-9][a-z0-9_-]{1,31}$/.test(handle))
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
    links: p.links.map((item) => ({ label: field(item?.label, 80), url: validateUrl(item?.url) })),
  }
  return { action: data.action, handle, profile }
}
