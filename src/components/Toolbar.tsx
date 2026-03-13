import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';

interface ToolbarProps {
  isPaused: boolean;
  onTogglePause: () => void;
  followMode: boolean;
  onToggleFollow: () => void;
  onSearchChange: (term: string) => void;
  bufferedCount: number;
}

export default function Toolbar({
  isPaused,
  onTogglePause,
  followMode,
  onToggleFollow,
  onSearchChange,
  bufferedCount,
}: ToolbarProps) {
  const [inputValue, setInputValue] = useState('');

  // 150ms debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      onSearchChange(inputValue);
    }, 150);
    return () => clearTimeout(timer);
  }, [inputValue, onSearchChange]);

  const handleInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value);
  }, []);

  return (
    <div className="flex items-center gap-3 px-6 py-3 bg-background border-b border-border">
      {/* Search */}
      <div className="relative flex-1 max-w-md">
        <svg
          className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={2}
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
          />
        </svg>
        <input
          type="text"
          value={inputValue}
          onChange={handleInput}
          placeholder="Search logs..."
          className="w-full rounded-lg border border-input bg-muted py-2 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-muted-foreground focus:bg-background focus:outline-none focus:ring-2 focus:ring-ring/10 transition-colors"
        />
      </div>

      {/* Pause / Resume */}
      <Button
        variant={isPaused ? 'default' : 'outline'}
        size="default"
        onClick={onTogglePause}
        className="relative"
      >
        {isPaused ? (
          <>
            <svg className="h-4 w-4 mr-1.5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
            </svg>
            Resume
            {bufferedCount > 0 && (
              <span className="ml-1.5 inline-flex items-center justify-center rounded-full bg-white/20 px-1.5 py-0.5 text-xs font-medium">
                +{bufferedCount}
              </span>
            )}
          </>
        ) : (
          <>
            <svg className="h-4 w-4 mr-1.5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25v13.5m-7.5-13.5v13.5" />
            </svg>
            Pause
          </>
        )}
      </Button>

      {/* Follow mode */}
      <Button
        variant={followMode ? 'default' : 'outline'}
        size="default"
        onClick={onToggleFollow}
      >
        <svg className="h-4 w-4 mr-1.5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5 12 3m0 0 7.5 7.5M12 3v18" />
        </svg>
        Follow
      </Button>
    </div>
  );
}
