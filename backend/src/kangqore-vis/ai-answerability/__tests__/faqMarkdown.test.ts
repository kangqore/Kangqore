import fs from 'node:fs';
import path from 'node:path';

jest.mock('../../../lib/prisma', () => ({ prisma: {} }));

import { parseFaqMarkdown, stripFrontMatter } from '../FaqBank';

describe('parseFaqMarkdown', () => {
  it('reads the six general FAQs from knowledge-base/04-faqs.md', () => {
    const file = path.resolve(__dirname, '../../../../knowledge-base/04-faqs.md');
    const faqs = parseFaqMarkdown(stripFrontMatter(fs.readFileSync(file, 'utf8')));
    expect(faqs).toHaveLength(6);
    expect(faqs[0].question).toBe('What kind of services does Kangqore provide?');
    for (const f of faqs) {
      expect(f.question).not.toMatch(/^#/);
      expect(f.answer.length).toBeGreaterThan(20);
    }
  });

  it('treats a heading at any level as a question', () => {
    const faqs = parseFaqMarkdown('# One?\nA1\n## Two?\nA2\n###### Six?\nA6');
    expect(faqs).toEqual([
      { question: 'One?', answer: 'A1' },
      { question: 'Two?', answer: 'A2' },
      { question: 'Six?', answer: 'A6' },
    ]);
  });

  it('ignores text before the first heading and drops questions without an answer', () => {
    const faqs = parseFaqMarkdown('<!-- generated -->\nIntro text.\n\n# Empty?\n\n# Kept?\nYes.\n\nTwo lines.\n');
    expect(faqs).toEqual([{ question: 'Kept?', answer: 'Yes.\n\nTwo lines.' }]);
  });

  it('does not read #hashtags or #tags without a space as headings', () => {
    expect(parseFaqMarkdown('# Q?\n#notaheading in the answer')).toEqual([
      { question: 'Q?', answer: '#notaheading in the answer' },
    ]);
  });

  it('reads no question out of the front matter, whose YAML comments look like headings', () => {
    const raw = '---\nid: x\n# a YAML comment\ntags: [a]\n---\n\n# Real?\nYes.\n';
    expect(parseFaqMarkdown(stripFrontMatter(raw))).toEqual([{ question: 'Real?', answer: 'Yes.' }]);
    expect(stripFrontMatter('# No front matter\nBody')).toBe('# No front matter\nBody');
  });
});
