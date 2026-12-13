import { Textarea } from '~/components/ui/textarea'
import { NativeSelect } from '~/components/ui/native-select'
import { useState } from 'react'
import { ArrowDown, ArrowUp, Trash2, GitBranch, Bell, Play } from 'lucide-react'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import type { Rule } from '~/lib/routing'

const field = 'rounded-md border bg-background px-2 py-2 text-sm min-w-0 max-w-full'
const line = 'flex flex-wrap items-end gap-2'
const templates = [
  { name: 'Expiry reminder', trigger: 'expiry', threshold: 7, effect: 'notify' },
  { name: 'Campaign close', trigger: 'ended', threshold: 1, effect: 'notify' },
  { name: 'Traffic surge', trigger: 'spike', threshold: 100, effect: 'webhook' },
  { name: 'Broken destination', trigger: 'failure', threshold: 3, effect: 'propose' },
  { name: 'Unassigned link', trigger: 'departure', threshold: 1, effect: 'reassign' },
]
export function Branches({ value, change }: { value: string; change: (v: string) => void }) {
  let rules: Rule[] = []
  try {
    const parsed = JSON.parse(value)
    if (
      Array.isArray(parsed) &&
      parsed.every(
        (r) => r && typeof r === 'object' && !Array.isArray(r) && Object.values(r).every((v) => typeof v === 'string'),
      )
    )
      rules = parsed
  } catch {}
  function save(next: Rule[]) {
    change(JSON.stringify(next, null, 2))
  }
  function move(i: number, n: number) {
    const next = rules.slice()
    next.splice(n, 0, ...next.splice(i, 1))
    save(next)
  }
  return (
    <div className="grid min-w-0 gap-3">
      <div className={line}>
        <h4 className="mr-auto flex items-center gap-2 font-medium">
          <GitBranch className="size-4 text-primary" />
          Routing order
        </h4>
        {!rules.length && (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              save([
                { before: new Date(Date.now() + 86400000).toISOString(), url: '' },
                { device: 'mobile', url: '' },
              ])
            }
          >
            Launch template
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => save([...rules, { url: '' }])}>
          Add route
        </Button>
      </div>
      {rules.map((r, i) => (
        <div key={i} className="grid min-w-0 gap-2 rounded-lg border-l-2 border-primary bg-muted/50 p-3">
          <div className={line}>
            <strong className="mr-auto self-center">Route {i + 1}</strong>
            {[-1, 1, 0].map((n) => (
              <Button
                variant="ghost"
                size="sm"
                aria-label={(n === 0 ? 'Remove' : n === 1 ? 'Move down' : 'Move up') + ' route ' + (i + 1)}
                key={n}
                disabled={i + n < 0 || i + n >= rules.length}
                onClick={() => (n ? move(i, i + n) : save(rules.filter((_, index) => index !== i)))}
              >
                {n === 0 ? <Trash2 /> : n === 1 ? <ArrowDown /> : <ArrowUp />}
              </Button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(['device', 'language', 'region', 'returning', 'after', 'before', 'url'] as const).map((k) => {
              const time = k === 'before' || k === 'after'
              const set = (v: string) => {
                const copy = { ...r }
                if (v || k === 'url') copy[k] = time ? v + 'Z' : v
                else delete copy[k]
                save(rules.map((old, j) => (j === i ? copy : old)))
              }
              return (
                <label
                  key={k}
                  className={
                    'grid min-w-0 gap-1 text-xs capitalize ' + (k === 'url' ? 'sm:col-span-2 lg:col-span-3' : '')
                  }
                >
                  {k === 'url' ? 'Destination' : k + (time ? ' (UTC)' : '')}
                  {k === 'device' ? (
                    <NativeSelect className="w-full" value={r.device ?? ''} onChange={(e) => set(e.target.value)}>
                      <option value="">Any device</option>
                      {['desktop', 'mobile', 'tablet', 'unknown'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </NativeSelect>
                  ) : (
                    <Input
                      type={time ? 'datetime-local' : k === 'url' ? 'url' : 'text'}
                      value={time ? (r[k]?.slice(0, 16) ?? '') : (r[k] ?? '')}
                      placeholder={k === 'url' ? 'https://…' : 'Any'}
                      onChange={(e) => set(e.target.value)}
                    />
                  )}
                </label>
              )
            })}
          </div>
        </div>
      ))}
      <details>
        <summary className="cursor-pointer text-muted-foreground">Edit ordered rules as JSON</summary>
        <Textarea
          spellCheck={false}
          aria-label="Ordered rules (JSON)"
          className={field + ' mt-2 w-full font-mono'}
          rows={5}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </details>
    </div>
  )
}

type Row = Record<string, string>
type Run = (action: string, data: object) => Promise<boolean>
export function Workflow({ id, run, flows, org }: { id: string; run: Run; flows: Row[]; org: string }) {
  const initial = {
    version: '1',
    trigger: 'expiry',
    threshold: '7',
    condition: 'any',
    effect: 'notify',
    destination: '',
  }
  const [config, set] = useState(initial)
  const [raw, setRaw] = useState('')
  const [issue, feedback] = useState('')
  const [review, setReview] = useState('')
  const serialized = JSON.stringify(config, null, 2)
  const traffic = ['clicks', 'spike'].includes(config.trigger)
  return (
    <section className="grid min-w-0 gap-3 py-5">
      <h3 id="operations-automation" className="flex items-center gap-2 font-semibold">
        <Bell className="size-4 text-primary" />
        Automation
      </h3>
      <p className="text-muted-foreground">
        Choose a link above. Each workflow runs once. Replaying a delivered event leaves its effects unchanged.
      </p>
      {id && (
        <>
          <div className={line}>
            {templates
              .filter((t) => org || t.trigger !== 'departure')
              .map((t) => (
                <Button
                  size="sm"
                  variant="outline"
                  key={t.name}
                  onClick={() =>
                    set({ ...initial, trigger: t.trigger, effect: t.effect, threshold: String(t.threshold) })
                  }
                >
                  {t.name}
                </Button>
              ))}
          </div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="grid gap-1">
              When
              <NativeSelect
                className="w-full"
                value={config.trigger}
                onChange={(e) => set({ ...config, trigger: e.target.value })}
              >
                <option value="expiry">Days before expiry</option>
                <option value="ended">Campaign ends</option>
                <option value="clicks">Clicks reached</option>
                <option value="spike">Clicks in one hour</option>
                <option value="failure">Consecutive failures</option>
                {org && <option value="departure">Steward leaves or is missing</option>}
              </NativeSelect>
            </label>
            <label className="grid gap-1">
              Threshold
              <Input
                type="number"
                disabled={['ended', 'departure'].includes(config.trigger)}
                min="1"
                value={config.threshold}
                onChange={(e) => set({ ...config, threshold: e.target.value })}
              />
            </label>
            <label className="grid gap-1">
              Only if
              <NativeSelect
                className="w-full"
                value={config.condition}
                onChange={(e) => set({ ...config, condition: e.target.value })}
              >
                <option value="any">Any status</option>
                <option>active</option>
                <option>paused</option>
              </NativeSelect>
            </label>
            <label className="grid gap-1">
              Then
              <NativeSelect
                className="w-full"
                value={config.effect}
                onChange={(e) => set({ ...config, effect: e.target.value })}
              >
                <option value="notify">Notify managers</option>
                <option value="webhook">Signed webhook</option>
                <option value="propose">Draft a change</option>
                {org && <option value="reassign">Request reassignment</option>}
              </NativeSelect>
            </label>
          </div>
          {config.effect === 'propose' && (
            <Input
              placeholder="Proposed destination"
              value={config.destination}
              onChange={(e) => set({ ...config, destination: e.target.value })}
            />
          )}
          <p>
            Requires management{traffic ? ' and analytics access' : ''}.{' '}
            {config.effect === 'webhook'
              ? 'Sends the event to the configured endpoint.'
              : 'Review the trigger and action before enabling.'}
          </p>
          <details>
            <summary className="cursor-pointer text-muted-foreground">Import or share a version 1 template</summary>
            <Textarea
              aria-label="Template JSON"
              rows={8}
              className={field + ' mt-2 w-full font-mono'}
              value={raw || serialized}
              onChange={(e) => setRaw(e.target.value)}
            />
            <Button
              variant="outline"
              onClick={() => {
                try {
                  const t = JSON.parse(raw || serialized)
                  if (
                    t.version !== '1' ||
                    !['clicks', 'spike', 'expiry', 'ended', 'failure', ...(org ? ['departure'] : [])].includes(
                      t.trigger,
                    ) ||
                    !['notify', 'webhook', 'propose', ...(org ? ['reassign'] : [])].includes(t.effect) ||
                    !['active', 'paused', 'any'].includes(t.condition ?? 'any') ||
                    !Number.isInteger(Number(t.threshold)) ||
                    Number(t.threshold) < 1 ||
                    Number(t.threshold) > 1000000 ||
                    Object.keys(t).some((k) => !Object.hasOwn(initial, k) || typeof t[k] !== 'string')
                  )
                    throw Error()
                  set({ ...initial, ...t })
                  setRaw('')
                  feedback('')
                } catch {
                  feedback('Use a version 1 workflow with supported fields')
                }
              }}
            >
              Load for review
            </Button>
            {issue}
          </details>
          <div className={line}>
            <Button
              variant="outline"
              onClick={async () => {
                if (await run('dryRun', { ...config, id })) setReview(id + serialized)
              }}
            >
              <Play />
              Dry run
            </Button>
            <Button
              disabled={review !== id + serialized}
              onClick={() => {
                setReview('')
                run('watch', { ...config, id })
              }}
            >
              Enable workflow
            </Button>
          </div>
        </>
      )}
      {flows.map((f) => (
        <div key={f.id} className={line + ' border-t pt-3'}>
          <div className="mr-auto">
            <strong>/{f.code}</strong> · {f.trigger} {f.threshold} → {f.effect}
            <p className="text-muted-foreground">
              {f.fired
                ? 'Ran ' + new Date(f.fired).toLocaleString()
                : f.paused
                  ? 'Paused'
                  : f.enabled
                    ? 'Waiting'
                    : 'Unavailable · check permissions, analytics and integrations'}{' '}
              {f.delivered_at && '· Delivered'}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              set({
                ...initial,
                trigger: f.trigger,
                effect: f.effect,
                condition: f.condition,
                threshold: String(f.threshold),
                destination: f.destination ?? '',
              })
            }
          >
            Use template
          </Button>
          {!f.fired && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => run(f.paused ? 'flowResume' : 'flowPause', { id: f.id })}
            >
              {f.paused ? 'Resume' : 'Pause'}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => run('flowReplay', { id: f.id })}>
            Replay event
          </Button>
        </div>
      ))}
    </section>
  )
}
