import { useEffect, useState } from 'react';

/** `value`, but only once it has stopped changing for `delayMilliseconds`: a pause in the typing. */
export function useDebouncedValue<Value>(value: Value, delayMilliseconds: number): Value {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedValue(value);
    }, delayMilliseconds);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [value, delayMilliseconds]);
  return debouncedValue;
}
