import type { PaginationMeta } from '../types';

interface PaginationControlsProps {
  pagination?: PaginationMeta;
  currentCount: number;
  itemLabel?: string;
  isFetching?: boolean;
  onPageChange: (nextPage: number) => void;
}

export function PaginationControls({
  pagination,
  currentCount,
  itemLabel = 'registros',
  isFetching = false,
  onPageChange,
}: PaginationControlsProps) {
  const currentPage = pagination?.current_page ?? 1;
  const perPage = pagination?.per_page ?? 10;
  const totalCount = pagination?.total_count ?? currentCount;
  const totalPages = Math.max(pagination?.total_pages ?? 1, 1);

  if (totalCount === 0) return null;

  const startItem = (currentPage - 1) * perPage + 1;
  const endItem = Math.min(currentPage * perPage, totalCount);

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        padding: '0.9rem 1.15rem',
        borderTop: '1px solid #e2e8f0',
        background: '#f8fafc',
        borderBottomLeftRadius: '14px',
        borderBottomRightRadius: '14px',
      }}
    >
      <div style={{ fontSize: '0.92rem', color: '#475569', fontWeight: 500 }}>
        Mostrando <strong>{startItem}</strong>–<strong>{endItem}</strong> de{' '}
        <strong>{totalCount}</strong> {itemLabel}
        {isFetching ? (
          <span style={{ marginLeft: '0.6rem', color: '#0ea5e9', fontSize: '0.85rem' }}>
            • Actualizando...
          </span>
        ) : null}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <button
          type="button"
          className="btn-secondary"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          style={{ minHeight: '40px', padding: '0.45rem 0.9rem', fontSize: '0.92rem' }}
        >
          ← Anterior
        </button>

        <span
          style={{
            padding: '0.4rem 0.8rem',
            fontSize: '0.92rem',
            fontWeight: 600,
            color: '#1e293b',
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
          }}
        >
          Página {currentPage} de {totalPages}
        </span>

        <button
          type="button"
          className="btn-secondary"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          style={{ minHeight: '40px', padding: '0.45rem 0.9rem', fontSize: '0.92rem' }}
        >
          Siguiente →
        </button>
      </div>
    </div>
  );
}
