import { describe, expect, it } from 'vitest';
import { EventSchema } from '@worldlens/shared';
import { MemoryRepository } from '../data/memory-repository';
import { runOfflineAssistant } from './offline';
import type { ToolContext } from './tools-impl';

const timeIso = '2026-11-10T00:00:00Z';
const nowMs = Date.parse(timeIso);
const memory = new MemoryRepository();
const ask = (content: string, selectedEventId: string | null = null, repo = memory) =>
  runOfflineAssistant(
    {
      messages: [{ role: 'user', content }],
      context: { selectedEventId, mode: 'live', timeIso, resolution: 'day', camera: null },
    },
    { repo, nowMs } as unknown as ToolContext,
  );

describe('WorldLens documents when the model is unavailable', () => {
  it('creates a cited brief for the requested topic, leaving the globe alone', async () => {
    const r = await ask('Make a PDF about the Battle of Waterloo', 'hist-korean-war');
    expect(r.document).toEqual({ title: 'Battle of Waterloo', format: 'pdf' });
    expect(r.reply).toContain('Wellington');
    expect(r.reply).toContain('18 Jun 1815');
    expect(r.reply).not.toContain('Korean War');
    expect(r.actions).toEqual([]);
    expect(r.citations[0]?.url).toContain('Battle_of_Waterloo');
    expect(r.toolTrace.at(-1)).toMatchObject({ tool: 'create_document', ok: true });
  });

  it('reads the selected event, its related timeline and its own references', async () => {
    const r = await ask('Turn this event into a Word document', 'hist-korean-war');
    expect(r.document).toEqual({ title: 'Korean War', format: 'docx' });
    expect(r.reply).toContain('Korean Armistice Agreement');
    expect(r.citations.some(({ url }) => url.includes('Korean_Armistice_Agreement'))).toBe(true);
  });

  it('uses records grouped under a conflict alias without guessing dates', async () => {
    const r = await ask('Prepare a DOCX timeline of WWII');
    expect(r.document).toEqual({ title: 'Second World War', format: 'docx' });
    expect(r.citations.length).toBeGreaterThan(1);
    expect(r.reply).toContain('1939');
    expect(r.reply).toContain('1945');
  });

  it('respects an exact day instead of pulling in unrelated events from the same year', async () => {
    const r = await ask('Make a PDF of historical events on 1815-06-18');
    expect(r.document?.format).toBe('pdf');
    expect(r.reply).toContain('18 Jun 1815');
    expect(r.reply).toContain('Wellington');
    expect(r.reply).not.toContain('eruption of Mount Tambora');
  });

  it('uses actual article links and attributes news headlines to their publisher', async () => {
    const repo = new MemoryRepository();
    const headline = 'A test story near Lisbon';
    const url = 'https://example.org/article';
    const event = EventSchema.parse({
      id: 'news-test',
      kind: 'news',
      title: headline,
      isDemo: false,
      category: 'society',
      location: { name: 'Lisbon', lat: 38.72, lon: -9.14, precision: 'city' },
      time: { start: timeIso, precision: 'hour', approximate: false },
      provenance: { provider: 'gdelt' },
      sourceCount: 1,
      articleCount: 1,
    });
    await repo.replaceLiveNews(
      [
        {
          event,
          sources: [],
          articles: [
            {
              id: 'article-test',
              sourceId: 'src-reuters',
              headline,
              url,
              publishedAt: timeIso,
              isDemo: false,
              sourceCountry: null,
              language: null,
            },
          ],
        },
      ],
      nowMs,
    );
    const r = await ask('Make a PDF about the latest news in Lisbon', null, repo);
    expect(r.document?.title).toBe(headline);
    expect(r.reply).toContain(`Reuters — ${headline}`);
    expect(r.citations).toEqual([{ title: headline, url, publisher: 'Reuters' }]);
    expect(r.actions).toEqual([]);
  });

  it('never substitutes synthetic scenarios for missing news, and labels selected demos', async () => {
    expect((await ask('Make a PDF on the latest news near Taiwan')).document).toBeUndefined();
    const demo = await ask('Export this story to PDF', 'demo-news-taiwan-strait-drills');
    expect(demo.document?.title).toContain('DEMO');
    expect(demo.reply).toContain('synthetic scenario');
    expect(demo.citations).toEqual([]);
  });

  it('does not create files for unrelated or incomplete requests', async () => {
    for (const text of [
      'Make a PDF',
      'Create a DOCX recipe for Waterloo cake',
      'PDF of my password',
    ]) {
      const r = await ask(text, text === 'Make a PDF' ? null : 'hist-korean-war');
      expect(r.document).toBeUndefined();
      expect(r.subject).toBeUndefined();
      expect(r.actions).toEqual([]);
    }
  });

  it('marks meaningful replies for follow-up conversion, excluding commands and payment options', async () => {
    const r = await ask('Waterloo');
    expect(r.subject).toBe('Battle of Waterloo');
    expect(r.citations[0]?.url).toContain('Battle_of_Waterloo');
    expect((await ask('What is happening near Taiwan?')).subject).toContain('Taiwan');
    expect((await ask('Historical context', 'hist-korean-war')).subject).toContain('Korean War');
    expect((await ask('Go live')).subject).toBeUndefined();
    expect((await ask('I have $20. How can I help?')).subject).toBeUndefined();
  });
});
