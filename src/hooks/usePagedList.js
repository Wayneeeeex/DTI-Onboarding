import { useState } from "react";
import { api } from "../lib/api";

// Shared incremental "Show more" paging state for paged list endpoints.
// Mirrors the server convention (utils/paging.js): the endpoint returns
// `{ <itemsKey>: [...], page, pageSize, total, hasMore }` when it receives
// `?page`.
//
// loaderFn(token, page, pageSize) must accept (page, pageSize) after the
// token and return the response object. Extra fixed params can be baked in
// with an arrow closure at the call site.
export function buildQuery(params) {
  return Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && String(v) !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
}

export function usePagedList({ loaderFn, itemsKey, pageSize = 25 }) {
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, hasMore: false, total: 0 });
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  async function load(nextPage = 1, append = false, nextPageSize = pageSize) {
    if (append) setLoadingMore(true); else setLoading(true);
    setError(null);
    try {
      const res = await loaderFn(nextPage, nextPageSize) || {};
      const nextItems = res[itemsKey] || [];
      setItems(prev => (append ? [...prev, ...nextItems] : nextItems));
      setMeta({
        page: res.page || nextPage,
        hasMore: !!res.hasMore,
        total: res.total ?? nextItems.length
      });
      return res;
    } catch (err) {
      console.warn("[usePagedList] load failed:", err);
      setError(err);
      if (!append) setItems([]);
      return null;
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  async function loadMore() {
    if (!meta.hasMore || loadingMore) return;
    return load(meta.page + 1, true);
  }

  async function reset(nextPageSize = pageSize) {
    return load(1, false, nextPageSize);
  }

  return {
    items, meta,
    setItems,
    loading, loadingMore, error,
    load, loadMore, reset
  };
}

// Convenience: a loader backed by api.<group>.<fn>(token, params) endpoints
// that take { page, pageSize } query params.
export function makePagedLoader(apiFn, token, extraParams = {}) {
  return async (page, pageSize) =>
    apiFn(token, { page, pageSize, ...extraParams });
}
