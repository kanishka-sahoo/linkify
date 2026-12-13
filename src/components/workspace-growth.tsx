import { useState } from 'react'
import { ChevronRight, Network, UserRound, Users } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import type { workspaceData } from '~/lib/workspace.server'

type Data = Awaited<ReturnType<typeof workspaceData>>
type Props = { data: Data; run: (action: string, fields: Record<string, string>) => Promise<void> }
const field = 'w-full min-w-0 rounded-md border bg-background p-2 text-sm'
function Option({
  name,
  title,
  help,
  on,
  disabled = false,
}: {
  name: string
  title: string
  help: string
  on: boolean
  disabled?: boolean
}) {
  return (
    <label className="flex items-start gap-3 py-4">
      <input
        className="mt-1 size-4 shrink-0 accent-primary"
        type="checkbox"
        name={name}
        defaultChecked={on}
        disabled={disabled}
      />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="mt-1 block max-w-xl text-muted-foreground">{help}</span>
      </span>
    </label>
  )
}
export function Features({ data, run }: Props) {
  const { current: w, preferences: pref, groups, providers } = data
  const owner = w?.role === 'owner'
  const many = groups.length > 1
  return (
    <section className="grid min-w-0 grid-cols-1 gap-6 py-5">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          run('preferences', Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
        }}
      >
        <h2 className="font-semibold">My shortcuts</h2>
        <p className="mt-1 text-muted-foreground">
          Choose which tabs to show across your workspaces. Hiding a tab keeps your saved links and running jobs.
        </p>
        <Option
          name="collections"
          title="Favorites and recent links"
          on={!!pref?.collections}
          help="Keep saved and recently viewed links within reach on this device."
        />
        <Option
          name="tools"
          title="Operations"
          on={!!pref?.tools}
          help="Pin routing, drafts and workflows to the workspace navigation."
        />
        <Button size="sm" variant="outline">
          Save shortcuts
        </Button>
      </form>
      {owner && (
        <details className="border-t pt-4">
          <summary className="cursor-pointer font-medium">Workspace name</summary>
          <form
            className="mt-3 flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              run('rename', { name: String(new FormData(e.currentTarget).get('name')) })
            }}
          >
            <Input
              name="name"
              required
              maxLength={120}
              aria-label="Workspace name"
              className="max-w-xs"
              defaultValue={w.name}
            />
            <Button size="sm" variant="outline">
              Rename workspace
            </Button>
          </form>
        </details>
      )}
      {owner && (
        <form
          key={w.id}
          className="border-t pt-5"
          onSubmit={(e) => {
            e.preventDefault()
            const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
            if (many) values.multiple = 'on'
            if (!providers.length && w.identity) values.identity = 'on'

            if (
              w.integrations &&
              !values.integrations &&
              !confirm('Disable API and app access, webhooks and organization sign-in for this workspace?')
            )
              return
            run('settings', { ...values, features: 'on' })
          }}
        >
          <h2 className="font-semibold">Workspace features</h2>
          <p className="mt-1 break-words text-muted-foreground">These settings apply to everyone in {w.name}.</p>
          <div className="divide-y">
            <Option
              name="multiple"
              title="Multiple teams"
              on={w.multiple}
              disabled={many}
              help={
                many
                  ? 'More than one team is already in use.'
                  : 'Create separate teams and assign their own leads, editors and links. Existing memberships stay in place.'
              }
            />
            <Option
              name="hierarchy"
              title="Org chart"
              on={w.hierarchy}
              help="Show reporting lines and parent teams. Managers get no additional link permissions. Turning this off keeps the structure."
            />
            <Option
              name="directory"
              title="Link directory"
              on={w.directory}
              help="Let members find links that managers choose to list."
            />
            <Option
              name="analytics"
              title="Analytics"
              on={w.analytics}
              help="Collect visits in privacy mode. Turning this off keeps previous data and enforces click limits."
            />
            <Identity data={data} />
          </div>
          <Button size="sm">Save workspace features</Button>
        </form>
      )}
    </section>
  )
}
function Identity({ data }: { data: Data }) {
  const w = data.current!
  const [enabled, setEnabled] = useState(w.integrations)
  return (
    <div className="pb-4">
      <div onChange={(e) => setEnabled((e.target as HTMLInputElement).checked)}>
        <Option
          name="integrations"
          title="Developer integrations"
          on={w.integrations}
          help="Allow scoped credentials, connected apps, webhooks and dependency scans."
        />
      </div>
      <details>
        <summary className="cursor-pointer py-2 font-medium">Enterprise sign-in and provisioning</summary>
        <p className="max-w-xl text-muted-foreground">
          Keep a local owner with two-factor authentication for recovery. Your instance operator configures identity
          providers for one workspace using this SCIM_ORG_ID.
        </p>
        <code className="mt-2 block select-all break-all text-xs">{w.id}</code>
        {data.providers.length > 0 ? (
          <Option
            name="identity"
            title={'Enable ' + data.providers.join(', ')}
            on={w.identity}
            disabled={!enabled}
            help={
              enabled ? 'Allow the configured providers for this workspace.' : 'Enable developer integrations first.'
            }
          />
        ) : (
          <p className="mt-3 text-muted-foreground">
            Awaiting server configuration. Set up OIDC or SAML for sign-in and SCIM to provision members and groups.
            Enable multiple teams before syncing groups.
          </p>
        )}
      </details>
    </div>
  )
}

type Node = { id: string; name: string; parentId: string | null }
export function Chart({ data, run }: Props) {
  const [kind, choose] = useState('team')
  const [filter, search] = useState('')
  const [target, select] = useState('')
  const nodes: Node[] = kind === 'team' ? data.groups : data.chart
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const children = new Map<string, Node[]>()
  for (const n of nodes) {
    const k = n.parentId && byId.has(n.parentId) ? n.parentId : ''
    if (!children.has(k)) children.set(k, [])
    children.get(k)!.push(n)
  }
  const Icon = kind === 'team' ? Users : UserRound
  const noun = kind === 'team' ? 'Team' : 'Person'
  const current = byId.get(target)
  const matches = nodes.filter((n) => n.name.toLowerCase().includes(filter.toLowerCase()))
  function branch(n: Node, depth: number): React.ReactNode {
    const sub = children.get(n.id) ?? []
    const row = (
      <span className="inline-flex max-w-full items-center gap-2 align-middle">
        <Icon className="size-4 shrink-0 text-primary" />
        <span className="break-all font-medium">{n.name}</span>
        {sub.length > 0 && <span className="text-xs tabular-nums text-muted-foreground">{sub.length}</span>}
      </span>
    )
    return (
      <li key={n.id} className="py-1">
        {sub.length ? (
          <details open={depth < 2}>
            <summary className="cursor-pointer list-none rounded-md py-2 hover:bg-muted">
              <ChevronRight className="mr-1 inline size-4 [[open]>summary>&]:rotate-90" />
              {row}
            </summary>
            <ul className={depth < 6 ? 'ml-2 border-l pl-3' : 'border-l pl-1'}>
              {sub.map((c) => branch(c, depth + 1))}
            </ul>
          </details>
        ) : (
          <div className="py-2 pl-5">{row}</div>
        )}
      </li>
    )
  }
  return (
    <section className="grid min-w-0 gap-4 py-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <Network className="size-4 text-primary" />
        Org chart
      </h2>
      <p className="text-muted-foreground">
        Reporting lines describe who works together. Link access comes from roles, team membership and direct grants.
      </p>
      <div className="flex flex-wrap gap-2">
        {['team', 'person'].map((v) => (
          <Button
            size="sm"
            key={v}
            variant={kind === v ? 'default' : 'outline'}
            aria-pressed={kind === v}
            onClick={() => {
              choose(v)
              select('')
              search('')
            }}
          >
            {v === 'team' ? 'Teams' : 'People'}
          </Button>
        ))}
      </div>
      <div className="grid min-w-0 gap-6 md:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <Input
            type="search"
            placeholder={'Find ' + (kind === 'team' ? 'a team' : 'a person')}
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          {!nodes.length ? (
            <p className="py-4">Add {kind === 'team' ? 'teams' : 'people'} in People & teams to get started.</p>
          ) : filter ? (
            <ul>
              {!matches.length && <li className="py-4 text-muted-foreground">No matches found.</li>}
              {matches.map((n) => (
                <li className="break-all py-2" key={n.id}>
                  {n.name} · {byId.get(n.parentId ?? '')?.name ?? 'Top level'}
                </li>
              ))}
            </ul>
          ) : (
            <ul className="pt-2">{children.get('')?.map((n) => branch(n, 0))}</ul>
          )}
        </div>
        {data.manage && nodes.length > 0 && (
          <form
            className="grid min-w-0 content-start gap-4 self-start rounded-xl bg-muted p-4"
            onSubmit={(e) => {
              e.preventDefault()
              run('structure', { kind, target, parent: String(new FormData(e.currentTarget).get('parent') ?? '') })
            }}
          >
            <h3 className="font-medium">Edit reporting line</h3>
            <label className="grid min-w-0 gap-1">
              {noun}
              <select required className={field} value={target} onChange={(e) => select(e.target.value)}>
                <option value="">Select…</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1">
              {kind === 'team' ? 'Parent team' : 'Reports to'}
              <select
                key={target + (current?.parentId ?? '')}
                disabled={!current}
                className={field}
                name="parent"
                defaultValue={current?.parentId ?? ''}
              >
                <option value="">Top level</option>
                {nodes
                  .filter((n) => n.id !== target)
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
              </select>
            </label>
            <Button disabled={!current} size="sm">
              Save reporting line
            </Button>
          </form>
        )}
      </div>
    </section>
  )
}
