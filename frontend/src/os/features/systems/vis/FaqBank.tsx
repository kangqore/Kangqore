import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, ImportResult, Loadable, Pill, VisButton, VisPage, panelStyle, text1, text2, text3, type ImportCounts } from './VisShell'
import { visGet, visKey, visPost } from './visApi'

type Faq = { id: string; question: string; answer: string; source: string; blueprintId: string | null; category?: { name?: string } | null }
type FaqImport = { kb: ImportCounts; services: ImportCounts & { skipped?: number } }

// The FAQ list is read from the public endpoint the website uses; importing
// needs an ADMIN token, which the OS client sends.
const FAQS = '/kangqore-vis/answerability/faqs'

export default function FaqBank() {
  const qc = useQueryClient()
  const query = useQuery({
    queryKey: visKey('faqs'),
    queryFn: () => visGet<{ faqs: Faq[] }>(FAQS).then((d) => d.faqs ?? []),
  })
  const importKb = useMutation({
    mutationFn: () => visPost<FaqImport>(`${FAQS}/import-kb`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vis'] }),
  })

  const importButton = (
    <VisButton onClick={() => importKb.mutate()} disabled={importKb.isPending}>
      {importKb.isPending ? 'Importing…' : 'Import FAQs'}
    </VisButton>
  )

  return (
    <VisPage
      title="FAQ Bank"
      description="Central FAQ store: the general FAQs from the knowledge base and each service page's FAQs. Powers FAQPage schema and Concierge fallbacks."
      actions={importButton}
    >
      {importKb.isError ? <ErrorState title="The import failed" error={importKb.error} /> : null}
      {importKb.data ? <ImportResult counts={[importKb.data.kb, importKb.data.services]} /> : null}
      <Loadable query={query} label="FAQs">
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No FAQs yet" hint="Import them from the knowledge base and the service index." />
          ) : (
            <div className="space-y-2">
              <p className="text-xs" style={text3}>{items.length} FAQs</p>
              {items.map((f) => (
                <details key={f.id} className="rounded-xl p-3" style={panelStyle}>
                  <summary className="cursor-pointer text-sm font-medium" style={text1}>{f.question}</summary>
                  <p className="mt-2 text-sm whitespace-pre-wrap" style={text2}>{f.answer}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <Pill tone={f.source === 'kb' ? 'info' : 'neutral'}>{f.source}</Pill>
                    {f.category?.name ? <span className="text-[11px]" style={text3}>{f.category.name}</span> : null}
                  </div>
                </details>
              ))}
            </div>
          )
        }
      </Loadable>
    </VisPage>
  )
}
