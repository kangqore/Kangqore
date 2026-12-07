#!/usr/bin/env node
// ─── Website Boundary Audit ────────────────────────────────────────────────────
// Website telemetry (page speed, visitor tracking) must only describe public
// website pages. The rule lives in two places, because both sides apply it:
//
//   frontend/src/lib/sitePaths.js            — the browser skips non-website pages
//   backend/src/kangqore-vis/core/sitePaths.ts — ingest rejects them again
//
// Checks performed (pure static, no running app):
//
//   1. Both files declare NON_WEBSITE_PREFIXES and isPublicWebsitePath.
//   2. The two lists are identical, in the same order.
//   3. Every prefix is a clean path: leading slash, lowercase, no trailing
//      slash, no duplicates.
//   4. No prefix excludes a real website page: every route in
//      shared/siteRoutes.json is still a website path under the list.
//
// Exit 0 on pass, non-zero on any failure.
// ────────────────────────────────────────────────────────────────────────────────

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const FRONTEND = 'frontend/src/lib/sitePaths.js';
const BACKEND = 'backend/src/kangqore-vis/core/sitePaths.ts';
const ROUTES = 'shared/siteRoutes.json';

const failures = [];
const fail = (msg) => failures.push(msg);

function readPrefixes(rel) {
  const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
  if (!/export function isPublicWebsitePath\s*\(/.test(src)) {
    fail(`${rel} does not export isPublicWebsitePath()`);
  }
  const m = /export const NON_WEBSITE_PREFIXES\s*=\s*\[([\s\S]*?)\]/.exec(src);
  if (!m) {
    fail(`${rel} does not declare NON_WEBSITE_PREFIXES`);
    return [];
  }
  return [...m[1].matchAll(/'([^']*)'|"([^"]*)"/g)].map((x) => x[1] ?? x[2]);
}

const front = readPrefixes(FRONTEND);
const back = readPrefixes(BACKEND);

// 2. Identical lists, same order.
if (JSON.stringify(front) !== JSON.stringify(back)) {
  const onlyFront = front.filter((p) => !back.includes(p));
  const onlyBack = back.filter((p) => !front.includes(p));
  if (onlyFront.length) fail(`only in ${FRONTEND}: ${onlyFront.join(', ')}`);
  if (onlyBack.length) fail(`only in ${BACKEND}: ${onlyBack.join(', ')}`);
  if (!onlyFront.length && !onlyBack.length) fail('the two lists hold the same prefixes in a different order');
}

// 3. Clean prefixes.
const seen = new Set();
for (const p of front) {
  if (!/^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(p)) fail(`prefix "${p}" is not a lowercase path without a trailing slash`);
  if (seen.has(p)) fail(`prefix "${p}" is listed twice`);
  seen.add(p);
}

// 4. No real website page is excluded. Same segment rule as isPublicWebsitePath.
const isWebsite = (pathname) => {
  const lower = pathname.toLowerCase();
  return !front.some((prefix) => lower === prefix || lower.startsWith(`${prefix}/`));
};
const routes = JSON.parse(fs.readFileSync(path.join(repoRoot, ROUTES), 'utf8')).routes;
const excluded = routes.map((r) => r.path).filter((p) => !isWebsite(p));
for (const p of excluded) fail(`${ROUTES} route "${p}" would be treated as a non-website page`);

if (failures.length === 0) {
  console.log('✓ Website boundary audit pass:');
  console.log(`  • ${front.length} non-website prefixes, identical in frontend and backend`);
  console.log(`  • all ${routes.length} routes in ${ROUTES} remain website pages`);
  process.exit(0);
}

console.error(`✗ ${failures.length} website-boundary failures:`);
for (const f of failures) console.error(`  - ${f}`);
process.exit(1);
