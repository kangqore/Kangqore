import { useQuery } from '@tanstack/react-query'
import { EmptyState, Loadable, Panel, VisPage, text2, text3 } from './VisShell'
import { VIS_ADMIN, visGet, visKey } from './visApi'

type Spoke = { id: string; name: string; url?: string | null }
type Hub = { id: string; slug: string; name: string; url: string; category: string; spokes?: Spoke[] }

export default function HubSpoke() {
  const query = useQuery({
    queryKey: visKey('hubs'),
    queryFn: () => visGet<{ hubs: Hub[] }>(`${VIS_ADMIN}/architecture/hubs`).then((d) => d.hubs ?? []),
  })

  return (
    <VisPage title="Hub & Spoke" description="Departments are hubs and their services are spokes. Industries share one hub.">
      <Loadable query={query} label="hubs">
        {(hubs) =>
          hubs.length === 0 ? (
            <EmptyState title="No hubs yet" hint="Hubs are created by the seed: run Import seed blueprints on the Blueprints page." />
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {hubs.map((hub) => {
                const spokes = hub.spokes ?? []
                return (
                  <Panel key={hub.id} title={<>{hub.name} <span className="font-normal" style={text3}>· {spokes.length} spokes</span></>}>
                    <p className="text-xs -mt-1" style={text3}>{hub.url}</p>
                    {spokes.length === 0 ? (
                      <p className="mt-3 text-sm" style={text3}>No spokes yet</p>
                    ) : (
                      <ul className="mt-3 text-sm list-disc pl-5 space-y-0.5" style={text2}>
                        {spokes.map((s) => <li key={s.id}>{s.name}</li>)}
                      </ul>
                    )}
                  </Panel>
                )
              })}
            </div>
          )
        }
      </Loadable>
    </VisPage>
  )
}
