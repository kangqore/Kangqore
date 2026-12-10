import { useQuery } from '@tanstack/react-query'
import { Card, Loadable, Table, VisPage, rowStyle, text1, text2 } from './VisShell'
import { VIS_ADMIN, visGet, visKey } from './visApi'

const METRICS = ['LCP', 'INP', 'CLS', 'FCP', 'TTFB'] as const
type Rollup = { p50: number; p75: number; p95: number; samples: number }
type Budget = { thresholds: Record<string, { good: number; poor: number }> }

function round(n: number) {
  return Math.round(n * 100) / 100
}

export default function Performance() {
  const rollups = useQuery({
    queryKey: visKey('cwv-rollups'),
    queryFn: async () => {
      const entries = await Promise.all(
        METRICS.map(async (m) => [m, await visGet<Rollup>(`${VIS_ADMIN}/performance/rollup/${m}`)] as const),
      )
      return Object.fromEntries(entries) as Record<string, Rollup>
    },
    staleTime: 60_000,
  })
  const budget = useQuery({
    queryKey: visKey('cwv-budget'),
    queryFn: () => visGet<Budget>(`${VIS_ADMIN}/performance/budget`),
    staleTime: 300_000,
  })

  return (
    <VisPage title="Performance" description="Core Web Vitals from real visitors to the public website: the 75th percentile of the latest 5,000 samples of each metric.">
      <Loadable query={rollups} label="Core Web Vitals">
        {(data) => (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {METRICS.map((m) => {
              const r = data[m]
              return (
                <Card
                  key={m}
                  title={`${m} (p75)`}
                  value={r?.samples ? round(r.p75) : null}
                  subtitle={r?.samples ? `${r.samples.toLocaleString()} samples` : 'no samples yet'}
                  status={r?.samples ? 'live' : 'empty'}
                />
              )
            })}
          </div>
        )}
      </Loadable>
      <Loadable query={budget} label="the performance budget">
        {(b) => (
          <Table head={['Metric', 'Good', 'Poor']}>
            {Object.entries(b.thresholds).map(([metric, t]) => (
              <tr key={metric} style={rowStyle}>
                <td className="px-4 py-2 font-medium" style={text1}>{metric}</td>
                <td className="px-4 py-2" style={text2}>≤ {t.good}</td>
                <td className="px-4 py-2" style={text2}>&gt; {t.poor}</td>
              </tr>
            ))}
          </Table>
        )}
      </Loadable>
    </VisPage>
  )
}
