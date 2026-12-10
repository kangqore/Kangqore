import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ErrorState, Loadable, Pill, VisButton, VisPage, panelStyle, text1, text2, text3, formatDate } from './VisShell'
import { VIS_ADMIN, visGet, visKey, visPost } from './visApi'

type Source = { name: string; kind: string; status: 'connected' | 'unconnected' | 'error' | string; lastSyncAt: string | null; lastError: string | null }
type Job = { id: string; cron: string; description: string; enabled: boolean }

const SOURCE_TONE = { connected: 'success', error: 'danger' } as const

export default function Sources() {
  const qc = useQueryClient()
  const sources = useQuery({
    queryKey: visKey('sources'),
    queryFn: () => visGet<{ sources: Source[] }>(`${VIS_ADMIN}/sources`).then((d) => d.sources ?? []),
  })
  const jobs = useQuery({
    queryKey: visKey('cron'),
    queryFn: () => visGet<{ jobs: Job[] }>(`${VIS_ADMIN}/cron`).then((d) => d.jobs ?? []),
  })
  const toggle = useMutation({
    mutationFn: (job: Job) => visPost(`${VIS_ADMIN}/cron/${job.id}/${job.enabled ? 'disable' : 'enable'}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: visKey('cron') }),
  })
  const runNow = useMutation({
    // run-now waits for the job and answers 200 either way: `ok` says whether it worked.
    mutationFn: (id: string) =>
      visPost<{ ok: boolean; error?: string }>(`${VIS_ADMIN}/cron/${id}/run-now`).then((r) => ({ id, ...r })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vis'] }),
  })

  return (
    <VisPage title="Sources & Cron" description="Data sources and scheduled jobs. Everything starts unconnected and disabled; switch things on as you go.">
      {toggle.isError ? <ErrorState title="Could not change the job" error={toggle.error} /> : null}
      {runNow.isError ? <ErrorState title="The job could not be run" error={runNow.error} /> : null}
      {runNow.data?.ok === false ? (
        <ErrorState title={`${runNow.data.id} failed`} error={runNow.data.error ?? 'The job reported a failure.'} />
      ) : null}
      {runNow.data?.ok ? <p role="status" className="text-xs" style={text2}>{runNow.data.id} ran and finished.</p> : null}
      <div className="grid lg:grid-cols-2 gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={text3}>Data sources</p>
          <Loadable query={sources} label="data sources">
            {(items) => (
              <ul className="space-y-2">
                {items.map((s) => (
                  <li key={s.name} className="rounded-xl p-3 flex items-center justify-between gap-3" style={panelStyle}>
                    <div>
                      <p className="text-sm font-medium" style={text1}>{s.name}</p>
                      <p className="text-xs" style={text3}>
                        {s.kind}{s.lastSyncAt ? ` · last sync ${formatDate(s.lastSyncAt)}` : ''}
                        {s.lastError ? ` · ${s.lastError}` : ''}
                      </p>
                    </div>
                    <Pill tone={SOURCE_TONE[s.status as keyof typeof SOURCE_TONE] ?? 'warning'}>{s.status}</Pill>
                  </li>
                ))}
              </ul>
            )}
          </Loadable>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={text3}>Cron jobs</p>
          <Loadable query={jobs} label="cron jobs">
            {(items) => (
              <ul className="space-y-2">
                {items.map((j) => (
                  <li key={j.id} className="rounded-xl p-3 flex items-center justify-between gap-3" style={panelStyle}>
                    <div>
                      <p className="text-sm font-medium" style={text1}>{j.id}</p>
                      <p className="text-xs" style={text3}>{j.cron} · {j.description}</p>
                    </div>
                    <div className="flex gap-2">
                      <VisButton tone="secondary" onClick={() => runNow.mutate(j.id)} disabled={runNow.isPending && runNow.variables === j.id}>
                        Run now
                      </VisButton>
                      <VisButton
                        tone={j.enabled ? 'primary' : 'secondary'}
                        onClick={() => toggle.mutate(j)}
                        disabled={toggle.isPending && toggle.variables?.id === j.id}
                      >
                        {j.enabled ? 'Enabled' : 'Disabled'}
                      </VisButton>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Loadable>
        </div>
      </div>
    </VisPage>
  )
}
