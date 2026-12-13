import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import { ArrowDown, ArrowUp, Copy, ExternalLink, Plus, Trash2, Check } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { BioProfile } from '~/components/bio-profile'
import { parseBio, themes, type Bio } from '~/lib/bio'
import { bioEditor, saveBio } from '~/lib/bio-page'

export const Route = createFileRoute('/dashboard/bio')({
  beforeLoad: ({ context }) => {
    if (context.user.role === 'guest') throw redirect({ to: '/dashboard' })
  },
  loader: () => bioEditor(),
  component: Editor,
})

function Editor() {
  const router = useRouter()
  const { page, choices } = Route.useLoaderData()
  const { shortBase, user } = Route.useRouteContext()
  const [base, setBase] = useState(shortBase ?? '')
  useEffect(() => {
    if (!shortBase) setBase(window.location.origin)
  }, [shortBase])
  const empty: Bio = { name: user.name.slice(0, 60), about: '', theme: 'Iris', avatar: '', links: [] }
  const [profile, set] = useState(page?.draft ?? empty)
  const [handle, rename] = useState(page?.handle ?? '')
  const [busy, saving] = useState(false)
  const [preview, show] = useState(false)
  const url = base + '/bio/' + handle
  function patch(values: Partial<Bio>) {
    set({ ...profile, ...values })
  }
  function move(i: number, j: number) {
    const links = profile.links.slice()
    const [item] = links.splice(i, 1)
    if (j >= 0) links.splice(j, 0, item)
    patch({ links })
  }
  function add(label = '', url = '') {
    patch({ links: [...profile.links, { label, url }] })
  }
  async function submit(action: string) {
    if (busy) return
    if (action === 'delete' && !confirm('Delete this profile and release its handle? Your short links will stay.'))
      return
    if (action === 'unpublish' && !confirm('Take this page offline and keep your saved draft?')) return
    saving(true)
    try {
      const input = { action, handle, profile }
      parseBio(input)
      await saveBio({ data: input })
      await router.invalidate()
      if (action === 'delete') {
        rename('')
        set(empty)
      }
      toast.success(
        action === 'save'
          ? 'Draft saved'
          : action === 'publish'
            ? 'Page published'
            : action === 'delete'
              ? 'Profile deleted'
              : 'Page unpublished',
      )
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      saving(false)
    }
  }
  return (
    <div className="grid min-w-0 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Link in bio</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            One page for all your social profiles, projects and updates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="lg:hidden" onClick={() => show(!preview)}>
            {preview ? 'Edit' : 'Preview'}
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => submit('save')}>
            Save draft
          </Button>
          <Button disabled={busy} onClick={() => submit('publish')}>
            {page?.live ? 'Publish changes' : 'Publish'}
          </Button>
        </div>
      </div>
      <div className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <fieldset disabled={busy} className={(preview ? 'hidden ' : 'grid ') + 'min-w-0 gap-5 text-sm lg:grid'}>
          <div className="grid min-w-0 grid-cols-1 gap-4 rounded-xl border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Profile</h2>
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className={'size-2 rounded-full ' + (page?.live ? 'bg-emerald-500' : 'bg-muted-foreground')} />
                {page?.live ? 'Published' : 'Private draft'}
              </span>
            </div>
            <label className="grid min-w-0 gap-1.5 font-medium">
              Page address
              <span className="flex min-w-0 items-center gap-1">
                <span className="shrink-0 font-normal text-muted-foreground">
                  <span className="hidden max-w-64 truncate align-bottom sm:inline-block">{base}</span>/bio/
                </span>
                <Input
                  className="min-w-0"
                  placeholder="your-handle"
                  value={handle}
                  disabled={!!page?.live}
                  maxLength={32}
                  onChange={(e) => rename(e.target.value.trim().toLowerCase())}
                />
              </span>
            </label>
            {page?.live && (
              <div className="flex flex-wrap items-center gap-4 text-primary">
                <a href={url} target="_blank" rel="noopener" className="flex items-center gap-1">
                  <ExternalLink size={15} />
                  View page
                </a>
                <button
                  className="flex cursor-pointer items-center gap-1"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url)
                      toast.success('Copied page address')
                    } catch {
                      toast.error('Copy the address from View page.')
                    }
                  }}
                >
                  <Copy size={15} />
                  Copy URL
                </button>
                <button className="ml-auto cursor-pointer text-muted-foreground" onClick={() => submit('unpublish')}>
                  Unpublish
                </button>
              </div>
            )}
            <label className="grid gap-1.5 font-medium">
              Display name
              <Input value={profile.name} maxLength={60} onChange={(e) => patch({ name: e.target.value })} />
            </label>
            <label className="grid gap-1.5 font-medium">
              Bio
              <textarea
                className="rounded-md border bg-background p-2 font-normal"
                rows={3}
                placeholder="What do you make or share?"
                maxLength={200}
                value={profile.about}
                onChange={(e) => patch({ about: e.target.value })}
              />
            </label>
            <label className="grid gap-1.5 font-medium">
              Profile image URL (optional)
              <Input
                type="url"
                placeholder="https://…"
                value={profile.avatar}
                onChange={(e) => patch({ avatar: e.target.value })}
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium">Theme</span>
              {(Object.keys(themes) as Bio['theme'][]).map((theme) => (
                <button
                  key={theme}
                  aria-pressed={profile.theme === theme}
                  className="flex cursor-pointer items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 aria-pressed:border-primary"
                  onClick={() => patch({ theme })}
                >
                  <span
                    className="grid size-6 place-items-center rounded-full"
                    style={{ background: themes[theme][2], color: themes[theme][0] }}
                  >
                    {profile.theme === theme && <Check size={16} />}
                  </span>
                  {theme}
                </button>
              ))}
            </div>
          </div>
          <div className="min-w-0 divide-y rounded-xl border bg-card px-5">
            <div className="flex flex-wrap items-center justify-between gap-3 py-4">
              <h2 className="text-base font-semibold">Links</h2>
              <div className="flex min-w-0 flex-wrap gap-2">
                {!!choices.length && (
                  <select
                    aria-label="Add short link"
                    className="max-w-40 rounded-md border bg-background px-2 py-2"
                    value=""
                    disabled={profile.links.length >= 20}
                    onChange={(e) => {
                      const c = choices.find((c) => c.code === e.target.value)
                      if (c) add(c.title || c.code, base + '/' + c.code)
                    }}
                  >
                    <option value="" disabled>
                      Add short link
                    </option>
                    {choices.map((c) => (
                      <option key={c.code} value={c.code}>
                        /{c.code} {c.title}
                      </option>
                    ))}
                  </select>
                )}
                <Button size="sm" variant="outline" disabled={profile.links.length >= 20} onClick={() => add()}>
                  <Plus />
                  Add link
                </Button>
              </div>
            </div>
            {profile.links.map((item, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 py-4">
                <div className="grid min-w-0 flex-[1_1_15rem] gap-2">
                  {(['label', 'url'] as const).map((k) => (
                    <Input
                      key={k}
                      aria-label={(k === 'label' ? 'Title ' : 'URL ') + (i + 1)}
                      placeholder={k === 'label' ? 'Link title' : 'https://…'}
                      maxLength={k === 'label' ? 80 : 2048}
                      value={item[k]}
                      onChange={(e) =>
                        patch({ links: profile.links.map((x, j) => (i === j ? { ...x, [k]: e.target.value } : x)) })
                      }
                    />
                  ))}
                </div>
                <div className="ml-auto flex">
                  {[ArrowUp, ArrowDown, Trash2].map((Icon, j) => (
                    <Button
                      variant="ghost"
                      size="icon"
                      key={j}
                      aria-label={['Move up', 'Move down', 'Remove'][j] + ' link ' + (i + 1)}
                      disabled={j === 0 ? i === 0 : j === 1 && i === profile.links.length - 1}
                      onClick={() => move(i, [i - 1, i + 1, -1][j])}
                    >
                      <Icon />
                    </Button>
                  ))}
                </div>
              </div>
            ))}
            <p className="py-4 text-muted-foreground">
              Add up to 20 links. Use a short link to track clicks in Linkify.
            </p>
          </div>
          {page && (
            <button className="w-fit cursor-pointer text-destructive" onClick={() => submit('delete')}>
              Delete profile
            </button>
          )}
        </fieldset>
        <aside
          className={
            (preview ? 'block ' : 'hidden ') +
            'min-w-0 overflow-hidden rounded-3xl border shadow-sm lg:sticky lg:top-20 lg:block'
          }
          aria-label="Live preview"
        >
          <BioProfile profile={profile} preview />
        </aside>
      </div>
    </div>
  )
}
