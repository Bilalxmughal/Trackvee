import { useEffect, useState } from 'react';

/** A render-safe clock that refreshes once per minute for time-relative labels. */
export function useClockNow(): number {
  const [now, setNow] = useState(0);

  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, []);

  return now;
}
