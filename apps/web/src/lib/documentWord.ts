import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  Footer,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  TextRun,
} from 'docx';
import type { Report } from './documents';

const font = 'Times New Roman';
const section = (title: string) =>
  new Paragraph({
    text: title,
    heading: HeadingLevel.HEADING_1,
    keepNext: true,
    spacing: { before: 240, after: 120 },
  });

export function makeWord(report: Report): Promise<Blob> {
  const children = [
    new Paragraph({
      keepNext: true,
      children: [
        new TextRun({ text: 'WorldLens     /     ' + report.date, color: '475569', size: 21 }),
      ],
    }),
    new Paragraph({
      text: report.title,
      heading: HeadingLevel.TITLE,
      keepNext: true,
      spacing: { before: 80, after: 220 },
    }),
    ...report.paragraphs.map(({ kind, text }) =>
      kind === 'heading'
        ? section(text)
        : new Paragraph({
            text,
            widowControl: true,
            ...(kind === 'bullet' && { bullet: { level: 0 } }),
          }),
    ),
  ];
  if (report.sources.length) {
    children.push(section('Sources'));
    for (const { label, href } of report.sources)
      children.push(
        new Paragraph({
          children: [
            new ExternalHyperlink({
              link: href,
              children: [new TextRun({ text: label, size: 21, color: '155776', underline: {} })],
            }),
          ],
        }),
      );
  }
  return Packer.toBlob(
    new Document({
      title: report.title,
      creator: 'WorldLens',
      styles: {
        default: {
          document: { run: { font, size: 24 }, paragraph: { spacing: { line: 264, after: 120 } } },
          title: { run: { font, color: '000000', bold: true, size: 38 } },
          heading1: { run: { font, color: '000000', bold: true, size: 30 } },
        },
      },
      sections: [
        {
          properties: {
            page: {
              size: { width: 12240, height: 15840 },
              margin: { left: 1440, right: 1440, top: 1440, bottom: 1440 },
            },
          },
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ children: [PageNumber.CURRENT], color: '475569', size: 20 }),
                  ],
                }),
              ],
            }),
          },
          children,
        },
      ],
    }),
  );
}
