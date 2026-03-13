import { useState, useEffect } from 'react';

interface StatusBarProps {
  lineCount: number;
  isPaused: boolean;
}

export default function StatusBar({ lineCount, isPaused }: StatusBarProps) {
  const [lastUpdated, setLastUpdated] = useState<string>('--');

  useEffect(() => {
    if (lineCount > 0) {
      setLastUpdated(new Date().toLocaleTimeString());
    }
  }, [lineCount]);

  return (
    <div className="flex items-center justify-between px-6 py-2 bg-muted border-t border-border text-xs text-muted-foreground font-mono">
      <div className="flex items-center gap-4">
        <span>{lineCount.toLocaleString()} lines</span>
        <span className="opacity-40">|</span>
        <span>Last updated: {lastUpdated}</span>
      </div>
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
