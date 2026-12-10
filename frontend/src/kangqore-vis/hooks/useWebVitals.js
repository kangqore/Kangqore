import { useEffect } from 'react';
import { LANDING_PATH, isPublicWebsitePath } from '../../lib/sitePaths';

const ENDPOINT = '/api/kangqore-vis/perf/cwv';

function send(payload) {
  try {
    const body = JSON.stringify({ ...payload, userAgent: navigator.userAgent });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }));
    } else {
      fetch(ENDPOINT, { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true });
    }
  } catch {
    // intentionally silent
  }
}

/**
 * Reports Core Web Vitals for public website pages only.
 *
 * Every metric describes the page this load landed on, so it is filed under
 * the landing path. LCP, CLS and INP report late — often when the tab is
 * hidden — and by then a client-side navigation may have moved the user
 * elsewhere; filing them under the current path credited the wrong page.
 *
 * Nothing is collected when the load did not start on a website page, and a
 * late report is dropped once the user has moved into the OS: its CLS and INP
 * then include time spent there.
 */
export function useWebVitals() {
  useEffect(() => {
    if (!isPublicWebsitePath(LANDING_PATH)) return undefined;
    let cancelled = false;
    import('web-vitals')
      .then(({ onLCP, onINP, onCLS, onFCP, onTTFB }) => {
        if (cancelled) return;
        const handler = (metric) => {
          if (!isPublicWebsitePath(window.location.pathname)) return;
          send({
            url: LANDING_PATH,
            metric: metric.name,
            value: metric.value,
            rating: metric.rating,
            navigationType: metric.navigationType,
          });
        };
        onLCP(handler);
        onINP(handler);
        onCLS(handler);
        onFCP(handler);
        onTTFB(handler);
      })
      .catch(() => {
        // web-vitals not installed yet — KangqoreVis performance module will collect once `npm install web-vitals` is run.
      });
    return () => {
      cancelled = true;
    };
  }, []);
}
