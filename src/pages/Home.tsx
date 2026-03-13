import { useState, useCallback, useRef, useEffect } from 'react';
import { useSSE } from '@/hooks/useSSE';
import type { ParsedLogLine } from '@/hooks/useSSE';
import Header from '@/components/Header';
import Toolbar from '@/components/Toolbar';
import LogViewer from '@/components/LogViewer';
import StatusBar from '@/components/StatusBar';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export default function Home() {
  const { lines, isConnected } = useSSE(`${API_URL}/api/events`);
  const [isPaused, setIsPaused] = useState(false);
  const [followMode, setFollowMode] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Buffer for lines received while paused
  const pauseBufferRef = useRef<ParsedLogLine[]>([]);
  const isPausedRef = useRef(false);
  const [displayLines, setDisplayLines] = useState<ParsedLogLine[]>([]);
  const prevLinesLengthRef = useRef(0);

  // Keep ref in sync
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  // Sync SSE lines to display lines, respecting pause
  useEffect(() => {
    if (!isPausedRef.current) {
      setDisplayLines(lines);
      prevLinesLengthRef.current = lines.length;
    } else {
      // Paused: buffer new lines
      if (lines.length > prevLinesLengthRef.current) {
        const newCount = lines.length - prevLinesLengthRef.current;
        const newLines = lines.slice(0, newCount);
        pauseBufferRef.current = [...newLines, ...pauseBufferRef.current];
      }
      prevLinesLengthRef.current = lines.length;
    }
  }, [lines]);

  const handleTogglePause = useCallback(() => {
    setIsPaused((prev) => {
      if (prev) {
        // Resuming: flush buffer and sync
        pauseBufferRef.current = [];
        setDisplayLines(lines);
        prevLinesLengthRef.current = lines.length;
      }
      return !prev;
    });
  }, [lines]);

  const handleToggleFollow = useCallback(() => {
    setFollowMode((prev) => !prev);
  }, []);

  const handleSearchChange = useCallback((term: string) => {
    setSearchTerm(term);
  }, []);

  const visibleLines = isPaused ? displayLines : lines;

  return (
    <div className="flex flex-col h-screen bg-background">
      <Header isConnected={isConnected} />
      <Toolbar
        isPaused={isPaused}
        onTogglePause={handleTogglePause}
        followMode={followMode}
        onToggleFollow={handleToggleFollow}
        onSearchChange={handleSearchChange}
        bufferedCount={pauseBufferRef.current.length}
      />
      <LogViewer
        lines={visibleLines}
        searchTerm={searchTerm}
        followMode={followMode}
      />
      <StatusBar lineCount={visibleLines.length} isPaused={isPaused} />
    </div>
  );
}
