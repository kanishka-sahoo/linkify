import { useDecision } from '~/components/confirm-dialog'
import { Checkbox } from '~/components/ui/checkbox'
import { Textarea } from '~/components/ui/textarea'
import { NativeSelect } from '~/components/ui/native-select'
import { Branches, Workflow } from './flow-editor'
import { useEffect, useState } from 'react'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import type { workspaceData } from '~/lib/workspace.server'
type Data = Awaited<ReturnType<typeof workspaceData>>
type Row = Record<string, string>
type Overview = {
  flows: Row[]
  settings?: {
    policy: string
    retention: number | null
    domain: string | null
    verified_at: string | null
    challenge: string | null
    windows: Record<string, number>
  }
  plans: Row[]
  jobs: Row[]
  requests: Row[]
  reviews: Row[]
  sources: Row[]
}
type Edit = { id: string; url: string; rules: unknown; revision: number }
const field = 'rounded-md border bg-background p-2 text-sm'
const line = 'flex flex-wrap items-center gap-2'
const block = 'grid min-w-0 gap-3 py-5 [&_h3]:font-semibold'
export function Operations({ data, initial }: { data: Data; initial?: string }) {
  const { decide } = useDecision()
  const org = data.current?.id ?? ''
  const [overview, setOverview] = useState<Overview>()
  const [output, setOutput] = useState<unknown>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [edits, setEdits] = useState<Edit[]>([])
  const [id, setId] = useState('')
  const [url, setUrl] = useState('')
  const [rules, setRules] = useState('[]')
  const [revision, setRevision] = useState(0)
  const [manifest, setManifest] = useState('')
  const [versions, setVersions] = useState<Row[]>([])
  const [policy, setPolicy] = useState<Row>()
  const [stamp, setStamp] = useState('')
  const [reviewed, setReviewed] = useState('')
  const [schedule, setSchedule] = useState('')
  const [reason, setReason] = useState('')
  function scenario() {
    const f = Object.fromEntries(new FormData(document.getElementById('scenario') as HTMLFormElement))
    return { context: f, at: f.at ? f.at + 'Z' : undefined }
  }
  const [csv, setCsv] = useState('email,action,role\n')
  async function call(action: string, input: object = {}) {
    const res = await fetch('/api/operations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ org, action, ...input }),
    })
    const body = await res.json()
    if (!res.ok) throw Error(body.error)
    return body
  }
  useEffect(() => {
    if (initial) {
      void run('inspect', { id: initial })
      return
    }
    call('overview')
      .then(setOverview)
      .catch((e) => setError(e.message))
  }, [org])
  async function run(action: string, input: object = {}) {
    setBusy(true)
    setError('')
    setOutput(undefined)
    try {
      const result = await call(action, input)
      setStamp(result.stamp ?? '')
      setReviewed(action === 'draft' ? (input as Row).id : '')
      if (action === 'protect' || action === 'unprotect') setPolicy((await call('inspect', { id })).policy)
      if (action === 'inspect') {
        setId((input as Edit).id)
        setVersions(result.versions)
        setPolicy(result.policy)
        setRevision(result.revision)
        setUrl(result.url)
        setRules(JSON.stringify(result.rules, null, 2))
        setOutput({ dependencies: result.impact })
      } else if (action === 'audit' || action === 'results') {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }))
        a.download = 'linkify-' + action + '.json'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      } else setOutput(result)
      if (action === 'apply' || action === 'rollback') {
        setEdits([])
        setId('')
      }
      setOverview(await call('overview'))
      if (!['inspect', 'audit', 'results'].includes(action))
        requestAnimationFrame(() => document.getElementById('operation-result')?.scrollIntoView({ block: 'nearest' }))
      return true
    } catch (e) {
      setError((e as Error).message)
      document.getElementById('operation-result')?.scrollIntoView({ block: 'nearest' })
      return false
    } finally {
      setBusy(false)
    }
  }
  function button(action: string, label: string, id: string) {
    return (
      <Button
        size="sm"
        key={action}
        variant="outline"
        onClick={() => run(action, { id, ...(action === 'sign' ? { stamp } : {}) })}
      >
        {label}
      </Button>
    )
  }
  return (
    <fieldset disabled={busy} className="min-w-0 divide-y">
      <nav className="flex flex-wrap gap-x-4 gap-y-2 py-3" aria-label="Operations sections">
        {[
          ['routing', 'Routing & change sets'],
          ['automation', 'Automation'],
          ['changes', 'Recent changes'],
          ['sources', 'Dependency sources'],
          ['reviews', 'Access requests & reviews'],
          ['bulk', 'Bulk membership'],
          ['policy', 'Publishing and retention'],
        ]
          .filter(([section]) => section !== 'changes' || overview?.plans.length)
          .filter(([section]) => section !== 'reviews' || org)
          .filter(([section]) => section !== 'bulk' || data.manage)
          .filter(([section]) => section !== 'policy' || data.current?.role === 'owner')
          .map(([section, t]) => (
            <Button
              variant="link"
              size="content"
              type="button"
              className="cursor-pointer text-primary hover:underline"
              key={t}
              onClick={() => {
                const h = document.getElementById('operations-' + section)
                if (h)
                  window.scrollTo({
                    top: window.scrollY + h.getBoundingClientRect().top - 120,
                    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
                  })
              }}
            >
              {t}
            </Button>
          ))}
      </nav>
      <section className={block}>
        <h3 id="operations-routing">Routing & change sets</h3>
        <p className="text-muted-foreground">
          Test an authorized visit without recording traffic. Rules run in order. The first match wins.
        </p>
        <NativeSelect
          aria-label="Choose link"
          className="w-full"
          value={id}
          onChange={(e) => (e.target.value ? run('inspect', { id: e.target.value }) : setId(''))}
        >
          <option value="">Choose a link to inspect</option>
          {id && !data.list.some((l) => l.id === id) && <option value={id}>Selected link</option>}
          {data.list
            .filter((l) => l.permissions.includes('edit'))
            .map((l) => (
              <option key={l.id} value={l.id}>
                /{l.code} · {l.title}
              </option>
            ))}
        </NativeSelect>
        {id && (
          <>
            <label>
              Default destination
              <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
            </label>
            <Branches value={rules} change={setRules} />
            {org && (
              <div className={line}>
                <span>{policy?.protected ? 'Independent approval required' : 'Standard publishing'}</span>
                {data.current?.role === 'owner' &&
                  data.list.find((l) => l.id === id)?.permissions.includes('manage') &&
                  button(
                    policy?.explicit ? 'unprotect' : 'protect',
                    policy?.explicit ? 'Remove individual protection' : 'Protect link',
                    id,
                  )}
              </div>
            )}
            <div className={line}>
              <Button
                variant="outline"
                onClick={() => {
                  try {
                    setEdits([...edits.filter((x) => x.id !== id), { id, url, revision, rules: JSON.parse(rules) }])
                    setId('')
                    setError('')
                  } catch {
                    setError('Check the rules JSON')
                  }
                }}
              >
                Stage and add another
              </Button>
              <form
                className={line}
                onSubmit={(e) => {
                  e.preventDefault()
                  try {
                    run('replay', {
                      id,
                      version: new FormData(e.currentTarget).get('version'),
                      ...scenario(),
                      edits: [{ id, url, revision, rules: JSON.parse(rules) }],
                    })
                  } catch {
                    setError('Check the rules JSON')
                  }
                }}
              >
                <NativeSelect aria-label="Historical version" name="version" className="w-full">
                  {versions.map((v) => (
                    <option key={v.revision} value={v.revision}>
                      Version {v.revision}
                    </option>
                  ))}
                </NativeSelect>
                <Button variant="outline">Replay version</Button>
              </form>
            </div>
          </>
        )}
        {edits.map((e) => (
          <div key={e.id} className={line}>
            <span className="break-all">{e.url}</span>
            <Button
              variant="ghost"
              size="content"
              type="button"
              className="p-2"
              onClick={() => setEdits(edits.filter((x) => x.id !== e.id))}
            >
              Remove
            </Button>
          </div>
        ))}
        {!id && !edits.length && (
          <details>
            <summary className="cursor-pointer">Use a linkify.yaml manifest</summary>
            <Textarea
              value={manifest}
              onChange={(e) => setManifest(e.target.value)}
              className={field + ' mt-2 w-full font-mono'}
              rows={6}
              placeholder={'version: 1\nlinks:\n  docs:\n    url: https://example.org/docs'}
            />
          </details>
        )}
        <h4 className="font-medium">Visitor scenario</h4>
        <form
          id="scenario"
          className={line}
          onSubmit={(e) => {
            e.preventDefault()
            const f = Object.fromEntries(new FormData(e.currentTarget))
            const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') || 'simulate'
            try {
              run(action, {
                context: f,
                reason,
                schedule: schedule ? schedule + 'Z' : undefined,
                at: f.at ? f.at + 'Z' : undefined,
                ...(id || edits.length
                  ? {
                      edits: id
                        ? [...edits.filter((x) => x.id !== id), { id, url, revision, rules: JSON.parse(rules) }]
                        : edits,
                    }
                  : { manifest }),
              })
            } catch {
              setError('Check the rules JSON')
            }
          }}
        >
          <NativeSelect name="device" aria-label="Device" className="w-full">
            <option value="unknown">Unknown device</option>
            <option>mobile</option>
            <option>desktop</option>
            <option>tablet</option>
          </NativeSelect>
          {['language', 'region', 'returning'].map((k) => (
            <Input className="max-w-32" key={k} name={k} placeholder={k} />
          ))}
          <Input type="datetime-local" aria-label="Time (UTC)" name="at" className="max-w-56" />
          <Button value="simulate" variant="outline">
            Simulate
          </Button>
          <div className={line + ' w-full border-t pt-3'}>
            <label className="grid gap-1">
              Reason
              <Input placeholder="Describe this change" value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <label className="grid gap-1">
              Publish at (UTC, optional)
              <Input type="datetime-local" value={schedule} onChange={(e) => setSchedule(e.target.value)} />
            </label>
            <Button className="self-end" value="plan">
              {schedule ? 'Schedule draft' : 'Save draft'}
            </Button>
          </div>
        </form>
      </section>
      <div id="operation-result" role="status" className="min-w-0 py-4">
        {busy ? (
          'Working…'
        ) : error ? (
          <span className="text-destructive">{error}</span>
        ) : output ? (
          <Result value={output as Outcome} />
        ) : (
          'Select a link to see registered placements, confirmed references and inferred traffic. Missing evidence does not rule out dependencies.'
        )}
      </div>
      <Workflow
        id={data.list.some((l) => l.id === id && l.permissions.includes('manage')) ? id : ''}
        key={id}
        run={run}
        flows={overview?.flows ?? []}
        org={org}
      />
      {overview?.plans.length ? (
        <section className={block}>
          <h3 id="operations-changes">Recent changes</h3>{' '}
          {overview?.plans.map((p) => (
            <div className={line} key={p.id}>
              <span className="mr-auto">
                {p.environment} · {p.total} {Number(p.total) === 1 ? 'change' : 'changes'} ·{' '}
                {new Date(p.created_at).toLocaleString()}
              </span>
              {p.reason && <span className="break-all">{p.reason}</span>}
              {p.failure && <span className="text-destructive">{p.failure}</span>}
              {p.scheduled_at && !p.applied_at && <span>Scheduled {new Date(p.scheduled_at).toLocaleString()}</span>}
              {p.approved_at ? (
                <span>Approved</span>
              ) : p.required && !p.applied_at ? (
                <span>Awaiting approval</span>
              ) : null}
              <Button variant="outline" size="sm" onClick={() => run('draft', { id: p.id, ...scenario() })}>
                Review & simulate
              </Button>
              {p.reverted_at ? (
                'Rolled back'
              ) : p.applied_at ? (
                (p.actor === data.uid || p.reviewer === data.uid) && button('rollback', 'Roll back', p.id)
              ) : (
                <>
                  {p.actor !== data.uid && !p.reviewer && reviewed === p.id && (
                    <>
                      {button('sign', 'Approve changes', p.id)}
                      {button('reject', 'Reject', p.id)}
                    </>
                  )}
                  {p.actor === data.uid && button('withdraw', 'Withdraw', p.id)}
                  {p.actor === data.uid && p.scheduled_at && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => run('reschedule', { id: p.id, schedule: schedule ? schedule + 'Z' : '' })}
                    >
                      {schedule ? 'Reschedule' : 'Clear schedule'}
                    </Button>
                  )}
                  {(!p.required || p.reviewer) &&
                    (!p.scheduled_at || new Date(p.scheduled_at) <= new Date()) &&
                    (p.actor === data.uid || p.reviewer === data.uid) &&
                    button('apply', 'Apply draft', p.id)}
                </>
              )}
            </div>
          ))}
        </section>
      ) : null}
      <section className={block}>
        <h3 id="operations-sources">Dependency sources</h3>
        <form
          className={line}
          onSubmit={(e) => {
            e.preventDefault()
            run('scan', Object.fromEntries(new FormData(e.currentTarget)))
          }}
        >
          <Input
            required
            type="url"
            className="max-w-md"
            name="root"
            placeholder="Public website root or GitHub repository"
          />
          <Button variant="outline">Scan source</Button>
        </form>
        {overview?.sources.map((s) => (
          <div className={line} key={s.id}>
            {s.root} · {s.coverage} · {new Date(s.checked).toLocaleDateString()}
            {button('disconnect', 'Disconnect', s.id)}
          </div>
        ))}
      </section>
      {org && (
        <section className={block}>
          <h3 id="operations-reviews">Access requests & reviews</h3>
          <form
            className={line}
            onSubmit={(e) => {
              e.preventDefault()
              run('request', Object.fromEntries(new FormData(e.currentTarget)))
            }}
          >
            <Input className="max-w-40" name="code" required placeholder="Short code" />
            <Input className="max-w-sm" name="reason" placeholder="Reason" required />
            <Button>Request access</Button>
          </form>
          {overview?.requests.map((r) => (
            <div key={r.id} className={line}>
              {r.name} · /{r.code} · {r.reason}
              {button('approve', 'Allow 30 days', r.id)}
              {button('deny', 'Deny', r.id)}
            </div>
          ))}
          {overview?.reviews.map((r) => (
            <div key={r.id} className={line}>
              {r.recipient} · /{r.code} · {r.permission} ·{' '}
              {r.reviewed_at ? new Date(r.reviewed_at).toLocaleDateString() : 'Unreviewed'}
              {button('review', 'Confirm access', r.id)}
            </div>
          ))}
        </section>
      )}
      {data.manage && (
        <section className={block}>
          <h3 id="operations-bulk">Bulk membership</h3>
          <p>
            Use invite or role with member or guest. Duplicate emails keep their first row. Guest changes remove team
            access and credentials.
          </p>
          <input type="file" accept=".csv" onChange={(e) => e.target.files?.[0]?.text().then(setCsv)} />
          <Textarea className={field + ' font-mono'} rows={4} value={csv} onChange={(e) => setCsv(e.target.value)} />
          <div className={line}>
            <Button onClick={() => run('import', { csv })}>Preview CSV</Button>
            {button('audit', 'Export audit log', '')}
            {button('overview', 'Refresh jobs', '')}
          </div>
          {overview?.jobs.map((j) => (
            <div className={line} key={j.id}>
              {j.state} · {j.cursor}/{j.total}
              {j.state === 'running' ? (
                <>
                  {button('step', 'Run next batch', j.id)}
                  {button('pause', 'Pause', j.id)}
                </>
              ) : (
                !['done', 'cancelled'].includes(j.state) &&
                button('start', j.state === 'draft' ? 'Start' : 'Resume', j.id)
              )}
              {!['done', 'cancelled'].includes(j.state) && button('cancel', 'Cancel', j.id)}
              {button('results', 'Download results & tokens', j.id)}
            </div>
          ))}
          {data.current?.role === 'owner' &&
            (['role', 'service'] as const).map((action) => (
              <form
                key={action}
                className={line}
                onSubmit={(e) => {
                  e.preventDefault()
                  run(action, Object.fromEntries(new FormData(e.currentTarget)))
                }}
              >
                <Input
                  name="name"
                  required
                  placeholder={action === 'role' ? 'Custom role name' : 'Service account name'}
                  className="max-w-52"
                />
                {action === 'role' ? (
                  <Input name="permissions" required placeholder="open,view,edit,stats" className="max-w-52" />
                ) : (
                  <label>
                    <Checkbox name="write" value="yes" /> Allow writes
                  </label>
                )}
                <Button variant="outline">{action === 'role' ? 'Create role' : 'Issue service key'}</Button>
              </form>
            ))}
        </section>
      )}
      {data.current?.role === 'owner' && overview && (
        <section className={block}>
          <h3 id="operations-policy">Publishing and retention</h3>
          <p>
            Independent reviewers must manage each affected link. Explicit protection always applies. Shortening
            retention permanently removes older records on the next cleanup.
          </p>
          <form
            className={line}
            onSubmit={async (e) => {
              e.preventDefault()
              const policy = Object.fromEntries(new FormData(e.currentTarget))
              if (
                await decide(
                  'Apply settings',
                  false,
                  'Apply these publishing and cleanup settings to this organization?',
                )
              )
                run('policy', policy)
            }}
          >
            <NativeSelect
              className="w-full"
              name="policy"
              aria-label="Protection policy"
              defaultValue={overview.settings?.policy}
            >
              <option value="standard">Selected links</option>
              <option value="public">All public links</option>
              <option value="all">All organization links</option>
            </NativeSelect>
            <label>
              Retention days (0 uses defaults)
              <Input
                name="retention"
                type="number"
                min="0"
                max="3650"
                defaultValue={overview.settings?.retention ?? 0}
              />
            </label>
            <details className="w-full">
              <summary className="cursor-pointer">Retention by record type</summary>
              <p className="text-muted-foreground">
                Leave blank to inherit the organization limit. Installation limits still apply.
              </p>
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {['analytics', 'audit', 'sources', 'revisions', 'incidents', 'workflows', 'changes'].map((k) => (
                  <label className="capitalize" key={k}>
                    {k} (days)
                    <Input
                      type="number"
                      min="1"
                      max="3650"
                      name={k}
                      defaultValue={overview.settings?.windows?.[k] ?? ''}
                    />
                  </label>
                ))}
              </div>
            </details>
            <Button>Save policy</Button>
          </form>
          <h3>Domain verification</h3>
          <p>Verification proves DNS control. It never grants membership.</p>
          <form
            className={line}
            onSubmit={(e) => {
              e.preventDefault()
              run('domain', Object.fromEntries(new FormData(e.currentTarget)))
            }}
          >
            <Input
              required
              name="domain"
              className="max-w-60"
              placeholder="example.org"
              defaultValue={overview.settings?.domain ?? ''}
            />
            <Button variant="outline">Create DNS challenge</Button>
          </form>
          {overview.settings?.domain &&
            (overview.settings.verified_at ? (
              <span>Verified · {overview.settings.domain}</span>
            ) : (
              <div className="break-all">
                Add TXT at _linkify.{overview.settings.domain} with value{' '}
                <code>linkify={overview.settings.challenge}</code> {button('verify', 'Verify DNS', '')}
              </div>
            ))}
        </section>
      )}
    </fieldset>
  )
}

type Outcome = {
  previews?: { label?: string; code: string; url?: string; state?: string; trace?: string[] }[]
  changes?: { id: string; revision: number; before: Row; after: Row }[]
  dependencies?: { code: string; placements?: Row[]; managed?: Row[]; references_found?: Row[]; inferred?: Row[] }[]
  rows?: Row[]
  duplicates?: number
  key?: string
  affected?: number
  processed?: number
  state?: string
  message?: string
  ok?: boolean
}
function Result({ value: v }: { value: Outcome }) {
  return (
    <div className="grid gap-3 rounded-lg bg-muted/60 p-4 break-words">
      {v.previews?.map((p) => (
        <div key={p.code + (p.label ?? '')}>
          {p.label && <div className="font-medium">{p.label}</div>}
          <strong>/{p.code}</strong> → <span className="break-all">{p.url ?? p.state}</span>
          <p className="text-muted-foreground">{p.trace?.join(' → ')}</p>
        </div>
      ))}
      {v.changes && (
        <strong>
          {v.changes.length
            ? v.changes.length + (v.changes.length === 1 ? ' proposed change' : ' proposed changes')
            : 'No configuration changes'}
        </strong>
      )}
      {v.changes?.map((c) => (
        <div key={c.id}>
          <strong>/{c.after.code}</strong> · {c.revision ? 'Version ' + c.revision : 'New link'}
          {Object.keys(c.after)
            .filter((k) => JSON.stringify(c.before[k]) !== JSON.stringify(c.after[k]) || (!c.revision && k === 'url'))
            .map((k) => (
              <p className="break-all" key={k}>
                {k} ·{' '}
                {c.revision ? (
                  <>
                    <span className="text-muted-foreground">{JSON.stringify(c.before[k])}</span> →{' '}
                  </>
                ) : null}
                {JSON.stringify(c.after[k])}
              </p>
            ))}
        </div>
      ))}
      {v.dependencies?.map((d) => (
        <div key={d.code}>
          <strong>/{d.code} · Dependencies</strong>
          {d.managed?.map((r, i) => (
            <p key={i}>
              {r.kind} · {r.name}
            </p>
          ))}
          {d.placements?.map((r, i) => (
            <p key={i}>
              Registered · {r.label} · {r.owner} {r.quantity && '× ' + r.quantity}
            </p>
          ))}
          {d.references_found?.map((r, i) => (
            <p className="break-all" key={i}>
              Confirmed · {r.path}
              {r.anchor} · {new Date(r.seen).toLocaleDateString()} · {r.coverage} {r.stale && '· Stale'}
            </p>
          ))}
          {d.inferred?.map((r, i) => (
            <p key={i}>
              Inferred · {r.domain} · {new Date(r.seen).toLocaleDateString()}
            </p>
          ))}
          <p className="text-muted-foreground">Coverage is partial. Unrecorded placements may exist.</p>
        </div>
      ))}
      {v.rows && (
        <>
          <strong>
            {v.rows.length} rows · {v.duplicates} duplicates skipped
          </strong>
          <div className="max-h-48 overflow-auto">
            {v.rows.map((r) => (
              <p key={r.email}>
                {r.email} · {r.action} · {r.role}
              </p>
            ))}
          </div>
        </>
      )}
      {v.key && (
        <p className="break-all">
          Copy this 90-day key now. It is shown once. <code>{v.key}</code>
        </p>
      )}
      {v.affected !== undefined && (
        <p>
          Updated {v.affected} {v.affected === 1 ? 'link' : 'links'}.
        </p>
      )}
      {v.processed !== undefined && <p>Processed {v.processed} rows.</p>}
      {v.state || v.message || (v.ok ? 'Saved' : null)}
    </div>
  )
}
