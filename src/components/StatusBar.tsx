import { useState, useEffect } from 'react';

interface StatusBarProps {
  lineCount: number;
  isPaused: boolean;
}

/**
 * StatusBar — Footer bar showing line count, last-updated timestamp, and stream status.
 *
 * Sits at the bottom of the layout and provides at-a-glance telemetry about
 * the log viewer's current state. This is a mostly-presentational component
 * with one piece of internal state: the last-updated timestamp.
 *
 * Layout: two sections separated by justify-between:
 *   Left:  "N lines | Last updated: HH:MM:SS"
 *   Right: colored dot + "Streaming" or "Paused"
 *
 * The timestamp updates whenever lineCount changes (not on a timer), so it
 * reflects when the last batch of data was actually received, not the current
 * clock time. This is more useful because it tells the user how fresh the
 * displayed data is.
 */
export default function StatusBar({ lineCount, isPaused }: StatusBarProps) {
  // Formatted timestamp of when the line count last changed.
  // Initialized to "--" to indicate no data has been received yet.
  const [lastUpdated, setLastUpdated] = useState<string>('--');

  // Update the timestamp whenever new lines arrive (lineCount changes).
  // The guard (lineCount > 0) prevents setting a timestamp before any data loads,
  // keeping the initial "--" placeholder until the first real event.
  useEffect(() => {
    if (lineCount > 0) {
      setLastUpdated(new Date().toLocaleTimeString());
    }
  }, [lineCount]);

  return (
    <div className="flex items-center justify-between px-6 py-2 bg-muted border-t border-border text-xs text-muted-foreground font-mono">
      {/* Left section: line count and freshness indicator */}
      <div className="flex items-center gap-4">
        {/* toLocaleString adds thousands separators for readability (e.g., "1,000 lines") */}
        <span>{lineCount.toLocaleString()} lines</span>
        <span className="opacity-40">|</span>
        <span>Last updated: {lastUpdated}</span>
      </div>
      {/* Right section: stream status with colored dot.
          Amber dot = paused (user-initiated), green dot = actively streaming.
          This mirrors the connection indicator in the Header but for a different concern:
          Header shows connection health (network-level), StatusBar shows stream state
          (user-level pause/resume). */}
      <div className="flex items-center gap-1.5">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            isPaused ? 'bg-amber-500' : 'bg-green-500'
          }`}
        />
        <span>{isPaused ? 'Paused' : 'Streaming'}</span>
      </div>
    </div>
  );
}
