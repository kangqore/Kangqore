import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, ImportResult, Loadable, Table, VisButton, VisPage, rowStyle, text1, text2, type ImportCounts } from './VisShell'
import { VIS_ADMIN, visGet, visKey, visPost } from './visApi'

type Entity = { id: string; slug: string; name: string; category: string; url: string | null; schemaType: string | null }
type EntityImport = { entities: ImportCounts; hubs: ImportCounts; spokes: ImportCounts; problems?: string[] }

export default function Entities() {
  const qc = useQueryClient()
  const query = useQuery({
    queryKey: visKey('entities'),
    queryFn: () => visGet<{ entities: Entity[] }>(`${VIS_ADMIN}/entities`).then((d) => d.entities ?? []),
  })
  const seed = useMutation({
    mutationFn: () => visPost<EntityImport>(`${VIS_ADMIN}/entities/import-seed`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vis'] }),
  })

  const seedButton = (
    <VisButton onClick={() => seed.mutate()} disabled={seed.isPending}>
      {seed.isPending ? 'Importing…' : 'Import seed entities'}
    </VisButton>
  )
  const seedOutcome = (
    <>
      {seed.isError ? <div className="mt-3"><ErrorState title="The import failed" error={seed.error} /></div> : null}
      {seed.data ? <ImportResult counts={[seed.data.entities, seed.data.hubs, seed.data.spokes]} problems={seed.data.problems} /> : null}
    </>
  )

  return (
    <VisPage title="Entity Knowledge Graph" description="The company, its product, departments, services and industries, as entities for structured data.">
      <Loadable query={query} label="entities">
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No entities yet" hint="Entities are generated from the site manifests." cta={<>{seedButton}{seedOutcome}</>} />
          ) : (
            <Table head={['Name', 'Category', 'URL', 'Schema']}>
              {items.map((e) => (
                <tr key={e.id} style={rowStyle}>
                  <td className="px-4 py-2 font-medium" style={text1}>{e.name}</td>
                  <td className="px-4 py-2" style={text2}>{e.category}</td>
                  <td className="px-4 py-2" style={text2}>{e.url ?? '—'}</td>
                  <td className="px-4 py-2 text-xs" style={text2}>{e.schemaType ?? '—'}</td>
                </tr>
              ))}
            </Table>
          )
        }
      </Loadable>
    </VisPage>
  )
}
