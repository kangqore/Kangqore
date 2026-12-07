import { test, expect, type Page } from '@playwright/test'

/**
 * Website telemetry stays on the website.
 *
 * Page-speed and visitor-tracking hooks are mounted at the app root, so they
 * ran on every surface the SPA serves: 38% of all page-speed samples were OS
 * pages, staff appeared as "live visitors", and metrics reported late (LCP,
 * CLS, INP) were filed under whatever page was open when they fired.
 *
 * Nothing here needs a backend. Beacons are captured in the page and never
 * sent; fetch and XHR telemetry is answered by the test.
 */

// WebVitalsReporter skips headless crawlers, and Playwright's default user
// agent says HeadlessChrome. A regular desktop agent lets the reporter run, so
// the website cases exercise the real path rather than passing vacuously.
test.use({
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
})

const CWV = '/api/kangqore-vis/perf/cwv'
const VISITOR_ENDPOINTS = [
  '/api/analytics/track',
  '/api/public/visitor/identify',
  '/api/public/visitor/event',
  '/api/public/visitor/heartbeat',
]

type Beacon = { url: string; body: string }
type Vital = { url: string; metric: string }

/** Records every telemetry attempt the page makes, without letting one out. */
async function watchTelemetry(page: Page): Promise<string[]> {
  await page.addInitScript(() => {
    const w = window as unknown as { __beacons: { url: string; data: unknown }[] }
    w.__beacons = []
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => {
      w.__beacons.push({ url: String(url), data })
      return true
    }
  })
  const calls: string[] = []
  await page.route(
    (url) => url.pathname === CWV || VISITOR_ENDPOINTS.includes(url.pathname),
    async (route) => {
      calls.push(new URL(route.request().url()).pathname)
      await route.fulfill({ status: 204, body: '' })
    },
  )
  return calls
}

async function beacons(page: Page): Promise<Beacon[]> {
  return page.evaluate(async () => {
    const w = window as unknown as { __beacons: { url: string; data: unknown }[] }
    return Promise.all(
      w.__beacons.map(async (b) => ({
        url: new URL(b.url, location.href).pathname,
        body: typeof b.data === 'string' ? b.data : b.data instanceof Blob ? await b.data.text() : '',
      })),
    )
  })
}

async function vitals(page: Page): Promise<Vital[]> {
  return (await beacons(page))
    .filter((b) => b.url === CWV)
    .map((b) => JSON.parse(b.body) as Vital)
}

/** Client-side navigation, the way a link click moves the SPA. */
async function navigateInApp(page: Page, path: string) {
  await page.evaluate((to) => {
    history.pushState({}, '', to)
    dispatchEvent(new PopStateEvent('popstate'))
  }, path)
  await expect(page).toHaveURL(new RegExp(`${path}$`))
}

/**
 * Keeps a demo admin inside the OS. Every other API call gets an empty 200, so
 * a 401 from a real backend cannot log the session out and land it on /login,
 * a website page, which would make these cases pass or fail for the wrong
 * reason. Registered before watchTelemetry, whose routes take precedence.
 */
async function stayInOs(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('token', 'demo-token')
    localStorage.setItem('user', JSON.stringify({ id: 'demo', email: 'demo@kangqore.com', role: 'ADMIN', name: 'Demo' }))
    localStorage.setItem('role', 'ADMIN')
  })
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  )
}

/**
 * Makes web-vitals report its late metrics, as a user leaving the page would.
 * LCP stops only on a TRUSTED keydown, click or visibilitychange (web-vitals
 * 5 ignores synthetic ones), so a real key press comes first; CLS and INP then
 * report when the tab is hidden. The website case below proves this trigger
 * emits LCP, which is what keeps the "nothing sent" cases from passing vacuously.
 */
async function finishVitals(page: Page) {
  await page.keyboard.press('Shift')
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

test('an OS session sends no page-speed or visitor telemetry', async ({ page }) => {
  await stayInOs(page)
  const calls = await watchTelemetry(page)

  await page.goto('/kangqore-view/admin/dashboard', { waitUntil: 'load' })
  // Long enough for every hook to have fired on a website page (see below).
  await page.waitForTimeout(4000)
  await finishVitals(page)
  await page.waitForTimeout(500)

  await expect(page).toHaveURL(/\/kangqore-view\//)
  expect(calls).toEqual([])
  expect(await beacons(page)).toEqual([])
})

test('website metrics are filed under the page that loaded', async ({ page }) => {
  const calls = await watchTelemetry(page)

  await page.goto('/about-us', { waitUntil: 'load' })
  await expect.poll(async () => (await vitals(page)).map((v) => v.metric).sort(), { timeout: 15_000 })
    .toEqual(expect.arrayContaining(['FCP', 'TTFB']))
  // The visitor hooks still run on the website.
  await expect.poll(() => calls, { timeout: 10_000 }).toEqual(
    expect.arrayContaining(['/api/public/visitor/identify', '/api/public/visitor/heartbeat']),
  )

  // LCP reports late. After moving to another website page it must still be
  // filed under the page that loaded, not the page open when it fired.
  await navigateInApp(page, '/contact')
  await finishVitals(page)
  await expect.poll(async () => (await vitals(page)).some((v) => v.metric === 'LCP'), { timeout: 10_000 }).toBe(true)

  const all = await vitals(page)
  expect(all.map((v) => v.url)).toEqual(all.map(() => '/about-us'))
})

test('late metrics are dropped once the user is inside the OS', async ({ page }) => {
  await stayInOs(page)
  await watchTelemetry(page)

  await page.goto('/about-us', { waitUntil: 'load' })
  await expect.poll(async () => (await vitals(page)).length, { timeout: 15_000 }).toBeGreaterThan(0)

  await navigateInApp(page, '/kangqore-view/admin/dashboard')
  await finishVitals(page)
  await page.waitForTimeout(1000)

  await expect(page).toHaveURL(/\/kangqore-view\//)
  const late = (await vitals(page)).filter((v) => v.metric === 'LCP' || v.metric === 'CLS')
  expect(late).toEqual([])
})
