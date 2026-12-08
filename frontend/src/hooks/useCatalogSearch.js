import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { useDebounce } from './useDebounce';

// Caché en memoria durante la sesión del cliente
const smallCatalogCache = new Map();
const searchResultCache = new Map();

export function normalizeQuery(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Carga catálogos pequeños (25 departamentos, categorías, unidades) una sola vez
 * en caché de cliente para filtrarlos localmente sin peticiones extra.
 */
export function useSmallCatalog(cacheKey, endpoint, seedData = null) {
  const [items, setItems] = useState(() => {
    if (smallCatalogCache.has(cacheKey)) return smallCatalogCache.get(cacheKey);
    if (Array.isArray(seedData) && seedData.length > 0) {
      smallCatalogCache.set(cacheKey, seedData);
      return seedData;
    }
    return [];
  });
  const [loading, setLoading] = useState(() => !smallCatalogCache.has(cacheKey));

  useEffect(() => {
    if (Array.isArray(seedData) && seedData.length > 0 && !smallCatalogCache.has(cacheKey)) {
      smallCatalogCache.set(cacheKey, seedData);
      setItems(seedData);
      setLoading(false);
      return;
    }
    if (smallCatalogCache.has(cacheKey)) {
      setItems(smallCatalogCache.get(cacheKey));
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    api
      .get(endpoint, { signal: controller.signal })
      .then((res) => {
        const rows = res.data || [];
        smallCatalogCache.set(cacheKey, rows);
        setItems(rows);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          setItems([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [cacheKey, endpoint, seedData]);

  return { items, loading };
}

/**
 * Búsqueda asíncrona optimizada con:
 *  - Debounce de 300ms
 *  - Cancelación de peticiones en vuelo mediante AbortController
 *  - Caché en sesión por clave (padre + término)
 *  - Soporte de longitud mínima (minChars) y vista inicial (limit=20 al abrir)
 */
export function useAsyncCatalogSearch({
  enabled = true,
  parentKey = '',
  inputValue = '',
  menuOpen = false,
  minChars = 0,
  debounceMs = 300,
  buildUrl
}) {
  const debouncedInput = useDebounce(inputValue, debounceMs);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const controllerRef = useRef(null);

  useEffect(() => {
    if (!enabled) {
      controllerRef.current?.abort();
      setItems([]);
      setLoading(false);
      return undefined;
    }

    const cleanQ = debouncedInput.trim();
    const normQ = normalizeQuery(cleanQ);

    // Si el menú está cerrado y no hay texto escrito, no disparamos red
    if (!menuOpen && !normQ) {
      return undefined;
    }

    // Si el usuario escribió 1 carácter y el catálogo exige minChars (ej. distrito >= 2),
    // esperamos a que escriba al menos 2 caracteres (o que deje vacío para top 20 inicial)
    if (normQ.length > 0 && normQ.length < minChars) {
      controllerRef.current?.abort();
      setLoading(false);
      return undefined;
    }

    const url = buildUrl(cleanQ);
    if (!url) {
      setItems([]);
      setLoading(false);
      return undefined;
    }

    const cacheKey = `${url}|${parentKey}|${normQ}`;
    if (searchResultCache.has(cacheKey)) {
      controllerRef.current?.abort();
      setItems(searchResultCache.get(cacheKey));
      setLoading(false);
      return undefined;
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);

    api
      .get(url, { signal: controller.signal })
      .then((res) => {
        const rows = res.data || [];
        searchResultCache.set(cacheKey, rows);
        if (!controller.signal.aborted) {
          setItems(rows);
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError' && !controller.signal.aborted) {
          setItems([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [enabled, parentKey, debouncedInput, menuOpen, minChars, buildUrl]);

  return { items, loading, debouncedInput };
}
