'use client';

import { useEffect, useState } from 'react';

/** 입력이 멈추고 `delay`가 지난 뒤의 값. 적을 때마다 검색하지 않게 한다. */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
