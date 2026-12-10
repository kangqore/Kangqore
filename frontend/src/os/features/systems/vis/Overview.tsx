import { useQuery } from '@tanstack/react-query'
import { Card, Loadable, Panel, VisPage, text2, text3 } from './VisShell'
import { VIS_ADMIN, visGet, visKey } from './visApi'

type Kpi = { metric: string; label: string; value: number | string | null; source: string; status: string }
type KpiOverview = { kpis: Kpi[]; connected: string[]; unconnected: string[] }

export default function Overview() {
  const query = useQuery({
    queryKey: visKey('kpi-overview'),
    queryFn: () => visGet<KpiOverview>(`${VIS_ADMIN}/kpi/overview`),
    staleTime: 60_000,
  })

  return (
    <VisPage title="Overview" description="Visibility intelligence at a glance. Each card names its source; a source lights up once it is connected.">
      <Loadable query={query} label="KPIs">
        {(data) => (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {data.kpis.map((kpi) => (
                <Card key={kpi.metric} title={kpi.label} value={kpi.value} subtitle={`source: ${kpi.source}`} status={kpi.status} />
              ))}
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <Panel title="Connected sources">
                {data.connected.length === 0 ? (
                  <p className="text-sm" style={text3}>None yet. Connect a source under Sources & Cron to bring in outcome data.</p>
                ) : (
                  <ul className="text-sm list-disc pl-5" style={text2}>
                    {data.connected.map((c) => <li key={c}>{c}</li>)}
                  </ul>
                )}
              </Panel>
              <Panel title="Not connected">
                {data.unconnected.length === 0 ? (
                  <p className="text-sm" style={text3}>Every source is connected.</p>
                ) : (
                  <ul className="text-sm list-disc pl-5" style={text2}>
                    {data.unconnected.map((u) => <li key={u}>{u}</li>)}
                  </ul>
                )}
              </Panel>
            </div>
          </>
        )}
      </Loadable>
    </VisPage>
  )
}
