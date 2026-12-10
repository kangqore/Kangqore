import { test, expect, type Page, type Request } from '@playwright/test'

/**
 * The Kangqore VIS dashboard, now inside the OS at
 * /kangqore-view/admin/systems/vis/*.
 *
 * This exists because the old dashboard (/admin/kangqore-vis/*) called the API
 * with fetch and cookies, while the backend's requireAuth reads only
 * `Authorization: Bearer`. Every panel got a 401, and because each page read a
 * failed response as "nothing yet", all 12 showed friendly empty states and
 * nobody noticed. So this suite checks three things the old pages got wrong:
 * every VIS admin request carries the Bearer token, the pages render the data
 * they are given, and a failed request shows as an error rather than as empty.
 *
 * The API is intercepted, so it runs in CI without a backend. /api/auth/me is
 * stubbed for the reason given in marketplace.spec.ts.
 */

const BASE = '/kangqore-view/admin/systems/vis'
const BOUNDARY = 'Something went wrong'
const USER = { id: 'demo', email: 'demo@kangqore.com', role: 'ADMIN', name: 'Demo' }

type Blueprint = { id: string; pageName: string; url: string; pageType: string; status: string; source: string; updatedAt: string }

function makeState() {
  const blueprints: Blueprint[] = [
    { id: 'bp-careers', pageName: 'Careers', url: '/careers', pageType: 'CAREERS', status: 'REVIEW', source: 'site-routes', updatedAt: '2026-12-07T05:17:51.818Z' },
    { id: 'bp-about', pageName: 'About Kangqore', url: '/about-us', pageType: 'COMPANY', status: 'PUBLISHED', source: 'site-routes', updatedAt: '2026-12-07T05:17:51.818Z' },
  ]
  return {
    blueprints,
    preflight: { status: 200, body: { ok: true, failures: ['title-clear: (missing)', 'primary-keyword-mapped: failed'], mode: 'audit' } } as { status: number; body: unknown },
    failing: new Set<string>(),
  }
}
type State = ReturnType<typeof makeState>

const ROLLUP = { p50: 620, p75: 1000, p95: 2852, samples: 5000 }

function fixture(path: string, state: State): unknown {
  if (path.startsWith('performance/rollup/')) return ROLLUP
  const fixtures: Record<string, unknown> = {
    'kpi/overview': {
      kpis: [{ metric: 'pages_total', label: 'Page blueprints', source: 'kangqore-vis', value: 106, status: 'live' }],
      connected: [],
      unconnected: ['google-search-console'],
    },
    'kpi/snapshots': { snapshots: [] },
    'blueprints': { blueprints: state.blueprints },
    'architecture/hubs': {
      hubs: [{ id: 'hub-1', slug: 'cognition', name: 'Kangqore Cognition', url: '/departments/cognition', category: 'department', spokes: [{ id: 's-1', name: 'Agentic AI' }] }],
    },
    'structured-data/registry': { kinds: ['Organization', 'Service'], defaultsByPageType: { SERVICE: ['Service', 'BreadcrumbList'] } },
    'entities': { entities: [{ id: 'e-1', slug: 'eqore', name: 'eQORE', category: 'product', url: '/eqore', schemaType: 'PRODUCT' }] },
    'concierge/unanswered': { questions: [{ question: 'Do you work with banks?', conversationCount: 3, lastAskedAt: '2026-12-01T00:00:00.000Z' }] },
    'governance/mode': { mode: 'audit' },
    'governance/audit-log': { entries: [{ id: 'a-1', kind: 'SCHEMA_MISMATCH', severity: 'WARN', message: 'Fixture audit entry', blueprintId: null, resolved: false, createdAt: '2026-12-01T00:00:00.000Z' }] },
    'performance/budget': { thresholds: { LCP: { good: 2500, poor: 4000 } } },
    'authority/outreach': { campaigns: [{ id: 'c-1', name: 'Fixture campaign', startedAt: '2026-11-01T00:00:00.000Z', prospects: 4, responses: 1, placements: 0 }] },
    'authority/backlinks': { backlinks: [{ id: 'b-1', sourceUrl: 'https://example.org/post', targetUrl: '/services/agentic-ai', domainRating: 40, lastSeenAt: null }] },
    'sources': { sources: [{ name: 'google-search-console', kind: 'seo', status: 'unconnected', lastSyncAt: null, lastError: null }] },
    'cron': { jobs: [{ id: 'sitemap-regen', cron: '0 2 * * *', description: 'Regenerate sitemap.xml from blueprints', enabled: false }] },
  }
  return fixtures[path]
}

/** Serves the VIS API from fixtures and records every VIS admin request. */
async function mockApi(page: Page, state: State) {
  const visRequests: Request[] = []
  const patches: { path: string; body: unknown }[] = []

  await page.route('**/api/admin/kangqore-vis/**', async (route) => {
    const req = route.request()
    visRequests.push(req)
    const path = new URL(req.url()).pathname.replace(/^.*\/api\/admin\/kangqore-vis\//, '')
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

    if (state.failing.has(path)) return json(500, { error: `fixture failure on ${path}` })
    if (req.method() === 'POST' && path.startsWith('governance/preflight/')) return json(state.preflight.status, state.preflight.body)
    if (req.method() === 'PATCH' && path.startsWith('blueprints/')) {
      const body = req.postDataJSON()
      patches.push({ path, body })
      const row = state.blueprints.find((b) => b.id === path.slice('blueprints/'.length))
      if (row) row.status = body.status
      return json(200, { blueprint: row })
    }
    const data = fixture(path, state)
    return data === undefined ? json(404, { error: `no fixture for ${path}` }) : json(200, data)
  })
  await page.route('**/api/kangqore-vis/answerability/faqs', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ faqs: [{ id: 'f-1', question: 'What kind of services does Kangqore provide?', answer: 'Fixture answer.', source: 'kb', blueprintId: null }] }),
    }),
  )
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: USER }) }),
  )
  return { visRequests, patches }
}

async function signIn(page: Page) {
  await page.goto('/')
  await page.evaluate((user) => {
    localStorage.setItem('token', 'demo-token')
    localStorage.setItem('user', JSON.stringify(user))
    localStorage.setItem('role', 'ADMIN')
  }, USER)
}

/** See marketplace.spec.ts: wait on the shell's search control, not a fixed sleep. */
async function waitForAuthenticatedShell(page: Page) {
  await expect(page.getByText('Search...', { exact: true })).toBeVisible({ timeout: 20_000 })
  expect(page.url(), 'bounced to the login screen — auth did not take').not.toContain('/login')
}

// Each page with a piece of fixture data it must show.
const PAGES: { label: string; path: string; shows: string }[] = [
  { label: 'Overview', path: 'overview', shows: 'Page blueprints' },
  { label: 'Blueprints', path: 'blueprints', shows: 'Careers' },
  { label: 'Hub & Spoke', path: 'hub-spoke', shows: 'Agentic AI' },
  { label: 'Schemas', path: 'schemas', shows: 'Organization' },
  { label: 'Entities', path: 'entities', shows: 'eQORE' },
  { label: 'FAQ Bank', path: 'faqs', shows: 'What kind of services does Kangqore provide?' },
  { label: 'Concierge', path: 'concierge', shows: 'Do you work with banks?' },
  { label: 'Governance', path: 'governance', shows: 'Fixture audit entry' },
  { label: 'Performance', path: 'performance', shows: '5,000 samples' },
  { label: 'Authority', path: 'authority', shows: 'Fixture campaign' },
  { label: 'Backlinks', path: 'backlinks', shows: 'https://example.org/post' },
  { label: 'Sources & Cron', path: 'sources', shows: 'sitemap-regen' },
]

test.describe('Kangqore VIS dashboard (OS)', () => {
  let state: State
  let api: Awaited<ReturnType<typeof mockApi>>
  let crashes: string[]

  test.beforeEach(async ({ page }) => {
    test.setTimeout(90_000)
    state = makeState()
    api = await mockApi(page, state)
    crashes = []
    page.on('pageerror', (e) => crashes.push(e.message))
    await signIn(page)
    await page.goto(BASE, { waitUntil: 'domcontentloaded' })
    await waitForAuthenticatedShell(page)
  })

  test('every page loads its data, and every request carries the Bearer token', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'VIS' })
    await expect(nav).toBeVisible({ timeout: 15_000 })

    for (const p of PAGES) {
      await nav.getByRole('link', { name: p.label, exact: true }).click()
      await expect(page).toHaveURL(new RegExp(`${BASE}/${p.path}$`))
      await expect(page.getByText(p.shows, { exact: true }).first(), `${p.label} did not show its data`).toBeVisible({ timeout: 10_000 })
      await expect(page.getByText(/^Could not load/), `${p.label} showed a load error`).toHaveCount(0)
    }

    expect(api.visRequests.length, 'no VIS admin request was made').toBeGreaterThan(0)
    const unauthenticated = api.visRequests.filter((r) => r.headers()['authorization'] !== 'Bearer demo-token').map((r) => r.url())
    expect(unauthenticated, `requests without the Bearer token: ${unauthenticated.join(', ')}`).toHaveLength(0)

    const body = await page.locator('body').innerText()
    expect(crashes, crashes.join(' | ')).toHaveLength(0)
    expect(body.includes(BOUNDARY), 'error boundary on a VIS page').toBe(false)
  })

  test('Check & publish runs the checklist, then publishes only after confirmation', async ({ page }) => {
    await page.goto(`${BASE}/blueprints`, { waitUntil: 'domcontentloaded' })
    const row = page.getByRole('row').filter({ hasText: '/careers' })
    await row.getByRole('button', { name: 'Check & publish' }).click()

    // Audit mode: the failures are shown as warnings and publishing stays possible.
    await expect(page.getByText('2 checks failed (warnings only in audit mode):')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('title-clear', { exact: true })).toBeVisible()
    await expect(page.getByText(/llms\.txt lists it under “Other pages”/)).toBeVisible()
    expect(api.patches, 'published before confirmation').toHaveLength(0)

    await page.getByRole('button', { name: 'Publish Careers' }).click()
    await expect(row.getByText('PUBLISHED', { exact: true })).toBeVisible({ timeout: 10_000 })
    expect(api.patches).toEqual([{ path: 'blueprints/bp-careers', body: { status: 'PUBLISHED' } }])

    // The way back: Return to review on the same row.
    await row.getByRole('button', { name: 'Return to review' }).click()
    // The confirmation sits in its own row under the page's row.
    const confirm = page.getByRole('row').filter({ hasText: 'Returning it to review changes' })
    await expect(confirm.getByText(/llms\.txt stops listing it/)).toBeVisible()
    await confirm.getByRole('button', { name: 'Return to review' }).click()
    await expect(row.getByText('REVIEW', { exact: true })).toBeVisible({ timeout: 10_000 })
    expect(api.patches[1]).toEqual({ path: 'blueprints/bp-careers', body: { status: 'REVIEW' } })
    expect(crashes, crashes.join(' | ')).toHaveLength(0)
  })

  test('in blocking mode a failed checklist (422) offers no publish button', async ({ page }) => {
    state.preflight = { status: 422, body: { ok: false, failures: ['title-clear: (missing)'], mode: 'blocking' } }
    await page.goto(`${BASE}/blueprints`, { waitUntil: 'domcontentloaded' })
    await page.getByRole('row').filter({ hasText: '/careers' }).getByRole('button', { name: 'Check & publish' }).click()

    await expect(page.getByText('This page cannot be published until these checks pass.')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('button', { name: 'Publish Careers' })).toHaveCount(0)
    expect(api.patches).toHaveLength(0)
  })

  test('a failed request shows as an error, not as an empty list', async ({ page }) => {
    state.failing.add('authority/backlinks')
    await page.goto(`${BASE}/backlinks`, { waitUntil: 'domcontentloaded' })

    await expect(page.getByText('Could not load backlinks')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('fixture failure on authority/backlinks')).toBeVisible()
    await expect(page.getByText('No backlinks tracked yet')).toHaveCount(0)
  })

  test('an old /admin/kangqore-vis URL lands on the OS page', async ({ page }) => {
    await page.goto('/admin/kangqore-vis/blueprints', { waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(new RegExp(`${BASE}/blueprints$`), { timeout: 15_000 })
    await expect(page.getByRole('heading', { name: 'Page Blueprints' })).toBeVisible({ timeout: 15_000 })
  })
})
