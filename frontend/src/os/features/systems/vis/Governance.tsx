import { useQuery } from '@tanstack/react-query'
import { EmptyState, Loadable, Panel, Pill, VisPage, panelStyle, text1, text2, text3, formatDate, type Tone } from './VisShell'
import { VIS_ADMIN, visGet, visKey } from './visApi'

type AuditEntry = { id: string; kind: string; severity: 'INFO' | 'WARN' | 'ERROR' | string; message: string; blueprintId: string | null; resolved: boolean; createdAt: string }
export type GovernanceMode = 'audit' | 'blocking' | 'off'

export const MODE_TEXT: Record<GovernanceMode, string> = {
  audit: 'Audit: failed checks are reported as warnings and do not block publishing.',
  blocking: 'Blocking: a page cannot be published until every check passes.',
  off: 'Off: the publish checklist does not run.',
}

const SEVERITY_TONE: Record<string, Tone> = { ERROR: 'danger', WARN: 'warning', INFO: 'neutral' }

export function useGovernanceMode() {
  return useQuery({
    queryKey: visKey('governance-mode'),
    queryFn: () => visGet<{ mode: GovernanceMode }>(`${VIS_ADMIN}/governance/mode`).then((d) => d.mode),
    staleTime: 120_000,
  })
}

export default function Governance() {
  const mode = useGovernanceMode()
  const query = useQuery({
    queryKey: visKey('audit-log'),
    queryFn: () => visGet<{ entries: AuditEntry[] }>(`${VIS_ADMIN}/governance/audit-log`).then((d) => d.entries ?? []),
  })

  return (
    <VisPage title="Governance" description="The publish checklist and the audit log.">
      <Panel title="Mode">
        <Loadable query={mode} label="the governance mode">
          {(m) => <p className="text-sm" style={text2}>{MODE_TEXT[m] ?? m}</p>}
        </Loadable>
      </Panel>
      <Loadable query={query} label="the audit log">
        {(entries) =>
          entries.length === 0 ? (
            <EmptyState title="The audit log is empty" hint="Entries are added as pages are published and the schema auditor runs." />
          ) : (
            <div className="space-y-2">
              {entries.map((a) => (
                <div key={a.id} className="rounded-xl p-3 text-sm" style={panelStyle}>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider" style={text3}>{a.kind}</span>
                    <Pill tone={SEVERITY_TONE[a.severity] ?? 'neutral'}>{a.severity}</Pill>
                    {a.resolved ? <Pill tone="success">resolved</Pill> : null}
                    <span className="ml-auto text-[11px]" style={text3}>{formatDate(a.createdAt)}</span>
                  </div>
                  <p className="mt-1" style={text1}>{a.message}</p>
                </div>
              ))}
            </div>
          )
        }
      </Loadable>
    </VisPage>
  )
}
