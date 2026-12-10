import { prisma } from '../../lib/prisma';
import { DataSourceRegistry } from '../data-sources/DataSourceRegistry';
import { GSC_SOURCE, GSC_WINDOW_DAYS, SITE_SUBJECT, searchTotals, type SearchTotals } from '../data-sources/adapters/gscMapping';

export interface KpiCard {
  metric: string;
  label: string;
  source: string;
  value: number | string | null;
  status: 'live' | 'unconnected' | 'empty';
}

export class KpiAggregator {
  /**
   * Search Console totals over the latest 28 days that have data, from the
   * whole-site rows. Anchored on the newest row rather than today, so a paused
   * sync shows its last full window instead of a shrinking one.
   */
  static async searchConsole(connected: boolean): Promise<{ status: KpiCard['status']; totals: SearchTotals | null }> {
    const where = { subject: SITE_SUBJECT, dataSource: { name: GSC_SOURCE } };
    const latest = await prisma.kangqoreVisOutcome.findFirst({
      where: { ...where, metric: 'IMPRESSIONS' },
      orderBy: { measuredAt: 'desc' },
      select: { measuredAt: true },
    });
    if (!latest) return { status: connected ? 'empty' : 'unconnected', totals: null };

    const since = new Date(latest.measuredAt);
    since.setUTCDate(since.getUTCDate() - (GSC_WINDOW_DAYS - 1));
    const rows = await prisma.kangqoreVisOutcome.findMany({
      where: { ...where, metric: { in: ['IMPRESSIONS', 'CLICKS', 'POSITION'] }, measuredAt: { gte: since, lte: latest.measuredAt } },
      select: { metric: true, value: true, measuredAt: true },
    });
    return { status: connected ? 'live' : 'unconnected', totals: searchTotals(rows) };
  }

  static async overview(): Promise<{ kpis: KpiCard[]; connected: string[]; unconnected: string[] }> {
    const sourceReport = await DataSourceRegistry.report();
    const connected = sourceReport.filter((s) => s.status === 'connected').map((s) => s.name);
    const unconnected = sourceReport.filter((s) => s.status !== 'connected').map((s) => s.name);

    const blueprintCount = await prisma.kangqoreVisPageBlueprint.count();
    const publishedCount = await prisma.kangqoreVisPageBlueprint.count({ where: { status: 'PUBLISHED' } });
    const reviewCount = await prisma.kangqoreVisPageBlueprint.count({ where: { status: 'REVIEW' } });
    const faqCount = await prisma.kangqoreVisFAQ.count({ where: { published: true } });
    const internalLinkCount = await prisma.kangqoreVisInternalLink.count();
    const cwvSamples = await prisma.kangqoreVisCwvSample.count();
    const conciergeConversations = await prisma.conversation.count({ where: { kind: 'concierge' } });
    const visits = await prisma.visit.count();
    const consultationLeads = await prisma.consultation.count();
    const search = await this.searchConsole(connected.includes(GSC_SOURCE));

    const kpis: KpiCard[] = [
      { metric: 'pages_total', label: 'Page blueprints', source: 'kangqore-vis', value: blueprintCount, status: 'live' },
      { metric: 'pages_published', label: 'Published pages', source: 'kangqore-vis', value: publishedCount, status: 'live' },
      { metric: 'pages_review', label: 'Pages in review', source: 'kangqore-vis', value: reviewCount, status: 'live' },
      { metric: 'faq_total', label: 'FAQ entries', source: 'kangqore-vis', value: faqCount, status: 'live' },
      { metric: 'internal_links', label: 'Internal links tracked', source: 'kangqore-vis', value: internalLinkCount, status: 'live' },
      { metric: 'cwv_samples', label: 'Web Vitals samples', source: 'kangqore-vis', value: cwvSamples, status: cwvSamples > 0 ? 'live' : 'empty' },
      { metric: 'concierge_conversations', label: 'AI Concierge conversations', source: 'concierge', value: conciergeConversations, status: 'live' },
      { metric: 'visits_total', label: 'Site visits', source: 'analytics', value: visits, status: 'live' },
      { metric: 'consultation_leads', label: 'Consultation leads', source: 'lead-form', value: consultationLeads, status: 'live' },
      { metric: 'organic_impressions', label: 'Organic impressions · 28 days', source: GSC_SOURCE, value: search.totals?.impressions ?? null, status: search.status },
      { metric: 'organic_clicks', label: 'Organic clicks · 28 days', source: GSC_SOURCE, value: search.totals?.clicks ?? null, status: search.status },
      { metric: 'avg_ranking', label: 'Average position · 28 days', source: GSC_SOURCE, value: search.totals?.position ?? null, status: search.status },
      { metric: 'ai_overview_visibility', label: 'AI Overview visibility', source: 'answer-engine', value: null, status: connected.includes('answer-engine') ? 'live' : 'unconnected' },
      { metric: 'lighthouse_performance', label: 'Lighthouse performance', source: 'lighthouse', value: null, status: connected.includes('lighthouse') ? 'live' : 'unconnected' },
      { metric: 'backlink_count', label: 'Backlinks', source: 'ahrefs', value: null, status: connected.includes('ahrefs') ? 'live' : 'unconnected' },
    ];

    return { kpis, connected, unconnected };
  }
}
