import { useEffect, useState } from 'react';

/**
 * Retarda la actualización del valor hasta que pasen `delay` ms
 * desde la última pulsación del usuario (por defecto 300 ms).
 */
export function useDebounce(value, delay = 300) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

export default useDebounce;
