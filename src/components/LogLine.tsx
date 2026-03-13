import { memo, useMemo } from 'react';
import type { ParsedLogLine } from '@/hooks/useSSE';

interface LogLineProps {
  line: ParsedLogLine;
  searchTerm: string;
}

const LEVEL_STYLES: Record<string, string> = {
  INFO: 'bg-green-500/20 text-green-600 dark:text-green-400 border-green-500/30',
  WARN: 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30',
  WARNING: 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30',
  ERROR: 'bg-red-500/20 text-red-600 dark:text-red-400 border-red-500/30',
  DEBUG: 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30',
};

function highlightText(text: string, term: string): React.ReactNode {
  if (!term) return text;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, i) =>
    part.toLowerCase() === term.toLowerCase() ? (
      <mark key={i} className="bg-yellow-300/80 text-yellow-900 dark:bg-yellow-500/30 dark:text-yellow-200 rounded-sm px-0.5">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

// Fixed column widths for grid alignment
const COL_LINE_NO = 'shrink-0 w-10 text-right text-muted-foreground/60 text-xs tabular-nums pt-0.5';
const COL_TIMESTAMP = 'shrink-0 w-[120px] text-muted-foreground text-xs pt-0.5';
const COL_LEVEL = 'shrink-0 w-[60px]';
const COL_MODULE = 'shrink-0 w-[220px] truncate text-accent text-xs pt-0.5';

export default memo(function LogLine({ line, searchTerm }: LogLineProps) {
  const levelStyle = useMemo(
    () => (line.level ? LEVEL_STYLES[line.level.toUpperCase()] || 'bg-gray-500/20 text-muted-foreground border-gray-500/30' : null),
    [line.level]
  );

  if (!line.isStructured) {
    return (
      <div className="log-line-enter flex items-start gap-2 px-4 py-1.5 hover:bg-muted/50 transition-colors group">
        <span className={COL_LINE_NO}>
          {line.lineNumber}
        </span>
        <span className="text-muted-foreground break-all">
          {highlightText(line.raw, searchTerm)}
        </span>
      </div>
    );
  }

  return (
    <div className="log-line-enter flex items-start gap-2 px-4 py-1.5 hover:bg-muted/50 transition-colors group">
      {/* Line number — fixed width */}
      <span className={COL_LINE_NO}>
        {line.lineNumber}
      </span>

      {/* Timestamp — fixed width */}
      <span className={COL_TIMESTAMP}>
        {line.timestamp ? highlightText(line.timestamp, searchTerm) : ''}
      </span>

      {/* Level badge — fixed width */}
      <span className={COL_LEVEL}>
        {line.level && levelStyle ? (
          <span
            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${levelStyle}`}
          >
            {line.level}
          </span>
        ) : null}
      </span>

      {/* Module.function — fixed width, truncate if long */}
      <span className={COL_MODULE}>
        {(line.module || line.function)
          ? highlightText(
              [line.module, line.function].filter(Boolean).join('.'),
              searchTerm
            )
          : ''}
      </span>

      {/* Message — takes remaining space */}
      <span className="text-foreground break-all min-w-0">
        {line.message ? highlightText(line.message, searchTerm) : ''}
      </span>
    </div>
  );
});
