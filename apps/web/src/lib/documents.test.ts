import { expect, describe, it } from 'vitest';
import { requestedDocument } from '@worldlens/shared';
import { chatHistory, type ChatTurn } from './chats';
import { convertPrevious, makeReport, reportName } from './documents';

const response: ChatTurn = {
  role: 'assistant',
  content: 'A summary of the event.',
  meta: {
    subject: 'Waterloo',
    mode: 'ai',
    reply: 'A summary of the event.',
    actions: [{ tool: 'return_to_live' }],
    toolTrace: [],
    rejected: [],
    citations: [
      {
        title: 'Waterloo — Wikipedia',
        publisher: 'Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Waterloo',
      },
    ],
  },
};

describe('WorldLens downloads', () => {
  it('handles explicit formats, without mistaking ordinary questions for file requests', () => {
    expect(requestedDocument('why is the word annexation used here?')).toBeNull();
    expect(requestedDocument('Buatkan dokumen Word tentang Waterloo')).toBe('docx');
    expect(requestedDocument('Generate a PDF about Korea')).toBe('pdf');
    expect(requestedDocument('Get me an editable .docx')).toBe('docx');
    expect(requestedDocument('Create a file on the latest news')).toBe('pdf');
  });

  it('converts only the previous grounded answer and keeps the citations without replaying actions', () => {
    const doc = convertPrevious('Please turn this into a Word document.', response);
    expect(doc?.document).toEqual({ format: 'docx', title: 'Waterloo' });
    expect(doc?.citations).toEqual(response.meta?.citations);
    expect(doc?.actions).toEqual([]);
    expect(doc?.reply).toBe(response.content);
    expect(convertPrevious('Turn that into a PDF about Korea', response)).toBeNull();
    expect(convertPrevious('Make a shorter PDF', response)).toBeNull();
    expect(convertPrevious('Make a PDF', { role: 'assistant', content: 'Unavailable' })).toBeNull();
    expect(convertPrevious('Make a PDF', { role: 'user', content: 'arbitrary text' })).toBeNull();
  });

  it('retains dates, headings and list items while filtering unsafe and duplicate references', () => {
    const source = response.meta!.citations[0]!;
    const report = makeReport(
      'A & B',
      '18 Jun 1815\nParticipants:\n- First\n• Second\u0000\n<text>',
      [
        source,
        source,
        ...[
          'http://news.example',
          'javascript:alert(1)',
          'https://demo.invalid',
          'https://user@fake.example',
        ].map((url) => ({ ...source, url })),
      ],
      new Date(2026, 11, 21),
    );
    expect(report.date).toBe('21 December 2026');
    expect(report.paragraphs.map((p) => p.kind)).toEqual([
      'body',
      'heading',
      'bullet',
      'bullet',
      'body',
    ]);
    expect(report.paragraphs.at(-2)?.text).toBe('Second');
    expect(report.sources).toEqual([{ label: source.title, href: source.url }]);
    expect(reportName('../../Report: Türkiye, 한국?', 'docx')).toBe(
      'worldlens-report-türkiye-한국.docx',
    );
    expect(reportName('...', 'pdf')).toBe('worldlens-brief.pdf');
  });

  it('keeps the newest answers within the byte limit even after many long multilingual briefs', () => {
    const answer = { ...response, content: '語'.repeat(8000) };
    const history = chatHistory([
      ...Array<ChatTurn>(15).fill(answer),
      { role: 'user', content: 'Explain this' },
    ]);
    expect(history.at(-1)).toEqual({ role: 'user', content: 'Explain this' });
    expect(history.at(-2)?.content).toBe(answer.content);
    expect(JSON.stringify(history)).not.toContain('citations');
    expect(new TextEncoder().encode(JSON.stringify(history)).length).toBeLessThan(62 * 1024);
  });
});
