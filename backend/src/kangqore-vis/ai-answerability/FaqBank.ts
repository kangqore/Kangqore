import { prisma } from '../../lib/prisma';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { loadServiceIndex, type ServiceIndexEntry } from '../core/sharedManifests';
import { changedFields, emptyCounts, hasChanges, type ImportCounts } from '../core/seedSupport';

/**
 * The markdown body without its front matter. gray-matter is not usable here:
 * package.json overrides js-yaml to v4 (a security fix), and gray-matter 4
 * calls yaml.safeLoad, which v4 removed, so every call threw. KbLoader dropped
 * it for the same reason. Only the body is needed, so no YAML is parsed.
 */
export function stripFrontMatter(raw: string): string {
  return raw.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, '');
}

export interface ParsedFaq {
  question: string;
  answer: string;
}

/**
 * Questions and answers from a markdown body: every heading, at any level,
 * opens a question and the text up to the next heading is its answer. Text
 * before the first heading is not an FAQ, and a question without an answer
 * is dropped. (The importer looked for "##" only, while 04-faqs.md uses "#",
 * so it imported nothing.)
 */
export function parseFaqMarkdown(body: string): ParsedFaq[] {
  const items: ParsedFaq[] = [];
  let question: string | null = null;
  let answer: string[] = [];
  const flush = () => {
    const text = answer.join('\n').trim();
    if (question && text) items.push({ question, answer: text });
    question = null;
    answer = [];
  };
  for (const line of body.split('\n')) {
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      question = heading[1].trim();
    } else if (question) {
      answer.push(line);
    }
  }
  flush();
  return items;
}

export class FaqBank {
  static list(filter?: { categorySlug?: string; blueprintId?: string }) {
    return prisma.kangqoreVisFAQ.findMany({
      where: {
        published: true,
        category: filter?.categorySlug ? { slug: filter.categorySlug } : undefined,
        blueprintId: filter?.blueprintId ?? undefined,
      },
      include: { category: true },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
  }

  static async upsertCategory(slug: string, name: string) {
    return prisma.kangqoreVisFAQCategory.upsert({
      where: { slug },
      create: { slug, name },
      update: { name },
    });
  }

  static async addFaq(data: {
    question: string;
    answer: string;
    categorySlug?: string;
    blueprintId?: string;
    source?: string;
    position?: number;
  }) {
    let categoryId: string | undefined;
    if (data.categorySlug) {
      const cat = await this.upsertCategory(data.categorySlug, data.categorySlug.replace(/-/g, ' '));
      categoryId = cat.id;
    }
    return prisma.kangqoreVisFAQ.create({
      data: {
        question: data.question,
        answer: data.answer,
        categoryId,
        blueprintId: data.blueprintId,
        source: data.source ?? 'manual',
        position: data.position ?? 0,
      },
    });
  }

  /**
   * The general FAQs from knowledge-base/04-faqs.md. Matched on question text
   * among FAQs not tied to a page; an answer edited in the file is refreshed.
   */
  static async importFromKB(): Promise<ImportCounts> {
    const counts = emptyCounts();
    const candidates = [
      path.resolve(process.cwd(), 'knowledge-base/04-faqs.md'),
      path.resolve(__dirname, '../../../knowledge-base/04-faqs.md'),
      path.resolve(__dirname, '../../../../backend/knowledge-base/04-faqs.md'),
    ];
    const filePath = candidates.find((p) => existsSync(p));
    if (!filePath) return counts;

    const items = parseFaqMarkdown(stripFrontMatter(await readFile(filePath, 'utf-8')));
    const category = await this.upsertCategory('general', 'general');
    const existing = await prisma.kangqoreVisFAQ.findMany({
      where: { blueprintId: null, question: { in: items.map((i) => i.question) } },
    });

    for (const [position, item] of items.entries()) {
      const row = existing.find((f) => f.question === item.question);
      if (!row) {
        await prisma.kangqoreVisFAQ.create({
          data: { question: item.question, answer: item.answer, categoryId: category.id, source: 'kb', position },
        });
        counts.created++;
        continue;
      }
      const changes = row.source === 'kb' ? changedFields(row, { answer: item.answer, position }) : {};
      if (!hasChanges(changes)) {
        counts.unchanged++;
        continue;
      }
      await prisma.kangqoreVisFAQ.update({ where: { id: row.id }, data: changes });
      counts.updated++;
    }
    return counts;
  }

  /**
   * The FAQs each service page shows, from shared/serviceIndex.json, each tied
   * to its page's blueprint. Matched on question within the page. Services
   * without a blueprint yet are skipped and picked up on a later run.
   */
  static async importFromServiceIndex(
    services: ServiceIndexEntry[] = loadServiceIndex(),
  ): Promise<ImportCounts & { skipped: number }> {
    const counts = { ...emptyCounts(), skipped: 0 };
    const withFaqs = services.filter((s) => s.faqs.length > 0);
    if (!withFaqs.length) return counts;

    const blueprints = await prisma.kangqoreVisPageBlueprint.findMany({
      where: { url: { in: withFaqs.map((s) => s.url) } },
      select: { id: true, url: true },
    });
    const blueprintIdByUrl = new Map(blueprints.map((b) => [b.url, b.id]));
    const category = await this.upsertCategory('services', 'services');
    const existing = await prisma.kangqoreVisFAQ.findMany({
      where: { blueprintId: { in: blueprints.map((b) => b.id) } },
    });

    for (const service of withFaqs) {
      const blueprintId = blueprintIdByUrl.get(service.url);
      if (!blueprintId) {
        counts.skipped += service.faqs.length;
        continue;
      }
      for (const [position, faq] of service.faqs.entries()) {
        const row = existing.find((f) => f.blueprintId === blueprintId && f.question === faq.q);
        if (!row) {
          await prisma.kangqoreVisFAQ.create({
            data: { question: faq.q, answer: faq.a, categoryId: category.id, blueprintId, source: 'service-index', position },
          });
          counts.created++;
          continue;
        }
        const changes = row.source === 'service-index' ? changedFields(row, { answer: faq.a, position }) : {};
        if (!hasChanges(changes)) {
          counts.unchanged++;
          continue;
        }
        await prisma.kangqoreVisFAQ.update({ where: { id: row.id }, data: changes });
        counts.updated++;
      }
    }
    return counts;
  }

  /** Both sources; what the "Import" action and the nightly FAQ job run. */
  static async importAll(): Promise<{ created: number; kb: ImportCounts; services: ImportCounts & { skipped: number } }> {
    const kb = await this.importFromKB();
    const services = await this.importFromServiceIndex();
    return { created: kb.created + services.created, kb, services };
  }
}
