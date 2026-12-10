import type { CSSProperties, ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { errorMessage } from '@lib/errorMessage'

// Shared layout and primitives for the VIS detail pages under
// /kangqore-view/admin/systems/vis/*. Everything here is drawn with the OS
// tokens (--os-*), not Tailwind's `dark:` variants: the OS is light-only, but
// index.jsx puts `dark` on <html> for a device that prefers dark, so `dark:`
// classes would paint dark cards inside the light OS.

export const panelStyle: CSSProperties = { background: 'var(--os-card)', border: '1px solid var(--os-border)' }
export const rowStyle: CSSProperties = { borderTop: '1px solid var(--os-border)' }
export const text1: CSSProperties = { color: 'var(--os-text-1)' }
export const text2: CSSProperties = { color: 'var(--os-text-2)' }
export const text3: CSSProperties = { color: 'var(--os-text-3)' }

const BRAND_BLUE = '#2564ea'

export function VisPage({ title, description, actions, children }: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="space-y-4" aria-label={title}>
      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-base font-bold" style={text1}>{title}</h2>
          {description ? <p className="text-xs mt-1 max-w-3xl" style={text2}>{description}</p> : null}
        </div>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </header>
      {children}
    </section>
  )
}

export function Panel({ title, children, className = '' }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl p-4 ${className}`} style={panelStyle}>
      {title ? <p className="text-sm font-semibold mb-2" style={text1}>{title}</p> : null}
      {children}
    </div>
  )
}

export function EmptyState({ title, hint, cta }: { title: string; hint?: ReactNode; cta?: ReactNode }) {
  return (
    <div className="rounded-2xl p-8 text-center" style={{ background: 'var(--os-card)', border: '1px dashed var(--os-border)' }}>
      <p className="text-sm font-medium" style={text1}>{title}</p>
      {hint ? <p className="text-xs mt-2" style={text3}>{hint}</p> : null}
      {cta ? <div className="mt-4">{cta}</div> : null}
    </div>
  )
}

export function ErrorState({ title, error, onRetry }: { title: string; error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl p-6" style={{ background: 'var(--os-danger-dim)', border: '1px solid var(--os-danger)' }}>
      <p className="text-sm font-semibold" style={{ color: 'var(--os-danger)' }}>{title}</p>
      <p className="text-xs mt-1" style={text1}>{errorMessage(error)}</p>
      {onRetry ? <div className="mt-3"><VisButton tone="secondary" onClick={onRetry}>Retry</VisButton></div> : null}
    </div>
  )
}

/**
 * Loading, error and data states for one query. A failed request shows as an
 * error, never as an empty list: the old dashboard read every non-2xx answer
 * as "nothing yet", which is how a 401 on every panel went unnoticed.
 */
export function Loadable<T>({ query, label, children }: {
  query: UseQueryResult<T>
  label: string
  children: (data: T) => ReactNode
}) {
  if (query.isPending) return <EmptyState title={`Loading ${label}…`} />
  if (query.isError) return <ErrorState title={`Could not load ${label}`} error={query.error} onRetry={() => query.refetch()} />
  return <>{children(query.data)}</>
}

export function VisButton({ onClick, disabled, children, tone = 'primary', type = 'button' }: {
  onClick?: () => void
  disabled?: boolean
  children: ReactNode
  tone?: 'primary' | 'secondary' | 'danger'
  type?: 'button' | 'submit'
}) {
  const style: CSSProperties =
    tone === 'primary'
      ? { background: BRAND_BLUE, color: '#ffffff', border: `1px solid ${BRAND_BLUE}` }
      : tone === 'danger'
        ? { background: 'var(--os-danger-dim)', color: 'var(--os-danger)', border: '1px solid var(--os-danger)' }
        : { background: 'var(--os-card)', color: 'var(--os-text-1)', border: '1px solid var(--os-border)' }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-opacity disabled:opacity-40"
      style={style}
    >
      {children}
    </button>
  )
}

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const PILL: Record<Tone, CSSProperties> = {
  success: { color: 'var(--os-success)', background: 'var(--os-success-dim)' },
  warning: { color: 'var(--os-warning)', background: 'var(--os-warning-dim)' },
  danger:  { color: 'var(--os-danger)',  background: 'var(--os-danger-dim)' },
  info:    { color: BRAND_BLUE,          background: 'rgba(37,100,234,0.10)' },
  neutral: { color: 'var(--os-text-2)',  background: 'var(--os-surface-2)' },
}

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide whitespace-nowrap" style={PILL[tone]}>
      {children}
    </span>
  )
}

export function Card({ title, value, subtitle, status }: {
  title: string
  value: ReactNode
  subtitle?: ReactNode
  status?: string
}) {
  return (
    <div className="rounded-2xl p-4" style={panelStyle}>
      <p className="text-[10px] font-bold uppercase tracking-wider" style={text3}>{title}</p>
      <div className="mt-2 flex items-baseline gap-2 flex-wrap">
        <span className="text-2xl font-black tracking-tight" style={text1}>{value ?? '—'}</span>
        {status === 'live' ? <Pill tone="success">live</Pill> : null}
        {status === 'unconnected' ? <Pill tone="warning">unconnected</Pill> : null}
        {status === 'empty' ? <Pill tone="neutral">no data yet</Pill> : null}
      </div>
      {subtitle ? <p className="text-[11px] mt-1" style={text3}>{subtitle}</p> : null}
    </div>
  )
}

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl" style={panelStyle}>
      <table className="min-w-full text-sm">
        <thead style={{ background: 'var(--os-surface-1)' }}>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-4 py-2 text-left text-[10px] font-bold uppercase tracking-wider" style={text3}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString()
}

export type ImportCounts = { created: number; updated: number; unchanged: number }

/** One line describing what an import did, or why it refused to run. */
export function ImportResult({ counts, problems }: { counts: ImportCounts[]; problems?: string[] }) {
  if (problems?.length) {
    return (
      <div role="alert" className="mt-3 text-xs rounded-xl p-3 text-left" style={{ background: 'var(--os-warning-dim)', color: 'var(--os-text-1)' }}>
        <p className="font-semibold" style={{ color: 'var(--os-warning)' }}>Import refused: the site manifests disagree</p>
        <ul className="list-disc pl-5 mt-1">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
    )
  }
  const sum = counts.reduce(
    (a, c) => ({ created: a.created + c.created, updated: a.updated + c.updated, unchanged: a.unchanged + c.unchanged }),
    { created: 0, updated: 0, unchanged: 0 },
  )
  return (
    <p role="status" className="mt-3 text-xs" style={text2}>
      Imported: {sum.created} created, {sum.updated} updated, {sum.unchanged} unchanged.
    </p>
  )
}
