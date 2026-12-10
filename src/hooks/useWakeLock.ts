import { useCallback, useEffect, useRef, useState } from 'react';

export interface WakeLockState {
  isSupported: boolean;
  isActive: boolean;
  requestWakeLock: () => Promise<void>;
}

export function useWakeLock(shouldKeepAwake = true): WakeLockState {
  const isSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [isActive, setIsActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  const requestWakeLock = useCallback(async () => {
    if (!isSupported || !shouldKeepAwake) return;
    if (document.visibilityState !== 'visible') return;
    if (sentinelRef.current && !sentinelRef.current.released) {
      setIsActive(true);
      return;
    }

    try {
      const sentinel = await navigator.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setIsActive(true);

      sentinel.addEventListener('release', () => {
        setIsActive(false);
      });
    } catch {
      setIsActive(false);
    }
  }, [isSupported, shouldKeepAwake]);

  useEffect(() => {
    if (!isSupported || !shouldKeepAwake) return;

    void requestWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      }
    };

    const handleFirstInteraction = () => {
      if (!sentinelRef.current || sentinelRef.current.released) {
        void requestWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pointerdown', handleFirstInteraction);
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release();
      }
    };
  }, [isSupported, shouldKeepAwake, requestWakeLock]);

  return { isSupported, isActive, requestWakeLock };
}
