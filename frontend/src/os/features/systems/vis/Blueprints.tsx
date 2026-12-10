import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  EmptyState, ErrorState, ImportResult, Loadable, Pill, Table, VisButton, VisPage,
  rowStyle, text1, text2, text3, formatDate, type ImportCounts, type Tone,
} from './VisShell'
import { VIS_ADMIN, visGet, visKey, visPatch, visPost } from './visApi'
import { MODE_TEXT, type GovernanceMode } from './Governance'

type Status = 'DRAFT' | 'REVIEW' | 'PUBLISHED' | 'ARCHIVED'
type Blueprint = { id: string; pageName: string; url: string; pageType: string; status: Status; source: string | null; updatedAt: string }
type Preflight = { ok: boolean; failures: string[]; mode: GovernanceMode }
type Action = { id: string; kind: 'publish' | 'unpublish' }

const FILTERS: { id: 'ALL' | Status; label: string; always: boolean }[] = [
  { id: 'ALL', label: 'All', always: true },
  { id: 'REVIEW', label: 'Review', always: true },
  { id: 'PUBLISHED', label: 'Published', always: true },
  { id: 'DRAFT', label: 'Draft', always: false },
  { id: 'ARCHIVED', label: 'Archived', always: false },
]

const STATUS_TONE: Record<Status, Tone> = { REVIEW: 'warning', PUBLISHED: 'success', DRAFT: 'neutral', ARCHIVED: 'neutral' }
const COLUMNS = ['Page', 'URL', 'Type', 'Status', 'Updated', '']

/** In blocking mode a failed checklist is a 422 whose body is still the result. */
async function runPreflight(id: string): Promise<Preflight> {
  try {
    return await visPost<Preflight>(`${VIS_ADMIN}/governance/preflight/${id}`)
  } catch (err) {
    const res = (err as { response?: { status?: number; data?: Preflight } }).response
    if (res?.status === 422 && res.data && Array.isArray(res.data.failures)) return res.data
    throw err
  }
}

// What a status change does to the public files (SitemapService, LlmsTxtGenerator).
// Every seeded page is already in sitemap.xml through the site manifest; a
// published one gets its real last-modified date there. llms.txt lists every
// service from the service index, and other pages only once they are published.
function publicEffect(b: Blueprint, kind: Action['kind']): string {
  if (kind === 'publish') {
    return b.pageType === 'SERVICE'
      ? 'Publishing changes sitemap.xml: this page’s entry takes its real last-modified date. Services are already listed in llms.txt.'
      : 'Publishing changes two public files: this page’s sitemap.xml entry takes its real last-modified date, and llms.txt lists it under “Other pages”.'
  }
  return b.pageType === 'SERVICE'
    ? 'Returning it to review changes sitemap.xml: this page’s entry goes back to the manifest’s date.'
    : 'Returning it to review changes two public files: this page’s sitemap.xml entry goes back to the manifest’s date, and llms.txt stops listing it.'
}

function useSetStatus(onDone: () => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: Status }) => visPatch(`${VIS_ADMIN}/blueprints/${id}`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vis'] })
      qc.invalidateQueries({ queryKey: ['vis-kpi-overview'] })
      onDone()
    },
  })
}

function Failures({ check }: { check: Preflight }) {
  if (check.mode === 'off') return <p className="text-xs" style={text2}>The checklist did not run.</p>
  if (check.failures.length === 0) return <p className="text-xs" style={{ color: 'var(--os-success)' }}>Every check passed.</p>
  return (
    <div>
      <p className="text-xs font-semibold" style={text1}>
        {check.failures.length} {check.failures.length === 1 ? 'check' : 'checks'} failed
        {check.mode === 'audit' ? ' (warnings only in audit mode)' : ''}:
      </p>
      <ul className="mt-1 space-y-0.5 text-xs" style={text2}>
        {check.failures.map((f) => {
          const [id, ...rest] = f.split(': ')
          return (
            <li key={f} className="flex items-start gap-2">
              <Pill tone={check.mode === 'blocking' ? 'danger' : 'warning'}>{id}</Pill>
              <span>{rest.join(': ')}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function PublishPanel({ blueprint, onClose }: { blueprint: Blueprint; onClose: () => void }) {
  // Not under the 'vis' key: the Systems auto-refresh must not re-run the check while it is open.
  const check = useQuery({
    queryKey: ['vis-preflight', blueprint.id],
    queryFn: () => runPreflight(blueprint.id),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
  const setStatus = useSetStatus(onClose)

  if (check.isPending) return <p className="text-xs" style={text2}>Running the publish checklist…</p>
  if (check.isError) return <ErrorState title="The publish checklist could not run" error={check.error} onRetry={() => check.refetch()} />

  const result = check.data
  return (
    <div className="space-y-3">
      <p className="text-xs" style={text3}>{MODE_TEXT[result.mode] ?? `Mode: ${result.mode}`}</p>
      <Failures check={result} />
      {result.ok ? (
        <>
          <p className="text-xs font-medium" style={text1}>{publicEffect(blueprint, 'publish')}</p>
          <div className="flex gap-2">
            <VisButton onClick={() => setStatus.mutate({ id: blueprint.id, status: 'PUBLISHED' })} disabled={setStatus.isPending}>
              {setStatus.isPending ? 'Publishing…' : `Publish ${blueprint.pageName}`}
            </VisButton>
            <VisButton tone="secondary" onClick={onClose}>Cancel</VisButton>
          </div>
        </>
      ) : (
        <div className="flex items-center gap-3">
          <p className="text-xs font-medium" style={{ color: 'var(--os-danger)' }}>This page cannot be published until these checks pass.</p>
          <VisButton tone="secondary" onClick={onClose}>Close</VisButton>
        </div>
      )}
      {setStatus.isError ? <ErrorState title="The page was not published" error={setStatus.error} /> : null}
    </div>
  )
}

function UnpublishPanel({ blueprint, onClose }: { blueprint: Blueprint; onClose: () => void }) {
  const setStatus = useSetStatus(onClose)
  return (
    <div className="space-y-3">
      <p className="text-xs font-medium" style={text1}>{publicEffect(blueprint, 'unpublish')}</p>
      <div className="flex gap-2">
        <VisButton onClick={() => setStatus.mutate({ id: blueprint.id, status: 'REVIEW' })} disabled={setStatus.isPending}>
          {setStatus.isPending ? 'Saving…' : 'Return to review'}
        </VisButton>
        <VisButton tone="secondary" onClick={onClose}>Cancel</VisButton>
      </div>
      {setStatus.isError ? <ErrorState title="The page was not changed" error={setStatus.error} /> : null}
    </div>
  )
}

export default function Blueprints() {
  const qc = useQueryClient()
  const [filter, setFilter] = useState<'ALL' | Status>('ALL')
  const [action, setAction] = useState<Action | null>(null)

  const query = useQuery({
    queryKey: visKey('blueprints'),
    queryFn: () => visGet<{ blueprints: Blueprint[] }>(`${VIS_ADMIN}/blueprints`).then((d) => d.blueprints ?? []),
  })
  const sync = useMutation({
    mutationFn: () => visPost<ImportCounts & { problems?: string[] }>(`${VIS_ADMIN}/blueprints/import-seed`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vis'] }),
  })

  return (
    <VisPage
      title="Page Blueprints"
      description="One blueprint for every page on the public website. Seeded pages wait in Review: a page reaches the public sitemap.xml and llms.txt data only when you publish it here."
      actions={
        <VisButton tone="secondary" onClick={() => sync.mutate()} disabled={sync.isPending}>
          {sync.isPending ? 'Syncing…' : 'Sync from site manifests'}
        </VisButton>
      }
    >
      {sync.isError ? <ErrorState title="The sync failed" error={sync.error} /> : null}
      {sync.data ? <ImportResult counts={[sync.data]} problems={sync.data.problems} /> : null}
      <Loadable query={query} label="blueprints">
        {(items) => {
          if (items.length === 0) {
            return <EmptyState title="No blueprints yet" hint="Sync from the site manifests to create one blueprint per page, in Review." />
          }
          const count = (id: 'ALL' | Status) => (id === 'ALL' ? items.length : items.filter((b) => b.status === id).length)
          const shown = filter === 'ALL' ? items : items.filter((b) => b.status === filter)
          return (
            <>
              <div className="flex gap-1 flex-wrap" role="group" aria-label="Filter by status">
                {FILTERS.filter((f) => f.always || count(f.id) > 0).map((f) => {
                  const active = filter === f.id
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(f.id)}
                      className="px-3 py-1 rounded-full text-xs font-semibold"
                      style={active
                        ? { background: '#2564ea', color: '#ffffff', border: '1px solid #2564ea' }
                        : { background: 'var(--os-card)', color: 'var(--os-text-2)', border: '1px solid var(--os-border)' }}
                    >
                      {f.label} · {count(f.id)}
                    </button>
                  )
                })}
              </div>
              {shown.length === 0 ? (
                <EmptyState title="No pages with this status" />
              ) : (
                <Table head={COLUMNS}>
                  {shown.map((b) => {
                    const open = action?.id === b.id ? action : null
                    return [
                      <tr key={b.id} style={rowStyle}>
                        <td className="px-4 py-2 font-medium" style={text1}>{b.pageName}</td>
                        <td className="px-4 py-2" style={text2}>{b.url}</td>
                        <td className="px-4 py-2 text-xs" style={text2}>{b.pageType}</td>
                        <td className="px-4 py-2"><Pill tone={STATUS_TONE[b.status] ?? 'neutral'}>{b.status}</Pill></td>
                        <td className="px-4 py-2 text-xs" style={text3}>{formatDate(b.updatedAt)}</td>
                        <td className="px-4 py-2 text-right">
                          {b.status === 'REVIEW' && !open ? (
                            <VisButton onClick={() => setAction({ id: b.id, kind: 'publish' })}>Check & publish</VisButton>
                          ) : null}
                          {b.status === 'PUBLISHED' && !open ? (
                            <VisButton tone="secondary" onClick={() => setAction({ id: b.id, kind: 'unpublish' })}>Return to review</VisButton>
                          ) : null}
                        </td>
                      </tr>,
                      open ? (
                        <tr key={`${b.id}-action`}>
                          <td colSpan={COLUMNS.length} className="px-4 pb-4" style={{ background: 'var(--os-surface-1)' }}>
                            <div className="pt-3">
                              {open.kind === 'publish'
                                ? <PublishPanel blueprint={b} onClose={() => setAction(null)} />
                                : <UnpublishPanel blueprint={b} onClose={() => setAction(null)} />}
                            </div>
                          </td>
                        </tr>
                      ) : null,
                    ]
                  })}
                </Table>
              )}
            </>
          )
        }}
      </Loadable>
    </VisPage>
  )
}
