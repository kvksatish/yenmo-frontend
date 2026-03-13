import { memo, useMemo } from 'react';
import type { ParsedLogLine } from '@/hooks/useSSE';

interface LogLineProps {
  line: ParsedLogLine;
  searchTerm: string;
}

/**
 * Maps log severity levels to Tailwind color classes for the level badge.
 *
 * Each entry provides background, text, and border colors with opacity modifiers
 * so the badge is subtle but clearly distinguishable. The dark: variants ensure
 * readability in both themes. WARNING is included as an alias for WARN because
 * different logging frameworks use different names for the same severity.
 */
const LEVEL_STYLES: Record<string, string> = {
  INFO: 'bg-green-500/20 text-green-600 dark:text-green-400 border-green-500/30',
  WARN: 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30',
  WARNING: 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30',
  ERROR: 'bg-red-500/20 text-red-600 dark:text-red-400 border-red-500/30',
  DEBUG: 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30',
};

/**
 * Highlight occurrences of a search term within text by wrapping matches in <mark> elements.
 *
 * The search term is escaped for regex special characters to prevent crashes on
 * inputs like "error(" or "[warn]". The split-with-capture-group technique
 * preserves the original casing of matched text while still matching case-insensitively.
 *
 * @param text - The source text to search within
 * @param term - The search term to highlight (case-insensitive)
 * @returns React nodes with matched portions wrapped in styled <mark> tags
 */
function highlightText(text: string, term: string): React.ReactNode {
  if (!term) return text;
  // Escape regex metacharacters so user input is treated as literal text
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Split by the search term, keeping the matched portion as a capture group.
  // This produces alternating [non-match, match, non-match, match, ...] segments.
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

// --- Fixed column width classes for grid alignment ---
// These ensure all log lines align vertically regardless of content length,
// creating a table-like appearance without an actual <table> element.
// Using flexbox with fixed widths is more performant for streaming data
// than CSS Grid because it avoids layout recalculation when new rows appear.

// Line number gutter: right-aligned, small font, uses tabular-nums for consistent digit widths
const COL_LINE_NO = 'shrink-0 w-10 text-right text-muted-foreground/60 text-xs tabular-nums pt-0.5';
// Timestamp column: fixed 120px to fit "HH:MM:SS.mmm" format
const COL_TIMESTAMP = 'shrink-0 w-[120px] text-muted-foreground text-xs pt-0.5';
// Level badge column: 60px fits "WARNING" badge with padding
const COL_LEVEL = 'shrink-0 w-[60px]';
// Module.function column: 220px with truncation for long module paths
const COL_MODULE = 'shrink-0 w-[220px] truncate text-accent text-xs pt-0.5';
// Message column: no width class — takes remaining space via flexbox (min-w-0 prevents overflow)

/**
 * LogLine — Renders a single log entry as a row with aligned columns.
 *
 * This is the most frequently rendered component in the app (up to 1000 instances),
 * so it is wrapped in React.memo to skip re-renders when props haven't changed.
 * The memo boundary is especially important during search: only lines whose
 * searchTerm prop changes will re-render.
 *
 * Two rendering paths:
 *   1. Structured lines: Full grid with line number, timestamp, level badge,
 *      module path, and message — each in a fixed-width column.
 *   2. Unstructured lines: Just line number + raw text. This handles lines
 *      that the backend couldn't parse (stack traces, multi-line output, etc.).
 *
 * The `log-line-enter` CSS class enables entry animations defined in the global
 * stylesheet, giving new lines a subtle fade-in effect.
 */
export default memo(function LogLine({ line, searchTerm }: LogLineProps) {
  // Memoize the level style lookup to avoid recalculating on every render.
  // Falls back to a neutral gray style for unrecognized levels (e.g., TRACE, FATAL).
  const levelStyle = useMemo(
    () => (line.level ? LEVEL_STYLES[line.level.toUpperCase()] || 'bg-gray-500/20 text-muted-foreground border-gray-500/30' : null),
    [line.level]
  );

  // --- Unstructured line: simplified layout with just line number and raw text ---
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

  // --- Structured line: full column grid ---
  return (
    <div className="log-line-enter flex items-start gap-2 px-4 py-1.5 hover:bg-muted/50 transition-colors group">
      {/* Line number — fixed width, right-aligned for visual clarity */}
      <span className={COL_LINE_NO}>
        {line.lineNumber}
      </span>

      {/* Timestamp — fixed width; empty string if missing to preserve column alignment */}
      <span className={COL_TIMESTAMP}>
        {line.timestamp ? highlightText(line.timestamp, searchTerm) : ''}
      </span>

      {/* Level badge — color-coded pill indicating severity.
          The badge uses a border + translucent bg pattern for a subtle, non-intrusive look
          that still provides instant visual scanning of error/warn/info levels. */}
      <span className={COL_LEVEL}>
        {line.level && levelStyle ? (
          <span
            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${levelStyle}`}
          >
            {line.level}
          </span>
        ) : null}
      </span>

      {/* Module.function path — concatenated with dot notation.
          filter(Boolean) removes undefined/null segments so we don't get leading/trailing dots.
          Truncated via CSS if the path exceeds the 220px column width. */}
      <span className={COL_MODULE}>
        {(line.module || line.function)
          ? highlightText(
              [line.module, line.function].filter(Boolean).join('.'),
              searchTerm
            )
          : ''}
      </span>

      {/* Message — fills remaining horizontal space. break-all prevents
          long unbroken strings (URLs, stack traces) from overflowing the container. */}
      <span className="text-foreground break-all min-w-0">
        {line.message ? highlightText(line.message, searchTerm) : ''}
      </span>
    </div>
  );
});
