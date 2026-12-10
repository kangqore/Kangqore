import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, Loadable, VisButton, VisPage, panelStyle, rowStyle, text1, text2, text3, formatDate } from './VisShell'
import { VIS_ADMIN, visGet, visKey, visPost } from './visApi'

type Question = { question: string; conversationCount: number; lastAskedAt: string }

export default function Concierge() {
  const qc = useQueryClient()
  const query = useQuery({
    queryKey: visKey('concierge-unanswered'),
    queryFn: () => visGet<{ questions: Question[] }>(`${VIS_ADMIN}/concierge/unanswered`).then((d) => d.questions ?? []),
  })
  const convert = useMutation({
    mutationFn: (question: string) => visPost<{ id: string; url: string }>(`${VIS_ADMIN}/concierge/convert`, { question }),
    onSuccess: () => qc.invalidateQueries({ queryKey: visKey('blueprints') }),
  })

  return (
    <VisPage title="Concierge → Content" description="The Concierge questions visitors asked that it could not answer. Turn one into a draft blueprint to add it to the editorial backlog.">
      {convert.isError ? <ErrorState title="Could not create the draft" error={convert.error} /> : null}
      {convert.data ? (
        <p role="status" className="text-xs" style={text2}>Draft blueprint created at {convert.data.url} (status DRAFT, on the Blueprints page).</p>
      ) : null}
      <Loadable query={query} label="unanswered questions">
        {(questions) =>
          questions.length === 0 ? (
            <EmptyState title="No unanswered Concierge questions yet" hint="As visitors use the Concierge and rate its answers, the gaps show up here." />
          ) : (
            <ul className="rounded-2xl overflow-hidden" style={panelStyle}>
              {questions.map((q, i) => (
                <li key={`${q.question}-${i}`} className="p-4 flex items-start gap-3" style={i ? rowStyle : undefined}>
                  <div className="flex-1">
                    <p className="text-sm font-medium" style={text1}>{q.question}</p>
                    <p className="text-xs mt-1" style={text3}>asked {q.conversationCount}× · last on {formatDate(q.lastAskedAt)}</p>
                  </div>
                  <VisButton
                    onClick={() => convert.mutate(q.question)}
                    disabled={convert.isPending && convert.variables === q.question}
                  >
                    Convert to blueprint
                  </VisButton>
                </li>
              ))}
            </ul>
          )
        }
      </Loadable>
    </VisPage>
  )
}
