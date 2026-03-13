import { useRef, useEffect } from 'react';
import type { ParsedLogLine } from '@/hooks/useSSE';
import LogLine from '@/components/LogLine';

interface LogViewerProps {
  lines: ParsedLogLine[];
  searchTerm: string;
  followMode: boolean;
}

export default function LogViewer({ lines, searchTerm, followMode }: LogViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Follow mode: scroll to top (newest first) when new lines arrive
  useEffect(() => {
    if (followMode && containerRef.current) {
      requestAnimationFrame(() => {
        if (containerRef.current) {
          containerRef.current.scrollTop = 0;
        }
      });
    }
  }, [lines.length, followMode]);

  // Filter by search term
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
        <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
          {lines.length === 0
            ? 'Waiting for log events...'
            : 'No lines match your search.'}
        </div>
      ) : (
        <div className="py-2">
          {filtered.map((line) => (
            <LogLine key={line.id} line={line} searchTerm={searchTerm} />
          ))}
        </div>
      )}
    </div>
  );
}
