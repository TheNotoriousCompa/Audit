"use client";
import { useEffect, useState } from 'react';

/** Browser-level connectivity signal. It is a hint, not a guarantee: requests
 *  still fail on captive portals, so callers must handle errors normally. */
export default function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return online;
}
