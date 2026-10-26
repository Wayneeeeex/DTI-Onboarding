// Shared list-paging convention, mirroring the user-deletion audit endpoint.
//
// OPT-IN PAGINATION: endpoints only paginate when the caller passes `?page`.
// With no param the endpoint returns the legacy full list, so consumers that
// need the complete collection (dashboard stats, calendars, dropdown rosters)
// keep working while pages migrate one at a time.
//
// Meta shape appended next to the existing data key (e.g. `{ users: [...] }`):
//   { page, pageSize, total, hasMore }

export function parsePaging(req, { defaultSize = 25, maxSize = 100 } = {}) {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  // Cap pageSize so a bad client query can't pull the whole table anyway.
  const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || defaultSize, 1), maxSize);
  return { page, pageSize, offset: (page - 1) * pageSize, hasPageParam: req.query.page !== undefined };
}
