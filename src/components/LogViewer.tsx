import { useRef, useEffect } from 'react';
import type { ParsedLogLine } from '@/hooks/useSSE';
import LogLine from '@/components/LogLine';

interface LogViewerProps {
  lines: ParsedLogLine[];
  searchTerm: string;
  followMode: boolean;
}

/**
 * LogViewer — Scrollable container that displays filtered log lines.
 *
 * This component sits in the middle of the layout (between Toolbar and StatusBar)
 * and is the main visual area of the app. It handles:
 *
 *   1. Search filtering: Narrows visible lines to those matching the search term
 *   2. Follow mode: Auto-scrolls to show the newest log line when enabled
 *   3. Empty states: Shows contextual messages when there are no lines or no matches
 *
 * Data flow:
 *   Home.tsx passes `lines` (already pause-buffered), `searchTerm`, and `followMode`.
 *   LogViewer filters by search, then maps each line to a <LogLine> component.
 *
 * Design tradeoff — no virtualization:
 *   With MAX_LINES capped at 1000 in useSSE, the total DOM node count stays manageable.
 *   Virtualization (e.g., react-virtual) would add complexity for marginal gain at this
 *   scale. If MAX_LINES were increased significantly, virtualization should be added.
 *
 * Why newest-first ordering:
 *   Lines arrive from useSSE in newest-first order (index 0 = newest). This means
 *   "follow mode" scrolls to the TOP of the container (scrollTop = 0), which is the
 *   opposite of traditional terminal-style viewers. The tradeoff is that users see
 *   the latest logs immediately without scrolling, which is the primary use case for
 *   a real-time log viewer.
 */
export default function LogViewer({ lines, searchTerm, followMode }: LogViewerProps) {
  // Ref to the scrollable container for programmatic scroll control in follow mode.
  const containerRef = useRef<HTMLDivElement>(null);

  // Follow mode: snap to the top (newest line) whenever new lines arrive.
  // Uses requestAnimationFrame to ensure the DOM has been painted with the new
  // lines before we adjust scroll position — without this, scrollTop = 0 might
  // execute before the new DOM nodes are laid out.
  useEffect(() => {
    if (followMode && containerRef.current) {
      requestAnimationFrame(() => {
        if (containerRef.current) {
          containerRef.current.scrollTop = 0;
        }
      });
    }
  }, [lines.length, followMode]); // Triggered by line count changes, not line content

  // Filter lines by search term using case-insensitive substring match on the raw text.
  // Filtering happens on every render, but since MAX_LINES is 1000, this is fast enough.
  // The raw field is used (not individual structured fields) so search matches against
  // the complete original log text, including parts that might not be parsed into
  // structured fields.
  const filtered = searchTerm
    ? lines.filter((line) => {
        const haystack = line.raw.toLowerCase();
        return haystack.includes(searchTerm.toLowerCase());
      })
    : lines;

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto bg-card font-mono text-sm scroll-smooth border-y border-border"
    >
      {filtered.length === 0 ? (
        // Empty state: differentiate between "no data yet" and "search has no matches"
        // so the user knows whether to wait or adjust their search query.
        <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
          {lines.length === 0
            ? 'Waiting for log events...'
            : 'No lines match your search.'}
        </div>
      ) : (
        <div className="py-2">
          {/* Each LogLine is keyed by its unique id (assigned by the backend).
              This ensures React can efficiently reconcile the list when lines
              are prepended or the buffer is replaced on truncation. */}
          {filtered.map((line) => (
            <LogLine key={line.id} line={line} searchTerm={searchTerm} />
          ))}
        </div>
      )}
    </div>
  );
}
