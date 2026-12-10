import { useQuery } from '@tanstack/react-query'
import { EmptyState, Loadable, Table, VisPage, rowStyle, text2, formatDate } from './VisShell'
import { VIS_ADMIN, visGet, visKey } from './visApi'

type Backlink = { id: string; sourceUrl: string; targetUrl: string; domainRating: number | null; lastSeenAt: string | null }

export default function Backlinks() {
  const query = useQuery({
    queryKey: visKey('backlinks'),
    queryFn: () => visGet<{ backlinks: Backlink[] }>(`${VIS_ADMIN}/authority/backlinks`).then((d) => d.backlinks ?? []),
  })

  return (
    <VisPage title="Backlinks" description="Links to Kangqore from other sites. Filled by the Ahrefs or Semrush adapter once one is connected.">
      <Loadable query={query} label="backlinks">
        {(items) =>
          items.length === 0 ? (
            <EmptyState
              title="No backlinks tracked yet"
              hint="Connect Ahrefs or Semrush under Sources & Cron, or add one with POST /api/admin/kangqore-vis/authority/backlinks."
            />
          ) : (
            <Table head={['Source', 'Target', 'DR', 'Last seen']}>
              {items.map((b) => (
                <tr key={b.id} style={rowStyle}>
                  <td className="px-4 py-2" style={text2}>{b.sourceUrl}</td>
                  <td className="px-4 py-2" style={text2}>{b.targetUrl}</td>
                  <td className="px-4 py-2" style={text2}>{b.domainRating ?? '—'}</td>
                  <td className="px-4 py-2 text-xs" style={text2}>{formatDate(b.lastSeenAt)}</td>
                </tr>
              ))}
            </Table>
          )
        }
      </Loadable>
    </VisPage>
  )
}
