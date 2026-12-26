import pdfMake from 'pdfmake/build/pdfmake';
import fonts from 'pdfmake/build/vfs_fonts';
import type { Content } from 'pdfmake/interfaces';
import type { Report } from './documents';

pdfMake.addVirtualFileSystem(fonts);
const width = 468;

// Roboto covers Latin, Greek and Cyrillic. Let the browser shape other scripts with
// its local fonts, one line at a time so even long passages can cross a page break.
function textBlock(text: string, fontSize: number, bold = false, link?: string): Content {
  const color = link ? '#155776' : '#182635';
  if (!/[^\u0020-\u017f\u0370-\u052f\u1ea0-\u1eff\u2000-\u206f€₹]/u.test(text)) {
    return { text, fontSize, color, bold, link, decoration: link ? 'underline' : undefined };
  }
  const canvas = document.createElement('canvas');
  canvas.width = width * 3;
  canvas.height = Math.ceil(fontSize * 1.5 * 3);
  const ctx = canvas.getContext('2d')!;
  ctx.font = (bold ? 'bold ' : '') + fontSize * 3 + 'px sans-serif';
  ctx.fillStyle = color;
  ctx.direction = /^[^\p{L}]*[\u0590-\u08ff]/u.test(text) ? 'rtl' : 'ltr';
  const lines: Content[] = [];
  let line = '';
  const flush = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillText(line.trim(), ctx.direction === 'rtl' ? canvas.width : 0, fontSize * 3.3);
    lines.push({ image: canvas.toDataURL(), width, link });
    line = '';
  };
  const fits = (s: string) => ctx.measureText(s).width <= canvas.width;
  const words = new Intl.Segmenter(undefined, { granularity: 'word' });
  for (const { segment } of words.segment(text)) {
    if (line.trim() && !fits(line + segment)) flush();
    if (fits(segment)) line += segment;
    else {
      for (const { segment: glyph } of new Intl.Segmenter().segment(segment)) {
        if (!fits(line + glyph)) flush();
        line += glyph;
      }
    }
  }
  if (line.trim()) flush();
  return { stack: lines };
}

export function makePdf(report: Report): Promise<Blob> {
  const heading = (s: string): Content => ({
    stack: [textBlock(s, 14, true)],
    headlineLevel: 1,
    margin: [0, 10, 0, 6],
  });
  const content: Content[] = [
    {
      text: 'WorldLens     /     ' + report.date,
      color: '#526476',
      fontSize: 10,
      margin: [0, 0, 0, 10],
    },
    { stack: [textBlock(report.title, 22, true)], margin: [0, 0, 0, 14] },
  ];
  for (const { text, kind } of report.paragraphs) {
    if (kind === 'heading') content.push(heading(text));
    else
      content.push({
        stack: [textBlock((kind === 'bullet' ? '•  ' : '') + text, 11.5)],
        margin: [0, 0, 0, kind === 'bullet' ? 5 : 8],
      });
  }
  if (report.sources.length) {
    content.push(heading('Sources'));
    for (const { label, href } of report.sources)
      content.push({ stack: [textBlock(label, 10, false, href)], margin: [0, 0, 0, 6] });
  }
  return pdfMake
    .createPdf({
      info: { title: report.title, author: 'WorldLens' },
      pageSize: 'LETTER',
      pageMargins: [72, 64, 72, 64],
      defaultStyle: { lineHeight: 1.2 },
      content,
      pageBreakBefore: (node, queries) =>
        node.headlineLevel === 1 && !queries.getFollowingNodesOnPage().length,
      footer: (page, total) => ({
        text: page + ' / ' + total,
        alignment: 'center',
        fontSize: 9,
        color: '#526476',
        margin: [0, 16, 0, 0],
      }),
    })
    .getBlob();
}
