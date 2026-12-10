import type { ComponentType, ReactNode } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { cn } from '@design-system/cn'
import Overview from './Overview'
import Blueprints from './Blueprints'
import HubSpoke from './HubSpoke'
import Schemas from './Schemas'
import Entities from './Entities'
import FaqBank from './FaqBank'
import Concierge from './Concierge'
import Governance from './Governance'
import Performance from './Performance'
import Authority from './Authority'
import Backlinks from './Backlinks'
import Sources from './Sources'

// Kangqore VIS inside the OS: /kangqore-view/admin/systems/vis shows the
// summary (VisTab in ../index.tsx); the detail pages sit beneath it. They used
// to live at /admin/kangqore-vis/*, which shared/legacyRedirects.json now
// sends here.

export const VIS_BASE = '/kangqore-view/admin/systems/vis'

export const VIS_PAGES: { path: string; label: string; Component: ComponentType }[] = [
  { path: 'overview',    label: 'Overview',       Component: Overview },
  { path: 'blueprints',  label: 'Blueprints',     Component: Blueprints },
  { path: 'hub-spoke',   label: 'Hub & Spoke',    Component: HubSpoke },
  { path: 'schemas',     label: 'Schemas',        Component: Schemas },
  { path: 'entities',    label: 'Entities',       Component: Entities },
  { path: 'faqs',        label: 'FAQ Bank',       Component: FaqBank },
  { path: 'concierge',   label: 'Concierge',      Component: Concierge },
  { path: 'governance',  label: 'Governance',     Component: Governance },
  { path: 'performance', label: 'Performance',    Component: Performance },
  { path: 'authority',   label: 'Authority',      Component: Authority },
  { path: 'backlinks',   label: 'Backlinks',      Component: Backlinks },
  { path: 'sources',     label: 'Sources & Cron', Component: Sources },
]

const NAV = [{ to: VIS_BASE, label: 'Summary', end: true }, ...VIS_PAGES.map((p) => ({ to: `${VIS_BASE}/${p.path}`, label: p.label, end: false }))]

export function VisSection({ summary }: { summary: ReactNode }) {
  return (
    <div className="space-y-4">
      <nav aria-label="VIS" className="flex gap-1 overflow-x-auto scrollbar-none pb-1">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => cn(
              'px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors',
              isActive ? 'text-white' : 'hover:opacity-80',
            )}
            style={({ isActive }) => (isActive
              ? { background: '#0ea5e9', border: '1px solid #0ea5e9' }
              : { background: 'var(--os-card)', color: 'var(--os-text-2)', border: '1px solid var(--os-border)' })}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={summary} />
        {VIS_PAGES.map(({ path, Component }) => (
          <Route key={path} path={path} element={<Component />} />
        ))}
        <Route path="*" element={<Navigate to={VIS_BASE} replace />} />
      </Routes>
    </div>
  )
}
