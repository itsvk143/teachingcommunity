'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { parsePageInput } from '@/lib/teacherPagination';

function buildSearchParams(filters, page, limit, extraParams = {}) {
  const params = new URLSearchParams();
  Object.entries(extraParams).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  });
  Object.entries(filters).forEach(([key, value]) => {
    if (typeof value === 'string' && value.trim() !== '') {
      params.set(key, value.trim());
    }
  });
  params.set('page', String(page));
  if (limit) {
    params.set('limit', String(limit));
  }
  return params;
}

function buildBrowserUrl(filters, page, defaultFilters) {
  const url = new URL(window.location.href);
  Object.keys(defaultFilters).forEach((key) => {
    url.searchParams.delete(key);
  });
  // Clear legacy search alias if any
  url.searchParams.delete('search');
  url.searchParams.delete('name');
  url.searchParams.delete('page');

  Object.entries(filters).forEach(([key, value]) => {
    if (typeof value === 'string' && value.trim() !== '' && value !== defaultFilters[key]) {
      url.searchParams.set(key, value.trim());
    }
  });

  if (page > 1) {
    url.searchParams.set('page', String(page));
  }

  return `${url.pathname}${url.search}${url.hash}`;
}

export function useServerDirectory({
  endpoint,
  responseKey,
  itemsPerPage = 20,
  initialItems = [],
  initialPagination = null,
  initialFilters = {},
  defaultFilters = {},
  debounceMs = 250,
  extraParams = {},
  enabled = true,
}) {
  const resolvedTotal = initialPagination?.total ?? initialItems.length;
  const resolvedPages = Math.max(1, initialPagination?.pages ?? Math.ceil(resolvedTotal / itemsPerPage));
  const resolvedPage = Math.min(Math.max(1, initialPagination?.page ?? 1), resolvedPages);

  const [items, setItems] = useState(initialItems);
  const [total, setTotal] = useState(resolvedTotal);
  const [totalPages, setTotalPages] = useState(resolvedPages);
  const [currentPage, setCurrentPage] = useState(resolvedPage);
  const [pageInput, setPageInput] = useState(String(resolvedPage));
  const [pageError, setPageError] = useState('');
  const [filters, setFilters] = useState({ ...defaultFilters, ...initialFilters });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const filtersRef = useRef({ ...defaultFilters, ...initialFilters });
  const pageRef = useRef(resolvedPage);
  const abortControllerRef = useRef(null);
  const debounceTimerRef = useRef(null);

  const syncUrl = useCallback(
    (nextFilters, nextPage, replace = false) => {
      if (typeof window === 'undefined') return;
      const nextHref = buildBrowserUrl(nextFilters, nextPage, defaultFilters);
      const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextHref === currentHref) return;
      if (replace) {
        window.history.replaceState(null, '', nextHref);
      } else {
        window.history.pushState(null, '', nextHref);
      }
    },
    [defaultFilters]
  );

  const fetchDirectoryPage = useCallback(
    async (nextFilters, nextPage) => {
      if (!enabled) return;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsLoading(true);
      setError(null);

      try {
        const query = buildSearchParams(nextFilters, nextPage, itemsPerPage, extraParams);
        const res = await fetch(`${endpoint}?${query.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok) {
          throw new Error(`Failed to fetch records (${res.status})`);
        }
        const data = await res.json();
        const nextItems = Array.isArray(data?.[responseKey])
          ? data[responseKey]
          : Array.isArray(data)
            ? data
            : [];
        const pag = data?.pagination;
        const nextTotal = typeof pag?.total === 'number' ? pag.total : nextItems.length;
        const nextTotalPages = Math.max(1, typeof pag?.pages === 'number' ? pag.pages : Math.ceil(nextTotal / itemsPerPage));
        const clampedPage = Math.min(Math.max(1, typeof pag?.page === 'number' ? pag.page : nextPage), nextTotalPages);

        setItems(nextItems);
        setTotal(nextTotal);
        setTotalPages(nextTotalPages);
        setCurrentPage(clampedPage);
        setPageInput(String(clampedPage));
        pageRef.current = clampedPage;
      } catch (err) {
        if (err?.name === 'AbortError') return;
        console.error(`Directory fetch failed (${endpoint}):`, err);
        setError(err?.message || 'Failed to load results');
      } finally {
        if (abortControllerRef.current === controller) {
          setIsLoading(false);
        }
      }
    },
    [enabled, endpoint, extraParams, itemsPerPage, responseKey]
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  const scheduleFetch = useCallback(
    (nextFilters, nextPage, { debounce = false } = {}) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (debounce) {
        debounceTimerRef.current = setTimeout(() => {
          fetchDirectoryPage(nextFilters, nextPage);
        }, debounceMs);
      } else {
        fetchDirectoryPage(nextFilters, nextPage);
      }
    },
    [debounceMs, fetchDirectoryPage]
  );

  const navigateToPage = useCallback(
    (targetPage, { replace = false } = {}) => {
      const safeTotal = Math.max(1, totalPages);
      const clampedPage = Math.min(Math.max(1, targetPage), safeTotal);
      pageRef.current = clampedPage;
      setCurrentPage(clampedPage);
      setPageInput(String(clampedPage));
      setPageError('');
      syncUrl(filtersRef.current, clampedPage, replace);
      scheduleFetch(filtersRef.current, clampedPage, { debounce: false });
    },
    [scheduleFetch, syncUrl, totalPages]
  );

  const applyFilters = useCallback(
    (updater, { debounce = false, replaceUrl = true } = {}) => {
      const prev = filtersRef.current;
      const next = typeof updater === 'function' ? updater(prev) : updater;
      filtersRef.current = next;
      pageRef.current = 1;
      setFilters(next);
      setCurrentPage(1);
      setPageInput('1');
      setPageError('');
      syncUrl(next, 1, replaceUrl);
      scheduleFetch(next, 1, { debounce });
    },
    [scheduleFetch, syncUrl]
  );

  const clearFilters = useCallback(
    (overrideDefaults = null) => {
      const next = overrideDefaults ? { ...defaultFilters, ...overrideDefaults } : { ...defaultFilters };
      applyFilters(next, { debounce: false, replaceUrl: true });
    },
    [applyFilters, defaultFilters]
  );

  const handleGoToPageSubmit = useCallback(
    (e) => {
      e.preventDefault();
      const result = parsePageInput(pageInput, totalPages);
      if (!result.valid) {
        setPageError(result.error);
        return;
      }
      navigateToPage(result.page);
    },
    [navigateToPage, pageInput, totalPages]
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !enabled) return;
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const nextFilters = { ...defaultFilters };
      Object.keys(defaultFilters).forEach((key) => {
        const val = params.get(key);
        if (val !== null) {
          nextFilters[key] = val;
        }
      });
      // Support search/name query param aliasing
      if ('name' in defaultFilters && !nextFilters.name && params.get('search')) {
        nextFilters.name = params.get('search') || '';
      }
      const rawPage = Number(params.get('page') || '1');
      const nextPage = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

      filtersRef.current = nextFilters;
      pageRef.current = nextPage;
      setFilters(nextFilters);
      setCurrentPage(nextPage);
      setPageInput(String(nextPage));
      setPageError('');
      scheduleFetch(nextFilters, nextPage, { debounce: false });
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [defaultFilters, enabled, scheduleFetch]);

  const refresh = useCallback(() => {
    fetchDirectoryPage(filtersRef.current, pageRef.current);
  }, [fetchDirectoryPage]);

  return {
    items,
    total,
    totalPages,
    currentPage,
    pageInput,
    setPageInput,
    pageError,
    setPageError,
    filters,
    isLoading,
    error,
    applyFilters,
    clearFilters,
    navigateToPage,
    handleGoToPageSubmit,
    refresh,
  };
}
