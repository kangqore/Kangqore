import { useMutation, useQuery } from '@tanstack/react-query'
import { ErrorState, Loadable, Panel, Pill, VisButton, VisPage, text2, text3 } from './VisShell'
import { VIS_ADMIN, visGet, visKey, visPost } from './visApi'

type Registry = { kinds: string[]; defaultsByPageType: Record<string, string[]> }
type AuditResult = { blueprintId: string; url: string; schemaKind: string; passed: boolean; reason?: string }

export default function Schemas() {
  const registry = useQuery({
    queryKey: visKey('schema-registry'),
    queryFn: () => visGet<Registry>(`${VIS_ADMIN}/structured-data/registry`),
    staleTime: 300_000,
  })
  const audit = useMutation({
    mutationFn: () => visPost<{ results: AuditResult[] }>(`${VIS_ADMIN}/structured-data/audit`).then((d) => d.results ?? []),
  })

  return (
    <VisPage title="Structured Data" description="JSON-LD generators, and an audit that every declared schema has matching visible content.">
      <div className="grid md:grid-cols-2 gap-4">
        <Panel title="Schema kinds">
          <Loadable query={registry} label="the schema registry">
            {(data) => (
              <>
                <ul className="text-sm grid grid-cols-2 gap-1" style={text2}>
                  {data.kinds.map((k) => <li key={k}>{k}</li>)}
                </ul>
                <p className="text-[10px] font-bold uppercase tracking-wider mt-4 mb-1" style={text3}>Defaults by page type</p>
                <ul className="text-xs space-y-0.5" style={text2}>
                  {Object.entries(data.defaultsByPageType).map(([type, kinds]) => (
                    <li key={type}><span className="font-semibold">{type}</span>: {kinds.join(', ')}</li>
                  ))}
                </ul>
              </>
            )}
          </Loadable>
        </Panel>
        <Panel title="Schema-content audit">
          <p className="text-xs mb-3" style={text3}>
            Checks that every declared schema has matching visible content (for example, FAQPage needs a visible FAQ block).
          </p>
          <VisButton onClick={() => audit.mutate()} disabled={audit.isPending}>
            {audit.isPending ? 'Running…' : 'Run audit'}
          </VisButton>
          {audit.isError ? <div className="mt-3"><ErrorState title="The audit failed" error={audit.error} /></div> : null}
          {audit.data ? (
            audit.data.length === 0 ? (
              <p className="mt-3 text-xs" style={text3}>No schemas are declared on any page yet, so there is nothing to check.</p>
            ) : (
              <ul className="mt-3 text-xs space-y-1.5" style={text2}>
                {audit.data.map((r, i) => (
                  <li key={`${r.blueprintId}-${r.schemaKind}-${i}`} className="flex items-start gap-2">
                    <Pill tone={r.passed ? 'success' : 'danger'}>{r.passed ? 'pass' : 'fail'}</Pill>
                    <span>{r.url} · {r.schemaKind}{r.reason ? ` · ${r.reason}` : ''}</span>
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </Panel>
      </div>
    </VisPage>
  )
}
