import { requestedDocument, type DocumentFormat } from '@worldlens/shared';
import type { ChatResponse } from './api';
import type { ChatTurn } from './chats';
import { safeExternalUrl } from './format';

export interface Report {
  title: string;
  date: string;
  paragraphs: { text: string; kind: 'heading' | 'bullet' | 'body' }[];
  sources: { label: string; href: string }[];
}

// A conversion reuses exactly the preceding answer. Requests for a different subject,
// language, detail level or time range must go to the assistant for new research.
export function convertPrevious(text: string, previous?: ChatTurn): ChatResponse | null {
  const format = requestedDocument(text);
  const meta = previous?.meta;
  const title = meta?.document?.title ?? meta?.subject;
  if (!format || !title || previous?.role !== 'assistant' || !meta) return null;
  const words = text
    .toLowerCase()
    .replace(/[.,?!]/g, '')
    .trim()
    .split(/\s+/);
  if (
    !words.every((s) =>
      /^(can|you|please|now|also|could|would|i|want|the|a|an|and|me|that|this|it|last|previous|your|answer|response|report|brief|instead|make|create|put|give|save|export|convert|turn|download|as|in|into|to|format|pdf|docx?|word|microsoft|file|document|too|versi|buat|buatkan|tolong|jadi|jadikan|ke|ini|dokumen|unduh)$/.test(
        s,
      ),
    )
  )
    return null;
  return {
    mode: meta.mode,
    document: { title, format },
    reply: previous.content,
    citations: meta.citations,
    actions: [],
    toolTrace: [],
  };
}

// All model and publisher strings stay plain text. Strip characters forbidden by XML 1.0.
function clean(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu, ' ')
    .trim();
}

/** A single layout model keeps both downloads consistent, including the order of citations. */
export function makeReport(
  title: string,
  body: string,
  citations: ChatResponse['citations'],
  prepared: Date,
): Report {
  const paragraphs: Report['paragraphs'] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = clean(raw);
    if (!line) continue;
    if (/^[-•*]\s+\S/.test(line)) {
      paragraphs.push({ text: line.slice(1).trim(), kind: 'bullet' });
    } else if (line.length <= 100 && /^.+[:：]$/.test(line) && !line.includes('://')) {
      paragraphs.push({ text: line.slice(0, -1), kind: 'heading' });
    } else {
      paragraphs.push({ text: line, kind: 'body' });
    }
  }
  const sources: Report['sources'] = [];
  for (const c of citations) {
    const href = safeExternalUrl(c.url);
    if (!href || sources.some((s) => s.href === href)) continue;
    const url = new URL(href);
    if (url.username || url.password) continue;
    const publisher = clean(c.publisher);
    const article = clean(c.title);
    const label =
      !publisher || !article || article.endsWith(' — ' + publisher) || article === publisher
        ? article || publisher
        : publisher + ' — ' + article;
    sources.push({ label: label || url.hostname, href });
  }
  const date = prepared.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return { title: clean(title), date, paragraphs, sources };
}

export function reportName(title: string, format: DocumentFormat): string {
  const slug = Array.from(
    title
      .normalize('NFC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-'),
  )
    .slice(0, 64)
    .join('')
    .replace(/^-|-$/g, '');
  return 'worldlens-' + (slug || 'brief') + '.' + format;
}

export async function downloadReport(report: Report, format: DocumentFormat) {
  const file =
    format === 'pdf'
      ? await (await import('./documentPdf')).makePdf(report)
      : await (await import('./documentWord')).makeWord(report);
  const href = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.download = reportName(report.title, format);
  a.href = href;
  document.body.append(a);
  try {
    a.click();
  } finally {
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 60_000);
  }
}
