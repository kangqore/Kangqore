import { useQuery } from '@tanstack/react-query'
import { EmptyState, Loadable, VisPage, panelStyle, text1, text3, formatDate } from './VisShell'
import { VIS_ADMIN, visGet, visKey } from './visApi'

type Campaign = { id: string; name: string; startedAt: string; prospects: number; responses: number; placements: number }

export default function Authority() {
  const query = useQuery({
    queryKey: visKey('outreach'),
    queryFn: () => visGet<{ campaigns: Campaign[] }>(`${VIS_ADMIN}/authority/outreach`).then((d) => d.campaigns ?? []),
  })

  return (
    <VisPage title="Authority" description="Outreach campaigns, mentions and partner pages. Real authority builds slowly; track it here.">
      <Loadable query={query} label="outreach campaigns">
        {(campaigns) =>
          campaigns.length === 0 ? (
            <EmptyState
              title="No outreach campaigns yet"
              hint="Register a campaign with POST /api/admin/kangqore-vis/authority/outreach. Outreach should be deliberate, not automated."
            />
          ) : (
            <div className="space-y-2">
              {campaigns.map((c) => (
                <div key={c.id} className="rounded-xl p-3" style={panelStyle}>
                  <p className="text-sm font-medium" style={text1}>{c.name}</p>
                  <p className="text-xs mt-0.5" style={text3}>
                    started {formatDate(c.startedAt)} · {c.prospects} prospects · {c.responses} responses · {c.placements} placements
                  </p>
                </div>
              ))}
            </div>
          )
        }
      </Loadable>
    </VisPage>
  )
}
