export type DocumentFormat = 'pdf' | 'docx';

/** A document is the assistant's answer and its citations. Never store binary files in chats. */
export interface AnswerDocument {
  format: DocumentFormat;
  title: string;
}

/** Explicit formats for the rule-based assistant and quick conversions. The AI can
 * also recognise requests in other languages and choose a format when none was specified. */
export function requestedDocument(text: string): DocumentFormat | null {
  if (/\bpdf\b/i.test(text)) return 'pdf';
  if (
    /\b(docx?|(?:ms|microsoft)\s+word|word\s+(?:document|file|report|format)|(?:as|to|in|into|format|dokumen)\s+(?:a\s+)?word|editable\s+(?:file|document|report))\b/i.test(
      text,
    )
  )
    return 'docx';
  if (
    /\b(?:make|create|export|download|generate|save|prepare|buat(?:kan)?|unduh)\b.*\b(?:file|document|dokumen)\b/i.test(
      text,
    )
  )
    return 'pdf';
  return null;
}
