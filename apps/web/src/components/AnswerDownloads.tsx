import { useState } from 'react';
import type { DocumentFormat } from '@worldlens/shared';
import type { ChatTurn } from '../lib/chats';
import { downloadReport, makeReport } from '../lib/documents';
import { Icon } from './ui';

/** No automatic downloads or model-supplied file URLs. Generate bytes only on a click. */
export function AnswerDownloads({ turn }: { turn: ChatTurn }) {
  const [busy, setBusy] = useState<DocumentFormat | null>(null);
  const [error, setError] = useState(false);
  const { meta } = turn;
  const title = meta?.document?.title ?? meta?.subject;
  if (!meta || !title) return null;
  const preferred = meta.document?.format;
  const formats: DocumentFormat[] = preferred === 'docx' ? ['docx', 'pdf'] : ['pdf', 'docx'];

  const download = async (format: DocumentFormat) => {
    setBusy(format);
    setError(false);
    try {
      const report = makeReport(
        title,
        turn.content,
        meta.citations,
        new Date(turn.preparedAt ?? Date.now()),
      );
      await downloadReport(report, format);
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={preferred ? 'mb-2' : 'mt-2'} data-testid="answer-downloads">
      {preferred && (
        <h3 className="mb-2 text-[14px] font-medium leading-snug text-white">{title}</h3>
      )}
      <div
        role="group"
        aria-label="Download this answer"
        className="flex flex-wrap items-center gap-1.5"
      >
        {formats.map((format) => {
          const label = format === 'pdf' ? 'PDF' : 'Word (.docx)';
          const active = format === preferred;
          return (
            <button
              type="button"
              key={format}
              disabled={!!busy}
              aria-label={'Download ' + label}
              onClick={() => void download(format)}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-60 ${
                active
                  ? 'bg-[var(--active-bg)] text-[var(--active-fg)] hover:bg-white'
                  : 'bg-white/[0.07] text-white/75 hover:bg-white/[0.13]'
              }`}
            >
              <Icon name="download" className="h-3.5 w-3.5" />
              {busy === format ? 'Preparing…' : (active ? 'Download ' : '') + label}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[11px] text-live">
          Couldn’t create the file. Retry or use the other format.
        </p>
      )}
    </div>
  );
}
