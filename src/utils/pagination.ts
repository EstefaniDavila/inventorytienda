import type { PaginationMeta } from '../types';

export function resolvePaginatedData<T>(
  rows: T[],
  serverPagination: PaginationMeta | undefined,
  currentPage: number,
  perPage = 10
): { items: T[]; pagination: PaginationMeta | undefined } {
  if (serverPagination) {
    return { items: rows, pagination: serverPagination };
  }

  const totalCount = rows.length;
  const totalPages = Math.max(Math.ceil(totalCount / perPage), 1);
  const safePage = Math.min(Math.max(currentPage, 1), totalPages);
  const start = (safePage - 1) * perPage;

  return {
    items: rows.slice(start, start + perPage),
    pagination: {
      current_page: safePage,
      per_page: perPage,
      total_count: totalCount,
      total_pages: totalPages,
    },
  };
}
