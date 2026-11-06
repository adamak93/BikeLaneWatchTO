import { useCallback, useEffect, useRef, useState } from 'react';

/** A message that shows for a couple of seconds. `notify` keeps the same identity across renders. */
export function useToast(ms = 2200) {
  const [toast, setToast] = useState({ msg: '', show: false });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const notify = useCallback(
    (msg: string) => {
      setToast({ msg, show: true });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setToast((t) => ({ ...t, show: false })), ms);
    },
    [ms],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return { toast, notify };
}
