import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { Txt, type TxtProps } from './Txt';

/** Counts a number up from `from` to `to` — only for reward moments, never for data being read. */
export function useCountUp(to: number, { from = 0, duration = 900, delay = 0, enabled = true } = {}) {
  const reduce = useReducedMotion();
  const animate = enabled && !reduce;
  const [v, setV] = useState(animate ? from : to);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    if (!animate) return;
    let start: number | null = null;
    const timeout = setTimeout(() => {
      const tick = (t: number) => {
        if (start === null) start = t;
        const k = Math.min(1, (t - start) / duration);
        const eased = 1 - Math.pow(1 - k, 4);
        setV(from + (to - from) * eased);
        if (k < 1) raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);
    }, delay);
    return () => {
      clearTimeout(timeout);
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [to, from, duration, delay, animate]);
  return animate ? v : to;
}

export function CountUp({
  to,
  from = 0,
  duration,
  delay,
  format,
  ...txt
}: TxtProps & {
  to: number;
  from?: number;
  duration?: number;
  delay?: number;
  format: (n: number) => string;
}) {
  const v = useCountUp(to, { from, duration, delay });
  return (
    <Txt tabular {...txt}>
      {format(v)}
    </Txt>
  );
}
